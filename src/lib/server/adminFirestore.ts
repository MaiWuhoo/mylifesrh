import "server-only";
import { createSign } from "node:crypto";

/**
 * Firestore as the app's service account (for the Monday job, which runs with no one signed in).
 * Needs FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY from a service account key
 * (Firebase Console → Project settings → Service accounts → Generate new private key).
 * Uses the REST API, so no extra package is needed.
 */
type FsValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FsValue[] };
  mapValue?: { fields?: Record<string, FsValue> };
};

export function adminEnv() {
  const email = process.env.FIREBASE_CLIENT_EMAIL;
  const key = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const pid = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  return email && key && pid ? { email, key, pid } : null;
}

let cached: { token: string; until: number } | null = null;
const b64 = (s: string | Buffer) =>
  Buffer.from(s)
    .toString("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

async function token() {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const env = adminEnv();
  if (!env) throw new Error("Service account is not set up");
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64(
    JSON.stringify({
      iss: env.email,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = b64(
    createSign("RSA-SHA256").update(`${head}.${claim}`).sign(env.key),
  );
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claim}.${sig}`,
    }),
  });
  if (!r.ok) throw new Error(`Google sign-in failed (${r.status})`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

const base = () =>
  `https://firestore.googleapis.com/v1/projects/${adminEnv()!.pid}/databases/(default)/documents`;
const enc = (path: string) => path.split("/").map(encodeURIComponent).join("/");

function plain(v: FsValue | undefined): unknown {
  if (!v) return undefined;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("nullValue" in v) return null;
  if (v.arrayValue) return (v.arrayValue.values ?? []).map(plain);
  if (v.mapValue)
    return Object.fromEntries(
      Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)]),
    );
  return undefined;
}
function value(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number")
    return Number.isInteger(v)
      ? { integerValue: String(v) }
      : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  if (typeof v === "object")
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(v as Record<string, unknown>)
            .filter(([, x]) => x !== undefined)
            .map(([k, x]) => [k, value(x)]),
        ),
      },
    };
  return { nullValue: null };
}

/** Every document in a collection, as plain objects with `id`. */
export async function listDocs<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let page = "";
  do {
    const r = await fetch(
      `${base()}/${enc(path)}?pageSize=300${page ? `&pageToken=${page}` : ""}`,
      {
        headers: { Authorization: `Bearer ${await token()}` },
        cache: "no-store",
      },
    );
    if (!r.ok) throw new Error(`Firestore ${r.status} on ${path}`);
    const j = (await r.json()) as {
      documents?: { name: string; fields?: Record<string, FsValue> }[];
      nextPageToken?: string;
    };
    for (const d of j.documents ?? [])
      out.push({
        ...(Object.fromEntries(
          Object.entries(d.fields ?? {}).map(([k, v]) => [k, plain(v)]),
        ) as object),
        id: d.name.split("/").pop()!,
      } as T);
    page = j.nextPageToken ?? "";
  } while (page);
  return out;
}

/** Ids of the users that have data (the `users/{uid}` documents may not exist themselves). */
export async function listUserIds(): Promise<string[]> {
  const r = await fetch(
    `${base()}/users?pageSize=300&showMissing=true&mask.fieldPaths=__none__`,
    {
      headers: { Authorization: `Bearer ${await token()}` },
      cache: "no-store",
    },
  );
  if (!r.ok) throw new Error(`Firestore ${r.status} on users`);
  const j = (await r.json()) as { documents?: { name: string }[] };
  return (j.documents ?? []).map((d) => d.name.split("/").pop()!);
}

/** Adds a document with a new id; returns the id. */
export async function addDoc(path: string, data: Record<string, unknown>) {
  const r = await fetch(`${base()}/${enc(path)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await token()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: value(data).mapValue!.fields }),
  });
  if (!r.ok) throw new Error(`Firestore ${r.status} writing ${path}`);
  const j = (await r.json()) as { name: string };
  return j.name.split("/").pop()!;
}

/** Updates only the given fields of a document. */
export async function patchDoc(path: string, data: Record<string, unknown>) {
  const mask = Object.keys(data)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join("&");
  const r = await fetch(
    `${base()}/${enc(path)}?${mask}&currentDocument.exists=true`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${await token()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields: value(data).mapValue!.fields }),
    },
  );
  if (!r.ok) throw new Error(`Firestore ${r.status} updating ${path}`);
}

import "server-only";
import { createPrivateKey, createSign } from "node:crypto";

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

/**
 * Reads FIREBASE_PRIVATE_KEY however it was pasted into Vercel: with or without the quotes
 * around it, with real line breaks or "\n", all on one line, the whole key JSON file,
 * or base64. Returns a clean PEM key, or null.
 */
export function cleanPrivateKey(raw?: string): string | null {
  let k = (raw ?? "").trim();
  if (!k) return null;
  // the whole service-account JSON, or just its "private_key": "…" line
  if (k.startsWith("{")) {
    try {
      k = String((JSON.parse(k) as { private_key?: string }).private_key ?? "");
    } catch {
      /* not JSON after all */
    }
  }
  const line = k.match(/"private_key"\s*:\s*"([^"]+)"/);
  if (line) k = line[1];
  // quotes around it, sometimes twice
  for (let i = 0; i < 2; i++)
    if (/^(["'])[\s\S]*\1$/.test(k)) k = k.slice(1, -1).trim();
  k = k
    .replace(/\\r/g, "")
    .replace(/\\n/g, "\n")
    .replace(/\r/g, "")
    // long dashes some apps put in place of "-----"
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, "-");
  // base64 of the whole key
  if (!/BEGIN/i.test(k) && /^[A-Za-z0-9+/=\s]+$/.test(k)) {
    const d = Buffer.from(k, "base64").toString("utf8");
    if (d.includes("-----BEGIN")) k = d.trim();
  }
  const m = k.match(
    /-+\s*BEGIN ((?:[A-Z]+ )*PRIVATE KEY)\s*-+([\s\S]*?)-+\s*END (?:[A-Z]+ )*PRIVATE KEY\s*-*/i,
  );
  // without the BEGIN/END lines: take the key body as it is
  const body = (
    m ? m[2] : k.replace(/-*\s*(BEGIN|END) (?:[A-Z]+ )*PRIVATE KEY\s*-*/gi, "")
  ).replace(/[^A-Za-z0-9+/=]/g, "");
  if (body.length < 800) return null;
  const lines = (body.match(/.{1,64}/g) ?? []).join("\n");
  const labels = [
    ...new Set([
      m?.[1].toUpperCase() ?? "PRIVATE KEY",
      "PRIVATE KEY",
      "RSA PRIVATE KEY",
    ]),
  ];
  for (const label of labels) {
    const pem = `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----\n`;
    try {
      createPrivateKey(pem);
      return pem;
    } catch {
      /* try the next label */
    }
  }
  return null;
}

/** client_email, when the whole service-account JSON was pasted as the key. */
function emailFromKeyJson(raw?: string) {
  const m = (raw ?? "").match(/"client_email"\s*:\s*"([^"]+)"/);
  return m?.[1];
}

export function adminEnv() {
  const email = (
    emailFromKeyJson(process.env.FIREBASE_PRIVATE_KEY) ??
    process.env.FIREBASE_CLIENT_EMAIL
  )
    ?.trim()
    .replace(/^["']|["']$/g, "");
  const key = cleanPrivateKey(process.env.FIREBASE_PRIVATE_KEY);
  const pid = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  return email && key && pid ? { email, key, pid } : null;
}

/** What's missing or unreadable in the service-account settings (names only, never values). */
export function adminProblems(): string[] {
  const out: string[] = [];
  if (
    !process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
    !emailFromKeyJson(process.env.FIREBASE_PRIVATE_KEY)
  )
    out.push("FIREBASE_CLIENT_EMAIL is empty");
  const raw = process.env.FIREBASE_PRIVATE_KEY;
  if (!raw?.trim()) out.push("FIREBASE_PRIVATE_KEY is empty");
  else if (!cleanPrivateKey(raw)) {
    const t = raw.trim();
    // only the shape of the value, never the key itself
    const shape = [
      `${t.length} characters`,
      /BEGIN/i.test(t) ? "has BEGIN" : "no BEGIN",
      /END/i.test(t) ? "has END" : "no END",
      /\\n/.test(t) ? "has \\n text" : "",
      t.includes("\n") ? "has line breaks" : "",
      /^["']/.test(t) ? "starts with a quote" : "",
      `starts with "${t.slice(0, 5).replace(/[A-Za-z0-9+/=]/g, "x")}"`,
    ]
      .filter(Boolean)
      .join(", ");
    out.push(`FIREBASE_PRIVATE_KEY can't be read as a key (${shape})`);
  }
  if (!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim())
    out.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID is empty");
  return out;
}

/** A Firestore error with Google's reason in it (no data or secrets). */
async function fsError(r: Response, what: string) {
  let why = "";
  try {
    const j = (await r.json()) as { error?: { message?: string } };
    why = j.error?.message ?? "";
  } catch {
    /* no body */
  }
  return new Error(
    `Firestore ${r.status} ${what}${why ? `: ${why.slice(0, 300)}` : ""}`,
  );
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
  let signed: Buffer;
  try {
    signed = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(env.key);
  } catch {
    throw new Error(
      "FIREBASE_PRIVATE_KEY can't be read. Copy private_key from the service account JSON again, from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----.",
    );
  }
  const sig = b64(signed);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claim}.${sig}`,
    }),
  });
  if (!r.ok) {
    // Google says why (e.g. invalid_grant: Invalid JWT Signature); no secrets in it
    const why = await r.text().catch(() => "");
    let msg = why.slice(0, 300);
    try {
      const j = JSON.parse(why) as {
        error?: string;
        error_description?: string;
      };
      msg = [j.error, j.error_description].filter(Boolean).join(": ");
    } catch {
      /* not JSON */
    }
    const hint = /signature/i.test(msg)
      ? " The private key does not belong to FIREBASE_CLIENT_EMAIL, or that key was deleted. Generate a new key and copy BOTH client_email and private_key from the same JSON file."
      : /account not found|invalid_client|iss/i.test(msg)
        ? " FIREBASE_CLIENT_EMAIL is wrong. Copy client_email from the service account JSON."
        : "";
    throw new Error(
      `Google sign-in failed (${r.status})${msg ? `: ${msg}` : ""}.${hint} Signed in as ${env.email}.`,
    );
  }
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
    if (!r.ok) throw await fsError(r, `on ${path}`);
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
    `${base()}/users?pageSize=300&showMissing=true&mask.fieldPaths=nofields`,
    {
      headers: { Authorization: `Bearer ${await token()}` },
      cache: "no-store",
    },
  );
  if (!r.ok) throw await fsError(r, `on users`);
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
  if (!r.ok) throw await fsError(r, `writing ${path}`);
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
  if (!r.ok) throw await fsError(r, `updating ${path}`);
}

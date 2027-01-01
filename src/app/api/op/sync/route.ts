import { requireMentor } from "@/lib/server/auth";
import { describe } from "@/lib/server/opDesc";

type Wp = {
  id: number;
  subject?: string;
  description?: { raw?: string | null } | null;
  createdAt?: string;
  updatedAt?: string;
  startDate?: string | null;
  dueDate?: string | null;
  /** Milestones have one date instead of start/due. */
  date?: string | null;
  _links?: Record<string, { title?: string; href?: string | null } | undefined>;
};

/** Status names that mean done even when OP doesn't mark the status as closed. */
const DONE =
  /^(completed?|closed|done|resolved|rejected|cancell?ed|finished)$/i;
const DAY = 864e5;
const MAX = 1000;

/**
 * Reads the work packages assigned to you from OpenProject with your API token:
 * all open ones, plus ones closed in the last 30 days (so their tasks can be
 * completed). Read-only. Mentor only.
 */
export const maxDuration = 60;

export async function POST(req: Request) {
  const me = await requireMentor(req);
  if (me instanceof Response) return me;
  const b = (await req.json().catch(() => null)) as {
    url?: string;
    token?: string;
  } | null;
  let base: URL;
  try {
    base = new URL(String(b?.url ?? "").trim());
  } catch {
    return Response.json(
      { ok: false, error: "That OpenProject URL isn't valid" },
      { status: 400 },
    );
  }
  if (base.protocol !== "https:")
    return Response.json(
      { ok: false, error: "The URL must start with https://" },
      { status: 400 },
    );
  const token = String(b?.token ?? "").trim();
  if (!token)
    return Response.json(
      { ok: false, error: "Paste your API token first" },
      { status: 400 },
    );

  const root =
    base.origin + base.pathname.replace(/\/(my\/.*)?$/, "").replace(/\/+$/, "");
  const auth = "Basic " + Buffer.from(`apikey:${token}`).toString("base64");
  const get = async (path: string) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    try {
      const r = await fetch(root + path, {
        headers: { Authorization: auth, Accept: "application/hal+json" },
        signal: ctrl.signal,
      });
      const j = await r.json().catch(() => null);
      return { r, j };
    } finally {
      clearTimeout(t);
    }
  };

  try {
    const who = await get("/api/v3/users/me");
    if (who.r.status === 401 || who.r.status === 403)
      return Response.json({
        ok: false,
        error:
          "OpenProject didn't accept the token. Make a new API token and paste it again.",
      });
    if (!who.r.ok || !who.j)
      return Response.json({
        ok: false,
        error: `OpenProject answered ${who.r.status}. Is the URL right?`,
      });
    const name = String(who.j.name ?? who.j.login ?? "");

    // newest first, page by page, up to MAX
    const list = async (filters: unknown[]) => {
      const out: Wp[] = [];
      for (let page = 1; page <= 10 && out.length < MAX; page++) {
        const q = new URLSearchParams({
          filters: JSON.stringify(filters),
          pageSize: "200",
          offset: String(page),
          sortBy: JSON.stringify([["updatedAt", "desc"]]),
        });
        const x = await get(`/api/v3/work_packages?${q}`);
        if (!x.r.ok) throw new Error(`work packages: ${x.r.status}`);
        const got = (x.j?._embedded?.elements ?? []) as Wp[];
        out.push(...got);
        if (got.length < 200 || out.length >= Number(x.j?.total ?? 0)) break;
      }
      return out;
    };
    const mine = { assignee: { operator: "=", values: ["me"] } };
    const [open, done] = await Promise.all([
      list([mine, { status: { operator: "o", values: [] } }]),
      list([mine, { status: { operator: "c", values: [] } }]),
    ]);
    const desc = describe(
      [...open, ...done].map((w) => ({
        id: w.id,
        raw: w.description?.raw ?? "",
      })),
    );
    const shape = (w: Wp, closed: boolean) => {
      const status = w._links?.status?.title ?? "";
      return {
        id: w.id,
        subject: w.subject ?? `#${w.id}`,
        type: w._links?.type?.title ?? "",
        status,
        closed: closed || DONE.test(status.trim()),
        project: w._links?.project?.title ?? "",
        createdAt: w.createdAt ?? "",
        updatedAt: w.updatedAt ?? "",
        ...desc(w.id),
        start: w.startDate ?? w.date ?? null,
        due: w.dueDate ?? w.date ?? null,
      };
    };
    // everything assigned to you, open first; finished ones newest first, so
    // the saved list stays well inside one Firestore document
    const seen = new Set<number>();
    const all = [
      ...open.map((w) => shape(w, false)),
      ...done.map((w) => shape(w, true)),
    ].filter((i) => !seen.has(i.id) && !!seen.add(i.id));
    const items = [
      ...all.filter((i) => !i.closed),
      ...all
        .filter((i) => i.closed)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    ].slice(0, MAX);
    const cut = Date.now() - 30 * DAY;
    console.log(
      `[op] ${base.host}: ${items.filter((i) => !i.closed).length} open, ${items.filter((i) => i.closed && Date.parse(i.updatedAt) >= cut).length} done in 30 days, ${items.length} in all, ${items.filter((i) => !i.closed && i.descLen < 30).length} without description, for ${name}`,
    );
    // every finished work package, any age, so tasks made from one can be tidied up
    const finished = [
      ...open.filter((w) => DONE.test((w._links?.status?.title ?? "").trim())),
      ...done,
    ].map((w) => ({ id: w.id, at: w.updatedAt ?? "" }));
    // your recent described ones, for the 📋 Draft to copy from
    const byId = new Map([...open, ...done].map((w) => [w.id, w]));
    const examples = items
      .filter((i) => i.descLen >= 60)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 30)
      .map((i) => ({
        id: i.id,
        subject: i.subject,
        project: i.project,
        closed: i.closed,
        raw: (byId.get(i.id)?.description?.raw ?? "").slice(0, 5000),
      }));
    return Response.json({
      ok: true,
      me: name,
      items,
      done: finished,
      examples,
    });
  } catch (e) {
    const msg =
      (e as Error).name === "AbortError"
        ? "OpenProject didn't answer within 30 seconds"
        : `Couldn't read from OpenProject (${(e as Error).message})`;
    console.error(`[op] ${base.host}: ${msg}`);
    return Response.json({ ok: false, error: msg });
  }
}

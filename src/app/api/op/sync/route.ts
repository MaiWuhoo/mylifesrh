import { requireMentor } from "@/lib/server/auth";

type Wp = {
  id: number;
  subject?: string;
  description?: { raw?: string | null } | null;
  createdAt?: string;
  updatedAt?: string;
  startDate?: string | null;
  dueDate?: string | null;
  _links?: Record<string, { title?: string; href?: string | null } | undefined>;
};

/** Description text without markdown/HTML, so "TBD" in a template still counts as empty. */
const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_`>~\-[\]()|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Reads the work packages assigned to you from OpenProject with your API token:
 * all open ones, plus ones closed in the last 30 days (so their tasks can be
 * completed). Read-only. Mentor only.
 */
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
    const t = setTimeout(() => ctrl.abort(), 20000);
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

    const list = async (filters: unknown[]) => {
      const q = new URLSearchParams({
        filters: JSON.stringify(filters),
        pageSize: "500",
        sortBy: JSON.stringify([["updatedAt", "desc"]]),
      });
      const x = await get(`/api/v3/work_packages?${q}`);
      if (!x.r.ok) throw new Error(`work packages: ${x.r.status}`);
      return (x.j?._embedded?.elements ?? []) as Wp[];
    };
    const mine = { assignee: { operator: "=", values: ["me"] } };
    const [open, done] = await Promise.all([
      list([mine, { status: { operator: "o", values: [] } }]),
      list([
        mine,
        { status: { operator: "c", values: [] } },
        { updatedAt: { operator: ">t-", values: ["30"] } },
      ]),
    ]);
    const shape = (w: Wp, closed: boolean) => {
      const d = plain(w.description?.raw ?? "");
      return {
        id: w.id,
        subject: w.subject ?? `#${w.id}`,
        type: w._links?.type?.title ?? "",
        status: w._links?.status?.title ?? "",
        closed,
        project: w._links?.project?.title ?? "",
        createdAt: w.createdAt ?? "",
        updatedAt: w.updatedAt ?? "",
        descLen: d.length,
        descPreview: d.slice(0, 40),
        start: w.startDate ?? null,
        due: w.dueDate ?? null,
      };
    };
    const items = [
      ...open.map((w) => shape(w, false)),
      ...done.map((w) => shape(w, true)),
    ];
    console.log(
      `[op] ${base.host}: ${open.length} open, ${done.length} recently closed for ${name}`,
    );
    return Response.json({ ok: true, me: name, items });
  } catch (e) {
    const msg =
      (e as Error).name === "AbortError"
        ? "OpenProject didn't answer within 20 seconds"
        : `Couldn't read from OpenProject (${(e as Error).message})`;
    console.error(`[op] ${base.host}: ${msg}`);
    return Response.json({ ok: false, error: msg });
  }
}

import { requireMentor } from "@/lib/server/auth";

/**
 * Forwards a timeline update to the URL you set in ⚙ Integrations (e.g. an Apps Script
 * web app). Mentor only. Done on the server so it isn't blocked by CORS and the key
 * doesn't show up in the browser's calls to Google.
 */
export async function POST(req: Request) {
  const me = await requireMentor(req);
  if (me instanceof Response) return me;
  const b = (await req.json().catch(() => null)) as {
    url?: string;
    key?: string;
    payload?: unknown;
  } | null;
  let target: URL;
  try {
    target = new URL(String(b?.url ?? ""));
  } catch {
    return Response.json(
      { ok: false, status: 0, msg: "That URL isn't valid" },
      { status: 400 },
    );
  }
  if (target.protocol !== "https:")
    return Response.json(
      { ok: false, status: 0, msg: "The URL must start with https://" },
      { status: 400 },
    );
  if (b?.key) target.searchParams.set("key", b.key);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    // Apps Script answers a POST with a redirect to the result; fetch follows it.
    const r = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b?.payload ?? {}),
      redirect: "follow",
      signal: ctrl.signal,
    });
    const text = (await r.text()).slice(0, 2000);
    let j: {
      ok?: boolean;
      error?: string;
      milestones?: number;
      added?: number;
      updated?: number;
      removed?: number;
      newPlans?: number;
      skipped?: number;
      data?: unknown;
    } | null = null;
    try {
      j = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    // Their script says ok:false (wrong key, bad data), or it isn't our script at all.
    const ok = r.ok && j?.ok !== false && !!j;
    const msg = !r.ok
      ? `They answered ${r.status}`
      : !j
        ? /<html/i.test(text)
          ? "Got a web page back, not JSON. Is doPost added and the web app re-deployed (New version)?"
          : "Got an answer that isn't JSON"
        : j.ok === false
          ? `Their script said: ${j.error || "not ok"}`
          : j.data
            ? "OK"
            : `Delivered${[
                j.added ? ` · ${j.added} added` : "",
                j.updated ? ` · ${j.updated} updated` : "",
                j.removed ? ` · ${j.removed} removed` : "",
                j.newPlans ? ` · ${j.newPlans} new plan` : "",
                j.skipped ? ` · ${j.skipped} skipped (they were editing)` : "",
              ].join("")}`;
    console.log(`[hooks] ${target.host} ${r.status} ${msg}`);
    return Response.json({ ok, status: r.status, msg, data: j?.data });
  } catch (e) {
    const msg =
      (e as Error).name === "AbortError"
        ? "No answer within 20 seconds"
        : "Couldn't reach that URL";
    console.error(`[hooks] ${target.host} ${msg}`);
    return Response.json({ ok: false, status: 0, msg });
  } finally {
    clearTimeout(timer);
  }
}

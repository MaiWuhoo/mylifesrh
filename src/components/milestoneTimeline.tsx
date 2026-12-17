"use client";

import { fmt, today } from "@/lib/format";
import { KIND_STYLE, type MilestoneView } from "@/lib/milestones";
import { MILESTONE_KINDS } from "@/lib/types";

const range = (m: MilestoneView) =>
  m.start && m.end && m.start !== m.end
    ? `${fmt(m.start)} – ${fmt(m.end)}`
    : fmt(m.end || m.start) || "No date";

/** Index of the milestone "today" falls in, or the next one after today. */
function todayIndex(ms: MilestoneView[]) {
  const t0 = today();
  const inside = ms.findIndex(
    (m) =>
      m.status !== "Completed" &&
      (m.start || m.end || "") <= t0 &&
      (m.end || m.start || "") >= t0,
  );
  if (inside >= 0) return inside;
  return ms.findIndex((m) => (m.end || m.start || "") >= t0);
}

/** Horizontal project timeline. Used by the mentor app (pink) and the intern portal (teal). */
export function MilestoneTimeline({
  items,
  accent = "pink",
  selected,
  onSelect,
}: {
  items: MilestoneView[];
  accent?: "pink" | "teal";
  selected?: string | null;
  onSelect?: (id: string) => void;
}) {
  const ti = todayIndex(items);
  const tag = accent === "teal" ? "bg-teal-600" : "bg-pink-600";
  const ring = accent === "teal" ? "ring-teal-500" : "ring-pink-500";
  const first = items[0],
    last = items[items.length - 1];
  const kinds = MILESTONE_KINDS.filter((k) => items.some((m) => m.kind === k));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-500">
        <span>{fmt(first?.start || first?.end) || ""}</span>
        <span>Today · {fmt(today())}</span>
        <span>{fmt(last?.end || last?.start) || ""}</span>
      </div>
      <div className="-mx-1 overflow-x-auto rounded-2xl bg-[#f8f7fb] px-1 pb-1">
        <ol className="flex min-w-max gap-4 p-4" aria-label="Milestones">
          {items.map((m, idx) => {
            const k = KIND_STYLE[m.kind];
            const isToday = idx === ti;
            const pct = m.total
              ? Math.round((m.done / m.total) * 100)
              : m.status === "Completed"
                ? 100
                : 0;
            const body = (
              <>
                <h3 className="text-[15px] font-semibold leading-snug text-[#1e1b3a]">
                  {m.title}
                </h3>
                <p className={`mt-1 text-xs font-medium ${k.text}`}>{m.kind}</p>
                <p className="mt-1 text-xs text-slate-500">{range(m)}</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${m.status === "Completed" ? "bg-green-600" : "bg-blue-600"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  {m.status}
                  {m.overdue && (
                    <b className="font-semibold text-red-600"> · Overdue</b>
                  )}
                  {m.total > 0 && (
                    <span className="text-slate-400">
                      {" "}
                      · {m.done}/{m.total} tasks
                    </span>
                  )}
                </p>
              </>
            );
            const cls = `block h-full w-full rounded-xl border-t-[3px] bg-white p-3.5 text-left shadow-sm ring-1 ring-slate-200 ${k.bar} ${selected === m.id ? `ring-2 ${ring}` : ""}`;
            return (
              <li key={m.id} className="relative w-[220px] flex-none pt-12">
                <span
                  className="absolute left-0 right-[-16px] top-[26px] h-px bg-slate-300"
                  aria-hidden="true"
                />
                <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-500">
                  {fmt(m.end || m.start) || "—"}
                </span>
                <span
                  className={`absolute left-1/2 top-[21px] h-2.5 w-2.5 -translate-x-1/2 rounded-full ring-4 ring-[#f8f7fb] ${k.dot}`}
                  aria-hidden="true"
                />
                <span
                  className="absolute left-1/2 top-[31px] h-[17px] border-l border-dashed border-slate-300"
                  aria-hidden="true"
                />
                {isToday && (
                  <span
                    className={`absolute left-1/2 top-[14px] ml-3 rounded px-1.5 py-0.5 text-[10px] font-semibold text-white ${tag}`}
                  >
                    Today
                  </span>
                )}
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(m.id)}
                    className={`${cls} hover:shadow-md`}
                    aria-pressed={selected === m.id}
                  >
                    {body}
                  </button>
                ) : (
                  <div className={cls}>{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        {kinds.map((kk) => (
          <span key={kk} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${KIND_STYLE[kk].dot}`} />
            {kk}
          </span>
        ))}
      </div>
    </div>
  );
}

"use client";

import { pendingExt } from "@/lib/extensions";
import { daysLeft, fmt, withStatusDates } from "@/lib/format";
import { colOf, type PortalCol } from "@/lib/portal";
import type { Task, TaskStatus } from "@/lib/types";
import { useUi } from "../providers/UiProvider";
import { usePortal } from "./PortalProvider";

export const COL_STYLE: Record<
  PortalCol,
  { chip: string; dot: string; bg: string; label: string }
> = {
  todo: {
    chip: "bg-[#f1eef6] text-[#4b4769]",
    dot: "bg-slate-400",
    bg: "bg-[#f4f7f6]",
    label: "To do",
  },
  doing: {
    chip: "bg-violet-100 text-violet-800",
    dot: "bg-violet-600",
    bg: "bg-[#f4f7f6]",
    label: "In progress",
  },
  review: {
    chip: "bg-sky-100 text-sky-800",
    dot: "bg-sky-500",
    bg: "bg-[#eef8fc]",
    label: "In review",
  },
  done: {
    chip: "bg-green-100 text-green-800",
    dot: "bg-green-600",
    bg: "bg-[#f0faf3]",
    label: "Done",
  },
};
export const PRIO_CHIP: Record<string, string> = {
  High: "bg-rose-100 text-rose-800",
  Medium: "bg-amber-100 text-amber-800",
  Low: "bg-sky-100 text-sky-800",
};

export function StatusChip({ t }: { t: Task }) {
  const c = COL_STYLE[colOf(t)];
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.chip}`}
    >
      {t.status === "On Hold" ? "On hold" : c.label}
    </span>
  );
}
export function PrioChip({ p }: { p: string }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${PRIO_CHIP[p] ?? PRIO_CHIP.Low}`}
    >
      {p}
    </span>
  );
}
export function DueChip({ t }: { t: Task }) {
  if (!t.dueDate)
    return (
      <span className="rounded-full bg-[#f1eef6] px-2 py-0.5 text-[11px] font-medium text-[#6b6889]">
        No due date
      </span>
    );
  if (t.status === "Complete")
    return (
      <span className="rounded-full bg-[#f1eef6] px-2 py-0.5 text-[11px] font-medium text-[#4b4769]">
        Due {fmt(t.dueDate)}
      </span>
    );
  const l = daysLeft(t.dueDate)!;
  const late = l < 0 && t.status !== "In Review";
  const cls = late
    ? "bg-red-100 text-red-800"
    : l <= 1
      ? "bg-orange-100 text-orange-800"
      : l <= 3
        ? "bg-amber-50 text-amber-800"
        : "bg-[#f1eef6] text-[#4b4769]";
  const txt = late
    ? `${-l} day${l === -1 ? "" : "s"} late`
    : l === 0
      ? "Due today"
      : l === 1
        ? "Due tomorrow"
        : `Due ${new Date(t.dueDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`;
  const ext = pendingExt(t);
  return (
    <>
      <span
        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}
      >
        {txt}
      </span>
      {ext && (
        <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
          ⏳ Extension asked
        </span>
      )}
    </>
  );
}

/** Start / back to To do / Submit for review, with the right dates and a toast. */
export function useMove() {
  const { update } = usePortal();
  const { toast } = useUi();
  return async (t: Task, to: TaskStatus, msg?: string) => {
    const n = withStatusDates({
      status: to,
      startedAt: t.startedAt,
      completedAt: t.completedAt,
      submittedAt: t.submittedAt ?? null,
    });
    try {
      await update(t, {
        status: to,
        startedAt: n.startedAt,
        submittedAt: n.submittedAt ?? null,
      });
      toast(
        msg ??
          (to === "In Progress"
            ? "Started. Good luck!"
            : to === "In Review"
              ? "Sent for review"
              : "Moved back to To do"),
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't update the task");
    }
  };
}

/** The main button for a task, depending on where it is. */
export function ActionButton({ t, full = false }: { t: Task; full?: boolean }) {
  const { view, readOnly } = usePortal();
  const move = useMove();
  const { confirm } = useUi();
  const col = colOf(t);
  const w = full ? "w-full" : "";
  const perms = view?.perms;
  if (t.status === "On Hold")
    return (
      <span
        className={`inline-flex min-h-[38px] items-center justify-center rounded-[10px] bg-amber-50 px-3 text-xs font-semibold text-amber-800 ${w}`}
      >
        On hold by your mentor
      </span>
    );
  if (col === "todo")
    return (
      <button
        disabled={readOnly || !perms?.status}
        onClick={() => move(t, "In Progress")}
        className={`min-h-[38px] rounded-[10px] bg-[#1e1b3a] px-4 text-[13px] font-semibold text-white hover:bg-[#2d2952] disabled:opacity-40 ${w}`}
      >
        Start task
      </button>
    );
  if (col === "doing")
    return (
      <button
        disabled={readOnly || !perms?.submit}
        onClick={async () => {
          const open = (t.checklist ?? []).filter((c) => !c.done).length;
          if (
            open &&
            !(await confirm(
              <>
                {open} checklist item{open > 1 ? "s are" : " is"} not ticked
                yet. Submit for review anyway?
              </>,
            ))
          )
            return;
          move(t, "In Review");
        }}
        className={`min-h-[38px] rounded-[10px] bg-teal-600 px-4 text-[13px] font-semibold text-white hover:bg-teal-700 disabled:opacity-40 ${w}`}
      >
        Submit for review
      </button>
    );
  if (col === "review")
    return (
      <span
        className={`inline-flex min-h-[38px] items-center justify-center rounded-[10px] bg-sky-50 px-3 text-xs font-semibold text-sky-800 ${w}`}
      >
        Waiting for review
      </span>
    );
  return (
    <span
      className={`inline-flex min-h-[38px] items-center justify-center rounded-[10px] bg-green-50 px-3 text-xs font-semibold text-green-800 ${w}`}
    >
      ✓ Completed{t.quality ? ` · ${t.quality}` : ""}
    </span>
  );
}

/** Small donut of task columns. */
export function Donut({ tasks }: { tasks: Task[] }) {
  const cols: [PortalCol, string][] = [
    ["todo", "#a5a0c8"],
    ["doing", "#7c3aed"],
    ["review", "#0ea5e9"],
    ["done", "#16a34a"],
  ];
  const parts = cols.map(([c, color]) => ({
    c,
    color,
    n: tasks.filter((t) => colOf(t) === c).length,
  }));
  const total = parts.reduce((a, p) => a + p.n, 0);
  const R = 42,
    L = 2 * Math.PI * R;
  const pct = total ? Math.round((parts[3].n / total) * 100) : 0;
  const arcs = parts.reduce<
    { c: string; color: string; len: number; off: number }[]
  >((acc, p) => {
    const prev = acc.length
      ? acc[acc.length - 1].off + acc[acc.length - 1].len
      : 0;
    return [
      ...acc,
      { c: p.c, color: p.color, len: total ? (p.n / total) * L : 0, off: prev },
    ];
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div
        className="relative h-36 w-36 flex-none"
        role="img"
        aria-label={parts
          .map((p) => `${COL_STYLE[p.c].label} ${p.n}`)
          .join(", ")}
      >
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke="#eef2f1"
            strokeWidth="12"
          />
          {arcs.map(
            (a) =>
              a.len > 0 && (
                <circle
                  key={a.c}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={a.color}
                  strokeWidth="12"
                  strokeDasharray={`${a.len} ${L - a.len}`}
                  strokeDashoffset={-a.off}
                />
              ),
          )}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <b className="text-2xl">{pct}%</b>
          <span className="text-[11px] text-slate-500">done</span>
        </span>
      </div>
      <ul className="min-w-[140px] flex-1 space-y-2">
        {parts.map((p) => (
          <li key={p.c} className="flex items-center gap-2.5 text-sm">
            <span
              className="h-2.5 w-2.5 rounded-[3px]"
              style={{ background: p.color }}
            />
            {COL_STYLE[p.c].label}
            <b className="ml-auto tabular-nums">{p.n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

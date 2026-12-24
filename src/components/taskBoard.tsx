"use client";

import { useState } from "react";
import { useRo } from "./providers/ReadOnly";
import { useUi } from "./providers/UiProvider";
import { TaskCard, useTaskActions } from "./tasks";
import { addDays, sortTasks } from "@/lib/format";
import type { Task, TaskStatus } from "@/lib/types";

/** The five board columns, same as the Tasks page. To do = Backlog + Active. */
export const BOARD_COLS: {
  k: string;
  label: string;
  drop: TaskStatus;
  test: (t: Task) => boolean;
  head: string;
  border: string;
  bg: string;
  pill: string;
  hint: string;
}[] = [
  {
    k: "todo",
    label: "To do",
    drop: "Active",
    test: (t) => t.status === "Backlog" || t.status === "Active",
    head: "text-slate-700",
    border: "border-slate-300",
    bg: "bg-[#f4f2f8]",
    pill: "bg-slate-200 text-slate-700",
    hint: "Backlog and not started",
  },
  {
    k: "prog",
    label: "In Progress",
    drop: "In Progress",
    test: (t) => t.status === "In Progress",
    head: "text-violet-700",
    border: "border-violet-300",
    bg: "bg-[#f3eefd]",
    pill: "bg-violet-100 text-violet-700",
    hint: "Being worked on",
  },
  {
    k: "review",
    label: "In Review",
    drop: "In Review",
    test: (t) => t.status === "In Review",
    head: "text-pink-700",
    border: "border-pink-300",
    bg: "bg-[#fcedf5]",
    pill: "bg-pink-100 text-pink-700",
    hint: "Waiting to be checked",
  },
  {
    k: "hold",
    label: "On Hold",
    drop: "On Hold",
    test: (t) => t.status === "On Hold",
    head: "text-amber-700",
    border: "border-amber-300",
    bg: "bg-[#fff6e3]",
    pill: "bg-amber-100 text-amber-800",
    hint: "Stuck: shows what it waits on",
  },
  {
    k: "done",
    label: "Complete",
    drop: "Complete",
    test: (t) => t.status === "Complete",
    head: "text-green-700",
    border: "border-green-300",
    bg: "bg-[#ebf9f0]",
    pill: "bg-green-100 text-green-700",
    hint: "",
  },
];

const doneOn = (t: Task) => (t.completedAt || t.dueDate || "").slice(0, 10);

/** Kanban board: drag a card to change its status (read only in the intern portal). */
export function TaskBoard({
  tasks,
  preset = {},
}: {
  tasks: Task[];
  /** Filled in on tasks made with "+ Add task". */
  preset?: Partial<Task>;
}) {
  const ro = useRo();
  const { db, openTask, setStatus, markDone } = useTaskActions();
  const { toast } = useUi();
  const [over, setOver] = useState<string | null>(null);
  const [allDone, setAllDone] = useState(false);
  const weekAgo = addDays(-7);
  const drop = async (st: TaskStatus, id: string) => {
    setOver(null);
    if (ro.on) return;
    const t = db.tasks.find((x) => x.id === id);
    if (t && t.status !== st && !(st === "Active" && t.status === "Backlog")) {
      if (st === "Complete") return markDone(t);
      await setStatus(t, st);
      toast(`Moved to ${st === "Active" ? "To do" : st}`);
    }
  };
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="grid min-w-[1100px] grid-cols-5 items-stretch gap-3">
        {BOARD_COLS.map((c) => {
          const all = tasks.filter(c.test);
          let items =
            c.k === "done"
              ? all
                  .filter((t) => allDone || doneOn(t) >= weekAgo)
                  .sort((a, b) =>
                    (b.completedAt || "").localeCompare(a.completedAt || ""),
                  )
              : [...all].sort(sortTasks);
          const hidden = c.k === "done" ? all.length - items.length : 0;
          const cap = c.k === "done" && !allDone && items.length > 6;
          if (cap) items = items.slice(0, 6);
          return (
            <section
              key={c.k}
              aria-label={c.label}
              onDragOver={(e) => {
                if (ro.on) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== c.k) setOver(c.k);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                  setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(c.drop, e.dataTransfer.getData("text/plain"));
              }}
              className={`flex min-h-[420px] flex-col rounded-2xl border-[1.5px] p-3 transition ${c.border} ${c.bg} ${over === c.k ? "ring-2 ring-pink-400" : ""}`}
            >
              <header
                className={`mb-2.5 flex items-center gap-2 border-b-2 px-1 pb-2 ${c.border}`}
              >
                <h3 className={`flex-1 text-sm font-bold ${c.head}`}>
                  {c.label}
                </h3>
                <span
                  className={`rounded-full px-2 text-xs font-bold tabular-nums ${c.pill}`}
                >
                  {all.length}
                </span>
              </header>
              <p className="-mt-1 mb-2 px-1 text-[11px] text-slate-500">
                {c.k === "done"
                  ? allDone
                    ? "All completed tasks"
                    : "Last 7 days"
                  : c.hint}
              </p>
              <div className="flex flex-1 flex-col gap-2.5">
                {items.length ? (
                  items.map((t) => <TaskCard key={t.id} task={t} />)
                ) : (
                  <p className="rounded-xl border border-dashed border-[#ddd5e6] px-3 py-6 text-center text-xs text-slate-400">
                    {ro.on ? "Nothing here" : "Drop tasks here"}
                  </p>
                )}
              </div>
              {c.k === "done" && (hidden > 0 || cap || allDone) && (
                <button
                  type="button"
                  onClick={() => setAllDone((v) => !v)}
                  className="mt-2 min-h-[36px] rounded-lg text-xs font-semibold text-green-700 hover:bg-green-100/60"
                >
                  {allDone
                    ? "Show last 7 days only"
                    : `Show all completed (${all.length})`}
                </button>
              )}
              {c.k !== "done" && !ro.on && (
                <button
                  type="button"
                  onClick={() =>
                    openTask(undefined, { ...preset, status: c.drop })
                  }
                  className="mt-2.5 min-h-[40px] rounded-xl border-[1.5px] border-dashed border-[#d9d1e3] text-[13px] font-medium text-slate-500 hover:border-pink-300 hover:text-pink-700"
                >
                  + Add task
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import {
  DateRangeButton,
  NO_RANGE,
  presetRange,
  rangeLabel,
  type DateRange,
} from "@/components/daterange";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { useExtensionReview } from "@/components/extension";
import { TaskCard, TaskRow, useTaskActions } from "@/components/tasks";
import { Card, Empty } from "@/components/ui";
import { addDays, overdue, shortName, sortTasks, today } from "@/lib/format";
import type { Task, TaskEnv, TaskStatus } from "@/lib/types";

const byDone = (a: Task, b: Task) =>
  (b.completedAt || "").localeCompare(a.completedAt || "");
const sel =
  "min-h-[42px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-[13px]";
const Svg = ({
  d,
  className = "h-5 w-5",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`flex-none ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

/** The five lean columns. To do = Backlog + Active. */
type ColKey = "todo" | "prog" | "review" | "hold" | "done";
const COLS: {
  k: ColKey;
  label: string;
  drop: TaskStatus;
  test: (t: Task) => boolean;
  head: string;
  border: string;
  bg: string;
  pill: string;
  d: string;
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
    d: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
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
    d: "M13 2 4 14h7l-1 8 9-12h-7z",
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
    d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    hint: "Waiting for you to check",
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
    d: "M9 5v14M15 5v14",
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
    d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
    hint: "",
  },
];

export default function TasksPage() {
  const { db } = useData();
  const { openTask, setStatus, markDone } = useTaskActions();
  const { toast } = useUi();
  const [view, setView] = useState<"board" | "list">("board");
  const [owner, setOwner] = useState<"all" | "mine" | "interns">("all");
  const [intern, setIntern] = useState("");
  const [proj, setProj] = useState("");
  const [prio, setPrio] = useState("");
  const [q, setQ] = useState("");
  const [range, setRange] = useState<DateRange>(NO_RANGE);
  const [focus, setFocus] = useState<"" | ColKey | "late">("");
  const [allDone, setAllDone] = useState(false);
  const [envF, setEnvF] = useState<"" | TaskEnv | "unset">("");
  const [over, setOver] = useState<string | null>(null);
  const review = useExtensionReview();
  const [extOpened, setExtOpened] = useState(false);
  // /tasks?ext=<task id> (from Home → Need Attention) opens that request
  useEffect(() => {
    if (extOpened || !db.tasks.length) return;
    const id = new URLSearchParams(window.location.search).get("ext");
    const tk = id ? db.tasks.find((x) => x.id === id) : undefined;
    if (!tk) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setExtOpened(true);
    review(tk);
  }, [db.tasks, extOpened, review]);

  useEffect(() => {
    try {
      const v = localStorage.getItem("mylifesrh-taskview");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v === "list" || v === "board") setView(v);
    } catch {}
  }, []);
  const switchView = (v: "board" | "list") => {
    setView(v);
    try {
      localStorage.setItem("mylifesrh-taskview", v);
    } catch {}
  };

  const nameOf = (id: string | null) => {
    const i = id ? db.interns.find((x) => x.id === id) : undefined;
    return i ? shortName(i) : "";
  };
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = (t: Task) =>
    [
      t.title,
      t.notes,
      nameOf(t.internId),
      db.projects.find((p) => p.id === t.projectId)?.name,
      ...(t.checklist ?? []).map((c) => c.t),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  const doneOn = (t: Task) => (t.completedAt || "").slice(0, 10);
  const inRange = (d: string | null | undefined) =>
    !!d && d >= range.from && d <= range.to;

  // owner, intern, project, priority, search: these apply everywhere
  const base = db.tasks.filter(
    (t) =>
      (owner === "all" || (owner === "mine" ? !t.internId : !!t.internId)) &&
      (!intern || t.internId === intern) &&
      (!proj || t.projectId === proj) &&
      (!prio || t.priority === prio) &&
      (!words.length || words.every((w) => text(t).includes(w))),
  );
  // the date range: Due date filters every column; Completed only the Complete column
  const dated = (t: Task) =>
    !range.preset
      ? true
      : range.field === "due"
        ? inRange(t.dueDate)
        : t.status !== "Complete" || inRange(doneOn(t));
  const scope = base.filter(dated);
  // Complete column with no range: the last 7 days, so it stays short
  const weekAgo = addDays(-6);
  const doneCol = (t: Task) =>
    range.preset ? true : allDone || doneOn(t) >= weekAgo;

  // KPI numbers
  const open = scope.filter((t) => t.status !== "Complete");
  const n = (k: ColKey) =>
    scope.filter(COLS.find((c) => c.k === k)!.test).length;
  const late = open.filter(overdue);
  const lateWho = [...new Set(late.map((t) => nameOf(t.internId) || "You"))];
  const backlogN = scope.filter((t) => t.status === "Backlog").length;
  const byInterns = scope.filter(
    (t) => t.status === "In Progress" && t.internId,
  ).length;
  const waiting = scope.filter(
    (t) => t.status === "On Hold" && t.waitingOn,
  ).length;
  const kpis: [ColKey | "late", string, number, string, string, string][] = [
    [
      "todo",
      "To do",
      n("todo"),
      `${backlogN} backlog · ${n("todo") - backlogN} ready`,
      COLS[0].d,
      "bg-slate-100 text-slate-700",
    ],
    [
      "prog",
      "In progress",
      n("prog"),
      `${byInterns} by interns`,
      COLS[1].d,
      "bg-violet-100 text-violet-700",
    ],
    [
      "review",
      "To review",
      n("review"),
      "Waiting for you",
      COLS[2].d,
      "bg-pink-100 text-pink-700",
    ],
    [
      "hold",
      "On hold",
      n("hold"),
      waiting ? `${waiting} waiting on a task` : "Stuck for now",
      COLS[3].d,
      "bg-amber-100 text-amber-700",
    ],
    [
      "late",
      "Overdue",
      late.length,
      late.length
        ? lateWho.slice(0, 2).join(", ") + (lateWho.length > 2 ? "…" : "")
        : "All on time",
      "M12 3 2 21h20zM12 10v4M12 17h.01",
      "bg-rose-100 text-rose-700",
    ],
  ];
  // Completed in range (this week when no range is picked)
  const [rf, rt] = range.preset ? [range.from, range.to] : presetRange("week");
  const doneIn = base.filter(
    (t) => t.status === "Complete" && doneOn(t) >= rf && doneOn(t) <= rt,
  ).length;
  const dueIn = base.filter(
    (t) =>
      t.status !== "Complete" &&
      !!t.dueDate &&
      t.dueDate >= rf &&
      t.dueDate <= rt,
  ).length;
  const donePct =
    doneIn + dueIn ? Math.round((doneIn / (doneIn + dueIn)) * 100) : 0;

  const drop = async (st: TaskStatus, id: string) => {
    setOver(null);
    const t = db.tasks.find((x) => x.id === id);
    if (t && t.status !== st && !(st === "Active" && t.status === "Backlog")) {
      if (st === "Complete") return markDone(t);
      await setStatus(t, st);
      toast(`Moved to ${st === "Active" ? "To do" : st}`);
    }
  };
  const filtering = !!(
    q.trim() ||
    prio ||
    proj ||
    intern ||
    owner !== "all" ||
    range.preset
  );
  const clear = () => {
    setQ("");
    setPrio("");
    setProj("");
    setIntern("");
    setOwner("all");
    setRange(NO_RANGE);
    setFocus("");
  };
  const listItems = scope.filter((t) =>
    focus === "late"
      ? overdue(t)
      : focus
        ? COLS.find((c) => c.k === focus)!.test(t)
        : true,
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            Tasks<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Manage, track and complete your work across projects.
          </p>
        </div>
        <div
          role="group"
          aria-label="View"
          className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
        >
          {(
            [
              ["board", "Board"],
              ["list", "List"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={view === k}
              onClick={() => switchView(k)}
              className={`min-h-[40px] rounded-[9px] px-4 text-sm font-medium ${view === k ? "bg-[#1e1b3a] text-white" : "text-[#1e1b3a] hover:bg-slate-50"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openTask(undefined, { projectId: proj || null })}
          className="min-h-[44px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-pink-700"
        >
          + New task
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.4fr)]">
        {kpis.map(([k, l, num, sub, d, cls]) => (
          <button
            key={k}
            type="button"
            aria-pressed={focus === k}
            onClick={() => setFocus(focus === k ? "" : k)}
            className={`flex items-center gap-3 rounded-2xl border bg-white p-3.5 text-left transition ${focus === k ? "border-transparent ring-2 ring-pink-500" : "border-[#efe9f3] hover:shadow-sm"}`}
          >
            <span
              className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${cls}`}
            >
              <Svg d={d} />
            </span>
            <span className="min-w-0">
              <b className="block text-2xl leading-none">{num}</b>
              <span className="block text-[13px] font-semibold">{l}</span>
              <span className="block truncate text-[11px] text-slate-500">
                {sub}
              </span>
            </span>
          </button>
        ))}
        <div className="rounded-2xl border border-[#efe9f3] bg-white p-3.5 sm:col-span-2 lg:col-span-1">
          <span className="text-[13px] font-semibold">
            Completed {range.preset ? "in range" : "this week"}
          </span>
          <div className="mt-1 flex items-end gap-2">
            <b className="text-2xl leading-none text-green-700">{doneIn}</b>
            <span className="text-xs text-slate-500">
              {range.preset ? rangeLabel(range) : "Mon – Sun"}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="h-2 flex-1 rounded-full bg-slate-100">
              <span
                className="block h-2 rounded-full bg-green-500"
                style={{ width: `${donePct}%` }}
              />
            </span>
            <b className="text-xs">{donePct}%</b>
          </div>
          <span className="text-[11px] text-slate-500">
            {doneIn} of {doneIn + dueIn} tasks in range are done
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Whose tasks"
          className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
        >
          {(
            [
              ["all", "All tasks"],
              ["mine", "My tasks"],
              ["interns", "Assigned to intern"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={owner === k}
              onClick={() => setOwner(k)}
              className={`min-h-[36px] whitespace-nowrap rounded-[9px] px-3 text-[13px] font-medium ${owner === k ? "bg-[#1e1b3a] text-white" : "text-[#1e1b3a] hover:bg-slate-50"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <select
          aria-label="Intern"
          value={intern}
          onChange={(e) => setIntern(e.target.value)}
          className={sel}
        >
          <option value="">All interns</option>
          {db.interns
            .filter((i) => i.status !== "Completed")
            .map((i) => (
              <option key={i.id} value={i.id}>
                {shortName(i)}
              </option>
            ))}
        </select>
        <select
          aria-label="Project"
          value={proj}
          onChange={(e) => setProj(e.target.value)}
          className={sel}
        >
          <option value="">All projects</option>
          {db.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Priority"
          value={prio}
          onChange={(e) => setPrio(e.target.value)}
          className={sel}
        >
          <option value="">All priorities</option>
          <option>High</option>
          <option>Medium</option>
          <option>Low</option>
        </select>
        <DateRangeButton value={range} onChange={setRange} />
        <label className="flex min-h-[42px] min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[#e7e1ee] bg-white px-3">
          <Svg
            d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5"
            className="h-4 w-4 text-slate-400"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, notes, intern, project…"
            aria-label="Search tasks"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
          />
        </label>
        {filtering && (
          <button
            type="button"
            onClick={clear}
            className="min-h-[42px] rounded-xl px-3 text-[13px] font-medium text-pink-700 hover:bg-pink-50"
          >
            Clear filters
          </button>
        )}
      </div>
      {focus && (
        <p className="-mt-1 text-sm text-slate-600">
          Showing <b>{kpis.find((x) => x[0] === focus)?.[1]}</b>.{" "}
          <button
            type="button"
            onClick={() => setFocus("")}
            className="font-semibold text-pink-700 underline"
          >
            Show all
          </button>
        </p>
      )}

      {view === "board" ? (
        <>
          <div className="-mx-4 overflow-x-auto px-4 pb-2 lg:-mx-8 lg:px-8">
            <div className="grid min-w-[1100px] grid-cols-5 items-stretch gap-3">
              {COLS.map((c) => {
                let items = scope
                  .filter(
                    (t) =>
                      c.test(t) &&
                      (c.k !== "done" || doneCol(t)) &&
                      (c.k !== "done" ||
                        !envF ||
                        (envF === "unset" ? !t.env : t.env === envF)) &&
                      (focus !== "late" || overdue(t)),
                  )
                  .sort(c.k === "done" ? byDone : sortTasks);
                const total = items.length;
                const hiddenDone =
                  c.k === "done" && !range.preset && !allDone
                    ? scope.filter((t) => c.test(t)).length - total
                    : 0;
                const cap =
                  c.k === "done" && !allDone && total > 6 ? total - 6 : 0;
                if (cap) items = items.slice(0, 6);
                const dim = focus && focus !== "late" && focus !== c.k;
                return (
                  <section
                    key={c.k}
                    aria-label={c.label}
                    onDragOver={(e) => {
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
                    className={`flex min-h-[460px] flex-col rounded-2xl border-[1.5px] p-3 transition ${c.border} ${c.bg} ${over === c.k ? "ring-2 ring-pink-400" : ""} ${dim ? "opacity-40" : ""}`}
                  >
                    <header
                      className={`mb-2.5 flex items-center gap-2 border-b-2 px-1 pb-2 ${c.border}`}
                    >
                      <span className={c.head}>
                        <Svg d={c.d} className="h-[18px] w-[18px]" />
                      </span>
                      <h2 className={`flex-1 text-sm font-bold ${c.head}`}>
                        {c.label}
                      </h2>
                      <span
                        className={`rounded-full px-2 text-xs font-bold tabular-nums ${c.pill}`}
                      >
                        {c.k === "done" && !range.preset && !allDone
                          ? total
                          : scope.filter(c.test).length}
                      </span>
                    </header>
                    {c.k === "done" ? (
                      <>
                        <p className="-mt-1 mb-2 px-1 text-[11px] text-slate-500">
                          {range.preset
                            ? `Completed · ${rangeLabel(range)}`
                            : allDone
                              ? "All completed tasks"
                              : "Last 7 days"}
                        </p>
                        <div
                          className="mb-2 flex flex-wrap gap-1 px-0.5"
                          role="group"
                          aria-label="Show completed by where it is"
                        >
                          {(
                            [
                              ["", "All"],
                              ["Staging", "🧪 Staging"],
                              ["Live", "🚀 Live"],
                              ["None", "📄"],
                            ] as const
                          ).map(([k, l]) => {
                            const n = scope.filter(
                              (t) =>
                                c.test(t) && doneCol(t) && (!k || t.env === k),
                            ).length;
                            if (k && !n) return null;
                            return (
                              <button
                                key={k || "all"}
                                type="button"
                                aria-pressed={envF === k}
                                onClick={() => setEnvF(k)}
                                title={k === "None" ? "No deploy" : undefined}
                                className={`min-h-[26px] rounded-full px-2 text-[11px] font-bold ${envF === k ? "bg-green-700 text-white" : k === "Staging" ? "bg-amber-50 text-amber-800 ring-1 ring-amber-300" : k === "Live" ? "bg-green-50 text-green-700 ring-1 ring-green-300" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
                              >
                                {l} {n}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="-mt-1 mb-2 px-1 text-[11px] text-slate-500">
                        {c.hint}
                      </p>
                    )}
                    <div className="flex flex-1 flex-col gap-2.5">
                      {items.length ? (
                        items.map((t) => <TaskCard key={t.id} task={t} />)
                      ) : (
                        <p className="rounded-xl border border-dashed border-[#ddd5e6] px-3 py-6 text-center text-xs text-slate-400">
                          Drop tasks here
                        </p>
                      )}
                    </div>
                    {c.k === "done" &&
                      (cap > 0 || hiddenDone > 0 || allDone) && (
                        <button
                          type="button"
                          onClick={() => setAllDone((v) => !v)}
                          className="mt-2 min-h-[36px] rounded-lg text-xs font-semibold text-green-700 hover:bg-green-100/60"
                        >
                          {allDone
                            ? "Show last 7 days only"
                            : `Show all completed (${scope.filter(c.test).length})`}
                        </button>
                      )}
                    {c.k !== "done" && (
                      <button
                        type="button"
                        onClick={() =>
                          openTask(undefined, {
                            status: c.drop,
                            projectId: proj || null,
                          })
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
          <p className="text-xs text-slate-400">
            Drag a card to another column to change its status. The coloured
            edge shows priority (red High, amber Medium, grey Low).
          </p>
        </>
      ) : (
        <GroupedList list={listItems} />
      )}
    </div>
  );
}
function GroupedList({ list }: { list: Task[] }) {
  const t0 = today(),
    wk = addDays(7);
  const groups: [string, (x: Task) => boolean, string][] = [
    ["Overdue", (x) => overdue(x), "text-red-600"],
    [
      "Today",
      (x) => x.status !== "Complete" && x.dueDate === t0,
      "text-pink-700",
    ],
    [
      "This week",
      (x) =>
        x.status !== "Complete" &&
        !!x.dueDate &&
        x.dueDate > t0 &&
        x.dueDate <= wk,
      "text-slate-800",
    ],
    [
      "Later",
      (x) => x.status !== "Complete" && !!x.dueDate && x.dueDate > wk,
      "text-slate-800",
    ],
    [
      "No due date",
      (x) => x.status !== "Complete" && !x.dueDate,
      "text-slate-500",
    ],
    ["Completed", (x) => x.status === "Complete", "text-green-700"],
  ];
  const used = new Set<string>();
  const out = groups
    .map(([label, fn, cls]) => {
      const items = list.filter((x) => !used.has(x.id) && fn(x));
      items.forEach((x) => used.add(x.id));
      return {
        label,
        cls,
        items: items.sort(label === "Completed" ? byDone : sortTasks),
      };
    })
    .filter((g) => g.items.length);
  if (!out.length)
    return (
      <Card>
        <Empty>No tasks in this view.</Empty>
      </Card>
    );
  return (
    <div className="space-y-5">
      {out.map((g) => (
        <section key={g.label}>
          <h2
            className={`mb-2 flex items-center gap-2 text-sm font-semibold ${g.cls}`}
          >
            {g.label}
            <span className="rounded-full bg-[#f4f2f8] px-2 text-xs font-medium tabular-nums text-[#4b4769]">
              {g.items.length}
            </span>
          </h2>
          <Card className="py-1">
            <ul className="divide-y divide-slate-100">
              {g.items.map((x) => (
                <TaskRow key={x.id} task={x} />
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  );
}

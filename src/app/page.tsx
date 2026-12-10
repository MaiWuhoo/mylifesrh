"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarBoard } from "@/components/calendar";
import { onbProgress, periodInfo } from "@/components/interns";
import { sortProjects } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { useTaskActions } from "@/components/tasks";
import {
  isActive,
  overdue,
  shortName,
  today,
  projectIdsOf,
} from "@/lib/format";
import type { Task } from "@/lib/types";

const card = "rounded-2xl border border-[#f1e4ef] bg-white";

/** Small stroke icons used only on Home. */
const I = {
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
  play: "M7 4v16l13-8z",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  pause: "M8 5v14M16 5v14",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  target:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  chart: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  db: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
};
function Svg({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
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
}
function Head({
  icon,
  title,
  right,
}: {
  icon: string;
  title: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="text-pink-500">
        <Svg d={icon} className="h-[22px] w-[22px]" />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      {right && <div className="ml-auto">{right}</div>}
    </div>
  );
}

// project accent colours, picked by position
const PALETTE = [
  {
    bar: "bg-pink-500",
    edge: "border-l-pink-500",
    bg: "bg-pink-50",
    fg: "text-pink-600",
    icon: I.code,
  },
  {
    bar: "bg-purple-500",
    edge: "border-l-purple-500",
    bg: "bg-purple-50",
    fg: "text-purple-600",
    icon: I.db,
  },
  {
    bar: "bg-sky-400",
    edge: "border-l-sky-400",
    bg: "bg-sky-50",
    fg: "text-indigo-600",
    icon: I.layers,
  },
  {
    bar: "bg-emerald-500",
    edge: "border-l-emerald-500",
    bg: "bg-emerald-50",
    fg: "text-emerald-600",
    icon: I.chart,
  },
];

const STATUS_COLORS: [string, string][] = [
  ["Backlog", "#a5a0c8"],
  ["Active", "#3b82f6"],
  ["In Progress", "#7c3aed"],
  ["In Review", "#ec4899"],
  ["On Hold", "#f59e0b"],
  ["Complete", "#16a34a"],
];

/** Monday of the week that `d` (YYYY-MM-DD) falls in. */
function monday(d: string) {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const ymd = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;

function WeeklyChart({ tasks }: { tasks: Task[] }) {
  const start = monday(today());
  const weeks = Array.from({ length: 8 }, (_, k) => {
    const from = new Date(start);
    from.setDate(from.getDate() - (7 - k) * 7);
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    const a = ymd(from),
      b = ymd(to);
    const inWeek = (d?: string | null) =>
      !!d && d.slice(0, 10) >= a && d.slice(0, 10) < b;
    return {
      label: from.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      }),
      done: tasks.filter((t) => inWeek(t.completedAt)).length,
      added: tasks.filter((t) => inWeek(t.createdAt ?? t.startedAt)).length,
    };
  });
  const max = Math.max(4, ...weeks.map((w) => Math.max(w.done, w.added)));
  const total = weeks.reduce((n, w) => n + w.done, 0);
  const h = (v: number) => `${Math.max((v / max) * 100, v ? 4 : 1.5)}%`;
  return (
    <figure className={`${card} m-0 flex min-w-0 flex-col p-5`}>
      <Head
        icon={I.chart}
        title="Tasks completed"
        right={
          <span className="flex gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-violet-600" />
              Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-pink-300" />
              Added
            </span>
          </span>
        }
      />
      <div
        className="relative h-56"
        role="img"
        aria-label={`Tasks per week for the last 8 weeks: ${weeks.map((w) => `${w.label} ${w.done} completed, ${w.added} added`).join("; ")}`}
      >
        <div
          className="absolute inset-x-0 bottom-6 top-0 flex flex-col justify-between"
          aria-hidden="true"
        >
          {[max, Math.round(max / 2), 0].map((v) => (
            <div key={v} className="relative ml-6 h-px bg-[#f1edf5]">
              <span className="absolute -left-6 -top-2 w-4 text-right text-[11px] leading-4 text-slate-400">
                {v}
              </span>
            </div>
          ))}
        </div>
        <div className="relative ml-6 grid h-full grid-cols-8 gap-2 pb-6 sm:gap-4">
          {weeks.map((w, i) => (
            <div
              key={i}
              className="relative flex h-full flex-col justify-end"
              title={`${w.label}: ${w.done} completed, ${w.added} added`}
            >
              <div className="flex h-full items-end justify-center gap-1">
                <span
                  className={`w-1/2 max-w-[22px] rounded-t-md ${w.done ? (i === 7 ? "bg-violet-400" : "bg-violet-600") : "bg-[#e5e1ef]"}`}
                  style={{ height: h(w.done) }}
                />
                <span
                  className={`w-1/2 max-w-[22px] rounded-t-md ${w.added ? "bg-pink-300" : "bg-[#f3eef3]"}`}
                  style={{ height: h(w.added) }}
                />
              </div>
              <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-500">
                {i === 7 ? "This wk" : w.label}
              </span>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-auto pt-4 text-sm text-slate-600">
        <b className="text-slate-900">{total} done</b> in the last 8 weeks
      </figcaption>
    </figure>
  );
}

function StatusDonut({ tasks }: { tasks: Task[] }) {
  const parts = STATUS_COLORS.map(([s, c]) => ({
    s,
    c,
    n: tasks.filter((t) => t.status === s).length,
  }));
  const total = parts.reduce((a, p) => a + p.n, 0);
  const C = 2 * Math.PI * 52;
  const arcs = parts.map((p, i) => {
    const before = parts.slice(0, i).reduce((n, q) => n + q.n, 0);
    return {
      ...p,
      len: total ? (p.n / total) * C : 0,
      off: total ? -(before / total) * C : 0,
    };
  });
  const done = parts[4].n;
  return (
    <figure className={`${card} m-0 flex min-w-0 flex-col p-5`}>
      <Head
        icon={I.target}
        title="Task status"
        right={<span className="text-sm text-slate-500">{total} tasks</span>}
      />
      <div className="flex flex-1 flex-wrap items-center justify-center gap-6">
        <svg
          viewBox="0 0 140 140"
          className="h-36 w-36"
          role="img"
          aria-label={parts.map((p) => `${p.s} ${p.n}`).join(", ")}
        >
          <circle
            cx="70"
            cy="70"
            r="52"
            fill="none"
            stroke="#f1eef6"
            strokeWidth="18"
          />
          <g transform="rotate(-90 70 70)" fill="none" strokeWidth="18">
            {arcs
              .filter((p) => p.n)
              .map((p) => (
                <circle
                  key={p.s}
                  cx="70"
                  cy="70"
                  r="52"
                  stroke={p.c}
                  strokeDasharray={`${Math.max(p.len - 2, 0.1)} ${C}`}
                  strokeDashoffset={p.off}
                />
              ))}
          </g>
          <text
            x="70"
            y="70"
            textAnchor="middle"
            fontSize="26"
            fontWeight="700"
            fill="#1e1b3a"
          >
            {total ? Math.round((done / total) * 100) : 0}%
          </text>
          <text x="70" y="88" textAnchor="middle" fontSize="11" fill="#6b6889">
            complete
          </text>
        </svg>
        <ul className="min-w-[140px] space-y-2 text-sm">
          {parts.map((p) => (
            <li key={p.s} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ background: p.c }}
              />
              {p.s}
              <b className="ml-auto pl-4 font-semibold">{p.n}</b>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

export default function HomePage() {
  const { db } = useData();
  const { setStatus, openTask } = useTaskActions();
  const t = db.tasks;
  const cnt = (s: string) => t.filter((x) => x.status === s).length;
  const tiles: [string, number, string, string, string][] = [
    [
      "Backlog",
      cnt("Backlog"),
      I.layers,
      "bg-[#f7f4fb] border-[#ece6f5]",
      "text-violet-600",
    ],
    [
      "Active",
      cnt("Active"),
      I.play,
      "bg-[#f0f6ff] border-[#dbe8fd]",
      "text-blue-600",
    ],
    [
      "In Progress",
      cnt("In Progress"),
      I.code,
      "bg-[#f5f3ff] border-[#e7e1fb]",
      "text-violet-700",
    ],
    [
      "In Review",
      cnt("In Review"),
      I.eye,
      "bg-[#fdf2f8] border-[#fbcfe8]",
      "text-pink-600",
    ],
    [
      "On Hold",
      cnt("On Hold"),
      I.pause,
      "bg-[#fff8ec] border-[#fdebc8]",
      "text-amber-600",
    ],
    [
      "Overdue",
      t.filter(overdue).length,
      I.alert,
      "bg-[#fff1f4] border-[#fbd9e1]",
      "text-rose-600",
    ],
    [
      "Complete",
      cnt("Complete"),
      I.check,
      "bg-[#effcf3] border-[#d3f3de]",
      "text-green-600",
    ],
  ];

  // Today's focus: overdue first, then due today, then high-priority work that's moving
  const now = today();
  const rank = (x: Task) =>
    overdue(x)
      ? 0
      : x.dueDate === now
        ? 1
        : x.priority === "High"
          ? 2
          : x.status === "In Progress"
            ? 3
            : 4;
  const focus = t
    .filter((x) => isActive(x) && rank(x) < 4)
    .sort(
      (a, b) =>
        rank(a) - rank(b) || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"),
    )
    .slice(0, 5);

  const projects = sortProjects(db.projects);
  const progress = projects.map((p, i) => {
    const pt = t.filter((x) => x.projectId === p.id && x.status !== "Backlog");
    const done = pt.filter((x) => x.status === "Complete").length;
    return {
      p,
      pal: PALETTE[i % PALETTE.length],
      pct: pt.length ? Math.round((done / pt.length) * 100) : 0,
      open: pt.length - done,
    };
  });

  const interns = db.interns
    .filter((i) => i.status !== "Completed")
    .map((i) => ({
      i,
      per: periodInfo(i),
      onb: onbProgress(db, i),
      open: t.filter((x) => x.internId === i.id && x.status !== "Complete")
        .length,
      project:
        projectIdsOf(i)
          .map((pid) => db.projects.find((p) => p.id === pid)?.name)
          .filter(Boolean)
          .join(", ") || "—",
    }))
    .sort((a, b) => a.per.left - b.per.left);
  const endingSoon = interns.filter(
    (x) => x.per.left >= 0 && x.per.left <= 30,
  ).length;
  const dateLabel = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-5">
      {/* welcome banner */}
      <section className="relative overflow-hidden rounded-3xl bg-[#fdf0f7] px-6 py-6 sm:px-8">
        <svg
          viewBox="0 0 420 150"
          className="pointer-events-none absolute -right-4 bottom-0 hidden h-40 md:block"
          aria-hidden="true"
        >
          <path
            d="M0 150 C80 110 160 140 240 100 S380 70 420 40 V150 Z"
            fill="#fbcfe8"
            fillOpacity=".5"
          />
          <rect x="18" y="22" width="64" height="52" rx="10" fill="#3b3470" />
          <path
            d="M40 38l-9 10 9 10M60 38l9 10-9 10"
            stroke="#f9a8d4"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="130"
            y="14"
            width="190"
            height="112"
            rx="10"
            fill="#2b2650"
            stroke="#a5a0c8"
            strokeWidth="4"
          />
          <g strokeWidth="5" strokeLinecap="round">
            <line x1="150" y1="34" x2="200" y2="34" stroke="#60a5fa" />
            <line x1="150" y1="50" x2="230" y2="50" stroke="#f472b6" />
            <line x1="160" y1="66" x2="214" y2="66" stroke="#fbbf24" />
            <line x1="160" y1="82" x2="240" y2="82" stroke="#a78bfa" />
            <line x1="150" y1="98" x2="196" y2="98" stroke="#34d399" />
          </g>
          <path
            d="M262 60l-12 12 12 12M290 60l12 12-12 12"
            stroke="#f472b6"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M112 126h228l-12 12H124z" fill="#c9c4e4" />
          <rect x="352" y="84" width="46" height="46" rx="8" fill="#ec4899" />
        </svg>
        <div className="relative max-w-xl">
          <h1 className="text-3xl font-bold tracking-tight text-[#1e1b3a] sm:text-[34px]">
            Welcome to <span className="text-pink-500">OrvexaPath_</span>
          </h1>
          <p className="mt-1 text-[17px] text-[#4b4769]">
            Your development &amp; project workspace
          </p>
          <p className="mt-3 flex items-center gap-2 text-sm text-[#1e1b3a]">
            <Svg
              d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"
              className="h-[18px] w-[18px]"
            />
            {dateLabel}
          </p>
        </div>
      </section>

      {/* status tiles */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-7">
        {tiles.map(([label, value, icon, tone, fg]) => (
          <Link
            key={label}
            href={label === "In Review" ? "/interns" : "/tasks"}
            className={`flex items-center gap-3 rounded-2xl border px-4 py-4 transition hover:-translate-y-0.5 ${tone}`}
          >
            <span
              className={`flex h-12 w-12 flex-none items-center justify-center rounded-full bg-white ${fg}`}
            >
              <Svg d={icon} className="h-6 w-6" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm text-[#1e1b3a]">{label}</span>
              <span className={`text-3xl font-bold leading-tight ${fg}`}>
                {value}
              </span>
            </span>
          </Link>
        ))}
      </section>

      {/* charts */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <WeeklyChart tasks={t} />
        <StatusDonut tasks={t} />
      </div>

      {/* calendar, then focus + progress */}
      <section className="min-w-0">
        <CalendarBoard readOnly />
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={`${card} min-w-0 p-5`}>
          <Head
            icon={I.target}
            title="Today’s Focus"
            right={
              <span className="text-sm text-slate-500">
                {focus.length} items
              </span>
            }
          />
          {focus.length ? (
            <ul className="divide-y divide-[#f4eef3]">
              {focus.map((x) => (
                <li key={x.id} className="flex min-h-[46px] items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Mark ${x.title} complete`}
                    className="h-[18px] w-[18px] flex-none accent-pink-600"
                    onChange={() => setStatus(x, "Complete")}
                  />
                  <button
                    onClick={() => openTask(x)}
                    className="min-w-0 flex-1 truncate text-left text-sm hover:underline"
                  >
                    {x.title}
                  </button>
                  <span
                    className={`flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold ${overdue(x) ? "bg-red-100 text-red-700" : x.priority === "High" ? "bg-pink-100 text-pink-700" : x.priority === "Medium" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}
                  >
                    {overdue(x)
                      ? "Overdue"
                      : x.dueDate === now
                        ? "Today"
                        : x.priority}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-slate-400">
              Nothing urgent today.
            </p>
          )}
        </section>
        <section className={`${card} min-w-0 p-5`}>
          <Head
            icon={I.chart}
            title="Project Progress"
            right={
              <Link
                href="/projects"
                className="text-sm font-medium text-pink-600 hover:underline"
              >
                View all →
              </Link>
            }
          />
          {progress.map(({ p, pal, pct }) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="grid min-h-[50px] grid-cols-[36px_minmax(0,1fr)_42px] items-center gap-3 border-t border-[#f4eef3] first:border-t-0"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full ${pal.bg} ${pal.fg}`}
              >
                <Svg d={pal.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {p.name}
                </span>
                <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[#ede9f2]">
                  <span
                    className={`block h-full rounded-full ${pal.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </span>
              </span>
              <span className="text-right text-sm font-medium">{pct}%</span>
            </Link>
          ))}
          {!progress.length && (
            <p className="py-4 text-center text-sm text-slate-400">
              No projects yet.
            </p>
          )}
          <p className="mt-2 text-xs text-slate-400">
            Complete ÷ all tasks, not counting Backlog
          </p>
        </section>
      </div>

      {/* projects */}
      <section>
        <div className="mb-3 flex items-center gap-2.5">
          <span className="text-pink-500">
            <Svg d={I.layers} className="h-[22px] w-[22px]" />
          </span>
          <h2 className="text-lg font-semibold">My Projects</h2>
          <Link
            href="/projects"
            className="ml-auto text-sm text-slate-600 hover:text-slate-900"
          >
            All projects →
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {progress.map(({ p, pal, open }) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className={`flex min-w-0 items-center gap-4 rounded-2xl border border-[#ece6f0] border-l-[5px] ${pal.edge} bg-white px-5 py-4 transition hover:-translate-y-0.5`}
            >
              <span
                className={`flex h-14 w-14 flex-none items-center justify-center rounded-full ${pal.bg} ${pal.fg}`}
              >
                <Svg d={pal.icon} className="h-7 w-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <b className="truncate text-[17px] font-semibold">{p.name}</b>
                  <span className="flex flex-none items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-600" />
                    {p.phase}
                  </span>
                </span>
                <span className="text-sm text-slate-500">
                  {open} open task{open === 1 ? "" : "s"}
                  {p.versionLive ? ` · Live ${p.versionLive}` : ""}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* interns */}
      {interns.length > 0 && (
        <section className={`${card} pt-5`}>
          <div className="px-5">
            <Head
              icon={I.users}
              title="Interns"
              right={
                <span className="flex items-center gap-3">
                  {endingSoon > 0 && (
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800">
                      {endingSoon} ending within 30 days
                    </span>
                  )}
                  <Link
                    href="/interns"
                    className="text-sm text-slate-600 hover:text-slate-900"
                  >
                    All interns →
                  </Link>
                </span>
              }
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-5 py-2 font-normal">Name</th>
                  <th className="px-2 py-2 font-normal">Project</th>
                  <th className="px-2 py-2 text-center font-normal">
                    Open tasks
                  </th>
                  <th className="px-2 py-2 text-center font-normal">
                    Onboarding
                  </th>
                  <th className="px-2 py-2 font-normal">Internship</th>
                  <th className="px-5 py-2 text-right font-normal">Ends</th>
                </tr>
              </thead>
              <tbody>
                {interns.map(({ i, per, onb, open, project }) => {
                  const soon = per.left <= 30;
                  const mid = per.left <= 60;
                  return (
                    <tr key={i.id} className="border-t border-[#f4eef3]">
                      <td className="px-5 py-3">
                        <Link
                          href={`/interns/${i.id}`}
                          className="flex items-center gap-3 hover:underline"
                        >
                          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-800">
                            {shortName(i).slice(0, 1)}
                          </span>
                          <span className="flex flex-col">
                            <b className="font-medium">{shortName(i)}</b>
                            <span className="text-xs text-slate-500">
                              {[i.university, i.course]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-2 py-3 text-[13px]">{project}</td>
                      <td className="px-2 py-3 text-center font-medium">
                        {open}
                      </td>
                      <td className="px-2 py-3 text-center">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${onb.pct === 100 ? "bg-green-100 text-green-800" : "bg-pink-100 text-pink-800"}`}
                        >
                          {onb.pct}%
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <span className="block h-1.5 w-36 overflow-hidden rounded-full bg-[#ede9f2]">
                          <span
                            className={`block h-full rounded-full ${soon ? "bg-red-500" : "bg-pink-500"}`}
                            style={{ width: `${per.pct}%` }}
                          />
                        </span>
                        <span className="mt-1 block text-[11px] text-slate-500">
                          Week {per.week}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <span className="block font-medium">
                          {new Date(i.endDate).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${per.left < 0 ? "bg-slate-100 text-slate-600" : soon ? "bg-red-100 text-red-800" : mid ? "bg-amber-100 text-amber-800" : "bg-[#f1eef6] text-[#4b4769]"}`}
                        >
                          {per.left < 0
                            ? "Ended"
                            : per.left <= 30
                              ? `${per.left} days left`
                              : `in ${Math.round(per.left / 7)} weeks`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

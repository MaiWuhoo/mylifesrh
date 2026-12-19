"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { periodInfo } from "@/components/interns";
import { sortProjects } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import {
  deliveredOn,
  fmt,
  overdue,
  projectIdsOf,
  roleOn,
  shortName,
  today,
} from "@/lib/format";
import {
  currentVersion,
  projectMilestones,
  versionGroups,
} from "@/lib/milestones";
import { QUALITIES, type Task } from "@/lib/types";

/* ------------------------------ periods ------------------------------ */
const PERIODS = [
  ["4W", "Last 4 weeks"],
  ["12W", "Last 12 weeks"],
  ["6M", "Last 6 months"],
  ["Y", "Last 12 months"],
] as const;
type Period = (typeof PERIODS)[number][0];
const ymd = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
const day = (d?: string | null) => (d ? d.slice(0, 10) : "");
const between = (d: string, a: string, b: string) => !!d && d >= a && d < b;
function buckets(period: Period) {
  const out: { label: string; from: string; to: string }[] = [];
  const now = new Date(today() + "T00:00:00");
  if (period === "4W" || period === "12W") {
    const n = period === "4W" ? 4 : 12;
    const mon = new Date(now);
    mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
    for (let k = n - 1; k >= 0; k--) {
      const f = new Date(mon);
      f.setDate(f.getDate() - k * 7);
      const t = new Date(f);
      t.setDate(t.getDate() + 7);
      out.push({
        label:
          k === 0
            ? "This wk"
            : f.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        from: ymd(f),
        to: ymd(t),
      });
    }
  } else {
    const n = period === "6M" ? 6 : 12;
    for (let k = n - 1; k >= 0; k--) {
      const f = new Date(now.getFullYear(), now.getMonth() - k, 1);
      const t = new Date(now.getFullYear(), now.getMonth() - k + 1, 1);
      out.push({
        label:
          k === 0
            ? "This mo"
            : f.toLocaleDateString("en-GB", { month: "short" }),
        from: ymd(f),
        to: ymd(t),
      });
    }
  }
  return out;
}
/** Numbers for some tasks inside a period. */
function stats(ts: Task[], from: string, to: string) {
  const done = ts.filter(
    (t) => t.status === "Complete" && between(day(t.completedAt), from, to),
  );
  const withDue = done.filter((t) => t.dueDate);
  const onTime = withDue.filter((t) => deliveredOn(t) <= t.dueDate!).length;
  const durs = done
    .filter((t) => t.startedAt)
    .map((t) =>
      Math.max(
        0,
        Math.round(
          (+new Date(deliveredOn(t)) - +new Date(day(t.startedAt))) / 864e5,
        ),
      ),
    );
  const counted = ts.filter((t) => t.status !== "Backlog");
  return {
    done: done.length,
    onTimePct: withDue.length
      ? Math.round((onTime / withDue.length) * 100)
      : null,
    withDue: withDue.length,
    onTime,
    avgDays: durs.length
      ? Math.round((durs.reduce((a, b) => a + b, 0) / durs.length) * 10) / 10
      : null,
    overdue: ts.filter(overdue).length,
    progress: counted.length
      ? Math.round(
          (counted.filter((t) => t.status === "Complete").length /
            counted.length) *
            100,
        )
      : 0,
  };
}

/* ------------------------------ pieces ------------------------------ */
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
const I = {
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  target:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  chart: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  print: "M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z",
};
const card = "min-w-0 rounded-2xl border border-[#efe9f3] bg-white p-5";
function Box({
  title,
  sub,
  children,
  className = "",
}: {
  title: ReactNode;
  sub?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${card} ${className}`}>
      <h2 className="text-lg font-semibold leading-tight">{title}</h2>
      {sub && <p className="mb-3 text-[13px] text-[#4b4769]">{sub}</p>}
      {!sub && <div className="mb-3" />}
      {children}
    </section>
  );
}
function Kpis({
  items,
}: {
  items: [string, string, string, string, string][];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(([label, value, note, d, cls]) => (
        <div
          key={label}
          className="flex items-center gap-3 rounded-2xl border border-[#efe9f3] bg-white p-4"
        >
          <span
            className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl ${cls}`}
          >
            <Svg d={d} className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <b className="block text-2xl leading-none">{value}</b>
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block truncate text-xs text-slate-500">
              {note}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
/** Pairs of bars (or single bars when `b` is left out). */
function Bars({
  rows,
  aCls = "bg-pink-500",
  bCls = "bg-violet-300",
  h = "h-44",
}: {
  rows: { label: string; a: number; b?: number }[];
  aCls?: string;
  bCls?: string;
  h?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.a, r.b ?? 0)));
  const step = Math.ceil(rows.length / 8);
  return (
    <div>
      <div className={`flex items-end gap-1.5 border-b border-slate-200 ${h}`}>
        {rows.map((r, k) => (
          <div
            key={k}
            className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5"
            title={`${r.label}: ${r.a}${r.b !== undefined ? ` · ${r.b}` : ""}`}
          >
            <span
              className={`w-full max-w-[18px] rounded-t ${aCls}`}
              style={{
                height: `${(r.a / max) * 100}%`,
                minHeight: r.a ? 3 : 0,
              }}
            />
            {r.b !== undefined && (
              <span
                className={`w-full max-w-[18px] rounded-t ${bCls}`}
                style={{
                  height: `${(r.b / max) * 100}%`,
                  minHeight: r.b ? 3 : 0,
                }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">
        {rows.map((r, k) => (
          <span
            key={k}
            className="min-w-0 flex-1 truncate text-center text-[10px] text-slate-500"
          >
            {k % step === 0 || k === rows.length - 1 ? r.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
function Donut({
  parts,
  label,
}: {
  parts: { t: string; n: number; c: string }[];
  label: string;
}) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative h-36 w-36 flex-none">
        <svg
          viewBox="0 0 36 36"
          className="h-36 w-36 -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="18"
            cy="18"
            r="15.9"
            fill="none"
            stroke="#f1eef5"
            strokeWidth="3.6"
          />
          {total > 0 &&
            parts.map((p) => {
              const len = (p.n / total) * 100;
              const el = (
                <circle
                  key={p.t}
                  cx="18"
                  cy="18"
                  r="15.9"
                  fill="none"
                  stroke={p.c}
                  strokeWidth="3.6"
                  strokeDasharray={`${len} ${100 - len}`}
                  strokeDashoffset={-acc}
                />
              );
              acc += len;
              return el;
            })}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <b className="text-2xl">{total}</b>
          <span className="text-[11px] text-slate-500">{label}</span>
        </span>
      </div>
      <ul className="min-w-[160px] flex-1 space-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.t} className="flex items-center gap-2">
            <span
              className="h-3 w-3 flex-none rounded-sm"
              style={{ background: p.c }}
            />
            <span className="flex-1">{p.t}</span>
            <span className="text-xs text-slate-500">
              {total ? Math.round((p.n / total) * 100) : 0}%
            </span>
            <b className="w-6 text-right">{p.n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
function Row({
  label,
  n,
  max,
  cls = "bg-pink-500",
  right,
  href,
}: {
  label: ReactNode;
  n: number;
  max: number;
  cls?: string;
  right?: ReactNode;
  href?: string;
}) {
  const inner = (
    <>
      <span className="w-24 flex-none truncate text-sm xl:w-28">{label}</span>
      <span className="h-2.5 min-w-[48px] flex-1 rounded-full bg-slate-100">
        <span
          className={`block h-2.5 rounded-full ${cls}`}
          style={{ width: `${max ? (n / max) * 100 : 0}%` }}
        />
      </span>
      <b className="w-11 flex-none text-right text-sm">{right ?? n}</b>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-lg py-1.5 hover:bg-slate-50"
    >
      {inner}
    </Link>
  ) : (
    <div className="flex items-center gap-3 py-1.5">{inner}</div>
  );
}
const Legend = ({ items }: { items: [string, string][] }) => (
  <span className="flex flex-wrap gap-3 text-xs text-slate-600">
    {items.map(([c, t]) => (
      <span key={t} className="flex items-center gap-1.5">
        <span className={`h-2.5 w-2.5 rounded-sm ${c}`} />
        {t}
      </span>
    ))}
  </span>
);
const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-4 text-sm text-slate-500">{children}</p>
);
const pctTxt = (n: number | null) => (n === null ? "—" : `${n}%`);

const STATUS: [Task["status"], string][] = [
  ["Backlog", "#a5a0c8"],
  ["Active", "#3b82f6"],
  ["In Progress", "#7c3aed"],
  ["In Review", "#ec4899"],
  ["On Hold", "#f59e0b"],
  ["Complete", "#16a34a"],
];

/* ------------------------------ page ------------------------------ */
export default function AnalyticsPage() {
  const { db } = useData();
  const [tab, setTab] = useState<"project" | "mine" | "intern">("project");
  const [proj, setProj] = useState("");
  const [period, setPeriod] = useState<Period>("12W");
  const projects = sortProjects(db.projects).filter(
    (p) => !proj || p.id === proj,
  );
  const all = proj ? db.tasks.filter((t) => t.projectId === proj) : db.tasks;
  const bs = buckets(period);
  const from = bs[0].from,
    to = bs[bs.length - 1].to;
  const pLabel = PERIODS.find(([k]) => k === period)![1].toLowerCase();
  const pn = (id: string | null) =>
    db.projects.find((p) => p.id === id)?.name ?? "No project";
  const nameOf = (id: string | null) => {
    const i = id ? db.interns.find((x) => x.id === id) : undefined;
    return i ? shortName(i) : "You";
  };
  const thru = (ts: Task[]) =>
    bs.map((b) => ({
      label: b.label,
      a: ts.filter(
        (t) =>
          t.status === "Complete" && between(day(t.completedAt), b.from, b.to),
      ).length,
      b: ts.filter((t) => between(day(t.createdAt), b.from, b.to)).length,
    }));

  return (
    <div className="space-y-4 print:space-y-3">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            Performance Analytics<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Monitor project delivery, your own productivity and intern
            performance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <select
            aria-label="Project"
            value={proj}
            onChange={(e) => setProj(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm"
          >
            <option value="">All projects</option>
            {sortProjects(db.projects).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Period"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
            className="min-h-[42px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm"
          >
            {PERIODS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-[42px] items-center gap-2 rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
          >
            <Svg d={I.print} className="h-4 w-4" />
            Export (PDF)
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Analytics"
        className="flex gap-1 border-b border-[#ece6f1] print:hidden"
      >
        {(
          [
            ["project", "Project Analytics"],
            ["mine", "My Performance"],
            ["intern", "Intern Analytics"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px min-h-[44px] border-b-2 px-4 text-sm font-semibold ${tab === k ? "border-pink-600 text-pink-700" : "border-transparent text-slate-600 hover:text-[#1e1b3a]"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "project" && projectTab()}
      {tab === "mine" && mineTab()}
      {tab === "intern" && internTab()}
      <p className="text-xs text-slate-400">
        Numbers come from your tasks: completed by their complete date, added by
        their created date, on time when delivered on or before the due date.
        Period: {pLabel}
        {proj ? ` · ${pn(proj)}` : ""}.
      </p>
    </div>
  );

  /* ------------------------------ Project ------------------------------ */
  function projectTab() {
    const s = stats(all, from, to);
    const added = all.filter((t) => between(day(t.createdAt), from, to)).length;
    const nextDue = all
      .filter(
        (t) => t.status !== "Complete" && t.dueDate && t.dueDate >= today(),
      )
      .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    const rows = projects.map((p) => {
      const ts = db.tasks.filter((t) => t.projectId === p.id);
      const ps = stats(ts, from, to);
      const ms = projectMilestones(p, db.tasks);
      const cur = currentVersion(versionGroups(ms));
      const subs = p.modules.flatMap((m) => m.subs);
      const docFields = subs.length * 3;
      const docFilled = subs.reduce(
        (n, x) =>
          n +
          [x.epic, x.frontend, x.backend].filter((v) => v && v.trim()).length,
        0,
      );
      return {
        p,
        ps,
        ms,
        cur,
        docFields,
        docFilled,
        total: ts.filter((t) => t.status !== "Backlog").length,
      };
    });
    const allMs = rows.flatMap((r) => r.cur?.items ?? []);
    const msDone = allMs.filter((m) => m.status === "Completed").length;
    const msProg = allMs.filter((m) => m.status === "In Progress").length;
    const load = new Map<string, number>();
    for (const t of all)
      if (t.status !== "Complete" && t.status !== "Backlog")
        load.set(t.internId ?? "me", (load.get(t.internId ?? "me") ?? 0) + 1);
    const loadRows = [...load.entries()]
      .map(([id, n]) => ({ id, n, name: id === "me" ? "You" : nameOf(id) }))
      .sort((a, b) => b.n - a.n);
    const held = all.filter((t) => t.status === "On Hold");
    const docF = rows.reduce((n, r) => n + r.docFields, 0),
      docOk = rows.reduce((n, r) => n + r.docFilled, 0);

    return (
      <>
        <Kpis
          items={[
            [
              "Tasks completed",
              String(s.done),
              `${added} added in this period`,
              I.check,
              "bg-green-100 text-green-700",
            ],
            [
              "On-time delivery",
              pctTxt(s.onTimePct),
              s.withDue
                ? `${s.onTime} of ${s.withDue} with a due date`
                : "No due dates in this period",
              I.target,
              "bg-violet-100 text-violet-700",
            ],
            [
              "Avg. time to finish",
              s.avgDays === null ? "—" : `${s.avgDays} d`,
              "From start to complete",
              I.clock,
              "bg-sky-100 text-sky-700",
            ],
            [
              "Overdue right now",
              String(s.overdue),
              nextDue[0]
                ? `Next due ${fmt(nextDue[0].dueDate)}`
                : "Nothing due",
              I.alert,
              "bg-rose-100 text-rose-700",
            ],
          ]}
        />
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Box title="Throughput" sub="Tasks added vs completed.">
            <div className="mb-2">
              <Legend
                items={[
                  ["bg-pink-500", "Completed"],
                  ["bg-violet-300", "Added"],
                ]}
              />
            </div>
            <Bars rows={thru(all)} />
            <p className="mt-2 text-sm text-slate-600">
              <b className="text-slate-900">{s.done} completed</b> and {added}{" "}
              added in this period
            </p>
          </Box>
          <Box title="Status Breakdown" sub={`${all.length} tasks right now`}>
            <Donut
              label="Tasks"
              parts={STATUS.map(([st, c]) => ({
                t: st,
                n: all.filter((t) => t.status === st).length,
                c,
              }))}
            />
          </Box>
          <Box title="Project Progress" sub="Complete ÷ tasks (not Backlog).">
            {rows.length ? (
              rows.map((r) => (
                <Row
                  key={r.p.id}
                  label={r.p.name}
                  n={r.ps.progress}
                  max={100}
                  right={`${r.ps.progress}%`}
                  href={`/projects/${r.p.id}`}
                />
              ))
            ) : (
              <Empty>No projects.</Empty>
            )}
          </Box>
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Box title="Project Comparison" sub={`Completed in ${pLabel}.`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[320px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="pb-2 pr-3 font-semibold">Project</th>
                    <th className="pb-2 pr-3 font-semibold">Done</th>
                    <th className="pb-2 pr-3 font-semibold">On time</th>
                    <th className="pb-2 font-semibold">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f3eff6]">
                  {rows.map((r) => (
                    <tr key={r.p.id}>
                      <td className="py-2 pr-2 font-semibold">{r.p.name}</td>
                      <td className="py-2 pr-2 tabular-nums">{r.ps.done}</td>
                      <td className="py-2 pr-2">{pctTxt(r.ps.onTimePct)}</td>
                      <td className="py-2">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-14 rounded-full bg-slate-100">
                            <span
                              className="block h-2 rounded-full bg-pink-500"
                              style={{ width: `${r.ps.progress}%` }}
                            />
                          </span>
                          <b className="text-xs">{r.ps.progress}%</b>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Box>
          <Box
            title="Milestone Progress"
            sub="Milestones of each project's current version."
          >
            {allMs.length ? (
              <>
                <div className="flex items-end justify-between">
                  <div>
                    <b className="text-2xl">
                      {msDone} / {allMs.length}
                    </b>
                    <div className="text-xs text-slate-500">
                      Milestones completed
                    </div>
                  </div>
                  <b className="text-lg text-purple-700">
                    {Math.round((msDone / allMs.length) * 100)}%
                  </b>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {allMs.map((m) => (
                    <span
                      key={m.id}
                      title={`${m.title} · ${m.status}`}
                      className={`h-3 w-3 rounded-full ${m.status === "Completed" ? "bg-purple-600" : m.status === "In Progress" ? "bg-purple-300" : "border-2 border-purple-200"}`}
                    />
                  ))}
                </div>
                <div className="mt-3">
                  <Legend
                    items={[
                      ["bg-purple-600", `Completed (${msDone})`],
                      ["bg-purple-300", `In progress (${msProg})`],
                      [
                        "bg-purple-100",
                        `Upcoming (${allMs.length - msDone - msProg})`,
                      ],
                    ]}
                  />
                </div>
              </>
            ) : (
              <Empty>
                No milestones yet. Add them on a project&apos;s Timeline.
              </Empty>
            )}
          </Box>
          <Box
            title="Release Readiness"
            sub="Current version of each project: milestones done."
          >
            {rows.filter((r) => r.cur).length ? (
              rows
                .filter((r) => r.cur)
                .map((r) => {
                  const d = r.cur!.items.filter(
                    (m) => m.status === "Completed",
                  ).length;
                  const t = r.cur!.items.length;
                  return (
                    <Row
                      key={r.p.id}
                      label={`${r.p.name}${r.cur!.label ? ` · ${r.cur!.label}` : ""}`}
                      n={d}
                      max={t}
                      cls={r.cur!.released ? "bg-green-500" : "bg-purple-500"}
                      right={
                        r.cur!.released
                          ? "Live"
                          : `${Math.round((d / Math.max(1, t)) * 100)}%`
                      }
                      href={`/projects/${r.p.id}`}
                    />
                  );
                })
            ) : (
              <Empty>No versions planned yet.</Empty>
            )}
          </Box>
        </div>
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Box title="Workload" sub="Open tasks per person.">
            {loadRows.length ? (
              loadRows.map((w) => (
                <Row
                  key={w.id}
                  label={w.name}
                  n={w.n}
                  max={loadRows[0].n}
                  cls={w.id === "me" ? "bg-pink-500" : "bg-teal-500"}
                  href={w.id === "me" ? "/tasks" : `/interns/${w.id}`}
                />
              ))
            ) : (
              <Empty>No open tasks.</Empty>
            )}
          </Box>
          <Box title="Upcoming Deadlines" sub="Next due.">
            {nextDue.length ? (
              <ul className="space-y-2">
                {nextDue.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm font-semibold">
                        {t.title}
                      </b>
                      <span className="block truncate text-xs text-slate-500">
                        {pn(t.projectId)} · {nameOf(t.internId)}
                      </span>
                    </span>
                    <span className="whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">
                      {fmt(t.dueDate)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nothing due.</Empty>
            )}
          </Box>
          <Box title="On Hold" sub="Tasks that are stuck.">
            {held.length ? (
              <ul className="space-y-2">
                {held.slice(0, 5).map((t) => {
                  const w = t.waitingOn
                    ? db.tasks.find((x) => x.id === t.waitingOn)
                    : undefined;
                  return (
                    <li key={t.id}>
                      <b className="block truncate text-sm font-semibold">
                        {t.title}
                      </b>
                      <span className="block truncate text-xs text-amber-700">
                        {w
                          ? `Waiting on: ${w.title}`
                          : `${pn(t.projectId)} · ${nameOf(t.internId)}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty>Nothing on hold. 👍</Empty>
            )}
          </Box>
          <Box
            title="Documentation Coverage"
            sub="Sub-modules with EPIC, FE and BE links."
          >
            {docF ? (
              <>
                {rows
                  .filter((r) => r.docFields)
                  .map((r) => (
                    <Row
                      key={r.p.id}
                      label={r.p.name}
                      n={r.docFilled}
                      max={r.docFields}
                      cls="bg-violet-500"
                      right={`${Math.round((r.docFilled / r.docFields) * 100)}%`}
                    />
                  ))}
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {docOk} of {docF} links filled ·{" "}
                  <b>{Math.round((docOk / docF) * 100)}%</b>
                </p>
              </>
            ) : (
              <Empty>No sub-modules yet.</Empty>
            )}
          </Box>
        </div>
      </>
    );
  }

  /* ------------------------------ Mine ------------------------------ */
  function mineTab() {
    const mine = all.filter((t) => !t.internId);
    const s = stats(mine, from, to);
    const doneAll = mine.filter((t) => t.status === "Complete").length;
    const rate = mine.length ? Math.round((doneAll / mine.length) * 100) : 0;
    const byProj = projects
      .map((p) => {
        const doneP = db.tasks.filter(
          (t) =>
            t.projectId === p.id &&
            t.status === "Complete" &&
            between(day(t.completedAt), from, to),
        );
        return {
          p,
          me: doneP.filter((t) => !t.internId).length,
          all: doneP.length,
        };
      })
      .filter((x) => x.all > 0);
    const maxMe = Math.max(1, ...byProj.map((x) => x.me));
    return (
      <>
        <Kpis
          items={[
            [
              "Tasks completed",
              String(s.done),
              `Your own, in ${pLabel}`,
              I.check,
              "bg-green-100 text-green-700",
            ],
            [
              "Completion rate",
              `${rate}%`,
              `${doneAll} of ${mine.length} of your tasks`,
              I.target,
              "bg-violet-100 text-violet-700",
            ],
            [
              "Avg. time to finish",
              s.avgDays === null ? "—" : `${s.avgDays} d`,
              "From start to complete",
              I.clock,
              "bg-sky-100 text-sky-700",
            ],
            [
              "Overdue right now",
              String(s.overdue),
              s.onTimePct === null
                ? "No due dates in period"
                : `${s.onTimePct}% on time`,
              I.alert,
              "bg-rose-100 text-rose-700",
            ],
          ]}
        />
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Box title="My Throughput" sub="Your tasks added vs completed.">
            <div className="mb-2">
              <Legend
                items={[
                  ["bg-pink-500", "Completed"],
                  ["bg-violet-300", "Added"],
                ]}
              />
            </div>
            <Bars rows={thru(mine)} />
          </Box>
          <Box title="My Task Status" sub={`${mine.length} tasks of your own`}>
            <Donut
              label="Tasks"
              parts={STATUS.map(([st, c]) => ({
                t: st,
                n: mine.filter((t) => t.status === st).length,
                c,
              }))}
            />
          </Box>
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Box
            title="Where my time went"
            sub={`Tasks you completed in each project, ${pLabel}.`}
          >
            {byProj.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {byProj.map((x) => (
                  <div
                    key={x.p.id}
                    className="flex items-center gap-3 rounded-xl border border-[#f3eff6] p-3"
                  >
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{x.p.name}</b>
                      <span className="text-xs text-slate-500">
                        {x.p.role === "PIC" ? "You lead this" : "Developer"}
                      </span>
                    </span>
                    <b className="text-2xl text-pink-600">{x.me}</b>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No completed tasks in this period.</Empty>
            )}
          </Box>
          <Box
            title="My share of the work"
            sub="Of all tasks completed in each project, how many were yours."
          >
            {byProj.length ? (
              byProj.map((x) => (
                <Row
                  key={x.p.id}
                  label={x.p.name}
                  n={x.me}
                  max={Math.max(maxMe, x.all)}
                  right={`${x.me}/${x.all}`}
                />
              ))
            ) : (
              <Empty>No completed tasks in this period.</Empty>
            )}
          </Box>
        </div>
      </>
    );
  }

  /* ------------------------------ Interns ------------------------------ */
  function internTab() {
    const its = all.filter((t) => !!t.internId);
    const s = stats(its, from, to);
    const review = its.filter((t) => t.status === "In Review");
    const active = db.interns.filter(
      (i) =>
        i.status !== "Completed" && (!proj || projectIdsOf(i).includes(proj)),
    );
    const doneP = its.filter(
      (t) => t.status === "Complete" && between(day(t.completedAt), from, to),
    );
    const q = QUALITIES.map((x) => ({
      t: x,
      n: doneP.filter((t) => t.quality === x).length,
    }));
    const qMax = Math.max(1, ...q.map((x) => x.n));
    const perf = active.map((i) => {
      const mineT = its.filter((t) => t.internId === i.id);
      const st = stats(mineT, from, to);
      const d = mineT.filter((t) => t.status === "Complete");
      const rated = d.filter((t) => t.quality);
      const score = rated.length
        ? rated.reduce((n, t) => n + QUALITIES.indexOf(t.quality!) + 1, 0) /
          rated.length
        : null;
      return {
        i,
        st,
        total: mineT.length,
        done: d.length,
        open: mineT.filter(
          (t) => t.status !== "Complete" && t.status !== "Backlog",
        ).length,
        score,
        sentBack: mineT.reduce((n, t) => n + (t.sentBack ?? 0), 0),
        left: periodInfo(i).left,
      };
    });
    const loadMax = Math.max(1, ...perf.map((p) => p.open));
    const byProj = projects
      .map((p) => ({ p, n: doneP.filter((t) => t.projectId === p.id).length }))
      .filter((x) => x.n);
    const attn: [string, string, string][] = [
      ...(review.length
        ? ([
            [
              `${review.length} task${review.length === 1 ? "" : "s"} waiting for your review`,
              review.map((t) => nameOf(t.internId)).join(", "),
              review.length === 1
                ? `/interns/review/${review[0].id}`
                : "/interns",
            ],
          ] as [string, string, string][])
        : []),
      ...its
        .filter(overdue)
        .map(
          (t) =>
            [
              `Overdue: ${t.title}`,
              `${nameOf(t.internId)} · due ${fmt(t.dueDate)}`,
              `/interns/${t.internId}`,
            ] as [string, string, string],
        ),
      ...perf
        .filter((p) => p.sentBack >= 2)
        .map(
          (p) =>
            [
              `${shortName(p.i)}: sent back ${p.sentBack} times`,
              "Maybe a quick talk helps",
              `/interns/${p.i.id}`,
            ] as [string, string, string],
        ),
      ...perf
        .filter((p) => p.left >= 0 && p.left <= 14)
        .map(
          (p) =>
            [
              `${shortName(p.i)} ends in ${p.left} days`,
              "Plan the handover",
              `/interns/${p.i.id}`,
            ] as [string, string, string],
        ),
    ];
    const cols: [string, (t: Task) => boolean, string][] = [
      [
        "To do",
        (t) => t.status === "Backlog" || t.status === "Active",
        "#a5a0c8",
      ],
      [
        "In progress",
        (t) => t.status === "In Progress" || t.status === "On Hold",
        "#7c3aed",
      ],
      ["In review", (t) => t.status === "In Review", "#ec4899"],
      ["Completed", (t) => t.status === "Complete", "#16a34a"],
    ];
    const stars = (x: number | null) =>
      x === null ? "—" : ["Needs work", "Good", "Excellent"][Math.round(x) - 1];

    return (
      <>
        <Kpis
          items={[
            [
              "Completed by interns",
              String(s.done),
              `In ${pLabel}`,
              I.check,
              "bg-green-100 text-green-700",
            ],
            [
              "On-time delivery",
              pctTxt(s.onTimePct),
              s.withDue
                ? `${s.onTime} of ${s.withDue} with a due date`
                : "No due dates in this period",
              I.target,
              "bg-violet-100 text-violet-700",
            ],
            [
              "Avg. time to finish",
              s.avgDays === null ? "—" : `${s.avgDays} d`,
              "From start to submit",
              I.clock,
              "bg-sky-100 text-sky-700",
            ],
            [
              "Waiting for review",
              String(review.length),
              review.length ? "Open Interns to review" : "All reviewed",
              I.eye,
              "bg-pink-100 text-pink-700",
            ],
          ]}
        />
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Box title="Task Completion Trend" sub="Tasks completed by interns.">
            <Bars
              rows={thru(its).map((r) => ({ label: r.label, a: r.a }))}
              aCls="bg-teal-500"
            />
          </Box>
          <Box title="Task Status" sub={`${its.length} intern tasks`}>
            <Donut
              label="Tasks"
              parts={cols.map(([t, fn, c]) => ({
                t,
                n: its.filter(fn).length,
                c,
              }))}
            />
          </Box>
          <Box
            title="Review Quality"
            sub={`Your rating on tasks completed in ${pLabel}.`}
          >
            {q.some((x) => x.n) ? (
              q.map((x) => (
                <Row
                  key={x.t}
                  label={x.t}
                  n={x.n}
                  max={qMax}
                  cls={
                    x.t === "Excellent"
                      ? "bg-green-500"
                      : x.t === "Good"
                        ? "bg-sky-500"
                        : "bg-amber-500"
                  }
                />
              ))
            ) : (
              <Empty>No rated tasks in this period.</Empty>
            )}
          </Box>
        </div>
        <Box
          title="Intern Performance Overview"
          sub="Click a name to open their profile."
        >
          {perf.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="pb-2 font-semibold">Intern</th>
                    <th className="pb-2 font-semibold">Project · Role</th>
                    <th className="pb-2 font-semibold">Tasks done</th>
                    <th className="pb-2 font-semibold">Completion</th>
                    <th className="pb-2 font-semibold">On time</th>
                    <th className="pb-2 font-semibold">Avg. time</th>
                    <th className="pb-2 font-semibold">Usual rating</th>
                    <th className="pb-2 font-semibold">Sent back</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f3eff6]">
                  {perf.map((p) => {
                    const pc = p.total
                      ? Math.round((p.done / p.total) * 100)
                      : 0;
                    const pid = projectIdsOf(p.i)[0];
                    return (
                      <tr key={p.i.id}>
                        <td className="py-2.5 pr-2">
                          <Link
                            href={`/interns/${p.i.id}`}
                            className="flex items-center gap-2 font-semibold hover:underline"
                          >
                            <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#1e1b3a] text-xs font-bold text-white">
                              {shortName(p.i).charAt(0).toUpperCase()}
                            </span>
                            {shortName(p.i)}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-2 text-slate-600">
                          {[
                            pid ? pn(pid) : "",
                            pid ? roleOn(p.i, pid) : p.i.role,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </td>
                        <td className="py-2.5 pr-2 tabular-nums">
                          {p.done} / {p.total}
                        </td>
                        <td className="py-2.5 pr-2">
                          <span className="flex items-center gap-2">
                            <span className="h-2 w-16 rounded-full bg-slate-100">
                              <span
                                className="block h-2 rounded-full bg-teal-500"
                                style={{ width: `${pc}%` }}
                              />
                            </span>
                            <b className="text-xs">{pc}%</b>
                          </span>
                        </td>
                        <td className="py-2.5 pr-2">
                          {pctTxt(p.st.onTimePct)}
                        </td>
                        <td className="py-2.5 pr-2">
                          {p.st.avgDays === null ? "—" : `${p.st.avgDays} d`}
                        </td>
                        <td className="py-2.5 pr-2">{stars(p.score)}</td>
                        <td
                          className={`py-2.5 ${p.sentBack >= 2 ? "font-semibold text-red-600" : ""}`}
                        >
                          {p.sentBack}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No active interns.</Empty>
          )}
        </Box>
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <Box title="Workload" sub="Open tasks per intern.">
            {perf.length ? (
              perf.map((p) => (
                <Row
                  key={p.i.id}
                  label={shortName(p.i)}
                  n={p.open}
                  max={loadMax}
                  cls="bg-teal-500"
                  href={`/interns/${p.i.id}`}
                />
              ))
            ) : (
              <Empty>No active interns.</Empty>
            )}
          </Box>
          <Box
            title="Completed by Project"
            sub={`Intern tasks completed in ${pLabel}.`}
          >
            {byProj.length ? (
              byProj.map((x) => (
                <Row
                  key={x.p.id}
                  label={x.p.name}
                  n={x.n}
                  max={Math.max(...byProj.map((y) => y.n))}
                  cls="bg-violet-500"
                />
              ))
            ) : (
              <Empty>Nothing completed in this period.</Empty>
            )}
          </Box>
          <Box title="Requires Attention" sub="Things that need your action.">
            {attn.length ? (
              <ul className="space-y-1.5">
                {attn.slice(0, 6).map(([t, d, href], k) => (
                  <li key={k}>
                    <Link
                      href={href}
                      className="flex items-center gap-3 rounded-xl border border-[#f3eff6] px-3 py-2 hover:bg-slate-50"
                    >
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-sm font-semibold">
                          {t}
                        </b>
                        <span className="block truncate text-xs text-slate-500">
                          {d}
                        </span>
                      </span>
                      <span className="text-slate-400">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-green-50 px-3 py-4 text-sm text-green-800">
                All good. Nothing needs you right now.
              </p>
            )}
          </Box>
        </div>
      </>
    );
  }
}

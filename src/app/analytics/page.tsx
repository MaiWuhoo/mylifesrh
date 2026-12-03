"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useState } from "react";
import { sortProjects } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { Card, Empty, PageHead, Seg } from "@/components/ui";
import { daysLeft, deliveredOn, fmt, onProject, overdue, shortName, today } from "@/lib/format";
import type { Task } from "@/lib/types";

const PERIODS = [["4W", "4 weeks"], ["12W", "12 weeks"], ["6M", "6 months"], ["Y", "12 months"]] as const;
type Period = (typeof PERIODS)[number][0];

const STATUS: [string, string][] = [["Backlog", "#a5a0c8"], ["Active", "#3b82f6"], ["In Progress", "#6d28d9"], ["In Review", "#ec4899"], ["On Hold", "#f59e0b"], ["Complete", "#16a34a"]];
const P = {
  chart: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  rows: "M4 6h16M4 12h10M4 18h6",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
};
const Svg = ({ d, className = "h-[22px] w-[22px]" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`${className} flex-none`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
function Head({ icon, title, sub, right }: { icon: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2.5">
      <span className="text-pink-500"><Svg d={icon} /></span>
      <span className="min-w-0"><b className="block text-lg font-semibold leading-tight">{title}</b>{sub && <span className="text-xs text-slate-500">{sub}</span>}</span>
      {right && <div className="ml-auto">{right}</div>}
    </div>
  );
}

const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
const day = (d?: string | null) => (d ? d.slice(0, 10) : "");
const between = (d: string, a: string, b: string) => !!d && d >= a && d < b;

/** Time buckets for the period: weeks (Mon-based) for 4W/12W, months for 6M/Y. */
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
      out.push({ label: k === 0 ? "This wk" : f.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), from: ymd(f), to: ymd(t) });
    }
  } else {
    const n = period === "6M" ? 6 : 12;
    for (let k = n - 1; k >= 0; k--) {
      const f = new Date(now.getFullYear(), now.getMonth() - k, 1);
      const t = new Date(now.getFullYear(), now.getMonth() - k + 1, 1);
      out.push({ label: k === 0 ? "This mo" : f.toLocaleDateString("en-GB", { month: "short" }), from: ymd(f), to: ymd(t) });
    }
  }
  return out;
}

/** Numbers for a set of tasks inside a period. */
function stats(ts: Task[], from: string, to: string) {
  const done = ts.filter((t) => between(day(t.completedAt), from, to));
  const withDue = done.filter((t) => t.dueDate);
  const onTime = withDue.filter((t) => deliveredOn(t) <= t.dueDate!).length;
  const durs = done.filter((t) => t.startedAt).map((t) => Math.max(0, Math.round((new Date(day(t.completedAt)).getTime() - new Date(day(t.startedAt)).getTime()) / 86400000)));
  const open = ts.filter((t) => t.status !== "Complete");
  const counted = ts.filter((t) => t.status !== "Backlog");
  return {
    done: done.length,
    onTimePct: withDue.length ? Math.round((onTime / withDue.length) * 100) : null,
    withDue: withDue.length,
    avgDays: durs.length ? Math.round((durs.reduce((a, b) => a + b, 0) / durs.length) * 10) / 10 : null,
    open: open.length,
    inProg: open.filter((t) => t.status === "In Progress").length,
    hold: open.filter((t) => t.status === "On Hold").length,
    overdue: ts.filter(overdue).length,
    progress: counted.length ? Math.round((counted.filter((t) => t.status === "Complete").length / counted.length) * 100) : 0,
  };
}

export default function AnalyticsPage() {
  const { db } = useData();
  const [proj, setProj] = useState("");
  const [period, setPeriod] = useState<Period>("12W");
  const projects = sortProjects(db.projects);
  const p = db.projects.find((x) => x.id === proj);
  const ts = p ? db.tasks.filter((t) => t.projectId === p.id) : db.tasks;
  const bs = buckets(period);
  const from = bs[0].from, to = bs[bs.length - 1].to;
  const s = stats(ts, from, to);
  const pLabel = PERIODS.find(([k]) => k === period)![1];
  const nextDue = ts.filter((t) => t.status !== "Complete" && t.dueDate && t.dueDate >= today()).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));

  const kpis: { label: string; value: string; unit: string; note: string; icon: string; tone: string; num: string }[] = [
    { label: "Tasks completed", value: String(s.done), unit: `in ${pLabel}`, note: p ? `${Math.round((s.done / Math.max(1, stats(db.tasks, from, to).done)) * 100)}% of all completed work` : `${s.open} still open`, icon: P.check, tone: "border-[#d3f3de] bg-[#effcf3] text-green-600", num: "text-green-700" },
    { label: "On-time delivery", value: s.onTimePct === null ? "—" : String(s.onTimePct), unit: s.onTimePct === null ? "" : "%", note: s.withDue ? `${s.withDue} completed tasks had a due date` : "No completed tasks with a due date", icon: P.target, tone: "border-[#e7e1fb] bg-[#f5f3ff] text-violet-700", num: "text-violet-900" },
    { label: "Avg. time to finish", value: s.avgDays === null ? "—" : String(s.avgDays), unit: s.avgDays === null ? "" : "days", note: "From Start to Complete", icon: P.clock, tone: "border-[#fdebc8] bg-[#fff8ec] text-amber-600", num: "text-amber-700" },
    { label: "Overdue right now", value: String(s.overdue), unit: s.overdue === 1 ? "task" : "tasks", note: nextDue[0] ? `Next due ${fmt(nextDue[0].dueDate)}` : "Nothing due soon", icon: P.alert, tone: "border-[#fbd9e1] bg-[#fff1f4] text-red-600", num: "text-rose-700" },
  ];

  // people: me + interns who have tasks in scope
  const people = [
    { key: "me", name: "You", role: "", initial: "Me", cls: "bg-[#1e1b3a]", tasks: ts.filter((t) => !t.internId) },
    ...db.interns
      .map((i) => ({ key: i.id, name: shortName(i), role: "Intern", initial: shortName(i).charAt(0).toUpperCase(), cls: "bg-teal-600", tasks: ts.filter((t) => t.internId === i.id) }))
      .filter((x) => x.tasks.length),
  ].map((x) => ({ ...x, done: x.tasks.filter((t) => between(day(t.completedAt), from, to)).length, open: x.tasks.filter((t) => t.status !== "Complete").length }));
  const pMax = Math.max(1, ...people.map((x) => x.done + x.open));

  return (
    <div className="space-y-5">
      <PageHead
        title={p ? p.name : "Performance Analytics"}
        crumb={p ? <><button onClick={() => setProj("")} className="hover:underline">Performance Analytics</button> <span className="text-[#c4bfe3]">/</span> <b className="text-[#1e1b3a]">{p.name}</b></> : undefined}
        sub={p ? <>{p.phase} · Live <code className="font-mono font-semibold">{p.versionLive || "—"}</code> · Staging <code className="font-mono font-semibold">{p.versionStaging || "—"}</code> · <Link href={`/projects/${p.id}`} className="font-medium text-pink-700 hover:underline">Open project →</Link></> : `How your work is moving across ${projects.length} projects`}
        below={
          <div className="flex flex-wrap items-center gap-2">
            <div className="max-w-full overflow-x-auto">
              <Seg label="Project" value={proj} onChange={setProj} options={[["", "All projects"], ...projects.map((x) => [x.id, x.name] as [string, string])]} />
            </div>
            <div className="max-w-full overflow-x-auto">
              <Seg label="Period" value={period} onChange={setPeriod} options={PERIODS.map(([k, l]) => [k, l] as [Period, string])} accent />
            </div>
          </div>
        }
      />

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className={`rounded-2xl border p-4 ${k.tone.split(" ").slice(0, 2).join(" ")}`}>
            <span className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <span className={`flex h-[46px] w-[46px] flex-none items-center justify-center rounded-full bg-white ${k.tone.split(" ")[2]}`}><Svg d={k.icon} /></span>
              <span className="min-w-0">
                <span className="block text-[13px] text-slate-700">{k.label}</span>
                <span className="flex items-baseline gap-1.5"><b className={`text-[28px] font-bold leading-tight ${k.num}`}>{k.value}</b><span className="text-xs text-[#4b4769]">{k.unit}</span></span>
              </span>
            </span>
            <span className="mt-2.5 block text-xs text-[#4b4769]">{k.note}</span>
          </div>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Throughput tasks={ts} bs={bs} title={p ? `${p.name} tasks added vs completed` : "All tasks added vs completed"} />
        <Card className="min-w-0 p-5">
          <Head icon={P.rows} title="Status breakdown" sub={`${ts.length} tasks right now`} />
          <StatusBar tasks={ts} />
        </Card>
      </div>

      {!p && (
        <Card className="min-w-0 px-0 pb-2 pt-5">
          <div className="px-5"><Head icon={P.layers} title="By project" sub={`Completed and on-time figures are for the last ${pLabel}. Click a row to drill in.`} /></div>
          {projects.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="bg-[#faf8fc] text-left text-xs text-slate-500">
                    <th className="px-5 py-2.5 font-medium">Project</th>
                    <th className="px-2 py-2.5 text-right font-medium">Completed</th>
                    <th className="px-2 py-2.5 text-right font-medium">On-time</th>
                    <th className="px-2 py-2.5 text-right font-medium">Open</th>
                    <th className="px-2 py-2.5 text-right font-medium">Overdue</th>
                    <th className="px-2 py-2.5 font-medium">Progress</th>
                    <th className="px-5 py-2.5 font-medium">Interns</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((x) => {
                    const xs = stats(db.tasks.filter((t) => t.projectId === x.id), from, to);
                    const its = db.interns.filter((i) => onProject(i, x.id) && i.status === "Active");
                    return (
                      <tr key={x.id} onClick={() => setProj(x.id)} className="cursor-pointer border-t border-[#f4eef3] hover:bg-pink-50/50">
                        <td className="px-5 py-3"><button onClick={() => setProj(x.id)} className="font-semibold hover:underline">{x.name}</button><span className="block text-xs text-slate-500">{x.phase}</span></td>
                        <td className="px-2 py-3 text-right tabular-nums">{xs.done}</td>
                        <td className="px-2 py-3 text-right tabular-nums">{xs.onTimePct === null ? <span className="text-slate-300">—</span> : `${xs.onTimePct}%`}</td>
                        <td className="px-2 py-3 text-right tabular-nums">{xs.open}</td>
                        <td className={`px-2 py-3 text-right tabular-nums ${xs.overdue ? "font-semibold text-red-600" : "text-slate-400"}`}>{xs.overdue}</td>
                        <td className="px-2 py-3">
                          <span className="flex items-center gap-2.5">
                            <span className="h-2 w-28 overflow-hidden rounded-full bg-[#ede9f2] sm:w-40"><span className={`block h-full rounded-full ${xs.progress === 100 ? "bg-green-600" : "bg-violet-700"}`} style={{ width: `${xs.progress}%` }} /></span>
                            <b className="text-[13px] font-medium tabular-nums">{xs.progress}%</b>
                          </span>
                        </td>
                        <td className="px-5 py-3 text-[13px] text-teal-700">{its.map(shortName).join(", ") || <span className="text-slate-300">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No projects yet.</Empty>
          )}
        </Card>
      )}

      {p && p.modules.length > 0 && (
        <Card className="min-w-0 px-0 pb-2 pt-5">
          <div className="px-5"><Head icon={P.layers} title="Module progress" sub="% of tasks linked to each module that are Complete. Link a task to a sub-module in the task form." /></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="bg-[#faf8fc] text-left text-xs text-slate-500"><th className="px-5 py-2.5 font-medium">Module</th><th className="px-2 py-2.5 font-medium">Sub-modules with tasks</th><th className="px-2 py-2.5 font-medium">Progress</th><th className="px-5 py-2.5 text-right font-medium">Tasks</th></tr></thead>
              <tbody>
                {p.modules.map((m) => {
                  const ids = new Set(m.subs.map((x) => x.id));
                  const mt = ts.filter((t) => t.subId && ids.has(t.subId));
                  const d = mt.filter((t) => t.status === "Complete").length;
                  const pct = mt.length ? Math.round((d / mt.length) * 100) : 0;
                  const used = m.subs.filter((x) => mt.some((t) => t.subId === x.id)).map((x) => x.name).filter(Boolean);
                  return (
                    <tr key={m.id} className="border-t border-[#f4eef3]">
                      <td className="px-5 py-3 font-medium">{m.name}</td>
                      <td className="max-w-[320px] truncate px-2 py-3 text-xs text-slate-500" title={used.join(", ")}>{used.join(", ") || "—"}</td>
                      <td className="px-2 py-3">
                        {mt.length ? (
                          <span className="flex items-center gap-2.5">
                            <span className="h-2 w-32 overflow-hidden rounded-full bg-[#ede9f2] sm:w-40"><span className={`block h-full rounded-full ${pct === 100 ? "bg-green-600" : "bg-violet-700"}`} style={{ width: `${pct}%` }} /></span>
                            <b className="text-[13px] font-medium tabular-nums">{pct}%</b>
                          </span>
                        ) : <span className="text-xs text-slate-400">No tasks linked</span>}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-slate-600">{d} / {mt.length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
          <Head
            icon={P.users}
            title="Who's working on it"
            sub={`Done in the last ${pLabel} · open now`}
            right={<span className="flex gap-3 text-xs text-slate-600"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-green-600" />Done</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-violet-300" />Open</span></span>}
          />
          {people.length ? (
            <ul className="space-y-3.5">
              {people.map((x) => (
                <li key={x.key} className="grid grid-cols-[36px_minmax(0,1fr)] items-center gap-3">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white ${x.cls}`}>{x.initial}</span>
                  <span className="min-w-0">
                    <span className="flex justify-between gap-2 text-sm">
                      <b className="truncate font-medium">{x.name} {x.role && <span className="text-xs font-normal text-slate-500">{x.role}</span>}</b>
                      <span className="whitespace-nowrap text-[13px] text-[#4b4769]">{x.done} done · {x.open} open</span>
                    </span>
                    <span className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-[#f4f2f8]">
                      <span className="bg-green-600" style={{ width: `${(x.done / pMax) * 100}%` }} />
                      <span className="bg-violet-300" style={{ width: `${(x.open / pMax) * 100}%` }} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No tasks yet.</Empty>
          )}
        </Card>
        <Card className="min-w-0 p-5">
          <Head icon={P.cal} title="Upcoming deadlines" sub={p ? `Next due in ${p.name}` : "Next due across all projects"} />
          {nextDue.length ? (
            <ul>
              {nextDue.slice(0, 6).map((t) => {
                const l = daysLeft(t.dueDate)!;
                const pr = db.projects.find((x) => x.id === t.projectId);
                return (
                  <li key={t.id} className="flex min-h-[50px] items-center gap-3 border-t border-[#f4eef3] first:border-t-0">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{t.title}</span>
                      {!p && pr && <span className="text-[11px] font-bold uppercase text-pink-700">{pr.name}</span>}
                    </span>
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${l <= 1 ? "bg-orange-100 text-orange-800" : l <= 7 ? "bg-amber-50 text-amber-800" : "bg-[#f1eef6] text-[#4b4769]"}`}>
                      {l === 0 ? "Today" : l === 1 ? "Tomorrow" : fmt(t.dueDate)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>Nothing due. 🎉</Empty>
          )}
        </Card>
      </div>
      <p className="text-xs text-slate-400">On-time = completed on or before its due date. Progress = Complete ÷ tasks not in Backlog.</p>
    </div>
  );
}

function Throughput({ tasks, bs, title }: { tasks: Task[]; bs: { label: string; from: string; to: string }[]; title: string }) {
  const rows = bs.map((b) => ({
    ...b,
    done: tasks.filter((t) => between(day(t.completedAt), b.from, b.to)).length,
    added: tasks.filter((t) => between(day(t.createdAt ?? t.startedAt), b.from, b.to)).length,
  }));
  const max = Math.max(4, ...rows.map((r) => Math.max(r.done, r.added)));
  const h = (v: number) => `${Math.max((v / max) * 100, v ? 4 : 1.5)}%`;
  const dense = rows.length > 8;
  return (
    <figure className="m-0 flex min-w-0 flex-col rounded-2xl border border-[#f1e4ef] bg-white p-5">
      <Head
        icon={P.chart}
        title="Throughput"
        sub={title}
        right={
          <span className="flex gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-violet-700" />Completed</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-pink-300" />Added</span>
          </span>
        }
      />
      <div className="relative h-56" role="img" aria-label={`Tasks per period: ${rows.map((r) => `${r.label} ${r.done} completed, ${r.added} added`).join("; ")}`}>
        <div className="absolute inset-x-0 bottom-6 top-0 flex flex-col justify-between" aria-hidden="true">
          {[max, Math.round(max / 2), 0].map((v) => (
            <div key={v} className="relative ml-6 h-px bg-[#f1edf5]"><span className="absolute -left-6 -top-2 w-4 text-right text-[11px] leading-4 text-slate-400">{v}</span></div>
          ))}
        </div>
        <div className="relative ml-6 grid h-full gap-1.5 pb-6 sm:gap-3" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
          {rows.map((r, i) => (
            <div key={r.from} className="relative flex h-full flex-col justify-end" title={`${r.label}: ${r.done} completed, ${r.added} added`}>
              <div className="flex h-full items-end justify-center gap-0.5 sm:gap-1">
                <span className={`w-1/2 max-w-[22px] rounded-t-md ${r.done ? "bg-violet-700" : "bg-[#e5e1ef]"}`} style={{ height: h(r.done) }} />
                <span className={`w-1/2 max-w-[22px] rounded-t-md ${r.added ? "bg-pink-300" : "bg-[#f3eef3]"}`} style={{ height: h(r.added) }} />
              </div>
              <span className={`absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-500 ${dense && i % 2 !== (rows.length - 1) % 2 ? "hidden md:inline" : ""}`}>{r.label}</span>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-auto pt-4 text-sm text-slate-600">
        <b className="text-slate-900">{rows.reduce((n, r) => n + r.done, 0)} completed</b> and {rows.reduce((n, r) => n + r.added, 0)} added in this period
      </figcaption>
    </figure>
  );
}

function StatusBar({ tasks }: { tasks: Task[] }) {
  const parts = STATUS.map(([s, c]) => ({ s, c, n: tasks.filter((t) => t.status === s).length }));
  const total = parts.reduce((a, p) => a + p.n, 0);
  if (!total) return <Empty>No tasks yet.</Empty>;
  return (
    <>
      <div className="flex h-7 overflow-hidden rounded-lg" role="img" aria-label={parts.map((p) => `${p.s} ${p.n}`).join(", ")}>
        {parts.filter((p) => p.n).map((p) => (
          <span key={p.s} title={`${p.s}: ${p.n}`} className="flex min-w-[22px] items-center justify-center text-[11px] font-semibold text-white" style={{ width: `${(p.n / total) * 100}%`, background: p.c }}>{p.n}</span>
        ))}
      </div>
      <ul className="mt-4 space-y-2.5">
        {parts.map((p) => (
          <li key={p.s} className="flex items-center gap-2.5 text-sm">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.c }} />
            {p.s}
            <span className="ml-auto text-xs text-slate-400">{Math.round((p.n / total) * 100)}%</span>
            <b className="w-6 text-right font-semibold tabular-nums">{p.n}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

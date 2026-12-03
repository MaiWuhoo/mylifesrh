"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton, COL_STYLE, Donut, DueChip, PrioChip } from "@/components/portal/bits";
import { usePortal } from "@/components/portal/PortalProvider";
import { WeekBars, weeklyDone } from "@/components/interns";
import { fmt, safeUrl, today } from "@/lib/format";
import { colOf, countdown, PORTAL_COLS } from "@/lib/portal";
import type { Task } from "@/lib/types";

const card = "rounded-[18px] border border-[#e3efec] bg-white p-5";
const P = {
  chart: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  pie: "M12 3a9 9 0 1 0 9 9h-9z M14 3.3A9 9 0 0 1 20.7 10H14z",
  tasks: "M4 4h16v16H4zM8 12l3 3 5-6",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
};
const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] flex-none text-teal-600" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const Head = ({ icon, title, sub, right }: { icon: string; title: string; sub?: string; right?: React.ReactNode }) => (
  <div className="mb-3 flex items-start gap-2.5">
    <span className="mt-0.5"><Svg d={icon} /></span>
    <span className="min-w-0 flex-1"><b className="block text-lg font-semibold leading-tight">{title}</b>{sub && <span className="text-xs text-slate-500">{sub}</span>}</span>
    {right}
  </div>
);
/** Open tasks first by what to do next: in progress, then due date. */
const nextUp = (a: Task, b: Task) => {
  const r = (t: Task) => (t.status === "In Progress" ? 0 : t.status === "Active" || t.status === "Backlog" ? 1 : 2);
  return r(a) - r(b) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
};

export default function PortalHome() {
  const { view, tasks, href } = usePortal();
  if (!view) return null;
  const cd = countdown(view);
  const open = tasks.filter((t) => t.status !== "Complete").sort(nextUp);
  const done = tasks.filter((t) => t.status === "Complete");
  const onTime = done.filter((t) => t.dueDate && (t.submittedAt || t.completedAt || "").slice(0, 10) <= t.dueDate).length;
  const timed = done.filter((t) => t.dueDate).length;
  const weeks = weeklyDone(tasks, view.startDate, today(), 12);
  const upcoming = open.filter((t) => t.dueDate && t.dueDate >= today() && t.status !== "In Review").sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, 4);
  const onb = view.onboarding;
  const onbDone = onb.filter((o) => o.done).length;
  const projects = view.projects.map((p) => p.name).join(" + ");

  return (
    <div className="space-y-5">
      <section className="grid items-center gap-5 rounded-[20px] bg-[#e6f6f2] p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight text-[#1e1b3a] sm:text-[34px]">
            Welcome back, <span className="text-teal-600">{view.short}</span><span className="text-teal-600">_</span>
          </h1>
          <p className="mt-2 text-[15px] text-[#4b4769]">{[view.role && `${view.role} Intern`, projects, `Mentor: ${view.mentorName}`].filter(Boolean).join(" · ")}</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-[#4b4769]"><Svg d={P.cal} />{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <div className="rounded-2xl bg-white p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-teal-700">INTERNSHIP COUNTDOWN</p>
          <p className="mt-1 flex items-end gap-2"><b className="text-5xl font-bold leading-none text-teal-700">{cd.left}</b><span className="pb-1 text-sm leading-tight"><b className="block">days left</b><span className="text-xs text-slate-500">until {fmt(view.endDate)}</span></span></p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[[cd.weeks, "weeks"], [cd.days, "days"], [cd.work, "working days"]].map(([n, l]) => (
              <span key={l} className="rounded-xl bg-[#f0f7f5] py-2"><b className="block text-lg leading-tight">{n}</b><span className="text-[11px] text-slate-500">{l}</span></span>
            ))}
          </div>
          <div className="mt-3 flex justify-between text-xs"><span>Week {cd.week} of {cd.weeksTotal}</span><b>{cd.pct}% done</b></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#d6ece7]"><div className="h-full rounded-full bg-teal-600" style={{ width: `${cd.pct}%` }} /></div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-500"><span>Started {fmt(view.startDate)}</span><span>Ends {fmt(view.endDate)}</span></div>
        </div>
      </section>

      <section aria-label="My tasks by status" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PORTAL_COLS.map(([c, l]) => (
          <Link key={c} href={href("/portal/tasks")} className={`flex items-center gap-3 rounded-2xl border border-[#e3efec] bg-white px-4 py-4 hover:border-teal-300`}>
            <span className={`h-3 w-3 flex-none rounded-full ${COL_STYLE[c].dot}`} />
            <span className="min-w-0"><span className="block text-[13px] text-slate-600">{l}</span><b className="text-[26px] font-bold leading-tight">{tasks.filter((t) => colOf(t) === c).length}</b></span>
          </Link>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={`${card} min-w-0`}>
          <Head icon={P.chart} title="Tasks completed" sub="Per week since you started" />
          <WeekBars weeks={weeks} color="bg-teal-600" height="h-44" />
          <p className="mt-3 text-sm text-slate-600"><b className="text-slate-900">{done.length} tasks done</b> so far{timed ? ` · ${onTime} of ${timed} finished on time` : ""}</p>
        </section>
        <section className={`${card} min-w-0`}>
          <Head icon={P.pie} title="My task status" sub="All tasks assigned to you" />
          <Donut tasks={tasks} />
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <section className={card}>
            <Head icon={P.tasks} title="My tasks" sub={`Assigned by ${view.mentorName}`} right={<Link href={href("/portal/tasks")} className="text-sm font-medium text-teal-700 hover:underline">All tasks →</Link>} />
            {open.length ? (
              <ul className="divide-y divide-[#eef2f1]">
                {open.slice(0, 4).map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5"><PrioChip p={t.priority} /><DueChip t={t} /></span>
                      <Link href={href(`/portal/tasks?task=${t.id}`)} className="mt-1 block font-medium hover:underline">{t.title}</Link>
                      {t.notes && <span className="block truncate text-xs text-slate-500">{t.notes}</span>}
                      {t.links.length > 0 && (
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {t.links.map((l, n) => <a key={n} href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" className="rounded-md bg-[#f0f7f5] px-2 py-0.5 text-[11px] font-semibold text-[#1e1b3a] hover:bg-teal-100">{l.type} ↗</a>)}
                        </span>
                      )}
                    </span>
                    <ActionButton t={t} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-sm text-slate-500">No open tasks. Nice work! Your mentor will assign the next one.</p>
            )}
          </section>
          {onb.length > 0 && (
            <section className={card}>
              <Head icon={P.check} title="Onboarding" sub={`${onbDone} of ${onb.length} done`} />
              <div className="h-2 overflow-hidden rounded-full bg-[#eef2f1]"><div className="h-full rounded-full bg-green-600" style={{ width: `${Math.round((onbDone / onb.length) * 100)}%` }} /></div>
              <ul className="mt-2 divide-y divide-[#eef2f1]">
                {onb.filter((o) => !o.done).slice(0, 4).map((o) => (
                  <li key={o.id} className="flex min-h-[44px] items-center gap-3 text-sm">
                    <span className="h-4 w-4 flex-none rounded border-[1.5px] border-[#c4bfe3]" aria-hidden="true" />
                    {o.url ? <a href={safeUrl(o.url)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:underline">{o.title} ↗</a> : <span className="min-w-0 flex-1 truncate">{o.title}</span>}
                    <span className="text-xs text-slate-400">{o.stage}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-500">Your mentor ticks these off with you.</p>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          <MiniCalendar tasks={open} />
          <section className={card}>
            <h2 className="mb-2 text-lg font-semibold">Coming up</h2>
            {upcoming.length ? (
              <ul className="divide-y divide-[#eef2f1]">
                {upcoming.map((t) => {
                  const d = new Date(t.dueDate + "T00:00:00");
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-2.5">
                      <span className="w-11 flex-none rounded-lg bg-[#f0f7f5] py-1 text-center leading-tight"><b className="block text-lg">{d.getDate()}</b><span className="text-[10px] uppercase text-slate-500">{d.toLocaleDateString("en-GB", { month: "short" })}</span></span>
                      <span className="min-w-0"><span className="block truncate text-sm font-medium">{t.title}</span><span className="text-xs text-slate-500">Task due</span></span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nothing due soon.</p>
            )}
          </section>
          {view.note && (
            <section className="rounded-[18px] bg-[#1e1b3a] p-5 text-white">
              <p className="text-[11px] font-bold tracking-[0.12em] text-[#b8b3d6]">NOTE FROM YOUR MENTOR</p>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{view.note}</p>
              {view.noteAt && <p className="mt-2 text-xs text-[#b8b3d6]">{new Date(view.noteAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</p>}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function MiniCalendar({ tasks }: { tasks: Task[] }) {
  const [off, setOff] = useState(0);
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const ym = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}`;
  const due = new Map<number, string[]>();
  for (const t of tasks) if (t.dueDate?.startsWith(ym)) { const d = +t.dueDate.slice(8, 10); due.set(d, [...(due.get(d) ?? []), t.title]); }
  const t0 = today();
  return (
    <section className={card}>
      <div className="mb-2 flex items-center">
        <h2 className="text-lg font-semibold">Calendar</h2>
        <span className="ml-auto flex items-center gap-1">
          <button onClick={() => setOff(off - 1)} aria-label="Previous month" className="h-8 w-8 rounded-lg hover:bg-[#f0f7f5]">‹</button>
          <b className="min-w-[120px] text-center text-sm font-semibold">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
          <button onClick={() => setOff(off + 1)} aria-label="Next month" className="h-8 w-8 rounded-lg hover:bg-[#f0f7f5]">›</button>
        </span>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-slate-500">{["M", "T", "W", "T", "F", "S", "S"].map((d, k) => <span key={k} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
        {Array.from({ length: lead }, (_, k) => <span key={`b${k}`} />)}
        {Array.from({ length: days }, (_, k) => {
          const d = k + 1;
          const iso = `${ym}-${String(d).padStart(2, "0")}`;
          const items = due.get(d);
          return (
            <span key={d} title={items?.join(", ")} className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full ${iso === t0 ? "bg-teal-600 font-semibold text-white" : ""}`}>
              {d}
              {items && <span className={`absolute bottom-0.5 h-1.5 w-1.5 rounded-full ${iso === t0 ? "bg-white" : "bg-teal-600"}`} />}
            </span>
          );
        })}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-full bg-teal-600" />Task due</p>
    </section>
  );
}

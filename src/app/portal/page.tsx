"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { WeekBars, weeklyDone } from "@/components/interns";
import { ActionButton, DueChip, PrioChip } from "@/components/portal/bits";
import { usePortal } from "@/components/portal/PortalProvider";
import { fmt, today } from "@/lib/format";
import { addDaysFrom, colOf, countdown, PORTAL_COLS } from "@/lib/portal";
import type { Task } from "@/lib/types";

const card = "min-w-0 rounded-[18px] border border-[#e3efec] bg-white p-5";
const P = {
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  chat: "M4 5h16v11H9l-5 4z",
  back: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-1",
  plus: "M12 5v14M5 12h14",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
};
const KPI: Record<string, { icon: string; tone: string; box: string }> = {
  todo: {
    icon: "M9 4h6v3H9zM6 6h12v15H6zM9 12h6M9 16h4",
    tone: "bg-[#f1f0f5] text-[#6b6889]",
    box: "border-[#e3efec] bg-[#f8fbfa]",
  },
  doing: {
    icon: "M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4",
    tone: "bg-teal-100 text-teal-700",
    box: "border-teal-200 bg-teal-50/60",
  },
  review: {
    icon: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    tone: "bg-sky-100 text-sky-700",
    box: "border-[#e3efec] bg-[#f8fbfa]",
  },
  done: {
    icon: "M5 12l5 5 9-10",
    tone: "bg-green-100 text-green-700",
    box: "border-[#e3efec] bg-[#f8fbfa]",
  },
};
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
function Head({
  title,
  sub,
  right,
}: {
  title: string;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="min-w-0 flex-1">
        <h2 className="text-[17px] font-semibold leading-tight">{title}</h2>
        {sub && <span className="text-xs text-slate-500">{sub}</span>}
      </span>
      {right}
    </div>
  );
}
const More = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link
    href={href}
    className="whitespace-nowrap text-[13px] font-semibold text-teal-700 hover:underline"
  >
    {children}
  </Link>
);
function rel(at: string) {
  const ms = Date.now() - new Date(at).getTime();
  if (!isFinite(ms)) return "";
  const m = Math.round(ms / 60000);
  if (m < 60) return m < 1 ? "just now" : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30
    ? `${d}d ago`
    : new Date(at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });
}
/** Open tasks by what to do next: in progress, then due date. */
const nextUp = (a: Task, b: Task) => {
  const r = (t: Task) =>
    t.status === "In Progress"
      ? 0
      : t.status === "Active" || t.status === "Backlog"
        ? 1
        : 2;
  return (
    r(a) - r(b) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")
  );
};

/** Simple drawing for the welcome banner: an intern coding at a desk. */
function DeskArt() {
  return (
    <svg
      role="img"
      aria-label="Intern working at a laptop with a lamp, books, a plant and a checklist board"
      viewBox="0 0 440 196"
      className="relative z-[1] hidden h-[196px] w-[440px] flex-none md:block"
    >
      <rect
        x="330"
        y="20"
        width="96"
        height="78"
        rx="8"
        fill="#fff"
        stroke="#0d9488"
        strokeWidth="3"
      />
      <path
        d="M344 40l5 5 8-9M344 60l5 5 8-9M344 80l5 5 8-9"
        stroke="#0d9488"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M366 42h44M366 62h44M366 82h30"
        stroke="#99c9c2"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="398"
        y="12"
        width="26"
        height="24"
        fill="#fde047"
        transform="rotate(6 411 24)"
      />
      <path
        d="M120 150V70M120 70l30-26"
        stroke="#1e293b"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M138 30l34 18-14 16z" fill="#1e293b" />
      <path d="M150 62l40 70h-80z" fill="#fde68a" opacity=".3" />
      <rect x="40" y="152" width="70" height="12" rx="3" fill="#0f766e" />
      <rect x="46" y="140" width="62" height="12" rx="3" fill="#e2e8f0" />
      <rect x="42" y="128" width="66" height="12" rx="3" fill="#14b8a6" />
      <rect x="62" y="104" width="26" height="24" rx="4" fill="#e2e8f0" />
      <path
        d="M75 104c-6-16 0-30 10-40M75 104c0-14 8-24 18-28M75 104c-10-10-14-22-10-32"
        stroke="#22c55e"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M85 64c6-2 10 2 8 8-6 2-10-2-8-8zM93 76c4-5 10-2 10 4-4 5-10 2-10-4zM65 72c-6-2-6-8 0-10 6 2 6 8 0 10z"
        fill="#4ade80"
      />
      <circle cx="292" cy="74" r="26" fill="#f2c9a5" />
      <path
        d="M266 70c0-22 14-34 30-32s26 14 22 30c-6-10-14-14-24-14s-20 4-28 16z"
        fill="#1e293b"
      />
      <path
        d="M262 76a30 30 0 0 1 60 0"
        stroke="#e2e8f0"
        strokeWidth="5"
        fill="none"
      />
      <rect x="256" y="72" width="10" height="18" rx="4" fill="#e2e8f0" />
      <rect x="318" y="72" width="10" height="18" rx="4" fill="#e2e8f0" />
      <circle cx="283" cy="78" r="2.4" fill="#1e293b" />
      <circle cx="301" cy="78" r="2.4" fill="#1e293b" />
      <path
        d="M284 88q8 6 16 0"
        stroke="#1e293b"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M244 196c0-52 20-86 48-86s48 34 48 86z" fill="#0d9488" />
      <path
        d="M276 112l16 20 16-20"
        stroke="#5eead4"
        strokeWidth="3"
        fill="none"
      />
      <rect
        x="180"
        y="104"
        width="120"
        height="78"
        rx="8"
        fill="#334155"
        stroke="#94a3b8"
        strokeWidth="3"
      />
      <path
        d="M228 128l-12 12 12 12M252 128l12 12-12 12M246 122l-12 36"
        stroke="#5eead4"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M160 184h160l-8 10H168z" fill="#94a3b8" />
    </svg>
  );
}

export default function PortalHome() {
  const { view, tasks, href } = usePortal();
  const [span, setSpan] = useState<"all" | "week">("all");
  if (!view) return null;
  const t0 = today();
  const cd = countdown(view);
  const open = tasks.filter((t) => t.status !== "Complete").sort(nextUp);
  const weeks = weeklyDone(tasks, view.startDate, t0, 8);
  const focus = open.filter((t) => t.status !== "In Review").slice(0, 3);
  const pn = (id: string | null) =>
    view.projects.find((p) => p.id === id)?.name ?? "";

  // This week = Monday to Sunday: tasks due in it, or done in it
  const dow = (new Date(t0 + "T00:00:00").getDay() + 6) % 7;
  const mon = addDaysFrom(t0, -dow);
  const sun = addDaysFrom(mon, 6);
  const inWeek = (t: Task) =>
    (!!t.dueDate && t.dueDate >= mon && t.dueDate <= sun) ||
    ((t.completedAt ?? "").slice(0, 10) >= mon &&
      (t.completedAt ?? "").slice(0, 10) <= sun);
  const kTasks = span === "week" ? tasks.filter(inWeek) : tasks;

  // Upcoming: due dates, events, milestones, internship end. Only the next 3.
  const n30 = addDaysFrom(t0, 30);
  const up = [
    ...open
      .filter(
        (t) =>
          t.dueDate &&
          t.dueDate >= t0 &&
          t.dueDate <= n30 &&
          t.status !== "In Review",
      )
      .map((t) => ({
        k: "t" + t.id,
        d: t.dueDate!,
        t: t.title,
        sub: `Task due · ${pn(t.projectId)}`,
        c: "bg-teal-500",
      })),
    ...view.events
      .filter((e) => e.date >= t0 && e.date <= n30)
      .map((e) => ({
        k: "e" + e.id,
        d: e.date,
        t: e.title,
        sub: [e.type, e.time].filter(Boolean).join(" · "),
        c:
          e.type === "Leave"
            ? "bg-green-500"
            : e.type === "Meeting"
              ? "bg-amber-500"
              : "bg-sky-500",
      })),
    ...view.projects.flatMap((p) =>
      (p.milestones ?? [])
        .filter((m) => {
          const d = m.end ?? m.start;
          return m.status !== "Completed" && !!d && d >= t0 && d <= n30;
        })
        .map((m) => ({
          k: "m" + p.id + m.id,
          d: (m.end ?? m.start)!,
          t: m.title,
          sub: `Milestone · ${p.name}`,
          c: "bg-violet-500",
        })),
    ),
    ...(view.endDate >= t0 && view.endDate <= n30
      ? [
          {
            k: "end",
            d: view.endDate,
            t: "Last day of internship",
            sub: "Internship ends",
            c: "bg-rose-500",
          },
        ]
      : []),
  ]
    .sort((a, b) => a.d.localeCompare(b.d))
    .slice(0, 3);

  // Recent updates on your tasks. Only the latest 3.
  const acts: {
    at: string;
    icon: string;
    k: string;
    t: string;
    c: string;
    id: string;
  }[] = [];
  for (const x of tasks) {
    if (x.createdAt)
      acts.push({
        at: x.createdAt,
        icon: P.plus,
        k: "New task:",
        t: x.title,
        c: "bg-violet-100 text-violet-700",
        id: x.id,
      });
    if (x.completedAt)
      acts.push({
        at: x.completedAt,
        icon: P.check,
        k: "Completed:",
        t: x.title,
        c: "bg-green-100 text-green-700",
        id: x.id,
      });
    for (const c of x.comments ?? [])
      if (c.by === "mentor")
        acts.push({
          at: c.at,
          icon: P.chat,
          k: `${view.mentorName} commented:`,
          t: c.t.slice(0, 80),
          c: "bg-sky-100 text-sky-700",
          id: x.id,
        });
    for (const e of x.extensions ?? [])
      if (e.decidedAt && e.status !== "pending")
        acts.push({
          at: e.decidedAt,
          icon: P.clock,
          k:
            e.status === "approved"
              ? "Extension approved:"
              : "Extension declined:",
          t: x.title,
          c:
            e.status === "approved"
              ? "bg-teal-100 text-teal-700"
              : "bg-rose-100 text-rose-700",
          id: x.id,
        });
  }
  acts.sort((a, b) => b.at.localeCompare(a.at));

  const ringC = 2 * Math.PI * 15;
  const projTotal = (p: (typeof view.projects)[number]) =>
    p.counts.done + p.counts.prog + p.counts.todo;

  return (
    <div className="space-y-4">
      <section className="relative flex min-h-[196px] items-center overflow-hidden rounded-[20px] border border-[#c9ece5] bg-[linear-gradient(100deg,#e6f7f4_0%,#d5f3ee_50%,#a7e9dd_100%)] px-6 py-6 sm:px-8 md:py-0">
        <svg
          aria-hidden="true"
          viewBox="0 0 1100 196"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <path
            d="M520 196C640 120 760 170 880 90S1060 20 1100 0V196z"
            fill="#14b8a6"
            opacity=".12"
          />
          <path
            d="M600 196C720 150 840 190 960 120S1080 70 1100 60V196z"
            fill="#5eead4"
            opacity=".12"
          />
        </svg>
        <div className="relative z-[1] min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight text-[#1e1b3a] sm:text-[34px]">
            Welcome back,
            <br />
            <span className="text-teal-600">{view.short}!</span>
          </h1>
          <p className="mt-2.5 text-[15px] text-[#3b3760]">
            {[
              view.role && `${view.role} Intern`,
              view.projects.map((p) => p.name).join(" + "),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#3b3760]">
            <Svg d={P.cal} className="h-4 w-4" />
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        <DeskArt />
      </section>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px]">
        <section className={`${card} lg:col-span-2`}>
          <Head
            title="Internship Overview"
            right={
              <label className="flex items-center gap-2 text-[13px]">
                <span className="sr-only">Show</span>
                <select
                  value={span}
                  onChange={(e) => setSpan(e.target.value as "all" | "week")}
                  className="min-h-[34px] rounded-[10px] border border-[#e3efec] bg-white px-2.5 text-[13px]"
                >
                  <option value="all">All tasks</option>
                  <option value="week">This week</option>
                </select>
              </label>
            }
          />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {PORTAL_COLS.map(([c, l]) => (
              <Link
                key={c}
                href={href("/portal/tasks")}
                className={`flex items-center gap-3 rounded-[14px] border p-3.5 hover:border-teal-300 ${KPI[c].box}`}
              >
                <span
                  className={`flex h-[42px] w-[42px] flex-none items-center justify-center rounded-xl ${KPI[c].tone}`}
                >
                  <Svg d={KPI[c].icon} />
                </span>
                <span className="min-w-0">
                  <b className="block text-[22px] leading-tight">
                    {kTasks.filter((t) => colOf(t) === c).length}
                  </b>
                  <span className="text-[13px] text-[#4b4769]">{l}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className={card}>
          <Head
            title="Internship Progress"
            right={
              <b className="whitespace-nowrap text-[13px]">
                Week {cd.week} of {cd.weeksTotal}
              </b>
            }
          />
          <div className="flex items-center gap-4">
            <div className="relative h-[110px] w-[110px] flex-none">
              <svg
                viewBox="0 0 36 36"
                className="h-[110px] w-[110px] -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="#e6f2ef"
                  strokeWidth="3.6"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke="#0d9488"
                  strokeWidth="3.6"
                  strokeDasharray={`${(cd.pct / 100) * ringC} ${ringC}`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex flex-col items-center justify-center">
                <b className="text-2xl">{cd.pct}%</b>
                <span className="text-[11px] text-slate-500">Overall</span>
              </span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-3 border-l border-[#e3efec] pl-4 text-[13px] text-[#4b4769]">
              <span>
                <b className="block text-base text-[#1e1b3a]">
                  {cd.left} days left
                </b>
                until {fmt(view.endDate)}
              </span>
              <span>
                <b className="block text-base text-[#1e1b3a]">
                  {cd.week} / {cd.weeksTotal} weeks
                </b>
                Internship duration
              </span>
            </div>
          </div>
        </section>

        <section className={card}>
          <Head title="My Progress" sub="Tasks completed per week" />
          <WeekBars weeks={weeks} color="bg-teal-500" height="h-32" />
        </section>

        <section className={card}>
          <Head
            title="My Projects"
            right={<More href={href("/portal/project")}>View all →</More>}
          />
          {view.projects.length ? (
            <ul className="space-y-2.5">
              {view.projects.map((p) => {
                const total = projTotal(p);
                const pp = total
                  ? Math.round((p.counts.done / total) * 100)
                  : 0;
                return (
                  <li key={p.id}>
                    <Link
                      href={href(`/portal/project?p=${p.id}`)}
                      className="flex items-start gap-3 rounded-[14px] border border-[#e3efec] bg-[#f8fbfa] px-3.5 py-3 hover:border-teal-300"
                    >
                      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                        <Svg d={P.layers} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <b className="min-w-0 text-sm leading-snug">
                            {p.name}
                          </b>
                          <span className="flex-none rounded-md bg-green-100 px-1.5 py-0.5 text-[11px] font-bold text-green-700">
                            ● {p.phase}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {[p.role, p.versionLive && `Live ${p.versionLive}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <span className="mt-1.5 flex items-center gap-2">
                          <span className="h-1.5 flex-1 rounded-full bg-[#eef3f2]">
                            <span
                              className="block h-1.5 rounded-full bg-teal-600"
                              style={{ width: `${pp}%` }}
                            />
                          </span>
                          <b className="text-xs">{pp}%</b>
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              No project yet. Your mentor will add you to one.
            </p>
          )}
        </section>

        <section className={card}>
          <Head
            title="Today's Focus"
            right={<More href={href("/portal/tasks")}>All tasks →</More>}
          />
          {focus.length ? (
            <ul className="space-y-2">
              {focus.map((t) => {
                const ck = t.checklist ?? [];
                return (
                  <li
                    key={t.id}
                    className="rounded-xl border border-[#e3efec] bg-[#f8fbfa] p-3"
                  >
                    <Link
                      href={href(`/portal/tasks?task=${t.id}`)}
                      className="block text-sm font-semibold hover:underline"
                    >
                      {t.title}
                    </Link>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <PrioChip p={t.priority} />
                      <DueChip t={t} />
                      {ck.length > 0 && (
                        <span className="rounded-md bg-[#f1f0f5] px-1.5 py-0.5 text-[11px] font-semibold text-[#4b4769]">
                          ☑ {ck.filter((c) => c.done).length}/{ck.length}
                        </span>
                      )}
                    </span>
                    <div className="mt-2">
                      <ActionButton t={t} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl bg-[#f0f7f5] px-3 py-4 text-sm text-slate-600">
              No open tasks. Nice work! Your mentor will assign the next one.
            </p>
          )}
        </section>

        <section className={card}>
          <Head
            title="Upcoming"
            sub="Next 3 key dates"
            right={<More href={href("/portal/calendar")}>Calendar →</More>}
          />
          {up.length ? (
            <ul className="space-y-3">
              {up.map((u) => (
                <li key={u.k} className="flex items-center gap-3">
                  <span className="w-12 flex-none rounded-xl border border-[#e3efec] bg-[#f8fbfa] py-1.5 text-center leading-tight">
                    <b className="block text-lg">{+u.d.slice(8)}</b>
                    <span className="text-[10px] font-bold uppercase text-teal-600">
                      {new Date(u.d + "T00:00:00").toLocaleDateString("en-GB", {
                        month: "short",
                      })}
                    </span>
                  </span>
                  <span
                    className={`h-2.5 w-2.5 flex-none rounded-full ${u.c}`}
                  />
                  <span className="min-w-0">
                    <b className="block truncate text-sm font-semibold">
                      {u.t}
                    </b>
                    <span className="block truncate text-xs text-slate-500">
                      {u.sub}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              Nothing in the next 30 days.
            </p>
          )}
        </section>

        <section className={`${card} lg:col-span-2`}>
          <Head
            title="Recent Updates"
            sub="Latest 3 updates on your tasks"
            right={<More href={href("/portal/tasks")}>View all →</More>}
          />
          {acts.length ? (
            <ul className="space-y-2">
              {acts.slice(0, 3).map((a, k) => (
                <li key={k}>
                  <Link
                    href={href(`/portal/tasks?task=${a.id}`)}
                    className="flex items-center gap-3 rounded-xl border border-[#e3efec] bg-[#f8fbfa] px-3.5 py-2.5 hover:border-teal-300"
                  >
                    <span
                      className={`flex h-7 w-7 flex-none items-center justify-center rounded-lg ${a.c}`}
                    >
                      <Svg d={a.icon} className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      <b>{a.k}</b> {a.t}
                    </span>
                    <span className="whitespace-nowrap text-xs text-slate-500">
                      {rel(a.at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nothing yet.</p>
          )}
        </section>

        {view.note && (
          <section className="rounded-[18px] bg-[#1e1b3a] p-5 text-white lg:col-span-2 xl:col-span-3">
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#b8b3d6]">
              NOTE FROM YOUR MENTOR
            </p>
            <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">
              {view.note}
            </p>
            {view.noteAt && (
              <p className="mt-2 text-xs text-[#b8b3d6]">
                {new Date(view.noteAt).toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                })}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

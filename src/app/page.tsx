"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { calItems } from "@/components/calendar";
import { pendingExt } from "@/lib/extensions";
import { periodInfo } from "@/components/interns";
import { sortProjects } from "@/components/projects";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useTaskActions } from "@/components/tasks";
import { addDays, overdue, projectIdsOf, shortName, today } from "@/lib/format";
import type { Task } from "@/lib/types";

/* ------------------------------ small pieces ------------------------------ */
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
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  todo: "M4 4h16v16H4z",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  pause: "M9 5v14M15 5v14",
  alert: "M12 3 2 21h20zM12 10v4M12 17h.01",
  bang: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v6M12 16h.01",
  target:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  plus: "M12 5v14M5 12h14",
  doc: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6",
  userPlus:
    "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21a7 7 0 0 1 14 0M19 8v6M16 11h6",
  ext: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  rocket:
    "M5 15c-1 1-2 4-2 6 2 0 5-1 6-2M9 15l-3-3c2-5 6-9 14-9 0 8-4 12-9 14zM15 9h.01",
  review:
    "M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11",
  hourglass:
    "M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  pin: "M9 4h6l-1 6 4 3v2H6v-2l4-3zM12 15v6",
};
const card = "min-w-0 rounded-2xl border border-[#efe9f3] bg-white p-5";
function Head({
  icon,
  cls,
  title,
  sub,
  right,
}: {
  icon: string;
  cls: string;
  title: ReactNode;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span
        className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${cls}`}
      >
        <Svg d={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-bold leading-tight text-[#1e1b3a]">
          {title}
        </h2>
        {sub && <p className="text-[13px] text-[#4b4769]">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
const More = ({
  href,
  children = "View all →",
}: {
  href: string;
  children?: ReactNode;
}) => (
  <Link
    href={href}
    className="whitespace-nowrap text-sm font-semibold text-pink-600 hover:underline"
  >
    {children}
  </Link>
);
/** "2h ago", "3d ago" for a full timestamp. */
function rel(at: string) {
  const ms = Date.now() - new Date(at).getTime();
  if (!isFinite(ms)) return "";
  const m = Math.round(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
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

/* ------------------------------ page ------------------------------ */
export default function HomePage() {
  const { db } = useData();
  const { user } = useAuth();
  const { openTask } = useTaskActions();
  const router = useRouter();
  const t = db.tasks;
  const t0 = today();
  const nameOf = (id: string | null) => {
    const i = id ? db.interns.find((x) => x.id === id) : undefined;
    return i ? shortName(i) : "You";
  };
  const pn = (id: string | null) =>
    db.projects.find((p) => p.id === id)?.name ?? "";
  const first =
    (db.profile[0]?.name || user?.name || "").trim().split(/\s+/)[0] || "there";

  // KPIs
  const cnt = (s: Task["status"]) => t.filter((x) => x.status === s).length;
  const done = cnt("Complete");
  const todo = cnt("Backlog") + cnt("Active");
  const modules = db.projects.reduce((n, p) => n + (p.modules?.length ?? 0), 0);
  const kpis: [string, number, string, string, string][] = [
    [
      "Projects",
      db.projects.length,
      I.layers,
      "bg-pink-100 text-pink-600",
      "/projects",
    ],
    ["Modules", modules, I.grid, "bg-blue-100 text-blue-600", "/projects"],
    ["Completed Tasks", done, I.check, "bg-green-100 text-green-600", "/tasks"],
    ["To Do", todo, I.todo, "bg-sky-100 text-sky-600", "/tasks"],
    [
      "In Progress",
      cnt("In Progress"),
      I.bolt,
      "bg-violet-100 text-violet-600",
      "/tasks",
    ],
    [
      "On Hold",
      cnt("On Hold"),
      I.pause,
      "bg-amber-100 text-amber-600",
      "/tasks",
    ],
    [
      "Overdue",
      t.filter(overdue).length,
      I.alert,
      "bg-rose-100 text-rose-600",
      "/tasks",
    ],
  ];
  const donut: [string, number, string][] = [
    ["Completed", done, "#22c55e"],
    ["In Progress", cnt("In Progress"), "#a855f7"],
    ["To Do", todo, "#3b82f6"],
    ["On Hold", cnt("On Hold"), "#ec4899"],
  ];
  const pct = t.length ? Math.round((done / t.length) * 100) : 0;

  // Need attention: people waiting on you
  const active = db.interns.filter((i) => i.status !== "Completed");
  const review = t.filter((x) => x.status === "In Review" && !!x.internId);
  const odIntern = t.filter((x) => overdue(x) && !!x.internId);
  const ending = active.filter((i) => {
    const l = periodInfo(i).left;
    return l >= 0 && l <= 30;
  });
  const noPortal = active.filter((i) => !i.portal || i.portal.status === "off");
  const exts = t.filter((x) => x.status !== "Complete" && pendingExt(x));
  const draftReport = [...db.reports]
    .filter((r) => r.status === "draft")
    .sort((a, b) => b.meeting.localeCompare(a.meeting))[0];
  const attn: [string, string, number, string, string, string][] = (
    [
      [
        I.review,
        "Intern tasks waiting for review",
        review.length,
        review
          .slice(0, 2)
          .map((x) => `${nameOf(x.internId)}: ${x.title}`)
          .join(" · "),
        review.length === 1 ? `/interns/review/${review[0].id}` : "/interns",
        "bg-pink-100 text-pink-700",
      ],
      [
        I.list,
        draftReport
          ? `Week ${draftReport.week} report is ready`
          : "Weekly report",
        draftReport ? 1 : 0,
        "Please review before your meeting",
        draftReport ? `/reports/${draftReport.id}` : "/reports",
        "bg-violet-100 text-violet-700",
      ],
      [
        I.hourglass,
        "Extension requests",
        exts.length,
        exts
          .slice(0, 2)
          .map((x) => `${nameOf(x.internId)}: ${x.title}`)
          .join(" · "),
        exts[0] ? `/tasks?ext=${exts[0].id}` : "/tasks",
        "bg-amber-100 text-amber-700",
      ],
      [
        I.alert,
        "Intern tasks overdue",
        odIntern.length,
        odIntern
          .slice(0, 2)
          .map((x) => `${nameOf(x.internId)}: ${x.title}`)
          .join(" · "),
        "/tasks",
        "bg-rose-100 text-rose-700",
      ],
      [
        I.hourglass,
        "Internship ending soon",
        ending.length,
        ending
          .map((i) => `${shortName(i)} · ${periodInfo(i).left} days`)
          .join(" · "),
        ending.length === 1 ? `/interns/${ending[0].id}` : "/interns",
        "bg-amber-100 text-amber-700",
      ],
      [
        I.mail,
        "Not invited to the portal yet",
        noPortal.length,
        noPortal.map((i) => shortName(i)).join(", "),
        noPortal.length === 1 ? `/interns/${noPortal[0].id}` : "/interns",
        "bg-sky-100 text-sky-700",
      ],
    ] as [string, string, number, string, string, string][]
  ).filter((a) => a[2] > 0);
  const attnTotal = attn.reduce((s, a) => s + a[2], 0);

  // Upcoming (next 7 days)
  const up = calItems(db, { task: () => {}, event: () => {} })
    .filter((i) => !i.done && i.date >= t0 && i.date <= addDays(7))
    .sort((a, b) =>
      (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")),
    )
    .slice(0, 3);
  const dot: Record<string, string> = {
    task: "bg-blue-500",
    due: "bg-rose-600",
    ms: "bg-purple-600",
    meet: "bg-amber-500",
    other: "bg-sky-500",
    leave: "bg-green-500",
    intern: "bg-teal-500",
  };

  // Projects
  const projects = sortProjects(db.projects).map((p) => {
    const pt = t.filter((x) => x.projectId === p.id && x.status !== "Backlog");
    const d = pt.filter((x) => x.status === "Complete").length;
    return {
      p,
      pct: pt.length ? Math.round((d / pt.length) * 100) : 0,
      open: pt.length - d,
      total: pt.length,
    };
  });

  // Interns
  const interns = active
    .map((i) => {
      const it = t.filter((x) => x.internId === i.id);
      const d = it.filter((x) => x.status === "Complete").length;
      return {
        i,
        pct: it.length ? Math.round((d / it.length) * 100) : 0,
        left: periodInfo(i).left,
        proj: projectIdsOf(i).map(pn).filter(Boolean).join(", ") || "—",
      };
    })
    .sort((a, b) => a.left - b.left);

  // Recent activity, from your tasks
  const acts: {
    at: string;
    t: string;
    sub: string;
    c: string;
    href?: string;
  }[] = [];
  for (const x of t) {
    const who = nameOf(x.internId);
    if (x.completedAt)
      acts.push({
        at: x.completedAt,
        t: `${who === "You" ? "You" : who} completed "${x.title}"`,
        sub: pn(x.projectId),
        c: "bg-green-500",
      });
    if (x.submittedAt && x.status === "In Review")
      acts.push({
        at: x.submittedAt,
        t: `${who} submitted "${x.title}" for review`,
        sub: pn(x.projectId),
        c: "bg-pink-500",
        href: `/interns/review/${x.id}`,
      });
    for (const c of x.comments ?? [])
      if (c.by !== "mentor")
        acts.push({
          at: c.at,
          t: `${nameOf(c.by)} commented on "${x.title}"`,
          sub: c.t.slice(0, 80),
          c: "bg-sky-500",
        });
    if (x.internId && x.createdAt)
      acts.push({
        at: x.createdAt,
        t: `Task assigned to ${who}: "${x.title}"`,
        sub: pn(x.projectId),
        c: "bg-violet-500",
      });
  }
  acts.sort((a, b) => b.at.localeCompare(a.at));

  const firstP = projects[0]?.p;
  const quick: [string, string, () => void][] = [
    [I.plus, "Create Task", () => openTask()],
    [
      I.layers,
      "Add Module",
      () =>
        router.push(
          firstP ? `/projects/${firstP.id}?tab=modules` : "/projects",
        ),
    ],
    [
      I.doc,
      "Add Documentation",
      () =>
        router.push(firstP ? `/projects/${firstP.id}?tab=docs` : "/projects"),
    ],
    [I.userPlus, "Invite Intern", () => router.push("/interns")],
    [I.cal, "Open Calendar", () => router.push("/calendar")],
    [I.ext, "Open Links", () => router.push("/links")],
  ];

  const total = t.length;
  const R = 52;
  const C = 2 * Math.PI * R;
  let off = 0;
  const showP = projects.slice(0, 5);

  return (
    <div className="space-y-4">
      <header className="relative flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            Welcome back, <span className="text-pink-600">{first}!</span> 👋
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Here&apos;s what&apos;s happening with your projects and interns
            today.
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#4b4769]">
            <Svg d={I.cal} className="h-4 w-4 text-pink-600" />
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        <Desk />
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.45fr)] xl:gap-2.5">
        {kpis.map(([l, n, d, cls, href]) => (
          <Link
            key={l}
            href={href}
            className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#efe9f3] bg-white p-3.5 hover:shadow-sm xl:gap-2 xl:p-2.5 2xl:gap-3 2xl:p-3.5"
          >
            <span
              className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl xl:h-9 xl:w-9 2xl:h-11 2xl:w-11 ${cls}`}
            >
              <Svg d={d} className="h-[22px] w-[22px]" />
            </span>
            <span className="min-w-0">
              <b className="block text-2xl leading-tight text-[#1e1b3a]">{n}</b>
              <span className="block text-[13px] leading-tight text-[#4b4769] xl:text-xs 2xl:text-[13px]">
                {l}
              </span>
            </span>
          </Link>
        ))}
        <div className="flex flex-col justify-center rounded-2xl border border-[#efe9f3] bg-white p-3.5 sm:col-span-2 lg:col-span-1">
          <b className="text-sm">Overall Completion</b>
          <span className="mt-1 flex items-center gap-3">
            <b className="text-2xl text-pink-600">{pct}%</b>
            <span className="h-2 flex-1 rounded-full bg-slate-100">
              <span
                className="block h-2 rounded-full bg-pink-600"
                style={{ width: `${pct}%` }}
              />
            </span>
          </span>
          <span className="mt-0.5 text-xs text-[#4b4769]">
            {done} of {total} tasks completed
          </span>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className={card}>
          <Head
            icon={I.layers}
            cls="bg-pink-100 text-pink-600"
            title="Project Progress"
            right={<More href="/projects">View projects →</More>}
          />
          {showP.length ? (
            <ul className="space-y-3 px-1 pt-1">
              {showP.map(({ p, pct: pp, open, total: tt }) => (
                <li key={p.id}>
                  <Link
                    href={`/projects/${p.id}`}
                    title={`${tt - open} of ${tt} tasks done`}
                    className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_48px] items-center gap-4 rounded-lg py-1 hover:bg-slate-50"
                  >
                    <b className="truncate text-[15px] uppercase">{p.name}</b>
                    <span className="h-2.5 rounded-full bg-slate-100">
                      <span
                        className="block h-2.5 rounded-full bg-pink-600"
                        style={{ width: `${pp}%` }}
                      />
                    </span>
                    <b className="text-right text-[15px]">{pp}%</b>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No projects yet.</p>
          )}
        </section>

        <section className={card}>
          <Head
            icon={I.check}
            cls="bg-slate-100 text-slate-700"
            title="Task Overview"
          />
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
            <div className="relative h-[150px] w-[150px] flex-none">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="18"
                />
                {total > 0 &&
                  donut.map(([l, n, c]) => {
                    const len = (n / total) * C;
                    const el = (
                      <circle
                        key={l}
                        cx="70"
                        cy="70"
                        r={R}
                        fill="none"
                        stroke={c}
                        strokeWidth="18"
                        strokeDasharray={`${len} ${C - len}`}
                        strokeDashoffset={-off}
                      />
                    );
                    off += len;
                    return el;
                  })}
              </svg>
              <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
                <b className="text-3xl text-[#1e1b3a]">{total}</b>
                <span className="text-sm font-semibold text-[#4b4769]">
                  Tasks
                </span>
              </span>
            </div>
            <ul className="min-w-[220px] space-y-2.5">
              {donut.map(([l, n, c]) => (
                <li key={l} className="flex items-center gap-3 text-[15px]">
                  <span
                    className="h-3 w-3 flex-none rounded-full"
                    style={{ background: c }}
                  />
                  <span className="flex-1">{l}</span>
                  <b className="w-8 text-right">{n}</b>
                  <span className="w-14 text-right text-[#4b4769]">
                    ({total ? Math.round((n / total) * 100) : 0}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <section className={card}>
          <Head
            icon={I.alert}
            cls="bg-rose-100 text-rose-600"
            title={
              <>
                Need Attention{" "}
                {attnTotal > 0 && (
                  <span className="ml-1 rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                    {attnTotal}
                  </span>
                )}
              </>
            }
          />
          {attn.length ? (
            <div className="divide-y divide-[#f3eff6]">
              {attn.slice(0, 3).map(([d, title, n, sub, href, cls]) => (
                <Link
                  key={title}
                  href={href}
                  className="flex min-h-[52px] items-center gap-3 px-1 py-2 hover:bg-slate-50"
                >
                  <span
                    className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${cls}`}
                  >
                    <Svg d={d} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">
                      {title}
                      {n > 1 && <span className="text-slate-500"> ({n})</span>}
                    </span>
                    {sub && (
                      <span className="block truncate text-xs text-slate-500">
                        {sub}
                      </span>
                    )}
                  </span>
                  <span className="text-lg text-slate-400">›</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-green-50 px-3 py-4 text-sm text-green-800">
              Nothing waiting on you. 🎉
            </p>
          )}
        </section>

        <section className={card}>
          <Head
            icon={I.cal}
            cls="bg-violet-100 text-violet-600"
            title="Upcoming"
            sub="Next 7 days."
            right={<More href="/calendar">View calendar →</More>}
          />
          {up.length ? (
            <ul className="space-y-1">
              {up.map((u) => (
                <li key={u.key}>
                  <Link
                    href={u.href ?? "/calendar"}
                    className="flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-slate-50"
                  >
                    <span className="w-11 flex-none rounded-lg bg-slate-100 py-1 text-center leading-tight">
                      <b className="block text-base">{+u.date.slice(8)}</b>
                      <span className="text-[10px] font-semibold uppercase text-slate-500">
                        {new Date(u.date + "T00:00:00").toLocaleDateString(
                          "en-GB",
                          { month: "short" },
                        )}
                      </span>
                    </span>
                    <span
                      className={`h-2.5 w-2.5 flex-none rounded-full ${dot[u.kind]}`}
                    />
                    <span className="min-w-0">
                      <b className="block truncate text-sm font-semibold">
                        {u.title}
                      </b>
                      <span className="block truncate text-xs text-slate-500">
                        {u.meta}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              Nothing in the next 7 days.
            </p>
          )}
        </section>

        <section className={`${card} lg:col-span-2 xl:col-span-1`}>
          <Head
            icon={I.pulse}
            cls="bg-sky-100 text-sky-600"
            title="Recent Activities"
            sub="Latest updates across your projects and interns."
          />
          {acts.length ? (
            <ul className="divide-y divide-[#f3eff6]">
              {acts.slice(0, 3).map((a, k) => {
                const inner = (
                  <>
                    <span
                      className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${a.c}`}
                    />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm font-semibold">
                        {a.t}
                      </b>
                      {a.sub && (
                        <span className="block truncate text-xs text-slate-500">
                          {a.sub}
                        </span>
                      )}
                    </span>
                    <span className="whitespace-nowrap text-xs text-slate-500">
                      {rel(a.at)}
                    </span>
                  </>
                );
                return (
                  <li key={k}>
                    {a.href ? (
                      <Link
                        href={a.href}
                        className="flex items-start gap-3 py-2.5 hover:bg-slate-50/60"
                      >
                        {inner}
                      </Link>
                    ) : (
                      <div className="flex items-start gap-3 py-2.5">
                        {inner}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No activity yet.</p>
          )}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={card}>
          <Head
            icon={I.users}
            cls="bg-pink-100 text-pink-600"
            title="Interns Overview"
            right={<More href="/interns" />}
          />
          {interns.length ? (
            <ul className="space-y-2">
              {interns.slice(0, 4).map(({ i, pct: ip, proj, left }) => (
                <li key={i.id}>
                  <Link
                    href={`/interns/${i.id}`}
                    className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-slate-50"
                  >
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#4b4769] text-sm font-bold text-white">
                      {shortName(i).charAt(0).toUpperCase()}
                    </span>
                    <span className="w-36 min-w-0 flex-none sm:w-44">
                      <b className="block truncate text-[15px]">
                        {shortName(i)}
                      </b>
                      <span className="block truncate text-xs text-slate-500">
                        {proj}
                        {left >= 0 && left <= 30
                          ? ` · ends in ${left} days`
                          : ""}
                      </span>
                    </span>
                    <span className="h-2.5 min-w-0 flex-1 rounded-full bg-slate-100">
                      <span
                        className="block h-2.5 rounded-full bg-emerald-500"
                        style={{ width: `${ip}%` }}
                      />
                    </span>
                    <b className="w-12 text-right text-[15px]">{ip}%</b>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No active interns.</p>
          )}
        </section>

        <section className={card}>
          <Head
            icon={I.rocket}
            cls="bg-pink-100 text-pink-600"
            title="Quick Actions"
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {quick.map(([d, l, fn]) => (
              <button
                key={l}
                type="button"
                onClick={fn}
                className="flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-pink-50 px-3 text-sm font-semibold text-[#1e1b3a] hover:bg-pink-100"
              >
                <span className="text-pink-600">
                  <Svg d={d} className="h-5 w-5" />
                </span>
                {l}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Small desk drawing for the greeting (decoration only). */
function Desk() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 340 120"
      className="pointer-events-none absolute right-0 top-[-10px] hidden h-[118px] w-[340px] lg:block"
    >
      <ellipse cx="200" cy="96" rx="140" ry="22" fill="#fce7f3" />
      <circle cx="120" cy="74" r="26" fill="#fdf2f8" />
      <circle cx="300" cy="40" r="22" fill="#fdf2f8" />
      <circle cx="275" cy="52" r="16" fill="#fdf2f8" />
      <path
        d="M120 104h200"
        stroke="#f9a8d4"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="168"
        y="22"
        width="100"
        height="66"
        rx="8"
        fill="#ede9fe"
        stroke="#4c1d95"
        strokeWidth="3"
      />
      <rect x="176" y="30" width="84" height="50" rx="4" fill="#8b5cf6" />
      <path
        d="M208 46l-10 9 10 9M228 46l10 9-10 9M222 42l-8 26"
        stroke="#fff"
        strokeWidth="3.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M156 92h124l-8 10H164z"
        fill="#c4b5fd"
        stroke="#4c1d95"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect
        x="130"
        y="72"
        width="24"
        height="26"
        rx="5"
        fill="#f9a8d4"
        stroke="#9d174d"
        strokeWidth="2.5"
      />
      <path
        d="M154 78c8 0 8 12 0 12"
        stroke="#9d174d"
        strokeWidth="2.5"
        fill="none"
      />
      <path
        d="M140 66c-3-5 3-7 0-12M146 66c-3-5 3-7 0-12"
        stroke="#f9a8d4"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="286" y="80" width="40" height="8" rx="2" fill="#f472b6" />
      <rect x="282" y="88" width="46" height="9" rx="2" fill="#fbcfe8" />
      <path
        d="M296 80c-6-20-2-36 8-46M304 80c0-18 8-32 20-38M300 80c-12-12-16-26-14-36"
        stroke="#65a30d"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M304 34c6-2 10 2 8 8-6 2-10-2-8-8zM324 42c4-4 10-2 10 4-4 4-10 2-10-4zM286 44c-6-2-6-8 0-10 6 2 6 8 0 10z"
        fill="#84cc16"
      />
    </svg>
  );
}

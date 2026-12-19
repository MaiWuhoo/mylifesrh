"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  currentVersion,
  projectMilestones,
  versionGroups,
} from "@/lib/milestones";
import { internEmail, mentorDisplayName, sendNotify } from "@/lib/notify";
import {
  daysLeft,
  fmt,
  onProject,
  overdue,
  roleOn,
  shortName,
  today,
  uid,
} from "@/lib/format";
import type { Intern, Project, Release, TeamMeta } from "@/lib/types";
import { useAuth } from "./providers/AuthProvider";
import { useData } from "./providers/DataProvider";
import { useRo } from "./providers/ReadOnly";
import { useUi } from "./providers/UiProvider";

/* ------------------------------ pieces ------------------------------ */
export const PSvg = ({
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
export const PIC = {
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  tasks:
    "M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  crown: "M3 8l4 4 5-7 5 7 4-4-2 11H5z",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  rocket:
    "M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3 0 6 3 6 6-2 4-6 7-9 8l-5-5c1-3 4-7 8-9zM15 9h.01",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  pause: "M9 5v14M15 5v14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
};
const card = "min-w-0 rounded-2xl border border-[#efe9f3] bg-white p-5";
export function Box({
  title,
  sub,
  right,
  children,
  className = "",
}: {
  title: ReactNode;
  sub?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${card} ${className}`}>
      <div className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-tight">{title}</h2>
          {sub && <p className="text-[13px] text-[#4b4769]">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}
export function Kpi({
  d,
  n,
  label,
  cls,
}: {
  d: string;
  n: ReactNode;
  label: string;
  cls: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#efe9f3] bg-white p-4">
      <span
        className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${cls}`}
      >
        <PSvg d={d} />
      </span>
      <span className="min-w-0">
        <b className="block text-2xl leading-none">{n}</b>
        <span className="text-[13px] text-[#4b4769]">{label}</span>
      </span>
    </div>
  );
}
function rel(at?: string) {
  if (!at) return "";
  const ms = Date.now() - new Date(at).getTime();
  const m = Math.round(ms / 60000);
  if (!isFinite(m)) return "";
  if (m < 60) return m < 1 ? "just now" : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : fmt(at.slice(0, 10));
}
const initial = (s: string) => s.trim().charAt(0).toUpperCase() || "?";

/** Interns on the project, with their role and team details. */
export function teamOf(p: Project, interns: Intern[]) {
  return interns
    .filter((i) => onProject(i, p.id))
    .map((i) => {
      const meta = p.team?.find((m) => m.internId === i.id);
      return {
        i,
        role: roleOn(i, p.id) || i.role || "Developer",
        joined: meta?.joined || i.startDate || "",
        resp: meta?.responsibilities ?? [],
        active: i.status !== "Completed",
      };
    });
}

/* ------------------------------ hero ------------------------------ */
export function ProjectHero({
  p,
  members,
  roleLabel,
  onEdit,
  onVersion,
}: {
  p: Project;
  members: number;
  /** "Your role" text when it differs from the project's (intern portal). */
  roleLabel?: string;
  /** Left out in the intern portal (read only). */
  onEdit?: () => void;
  onVersion?: () => void;
}) {
  return (
    <section className="flex flex-wrap items-center gap-5 rounded-[20px] bg-gradient-to-r from-[#221c46] via-[#2b2156] to-[#4a1f4f] px-5 py-5 text-white sm:px-7">
      <span className="flex h-16 w-16 flex-none items-center justify-center rounded-2xl bg-pink-500 text-white shadow-lg">
        <PSvg d={PIC.layers} className="h-8 w-8" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-bold">{p.name}</h1>
          {p.versionLive && (
            <span className="rounded-md bg-green-500 px-2 py-0.5 text-xs font-bold text-white">
              Live
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-[#d6d2ec]">
          Your role: <b className="text-white">{roleLabel || p.role}</b> · Team:{" "}
          <b className="text-white">
            {members} {members === 1 ? "member" : "members"}
          </b>
        </p>
      </div>
      <button
        type="button"
        onClick={onVersion}
        disabled={!onVersion}
        title={onVersion ? "Update version" : undefined}
        className="rounded-xl px-3 py-2 text-left text-sm enabled:hover:bg-white/10 disabled:cursor-default"
      >
        <span className="block text-xs text-[#b9b3d6]">Project Version</span>
        <span className="block">
          Live: <b>{p.versionLive || "—"}</b>
        </span>
        <span className="block">
          Staging: <b>{p.versionStaging || "—"}</b>
        </span>
      </button>
      <div className="px-3 text-sm">
        <span className="block text-xs text-[#b9b3d6]">Project Status</span>
        <span className="mt-1 inline-block rounded-full bg-green-500 px-3 py-0.5 text-xs font-bold">
          {p.phase}
        </span>
      </div>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="min-h-[42px] rounded-xl bg-white px-4 text-sm font-semibold text-[#1e1b3a] hover:bg-pink-50"
        >
          Edit project
        </button>
      )}
    </section>
  );
}

/* ------------------------------ overview ------------------------------ */
export function OverviewTab({
  p,
  goTab,
  timeline,
}: {
  p: Project;
  goTab: (t: string) => void;
  /** Shown under the numbers (the intern's current timeline). */
  timeline?: ReactNode;
}) {
  const { db } = useData();
  const ro = useRo();
  const ts = db.tasks.filter((t) => t.projectId === p.id);
  const counted = ts.filter((t) => t.status !== "Backlog");
  const done = counted.filter((t) => t.status === "Complete").length;
  const prog = counted.filter(
    (t) => t.status === "In Progress" || t.status === "In Review",
  ).length;
  const todo = counted.length - done - prog;
  const pct = counted.length ? Math.round((done / counted.length) * 100) : 0;
  const od = ts.filter(overdue);
  const hold = ts.filter((t) => t.status === "On Hold").length;
  const activeN = ts.filter(
    (t) => t.status === "Active" || t.status === "In Progress",
  ).length;
  const ms = projectMilestones(p, db.tasks);
  const cur = currentVersion(versionGroups(ms));
  const lateMs = (cur?.items ?? []).filter((m) => m.overdue).length;
  const health =
    od.length > 2 || lateMs
      ? [
          "At risk",
          "Some tasks or milestones are late.",
          "bg-red-100 text-red-700",
        ]
      : od.length
        ? [
            "Needs attention",
            `${od.length} overdue ${od.length === 1 ? "task" : "tasks"}.`,
            "bg-amber-100 text-amber-800",
          ]
        : [
            "On Track",
            "Project is progressing as planned.",
            "bg-green-100 text-green-700",
          ];
  const mods = p.modules.map((m) => {
    const ids = new Set(m.subs.map((x) => x.id));
    const mt = ts.filter(
      (t) => t.subId && ids.has(t.subId) && t.status !== "Backlog",
    );
    const d = mt.filter((t) => t.status === "Complete").length;
    return {
      m,
      pct: mt.length ? Math.round((d / mt.length) * 100) : 0,
      n: mt.length,
    };
  });
  const due = ts
    .filter((t) => t.status !== "Complete" && t.dueDate)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 3);
  const nameOf = (id: string | null) => {
    const i = id ? db.interns.find((x) => x.id === id) : undefined;
    return i
      ? ro.on && i.id === ro.me
        ? "You"
        : shortName(i)
      : ro.on
        ? db.profile[0]?.name || "Mentor"
        : "You";
  };
  const acts: { at: string; t: string; c: string }[] = [];
  for (const t of ts) {
    if (t.completedAt)
      acts.push({
        at: t.completedAt,
        t: `${nameOf(t.internId)} completed: ${t.title}`,
        c: "bg-green-500",
      });
    if (t.submittedAt && t.status === "In Review")
      acts.push({
        at: t.submittedAt,
        t: `${nameOf(t.internId)} sent for review: ${t.title}`,
        c: "bg-pink-500",
      });
    if (t.createdAt)
      acts.push({
        at: t.createdAt,
        t: `New task${t.internId ? ` for ${nameOf(t.internId)}` : ""}: ${t.title}`,
        c: "bg-violet-500",
      });
  }
  acts.sort((a, b) => b.at.localeCompare(a.at));
  const team = teamOf(p, db.interns).filter((x) => x.active);
  const C = 2 * Math.PI * 15.9;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          d={PIC.layers}
          n={p.modules.length}
          label="Total Modules"
          cls="bg-pink-100 text-pink-700"
        />
        <Kpi
          d={PIC.tasks}
          n={ts.length}
          label="Total Tasks"
          cls="bg-violet-100 text-violet-700"
        />
        <Kpi
          d={PIC.check}
          n={done}
          label="Completed Tasks"
          cls="bg-green-100 text-green-700"
        />
        <Kpi
          d={PIC.alert}
          n={od.length}
          label="Overdue Tasks"
          cls="bg-amber-100 text-amber-700"
        />
      </div>
      {p.blocker && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          ⚠ <b>Blocker:</b> {p.blocker}
        </p>
      )}
      {timeline}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Box title="Project Health">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <b className="text-4xl">{pct}%</b>
              <span className="block text-sm text-slate-600">
                Project Progress
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span
                className={`mt-0.5 rounded-full px-2.5 py-1 text-xs font-bold ${health[2]}`}
              >
                {health[0]}
              </span>
              <span className="max-w-[220px] text-sm text-slate-600">
                {health[1]}
              </span>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                [
                  PIC.tasks,
                  activeN,
                  "Active Tasks",
                  "bg-violet-50 text-violet-700",
                ],
                [PIC.pause, hold, "On Hold", "bg-amber-50 text-amber-700"],
                [PIC.alert, od.length, "Overdue", "bg-red-50 text-red-700"],
              ] as const
            ).map(([d, n, l, cls]) => (
              <div key={l} className={`rounded-xl p-3 ${cls}`}>
                <PSvg d={d} className="h-4 w-4" />
                <b className="mt-1 block text-xl">{n}</b>
                <span className="text-xs">{l}</span>
              </div>
            ))}
          </div>
        </Box>
        <Box
          title="Progress Summary"
          right={
            <button
              type="button"
              onClick={() => goTab("modules")}
              className="text-sm font-semibold text-pink-600 hover:underline"
            >
              View modules →
            </button>
          }
        >
          <div className="grid items-center gap-5 sm:grid-cols-[150px_minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="relative mx-auto h-36 w-36">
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
                <circle
                  cx="18"
                  cy="18"
                  r="15.9"
                  fill="none"
                  stroke="#ec4899"
                  strokeWidth="3.6"
                  strokeDasharray={`${(pct / 100) * C} ${C}`}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute inset-0 flex flex-col items-center justify-center">
                <b className="text-2xl">{pct}%</b>
                <span className="text-[11px] text-slate-500">Completed</span>
              </span>
            </div>
            <ul className="space-y-2 text-sm">
              {(
                [
                  ["bg-pink-500", "Completed", done],
                  ["bg-violet-500", "In Progress", prog],
                  ["bg-slate-300", "To Do", todo],
                ] as const
              ).map(([c, l, n]) => (
                <li key={l} className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${c}`} />
                  <span className="flex-1">{l}</span>
                  <b>
                    {n} (
                    {counted.length
                      ? Math.round((n / counted.length) * 100)
                      : 0}
                    %)
                  </b>
                </li>
              ))}
            </ul>
            <div>
              <p className="mb-1.5 text-sm font-semibold">Module Completion</p>
              {mods.length ? (
                mods.slice(0, 6).map((x) => (
                  <div
                    key={x.m.id}
                    className="flex items-center gap-2 py-1 text-xs"
                  >
                    <span className="w-24 truncate">{x.m.name}</span>
                    <span className="h-1.5 flex-1 rounded-full bg-slate-100">
                      <span
                        className="block h-1.5 rounded-full bg-pink-500"
                        style={{ width: `${x.pct}%` }}
                      />
                    </span>
                    <b className="w-9 text-right">{x.n ? `${x.pct}%` : "—"}</b>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">No modules yet.</p>
              )}
            </div>
          </div>
        </Box>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Box
          title="Recent Activity"
          right={
            <button
              type="button"
              onClick={() => goTab("tasks")}
              className="text-sm font-semibold text-pink-600 hover:underline"
            >
              View tasks →
            </button>
          }
        >
          {acts.length ? (
            <ul className="space-y-2.5">
              {acts.slice(0, 5).map((a, k) => (
                <li key={k} className="flex items-start gap-3 text-sm">
                  <span
                    className={`mt-1.5 h-2 w-2 flex-none rounded-full ${a.c}`}
                  />
                  <span className="w-16 flex-none text-xs text-slate-500">
                    {rel(a.at)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{a.t}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No activity yet.</p>
          )}
        </Box>
        <Box
          title="Upcoming Deadlines"
          right={
            <Link
              href={`${ro.base}/calendar`}
              className="text-sm font-semibold text-pink-600 hover:underline"
            >
              View calendar →
            </Link>
          }
        >
          {due.length ? (
            <ul className="space-y-2">
              {due.map((t) => {
                const l = daysLeft(t.dueDate) ?? 0;
                return (
                  <li key={t.id} className="flex items-center gap-3">
                    <span className="w-11 flex-none rounded-lg bg-slate-100 py-1 text-center leading-tight">
                      <b className="block">{+t.dueDate!.slice(8)}</b>
                      <span className="text-[10px] uppercase text-slate-500">
                        {new Date(t.dueDate + "T00:00:00").toLocaleDateString(
                          "en-GB",
                          { month: "short" },
                        )}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm">{t.title}</b>
                      <span
                        className={`text-xs ${l < 0 ? "text-red-600" : "text-slate-500"}`}
                      >
                        {l < 0
                          ? `${-l} days overdue`
                          : l === 0
                            ? "Due today"
                            : `Due in ${l} days`}
                      </span>
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${t.priority === "High" ? "bg-red-50 text-red-700" : t.priority === "Medium" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}
                    >
                      {t.priority}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nothing due.</p>
          )}
        </Box>
      </div>
      <section className={`${card} flex flex-wrap items-center gap-3`}>
        <b className="mr-2">
          {ro.on
            ? `Your Team (${team.length})`
            : `Assigned Interns (${team.length})`}
        </b>
        {team.map((x) => (
          <Link
            key={x.i.id}
            href={ro.on ? "#" : `/interns/${x.i.id}`}
            onClick={ro.on ? (e) => e.preventDefault() : undefined}
            className="flex items-center gap-2 rounded-xl border border-[#f3eff6] px-3 py-2 hover:bg-slate-50"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1e1b3a] text-xs font-bold text-white">
              {initial(shortName(x.i))}
            </span>
            <span>
              <b className="block text-sm">{shortName(x.i)}</b>
              <span className="text-xs text-slate-500">{x.role} Intern</span>
            </span>
          </Link>
        ))}
        {!team.length && (
          <span className="text-sm text-slate-500">
            No interns on this project yet.
          </span>
        )}
        <button
          type="button"
          onClick={() => goTab("team")}
          className="ml-auto min-h-[40px] rounded-xl border border-pink-300 px-4 text-sm font-semibold text-pink-700 hover:bg-pink-50"
        >
          {ro.on ? "See team" : "Manage Team"}
        </button>
      </section>
    </div>
  );
}

/* ------------------------------ deployment ------------------------------ */
// export function DeploymentTab({
//   p,
//   save,
// }: {
//   p: Project;
//   save: (d: Partial<Project>) => Promise<void>;
// }) {
//   const { db } = useData();
//   const ro = useRo();
//   const { openModal, closeModal, toast, confirm } = useUi();
//   const rel = [...(p.releases ?? [])].sort((a, b) =>
//     b.date.localeCompare(a.date),
//   );
//   const last = (env: Release["env"]) =>
//     rel.find((r) => r.env === env && r.result === "Success");
//   const cur = currentVersion(versionGroups(projectMilestones(p, db.tasks)));
//   const open = (r?: Release) =>
//     openModal(
//       <ReleaseForm
//         r={r}
//         p={p}
//         onCancel={closeModal}
//         onDelete={
//           r
//             ? async () => {
//                 if (
//                   await confirm(
//                     <>
//                       Delete the release log for <b>{r.version}</b>?
//                     </>,
//                   )
//                 ) {
//                   await save({
//                     releases: (p.releases ?? []).filter((x) => x.id !== r.id),
//                   });
//                   closeModal();
//                 }
//               }
//             : undefined
//         }
//         onSave={async (d, bump) => {
//           const list = r
//             ? (p.releases ?? []).map((x) =>
//                 x.id === r.id ? { ...d, id: r.id } : x,
//               )
//             : [...(p.releases ?? []), { ...d, id: uid() }];
//           await save({
//             releases: list,
//             ...(bump
//               ? d.env === "Live"
//                 ? { versionLive: d.version }
//                 : { versionStaging: d.version }
//               : {}),
//           });
//           closeModal();
//           toast(
//             bump
//               ? `Logged, and ${d.env} version set to ${d.version}`
//               : "Release logged",
//           );
//         }}
//       />,
//       { title: r ? "Edit release" : "Log release" },
//     );

//   return (
//     <div className="space-y-4">
//       <div className="flex flex-wrap items-start gap-3">
//         <div className="min-w-0 flex-1">
//           <h2 className="text-xl font-semibold">Deployment</h2>
//           <p className="text-sm text-[#4b4769]">
//             Environments, versions and release history for {p.name}.
//           </p>
//         </div>
//         {!ro.on && (
//           <button
//             type="button"
//             onClick={() => open()}
//             className="min-h-[42px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
//           >
//             + Log release
//           </button>
//         )}
//       </div>
//       <div className="grid gap-4 md:grid-cols-2">
//         {(
//           [
//             [
//               "Live",
//               p.versionLive,
//               "bg-green-100 text-green-700",
//               "Production",
//             ],
//             [
//               "Staging",
//               p.versionStaging,
//               "bg-orange-100 text-orange-700",
//               "For testing / UAT",
//             ],
//           ] as const
//         ).map(([env, ver, cls, sub]) => {
//           const l = last(env);
//           return (
//             <section key={env} className={card}>
//               <div className="flex items-center gap-3">
//                 <span
//                   className={`flex h-11 w-11 items-center justify-center rounded-xl ${cls}`}
//                 >
//                   <PSvg d={PIC.rocket} />
//                 </span>
//                 <div className="flex-1">
//                   <b className="block text-lg">{env}</b>
//                   <span className="text-xs text-slate-500">{sub}</span>
//                 </div>
//                 <code className="rounded-lg bg-slate-100 px-3 py-1 text-base font-bold">
//                   {ver || "—"}
//                 </code>
//               </div>
//               <p className="mt-3 text-sm text-slate-600">
//                 {l
//                   ? `Last release ${fmt(l.date)}${l.notes ? ` · ${l.notes}` : ""}`
//                   : "No release logged yet."}
//               </p>
//             </section>
//           );
//         })}
//       </div>
//       <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
//         <Box title="Release History">
//           {rel.length ? (
//             <div className="overflow-x-auto">
//               <table className="w-full min-w-[520px] text-sm">
//                 <thead>
//                   <tr className="text-left text-xs text-slate-500">
//                     <th className="pb-2 font-semibold">Version</th>
//                     <th className="pb-2 font-semibold">Environment</th>
//                     <th className="pb-2 font-semibold">Date</th>
//                     <th className="pb-2 font-semibold">Notes</th>
//                     <th className="pb-2 font-semibold">Result</th>
//                   </tr>
//                 </thead>
//                 <tbody className="divide-y divide-[#f3eff6]">
//                   {rel.map((r) => (
//                     <tr
//                       key={r.id}
//                       className={
//                         ro.on ? "" : "cursor-pointer hover:bg-slate-50"
//                       }
//                       onClick={ro.on ? undefined : () => open(r)}
//                     >
//                       <td className="py-2.5 pr-2 font-mono font-semibold">
//                         {r.version}
//                       </td>
//                       <td className="py-2.5 pr-2">
//                         <span
//                           className={`rounded-md px-2 py-0.5 text-xs font-semibold ${r.env === "Live" ? "bg-green-50 text-green-700" : "bg-orange-50 text-orange-700"}`}
//                         >
//                           {r.env}
//                         </span>
//                       </td>
//                       <td className="whitespace-nowrap py-2.5 pr-2">
//                         {fmt(r.date)}
//                       </td>
//                       <td className="max-w-[220px] truncate py-2.5 pr-2 text-slate-600">
//                         {r.notes || "—"}
//                       </td>
//                       <td
//                         className={`py-2.5 text-xs font-semibold ${r.result === "Success" ? "text-green-700" : "text-red-600"}`}
//                       >
//                         {r.result}
//                       </td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             </div>
//           ) : (
//             <p className="text-sm text-slate-500">
//               No releases yet. Use + Log release after you deploy.
//             </p>
//           )}
//         </Box>
//         <Box
//           title={`Before next release${cur?.label ? ` (${cur.label})` : ""}`}
//           sub="Milestones of the current version."
//         >
//           {cur?.items.length ? (
//             <ul className="space-y-2">
//               {cur.items.map((m) => (
//                 <li key={m.id} className="flex items-center gap-2.5 text-sm">
//                   <span
//                     className={`flex h-5 w-5 flex-none items-center justify-center rounded-md text-xs font-bold ${m.status === "Completed" ? "bg-green-500 text-white" : "border-2 border-slate-300"}`}
//                   >
//                     {m.status === "Completed" ? "✓" : ""}
//                   </span>
//                   <span
//                     className={`flex-1 ${m.status === "Completed" ? "text-slate-500 line-through" : ""}`}
//                   >
//                     {m.title}
//                   </span>
//                   {m.end && (
//                     <span
//                       className={`text-xs ${m.overdue ? "text-red-600" : "text-slate-500"}`}
//                     >
//                       {fmt(m.end)}
//                     </span>
//                   )}
//                 </li>
//               ))}
//             </ul>
//           ) : (
//             <p className="text-sm text-slate-500">
//               No milestones planned. Add them on the Timeline tab.
//             </p>
//           )}
//         </Box>
//       </div>
//     </div>
//   );
// }

function ReleaseForm({
  r,
  p,
  onSave,
  onCancel,
  onDelete,
}: {
  r?: Release;
  p: Project;
  onSave: (d: Omit<Release, "id">, bump: boolean) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState<Omit<Release, "id">>({
    version: r?.version ?? p.versionStaging ?? "",
    env: r?.env ?? "Staging",
    date: r?.date ?? today(),
    notes: r?.notes ?? "",
    result: r?.result ?? "Success",
  });
  const [bump, setBump] = useState(!r);
  const [busy, setBusy] = useState(false);
  const inp =
    "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(
        { ...f, version: f.version.trim(), notes: f.notes.trim() },
        bump && f.result === "Success",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Version
          <input
            required
            className={`${inp} mt-1 font-mono`}
            value={f.version}
            onChange={(e) => setF({ ...f, version: e.target.value })}
            placeholder="e.g. 3.4.0"
          />
        </label>
        <label className="block text-sm font-semibold">
          Date
          <input
            type="date"
            required
            className={`${inp} mt-1`}
            value={f.date}
            onChange={(e) => setF({ ...f, date: e.target.value })}
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <fieldset>
          <legend className="text-sm font-semibold">Environment</legend>
          <div className="mt-1 flex gap-2">
            {(["Staging", "Live"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={f.env === v}
                onClick={() => setF({ ...f, env: v })}
                className={`min-h-[40px] flex-1 rounded-xl border text-sm font-medium ${f.env === v ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200"}`}
              >
                {v}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Result</legend>
          <div className="mt-1 flex gap-2">
            {(["Success", "Rolled back"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={f.result === v}
                onClick={() => setF({ ...f, result: v })}
                className={`min-h-[40px] flex-1 rounded-xl border text-sm font-medium ${f.result === v ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200"}`}
              >
                {v}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <label className="block text-sm font-semibold">
        Notes
        <textarea
          rows={2}
          className={`${inp} mt-1 py-2`}
          value={f.notes}
          onChange={(e) => setF({ ...f, notes: e.target.value })}
          placeholder="What went out, anything to watch"
        />
      </label>
      {f.result === "Success" && (
        <label className="flex min-h-[40px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bump}
            onChange={(e) => setBump(e.target.checked)}
            className="h-4 w-4 accent-pink-600"
          />
          Also set the project&apos;s {f.env} version to{" "}
          <b>{f.version || "…"}</b>
        </label>
      )}
      <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="min-h-[44px] rounded-xl px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------ team ------------------------------ */
const ROLES = [
  "Full-stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "QA / Tester",
  "Co-mentor",
];
const short = (r: string) =>
  r.replace(/ Developer$/, "").replace("Full-stack", "Full-stack");

export function TeamTab({
  p,
  save,
}: {
  p: Project;
  save: (d: Partial<Project>) => Promise<void>;
}) {
  const { db, patch } = useData();
  const ro = useRo();
  const { user } = useAuth();
  const { openModal, closeModal, toast, confirm } = useUi();
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "owner" | "dev">("all");
  const team = teamOf(p, db.interns);
  const prof = db.profile[0];
  const meName = prof?.name || user?.name || "You";
  const me = {
    name: meName,
    email:
      prof?.email ||
      (!ro.on && user?.email !== "demo@local" ? user?.email : "") ||
      "",
    role: p.role === "PIC" ? "Project Owner / Mentor" : "Developer",
    joined: p.createdAt?.slice(0, 10) || "",
    resp:
      p.role === "PIC"
        ? [
            "Overall project governance",
            "Review & approval",
            "Project planning & tracking",
          ]
        : ["Development"],
  };
  const ql = q.trim().toLowerCase();
  const rows = team.filter(
    (x) =>
      f !== "owner" &&
      (!ql ||
        `${x.i.name} ${x.role} ${x.resp.join(" ")}`.toLowerCase().includes(ql)),
  );
  const showMe =
    (f === "all" || f === "owner") &&
    (!ql || `${me.name} ${me.role}`.toLowerCase().includes(ql));
  const activeN = team.filter((x) => x.active).length + 1;

  const openMember = (x?: (typeof team)[number]) =>
    openModal(
      <MemberForm
        p={p}
        member={
          x
            ? { internId: x.i.id, role: x.role, joined: x.joined, resp: x.resp }
            : undefined
        }
        candidates={db.interns.filter(
          (i) =>
            i.status !== "Completed" &&
            (!onProject(i, p.id) || i.id === x?.i.id),
        )}
        onCancel={closeModal}
        onSave={async (d, email) => {
          const i = db.interns.find((y) => y.id === d.internId);
          if (!i) return;
          // where the intern's role on this project lives
          if (!onProject(i, p.id)) {
            if (!i.projectId)
              await patch("interns", i.id, {
                projectId: p.id,
                role: short(d.role),
              });
            else
              await patch("interns", i.id, {
                moreProjects: [
                  ...(i.moreProjects ?? []),
                  { projectId: p.id, role: short(d.role) },
                ],
              });
          } else if (i.projectId === p.id)
            await patch("interns", i.id, { role: short(d.role) });
          else
            await patch("interns", i.id, {
              moreProjects: (i.moreProjects ?? []).map((m) =>
                m.projectId === p.id ? { ...m, role: short(d.role) } : m,
              ),
            });
          const meta: TeamMeta = {
            internId: i.id,
            joined: d.joined,
            responsibilities: d.resp,
          };
          await save({
            team: [...(p.team ?? []).filter((m) => m.internId !== i.id), meta],
          });
          closeModal();
          toast(x ? "Saved" : `${shortName(i)} added to ${p.name}`);
          if (email) {
            const to = internEmail(i);
            if (!to) return toast("Added. No email on file for this intern.");
            const r = await sendNotify({
              kind: "note",
              to,
              internName: shortName(i),
              mentorName: mentorDisplayName(meName),
              note: `You've been added to ${p.name} as ${d.role}.${d.resp.length ? `\n\nYou'll look after:\n- ${d.resp.join("\n- ")}` : ""}\n\nOpen My Project in your portal to see the modules, tasks and timeline.`,
            });
            toast(r.ok ? `Email sent to ${shortName(i)}` : r.message);
          }
        }}
      />,
      { title: x ? "Edit Member" : "Add Member", wide: true },
    );
  const remove = async (x: (typeof team)[number]) => {
    if (
      !(await confirm(
        <>
          Remove <b>{shortName(x.i)}</b> from {p.name}? Their tasks stay on the
          project.
        </>,
      ))
    )
      return;
    if (x.i.projectId === p.id)
      await patch("interns", x.i.id, {
        projectId: x.i.moreProjects?.[0]?.projectId ?? null,
        role: x.i.moreProjects?.[0]?.role ?? x.i.role,
        moreProjects: (x.i.moreProjects ?? []).slice(1),
      });
    else
      await patch("interns", x.i.id, {
        moreProjects: (x.i.moreProjects ?? []).filter(
          (m) => m.projectId !== p.id,
        ),
      });
    await save({ team: (p.team ?? []).filter((m) => m.internId !== x.i.id) });
    toast("Removed from the team");
  };
  const acts = db.tasks
    .filter((t) => t.projectId === p.id && t.internId)
    .flatMap((t) => [
      ...(t.completedAt
        ? [
            {
              at: t.completedAt,
              t: `${shortName(db.interns.find((i) => i.id === t.internId) ?? { name: "?" })} completed: ${t.title}`,
            },
          ]
        : []),
      ...(t.createdAt
        ? [{ at: t.createdAt, t: `${meName} assigned: ${t.title}` }]
        : []),
    ])
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <section className={card}>
          <div className="mb-4 flex flex-wrap items-start gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-pink-100 text-pink-700">
              <PSvg d={PIC.users} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold">Project Team</h2>
              <p className="text-sm text-[#4b4769]">
                Team members, roles and responsibilities for {p.name}.
              </p>
            </div>
            {!ro.on && (
              <button
                type="button"
                onClick={() => openMember()}
                className="min-h-[42px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
              >
                + Add Member
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              d={PIC.users}
              n={team.length + 1}
              label="Total Members"
              cls="bg-pink-100 text-pink-700"
            />
            <Kpi
              d={PIC.crown}
              n={1}
              label={
                p.role === "PIC" ? "Owner / PIC" : ro.on ? "Mentor" : "You"
              }
              cls="bg-violet-100 text-violet-700"
            />
            <Kpi
              d={PIC.code}
              n={team.length}
              label="Interns"
              cls="bg-sky-100 text-sky-700"
            />
            <Kpi
              d={PIC.check}
              n={activeN}
              label="Active Members"
              cls="bg-green-100 text-green-700"
            />
          </div>
        </section>
        <section className={card}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-lg font-semibold">Team Members</h2>
            <label className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#e7e1ee] px-3">
              <PSvg d={PIC.search} className="h-4 w-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search member…"
                aria-label="Search member"
                className="w-40 bg-transparent text-sm outline-none"
              />
            </label>
            <div
              role="group"
              aria-label="Filter"
              className="inline-flex rounded-xl border border-[#e7e1ee] p-[3px]"
            >
              {(
                [
                  ["all", "All"],
                  ["owner", "Owner"],
                  ["dev", "Interns"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={f === k}
                  onClick={() => setF(k)}
                  className={`min-h-[34px] rounded-[9px] px-3 text-[13px] font-medium ${f === k ? "bg-pink-50 text-pink-700" : "text-slate-600"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] table-fixed text-sm">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[17%]" />
                <col className="w-[27%]" />
                <col className="w-[12%]" />
                <col className="w-[9%]" />
                <col className="w-[11%]" />
              </colgroup>
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="pb-2 font-semibold">Member</th>
                  <th className="pb-2 font-semibold">Role</th>
                  <th className="pb-2 font-semibold">Responsibilities</th>
                  <th className="pb-2 font-semibold">Joined</th>
                  <th className="pb-2 font-semibold">Status</th>
                  <th className="pb-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f3eff6] align-top">
                {showMe && (
                  <tr>
                    <td className="py-3 pr-2">
                      <span className="flex items-start gap-2">
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#1e1b3a] text-xs font-bold text-white">
                          {initial(me.name)}
                        </span>
                        <span className="min-w-0">
                          <b className="block">
                            {me.name}{" "}
                            <span className="rounded bg-pink-100 px-1 text-[10px] font-bold text-pink-700">
                              {ro.on ? "Mentor" : "You"}
                            </span>
                          </b>
                          <span className="block break-all text-xs text-slate-500">
                            {me.email}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="py-3 pr-2">
                      <span className="inline-block rounded-md bg-pink-50 px-2 py-0.5 text-xs font-semibold text-pink-700">
                        {me.role}
                      </span>
                    </td>
                    <td className="py-3 pr-2">
                      <ul className="list-disc pl-4 text-xs text-slate-600">
                        {me.resp.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </td>
                    <td className="py-3 pr-2 text-xs">
                      {me.joined ? fmt(me.joined) : "—"}
                    </td>
                    <td className="py-3 pr-2">
                      <span className="rounded-md bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700">
                        Active
                      </span>
                    </td>
                    <td className="py-3" />
                  </tr>
                )}
                {rows.map((x) => (
                  <tr key={x.i.id}>
                    <td className="py-3 pr-2">
                      <Link
                        href={ro.on ? "#" : `/interns/${x.i.id}`}
                        onClick={ro.on ? (e) => e.preventDefault() : undefined}
                        className="flex items-start gap-2 hover:underline"
                      >
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                          {initial(shortName(x.i))}
                        </span>
                        <span className="min-w-0">
                          <b className="block">
                            {shortName(x.i)}
                            {ro.on && x.i.id === ro.me && (
                              <span className="ml-1 rounded bg-pink-100 px-1 text-[10px] font-bold text-pink-700">
                                You
                              </span>
                            )}
                          </b>
                          <span className="block break-all text-xs text-slate-500">
                            {internEmail(x.i)}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="py-3 pr-2">
                      <span className="inline-block rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">
                        {/Developer|Tester|mentor/i.test(x.role)
                          ? x.role
                          : `${x.role} Developer`}
                      </span>
                    </td>
                    <td className="py-3 pr-2">
                      {x.resp.length ? (
                        <ul className="list-disc pl-4 text-xs text-slate-600">
                          {x.resp.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      ) : ro.on ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openMember(x)}
                          className="text-xs font-medium text-pink-600 hover:underline"
                        >
                          + Add responsibilities
                        </button>
                      )}
                    </td>
                    <td className="py-3 pr-2 text-xs">
                      {x.joined ? fmt(x.joined) : "—"}
                    </td>
                    <td className="py-3 pr-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${x.active ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-600"}`}
                      >
                        {x.active ? "Active" : "Ended"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-3 text-right">
                      {!ro.on && (
                        <>
                          <button
                            type="button"
                            onClick={() => openMember(x)}
                            aria-label={`Edit ${shortName(x.i)}`}
                            className="h-9 w-9 rounded-lg hover:bg-slate-100"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(x)}
                            aria-label={`Remove ${shortName(x.i)}`}
                            className="h-9 w-9 rounded-lg text-red-600 hover:bg-red-50"
                          >
                            ✕
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!showMe && !rows.length && (
              <p className="py-4 text-sm text-slate-500">No members match.</p>
            )}
          </div>
        </section>
      </div>
      <aside className="space-y-4">
        <Box title="Team Structure">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-pink-50 px-2 py-1 text-sm font-semibold text-pink-700">
            &lt;/&gt; {p.name}
          </p>
          <ul className="ml-3 space-y-2 border-l-2 border-[#f3eff6] pl-3 text-sm">
            <li>
              <b>{me.name}</b>{" "}
              <span className="text-slate-500">({me.role})</span>
            </li>
            {team.map((x) => (
              <li key={x.i.id}>
                <b>{shortName(x.i)}</b>{" "}
                <span className="text-slate-500">({x.role})</span>
              </li>
            ))}
          </ul>
        </Box>
        <Box title="Roles & Access">
          <div className="space-y-2">
            <div className="rounded-xl border border-[#f3eff6] p-3">
              <b className="block text-sm">Project Owner / Mentor</b>
              <span className="text-xs text-slate-500">
                Full access: team, tasks, timeline, credentials and settings.
              </span>
            </div>
            <div className="rounded-xl border border-[#f3eff6] p-3">
              <b className="block text-sm">Developer (Intern)</b>
              <span className="text-xs text-slate-500">
                Sees modules, own tasks, timeline and documentation in their
                portal. Never credentials.
              </span>
            </div>
          </div>
        </Box>
        <Box title="Team Activity">
          {acts.length ? (
            <ul className="space-y-2">
              {acts.map((a, k) => (
                <li key={k} className="flex gap-2 text-xs">
                  <span className="w-14 flex-none text-slate-500">
                    {rel(a.at)}
                  </span>
                  <span className="min-w-0 flex-1">{a.t}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No activity yet.</p>
          )}
        </Box>
      </aside>
    </div>
  );
}

function MemberForm({
  p,
  member,
  candidates,
  onSave,
  onCancel,
}: {
  p: Project;
  member?: { internId: string; role: string; joined: string; resp: string[] };
  candidates: Intern[];
  onSave: (
    d: { internId: string; role: string; joined: string; resp: string[] },
    email: boolean,
  ) => Promise<void>;
  onCancel: () => void;
}) {
  const fullRole = (r: string) =>
    !r
      ? "Full-stack Developer"
      : ROLES.includes(r)
        ? r
        : (ROLES.find((x) => x.startsWith(r)) ?? r);
  const [internId, setIntern] = useState(
    member?.internId ?? candidates[0]?.id ?? "",
  );
  const [role, setRole] = useState(
    fullRole(
      member?.role ??
        candidates.find((c) => c.id === (member?.internId ?? candidates[0]?.id))
          ?.role ??
        "",
    ),
  );
  const [joined, setJoined] = useState(member?.joined || today());
  const [resp, setResp] = useState<string[]>(member?.resp ?? []);
  const [next, setNext] = useState("");
  const [email, setEmail] = useState(!member);
  const [busy, setBusy] = useState(false);
  const inp =
    "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";
  const addResp = () => {
    const v = next.trim();
    if (v && !resp.includes(v)) setResp([...resp, v]);
    setNext("");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!internId) return;
    setBusy(true);
    try {
      await onSave(
        {
          internId,
          role,
          joined,
          resp: next.trim() ? [...resp, next.trim()] : resp,
        },
        email,
      );
    } finally {
      setBusy(false);
    }
  };
  if (!candidates.length)
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          Every active intern is already on {p.name}. Add a new intern on the
          Interns page first.
        </p>
        <div className="flex justify-end gap-2">
          <Link
            href="/interns"
            className="min-h-[44px] rounded-xl bg-pink-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Go to Interns
          </Link>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    );
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="-mt-2 text-sm text-slate-500">
        {member
          ? `Change their role on ${p.name}.`
          : `Add someone to the ${p.name} team.`}
      </p>
      <label className="block text-sm font-semibold">
        Member
        <select
          disabled={!!member}
          className={`${inp} mt-1`}
          value={internId}
          onChange={(e) => setIntern(e.target.value)}
        >
          {candidates.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-normal text-slate-500">
          From your Interns list
        </span>
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Role</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={role === r}
              onClick={() => setRole(r)}
              className={`min-h-[38px] rounded-xl border px-3 text-[13px] font-medium ${role === r ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200"}`}
            >
              {r}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-semibold sm:w-1/2">
        Joined on
        <input
          type="date"
          className={`${inp} mt-1`}
          value={joined}
          onChange={(e) => setJoined(e.target.value)}
        />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Responsibilities</legend>
        <ul className="mt-1 space-y-1">
          {resp.map((r) => (
            <li
              key={r}
              className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm"
            >
              <span className="flex-1">{r}</span>
              <button
                type="button"
                aria-label={`Remove ${r}`}
                onClick={() => setResp(resp.filter((x) => x !== r))}
                className="h-7 w-7 rounded text-slate-500 hover:bg-slate-200"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-1.5 flex gap-2">
          <input
            className={inp}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            onKeyDown={(e) =>
              e.key === "Enter" && (e.preventDefault(), addResp())
            }
            placeholder="e.g. Report module APIs"
          />
          <button
            type="button"
            onClick={addResp}
            className="min-h-[44px] whitespace-nowrap rounded-xl border border-pink-300 px-3 text-sm font-semibold text-pink-700 hover:bg-pink-50"
          >
            + Add
          </button>
        </div>
      </fieldset>
      <label className="flex min-h-[44px] items-center gap-3 rounded-xl bg-slate-50 px-3 text-sm">
        <input
          type="checkbox"
          checked={email}
          onChange={(e) => setEmail(e.target.checked)}
          className="h-4 w-4 accent-pink-600"
        />
        <span>
          <b>Email them about it</b>{" "}
          <span className="text-slate-500">
            Sends a short note with their role.
          </span>
        </span>
      </label>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Saving…" : member ? "Save" : "Add Member"}
        </button>
      </div>
    </form>
  );
}

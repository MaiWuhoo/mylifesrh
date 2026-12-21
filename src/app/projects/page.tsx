"use client";

import Link from "next/link";
import { useState } from "react";
import { sortProjects, useProjectForm } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { fmt, isActive, onProject, overdue, shortName } from "@/lib/format";
import type { Project } from "@/lib/types";

const ICONS = [
  {
    wrap: "bg-pink-100 text-pink-600",
    d: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  },
  {
    wrap: "bg-violet-100 text-violet-700",
    d: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  },
  {
    wrap: "bg-indigo-100 text-indigo-600",
    d: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
  },
  {
    wrap: "bg-emerald-100 text-emerald-600",
    d: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  },
];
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
type F = "all" | "live" | "prog" | "hold";
const fOf = (p: Project): F =>
  p.phase === "On Hold"
    ? "hold"
    : p.phase === "Live" || p.phase === "Maintenance"
      ? "live"
      : "prog";
const PHASE: Record<string, string> = {
  Live: "bg-green-100 text-green-700",
  Maintenance: "bg-teal-100 text-teal-700",
  Development: "bg-blue-100 text-blue-700",
  "Testing/UAT": "bg-violet-100 text-violet-700",
  Planning: "bg-slate-100 text-slate-600",
  "On Hold": "bg-amber-100 text-amber-800",
};

export default function ProjectsPage() {
  const { db } = useData();
  const openProject = useProjectForm();
  const [f, setF] = useState<F>("all");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const ps = sortProjects(db.projects);
  const ql = q.trim().toLowerCase();
  const rows = ps.map((p, n) => {
    const ts = db.tasks.filter((t) => t.projectId === p.id);
    const counted = ts.filter((t) => t.status !== "Backlog");
    const pct = counted.length
      ? Math.round(
          (counted.filter((t) => t.status === "Complete").length /
            counted.length) *
            100,
        )
      : 0;
    const team = db.interns.filter(
      (i) => onProject(i, p.id) && i.status !== "Completed",
    );
    const last = [p.updatedAt, ...ts.map((t) => t.updatedAt)]
      .filter(Boolean)
      .sort()
      .pop();
    return {
      p,
      n,
      ts,
      pct,
      active: ts.filter(isActive).length,
      over: ts.filter(overdue).length,
      team,
      last,
    };
  });
  const list = rows.filter(
    (r) =>
      (f === "all" || fOf(r.p) === f) &&
      (!ql || `${r.p.name} ${r.p.fullName ?? ""}`.toLowerCase().includes(ql)),
  );
  const cnt = (k: F) => rows.filter((r) => fOf(r.p) === k).length;
  const totalMods = ps.reduce((n, p) => n + p.modules.length, 0);
  const activeTasks = rows.reduce((n, r) => n + r.active, 0);
  const overN = rows.reduce((n, r) => n + r.over, 0);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            Projects<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Manage, monitor and oversee all ongoing projects.
          </p>
        </div>
        <label className="flex min-h-[44px] min-w-[220px] items-center gap-2 rounded-xl border border-[#e7e1ee] bg-white px-3">
          <Svg
            d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5"
            className="h-4 w-4 text-slate-400"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search project…"
            aria-label="Search project"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => openProject()}
          className="min-h-[44px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
        >
          + New Project
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            [
              "M4 6h16v12H4z",
              rows.filter((r) => r.p.phase !== "On Hold").length,
              "Active Projects",
              "bg-pink-100 text-pink-600",
            ],
            [
              ICONS[2].d,
              totalMods,
              "Total Modules",
              "bg-violet-100 text-violet-700",
            ],
            [
              "M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11",
              activeTasks,
              "Active Tasks",
              "bg-blue-100 text-blue-700",
            ],
            [
              "M12 3 2 20h20zM12 10v4M12 17h.01",
              overN,
              "Overdue Tasks",
              "bg-orange-100 text-orange-700",
            ],
          ] as const
        ).map(([d, n, l, cls]) => (
          <div
            key={l}
            className="flex items-center gap-3 rounded-2xl border border-[#efe9f3] bg-white p-4"
          >
            <span
              className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl ${cls}`}
            >
              <Svg d={d} className="h-6 w-6" />
            </span>
            <span>
              <b className="block text-2xl leading-none">{n}</b>
              <span className="text-sm text-[#4b4769]">{l}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-lg font-semibold">All Projects</h2>
        {(
          [
            ["all", `All (${rows.length})`],
            ["live", `Live (${cnt("live")})`],
            ["prog", `In Progress (${cnt("prog")})`],
            ["hold", `On Hold (${cnt("hold")})`],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            aria-pressed={f === k}
            onClick={() => setF(k)}
            className={`min-h-[38px] rounded-full px-3.5 text-[13px] ${f === k ? "bg-pink-600 font-semibold text-white" : "border border-[#e7e1ee] bg-white hover:bg-pink-50"}`}
          >
            {l}
          </button>
        ))}
        <span className="flex-1" />
        <div
          role="group"
          aria-label="Layout"
          className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
        >
          {(
            [
              [
                "grid",
                "Grid view",
                "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
              ],
              [
                "list",
                "List view",
                "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
              ],
            ] as const
          ).map(([k, l, d]) => (
            <button
              key={k}
              type="button"
              aria-label={l}
              aria-pressed={view === k}
              onClick={() => setView(k)}
              className={`flex h-9 w-10 items-center justify-center rounded-[9px] ${view === k ? "bg-pink-50 text-pink-700" : "text-slate-500"}`}
            >
              <Svg d={d} className="h-[18px] w-[18px]" />
            </button>
          ))}
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {list.map((r) => {
            const ic = ICONS[r.n % ICONS.length];
            return (
              <Link
                key={r.p.id}
                href={`/projects/${r.p.id}`}
                className="group flex flex-col gap-3 rounded-2xl border border-[#efe9f3] bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md hover:shadow-pink-100"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl ${ic.wrap}`}
                  >
                    <Svg d={ic.d} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-lg">{r.p.name}</b>
                    <span className="block truncate text-[13px] text-slate-500">
                      {r.p.fullName ||
                        (r.p.role === "PIC" ? "You lead this" : "Developer")}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${PHASE[r.p.phase] ?? "bg-slate-100"}`}
                  >
                    {r.p.phase}
                  </span>
                </div>
                <div>
                  <div className="flex items-end justify-between">
                    <span className="text-[13px] text-slate-500">
                      Project Progress
                    </span>
                    <b className="text-xl">{r.pct}%</b>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-pink-500"
                      style={{ width: `${r.pct}%` }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[13px]">
                  <span className="rounded-lg bg-green-50 px-2.5 py-1.5">
                    <span className="block text-[11px] text-green-700">
                      Live
                    </span>
                    <b className="font-mono">{r.p.versionLive || "—"}</b>
                  </span>
                  <span className="rounded-lg bg-orange-50 px-2.5 py-1.5">
                    <span className="block text-[11px] text-orange-700">
                      Staging
                    </span>
                    <b className="block truncate font-mono">
                      {r.p.versionStaging || "—"}
                    </b>
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#4b4769]">
                  <span>◈ {r.p.modules.length} Modules</span>
                  <span>☑ {r.active} Tasks</span>
                  <span
                    className={r.over ? "font-semibold text-orange-700" : ""}
                  >
                    ⚠ {r.over} Overdue
                  </span>
                </div>
                {r.p.blocker && (
                  <p className="truncate rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                    ⚠ {r.p.blocker}
                  </p>
                )}
                <div className="mt-auto flex items-center gap-2 border-t border-[#f3eff6] pt-3">
                  <div className="flex -space-x-1.5">
                    <span
                      title="You"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e1b3a] text-[11px] font-bold text-white ring-2 ring-white"
                    >
                      {(db.profile[0]?.name || "Y").charAt(0)}
                    </span>
                    {r.team.slice(0, 3).map((i) => (
                      <span
                        key={i.id}
                        title={shortName(i)}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-600 text-[11px] font-bold text-white ring-2 ring-white"
                      >
                        {shortName(i).charAt(0)}
                      </span>
                    ))}
                    {r.team.length > 3 && (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-500 text-[10px] font-bold text-white ring-2 ring-white">
                        +{r.team.length - 3}
                      </span>
                    )}
                  </div>
                  <span className="flex-1 truncate text-xs text-slate-500">
                    {r.last ? `Last update: ${fmt(r.last.slice(0, 10))}` : ""}
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-pink-50 text-pink-600 group-hover:bg-pink-600 group-hover:text-white">
                    →
                  </span>
                </div>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => openProject()}
            className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#e3dbe9] bg-white/60 p-5 text-center hover:border-pink-300 hover:bg-pink-50/40"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-pink-100 text-2xl text-pink-600">
              +
            </span>
            <b>Create New Project</b>
            <span className="text-sm text-slate-500">
              Add a new project to manage, assign and track progress.
            </span>
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#efe9f3] bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="bg-[#fdf2f8] text-left text-xs font-semibold text-[#4b4769]">
                <th className="px-4 py-3">Project</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Progress</th>
                <th className="px-3 py-3">Live</th>
                <th className="px-3 py-3">Staging</th>
                <th className="px-3 py-3">Modules</th>
                <th className="px-3 py-3">Active tasks</th>
                <th className="px-3 py-3">Overdue</th>
                <th className="px-3 py-3">Team</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.p.id} className="border-t border-[#f3eff6]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/projects/${r.p.id}`}
                      className="font-semibold hover:underline"
                    >
                      {r.p.name}
                    </Link>
                    {r.p.fullName && (
                      <span className="block text-xs text-slate-500">
                        {r.p.fullName}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${PHASE[r.p.phase] ?? ""}`}
                    >
                      {r.p.phase}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-20 rounded-full bg-slate-100">
                        <span
                          className="block h-2 rounded-full bg-pink-500"
                          style={{ width: `${r.pct}%` }}
                        />
                      </span>
                      <b className="text-xs">{r.pct}%</b>
                    </span>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">
                    {r.p.versionLive || "—"}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">
                    {r.p.versionStaging || "—"}
                  </td>
                  <td className="px-3 py-3">{r.p.modules.length}</td>
                  <td className="px-3 py-3">{r.active}</td>
                  <td
                    className={`px-3 py-3 ${r.over ? "font-semibold text-orange-700" : ""}`}
                  >
                    {r.over}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    {r.team.map((i) => shortName(i)).join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!list.length && (
        <p className="rounded-2xl border border-[#efe9f3] bg-white p-8 text-center text-sm text-slate-500">
          {rows.length
            ? "No projects match."
            : "No projects yet. Create your first one."}
        </p>
      )}
    </div>
  );
}

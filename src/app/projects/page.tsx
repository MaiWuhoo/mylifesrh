"use client";

import Link from "next/link";
import { sortProjects, useProjectForm, useVersionForm, VerChip } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { Badge, Btn, Card, Empty, PageHead } from "@/components/ui";
import { isActive, onProject, overdue, shortName } from "@/lib/format";
import { C } from "@/lib/styles";

const ACCENT = [
  { wrap: "bg-pink-50 text-pink-600", bar: "bg-pink-500", d: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" },
  { wrap: "bg-purple-50 text-purple-700", bar: "bg-purple-600", d: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" },
  { wrap: "bg-indigo-50 text-indigo-600", bar: "bg-indigo-500", d: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5" },
  { wrap: "bg-emerald-50 text-emerald-600", bar: "bg-emerald-500", d: "M5 20v-6M10 20V9M15 20v-8M20 20V5" },
];
const chip = "rounded-full px-2.5 py-0.5 text-[11px] font-medium";

export default function ProjectsPage() {
  const { db } = useData();
  const openProject = useProjectForm();
  const openVersion = useVersionForm();
  const ps = sortProjects(db.projects);
  const th = "px-3 py-2 align-bottom";
  const pic = ps.filter((p) => p.role === "PIC").length;
  const maint = ps.filter((p) => p.phase === "Maintenance").length;

  return (
    <div className="space-y-4">
      <PageHead title="Projects" sub={`${ps.length} projects · ${pic} you lead${maint ? ` · ${maint} in maintenance` : ""}`}>
        <Btn onClick={() => openProject()}>+ New project</Btn>
      </PageHead>
      {ps.length > 0 && (
        <section className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
          {ps.map((p, n) => {
            const a = ACCENT[n % ACCENT.length];
            const ts = db.tasks.filter((t) => t.projectId === p.id);
            const counted = ts.filter((t) => t.status !== "Backlog");
            const pct = counted.length ? Math.round((counted.filter((t) => t.status === "Complete").length / counted.length) * 100) : 0;
            const act = ts.filter(isActive).length, hold = ts.filter((t) => t.status === "On Hold").length, od = ts.filter(overdue).length;
            const its = db.interns.filter((i) => onProject(i, p.id) && i.status === "Active");
            return (
              <Link key={p.id} href={`/projects/${p.id}`} className="flex min-w-0 flex-col gap-3.5 rounded-2xl border border-[#f1e4ef] bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md hover:shadow-pink-100">
                <span className="flex items-center gap-3">
                  <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-[14px] ${a.wrap}`}>
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={a.d} /></svg>
                  </span>
                  <span className="min-w-0">
                    <b className="block truncate text-[17px]">{p.name}</b>
                    <span className="text-xs text-slate-500">{p.role === "PIC" ? "You lead this" : "Developer"}</span>
                  </span>
                  <Badge className={`ml-auto ${C.phase[p.phase]}`}>{p.phase}</Badge>
                </span>
                <span className="grid grid-cols-2 gap-2">
                  <span className="min-w-0 rounded-[10px] bg-[#effcf3] px-3 py-2"><span className="block text-[11px] font-semibold text-green-800">LIVE</span><b className="block truncate font-mono text-sm" title={p.versionLive}>{p.versionLive || "—"}</b></span>
                  <span className="min-w-0 rounded-[10px] bg-[#f5f3ff] px-3 py-2"><span className="block text-[11px] font-semibold text-violet-800">STAGING</span><b className="block truncate font-mono text-sm" title={p.versionStaging}>{p.versionStaging || "—"}</b></span>
                </span>
                <span className="flex items-center gap-2.5" title="Complete ÷ tasks that are not in Backlog">
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#ede9f2]"><span className={`block h-full rounded-full ${a.bar}`} style={{ width: `${pct}%` }} /></span>
                  <b className="text-[13px] tabular-nums">{pct}%</b>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`${chip} bg-violet-100 text-violet-800`}>{act} active</span>
                  <span className={`${chip} ${hold ? "bg-amber-100 text-amber-800" : "bg-[#f1eef6] text-[#4b4769]"}`}>{hold} on hold</span>
                  <span className={`${chip} ${od ? "bg-red-100 text-red-800" : "bg-[#f1eef6] text-[#4b4769]"}`}>{od} overdue</span>
                  {its.length > 0 && <span className="ml-auto truncate text-xs text-teal-700" title={its.map((i) => i.name).join(", ")}>{its.map(shortName).join(", ")}</span>}
                </span>
              </Link>
            );
          })}
        </section>
      )}
      <Card className="p-2">
        <h2 className="flex items-center gap-2.5 px-3 pb-1 pt-2 text-lg font-semibold">
          <span className="text-pink-500"><svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M5 20v-6M10 20V9M15 20v-8M20 20V5" /></svg></span>
          All projects
        </h2>
        {ps.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase text-slate-500">
                  <th rowSpan={2} className={th}>Project</th>
                  <th rowSpan={2} className={th}>Role</th>
                  <th rowSpan={2} className={th}>Status</th>
                  <th colSpan={2} className="border-l border-slate-100 px-3 pb-0 pt-2 text-center">Version</th>
                  <th rowSpan={2} className={`${th} text-right`}>Active Task</th>
                  <th rowSpan={2} className={`${th} text-right`}>On Hold</th>
                  <th rowSpan={2} className={`${th} text-right`}>Overdue</th>
                </tr>
                <tr className="text-left text-xs font-semibold uppercase text-slate-500">
                  <th className="border-l border-slate-100 px-3 pb-2 pt-1 font-medium">Live</th>
                  <th className="px-3 pb-2 pt-1 font-medium">Staging</th>
                </tr>
              </thead>
              <tbody>
                {ps.map((p) => {
                  const ts = db.tasks.filter((t) => t.projectId === p.id);
                  const open = ts.filter(isActive).length, hold = ts.filter((t) => t.status === "On Hold").length, od = ts.filter(overdue).length;
                  const ver = (v: string) => (
                    <button onClick={() => openVersion(p)} title="Click to update version" className="rounded px-1 py-0.5 hover:bg-slate-100">
                      <VerChip v={v} />
                    </button>
                  );
                  return (
                    <tr key={p.id} className="border-t border-slate-100 hover:bg-pink-50/40">
                      <td className="px-3 py-2.5"><Link href={`/projects/${p.id}`} className="font-medium hover:underline">{p.name}</Link></td>
                      <td className="px-3 py-2.5"><Badge className={C.role[p.role]}>{p.role}</Badge></td>
                      <td className="px-3 py-2.5"><Badge className={C.phase[p.phase]}>{p.phase}</Badge></td>
                      <td className="border-l border-slate-100 px-3 py-2.5">{ver(p.versionLive)}</td>
                      <td className="px-3 py-2.5">{ver(p.versionStaging)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{open}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${hold ? "font-semibold text-red-600" : "text-slate-400"}`}>{hold}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${od ? "font-semibold text-red-600" : "text-slate-400"}`}>{od}</td>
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
      <p className="text-xs text-slate-400">Click a project to open its details: links, credentials, modules and tasks. Click a version in the table to update it. Progress = Complete ÷ tasks not in Backlog.</p>
    </div>
  );
}

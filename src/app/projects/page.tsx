"use client";

import Link from "next/link";
import { sortProjects, useProjectForm, useVersionForm, VerChip } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { Badge, Btn, Card, Empty, PageHead } from "@/components/ui";
import { isActive, overdue } from "@/lib/format";
import { C } from "@/lib/styles";

export default function ProjectsPage() {
  const { db } = useData();
  const openProject = useProjectForm();
  const openVersion = useVersionForm();
  const ps = sortProjects(db.projects);
  const th = "px-3 py-2 align-bottom";

  return (
    <div className="space-y-4">
      <PageHead title="Projects">
        <Btn onClick={() => openProject()}>+ New project</Btn>
      </PageHead>
      <Card className="p-2">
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
      <p className="text-xs text-slate-400">Click a project name to open its details: links, credentials, modules and tasks.</p>
    </div>
  );
}

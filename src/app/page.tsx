"use client";

import Link from "next/link";
import { CalendarBoard } from "@/components/calendar";
import { ProjectCard, sortProjects } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { TaskRow } from "@/components/tasks";
import { Card, Empty, SecHead } from "@/components/ui";
import { isActive, overdue, sortTasks } from "@/lib/format";

export default function HomePage() {
  const { db } = useData();
  const t = db.tasks;
  const cnt = (s: string) => t.filter((x) => x.status === s).length;
  const stats: [string, number, string][] = [
    ["Backlog", cnt("Backlog"), "text-slate-500"],
    ["Active", cnt("Active"), "text-blue-600"],
    ["In Progress", cnt("In Progress"), "text-indigo-600"],
    ["On Hold", cnt("On Hold"), "text-amber-600"],
    ["Overdue", t.filter(overdue).length, "text-red-600"],
    ["Complete", cnt("Complete"), "text-green-600"],
  ];
  const open = t.filter((x) => isActive(x) || x.status === "On Hold").sort(sortTasks);
  const more = (href: string, l: string) => <Link href={href} className="text-sm text-slate-500 hover:text-slate-900">{l} →</Link>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Home</h1>
        <p className="text-sm text-slate-500">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {stats.map(([l, v, c]) => (
          <Card key={l}>
            <p className="text-xs text-slate-500">{l}</p>
            <p className={`mt-1 text-3xl font-bold ${c}`}>{v}</p>
          </Card>
        ))}
      </div>
      <section>
        <SecHead title="Calendar" right={more("/calendar", "Open calendar")} />
        <CalendarBoard readOnly />
      </section>
      <section>
        <SecHead title="Projects" right={more("/projects", "All projects")} />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sortProjects(db.projects).map((p) => <ProjectCard key={p.id} project={p} />)}
        </div>
      </section>
      <section>
        <SecHead title="Active Tasks" right={more("/tasks", "All tasks")} />
        <Card className="py-1">{open.length ? <ul className="divide-y divide-slate-100">{open.map((x) => <TaskRow key={x.id} task={x} />)}</ul> : <Empty>No active tasks 🎉</Empty>}</Card>
      </section>
    </div>
  );
}

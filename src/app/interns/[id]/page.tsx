"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { onbProgress, periodInfo, useInternForm } from "@/components/interns";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { TaskRow, useTaskActions } from "@/components/tasks";
import { Badge, Bar, Btn, Card, Empty, SecHead } from "@/components/ui";
import { fmt, isActive, plural, sortTasks } from "@/lib/format";
import { C } from "@/lib/styles";
import { ONB_STAGES } from "@/lib/types";

export default function InternPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db, patch, del } = useData();
  const { closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const openIntern = useInternForm();
  const i = db.interns.find((x) => x.id === id);
  if (!i) return <Card><Empty>Intern not found. <Link href="/interns" className="underline">Back</Link></Empty></Card>;

  const o = onbProgress(db, i), pi = periodInfo(i);
  const ts = db.tasks.filter((t) => t.internId === i.id).sort(sortTasks);
  const project = db.projects.find((p) => p.id === i.projectId);

  const toggle = (docId: string, on: boolean) => {
    const c = { ...i.checklist };
    if (on) c[docId] = true;
    else delete c[docId];
    patch("interns", i.id, { checklist: c });
  };
  const remove = async () => {
    if (!(await confirm(<>Delete <b>{i.name}</b>? Their tasks are kept but unassigned.</>))) return;
    for (const t of db.tasks.filter((x) => x.internId === i.id)) await patch("tasks", t.id, { internId: null });
    await del("interns", i.id);
    closeModal();
    toast("Deleted");
    router.push("/interns");
  };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/interns" className="text-sm text-slate-500 hover:text-slate-900">← All interns</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{i.name}</h1>
            <p className="text-sm text-slate-500">{i.university}{i.course ? ` · ${i.course}` : ""}{i.email ? ` · ${i.email}` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge className={C.istat[i.status]}>{i.status}</Badge>
              {project && <Link href={`/projects/${project.id}`} className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:underline">Project: {project.name}</Link>}
            </div>
          </div>
          <Btn variant="outline" onClick={() => openIntern(i, remove)}>Edit profile</Btn>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-slate-500">Internship period</p>
          <p className="mt-1 text-3xl font-bold">{i.status === "Active" ? `Week ${pi.week}` : "Completed"}</p>
          <p className="text-sm text-slate-500">{fmt(i.startDate)} – {fmt(i.endDate)}{i.status === "Active" && pi.left >= 0 ? ` · ${pi.left} ${plural(pi.left, "day")} left` : ""}</p>
          <div className="mt-2"><Bar pct={pi.pct} cls="bg-pink-400" /></div>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Onboarding</p>
          <p className="mt-1 text-3xl font-bold">{o.pct}%</p>
          <p className="text-sm text-slate-500">{o.done} of {o.total} required documents</p>
          <div className="mt-2"><Bar pct={o.pct} cls="bg-pink-600" /></div>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Tasks</p>
          <p className="mt-1 text-3xl font-bold">{ts.filter(isActive).length}<span className="text-base font-medium text-slate-400"> / {ts.length} active</span></p>
          <p className="text-sm text-slate-500">{ts.filter((t) => t.status === "Complete").length} completed</p>
        </Card>
      </div>
      {i.notes && <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700"><b>Notes:</b> {i.notes}</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <SecHead title="Onboarding Checklist" right={<Link href="/interns/onboarding" className="text-sm text-slate-500 hover:text-slate-900">Manage documents →</Link>} />
          <Card className="pt-1">
            {o.total ? (
              ONB_STAGES.map((st) => {
                const docs = db.onboarding.filter((d) => d.stage === st && d.required);
                if (!docs.length) return null;
                return (
                  <div key={st}>
                    <p className="mb-1 mt-3 text-xs font-semibold text-slate-500">{st}</p>
                    <ul>
                      {docs.map((d) => {
                        const on = !!i.checklist?.[d.id];
                        return (
                          <li key={d.id}>
                            <label className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-pink-50/60">
                              <input type="checkbox" checked={on} onChange={(e) => toggle(d.id, e.target.checked)} className="h-4 w-4 accent-pink-600" />
                              <span className={`text-sm ${on ? "text-slate-400 line-through" : ""}`}>{d.title}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })
            ) : (
              <Empty>No required documents yet.</Empty>
            )}
          </Card>
        </section>
        <section>
          <SecHead title="Intern Tasks" right={<Btn variant="outline" onClick={() => openTask(undefined, { internId: i.id, projectId: i.projectId })}>+ Task</Btn>} />
          <Card className="py-1">{ts.length ? <ul className="divide-y divide-slate-100">{ts.map((t) => <TaskRow key={t.id} task={t} />)}</ul> : <Empty>No tasks yet.</Empty>}</Card>
        </section>
      </div>
    </div>
  );
}

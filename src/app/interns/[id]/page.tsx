"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar, internStats, onbProgress, periodInfo, useInternForm, WeekBars, weeklyDone } from "@/components/interns";
import { PortalAccessTab, PortalChip } from "@/components/portalAccess";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { TaskRow, useTaskActions } from "@/components/tasks";
import { Badge, Bar, Btn, Card, Empty, inputCls, PageHead, Seg } from "@/components/ui";
import { addDays, fmt, onTime, plural, shortName, sortTasks, subLabel, today, projectIdsOf } from "@/lib/format";
import { C } from "@/lib/styles";
import { onbDoneSet } from "@/lib/portal";
import { ONB_STAGES, type Task } from "@/lib/types";

const TABS = [["overview", "Overview"], ["tasks", "Tasks"], ["onboarding", "Onboarding"], ["performance", "Performance"], ["access", "Portal access"]] as const;
type Tab = (typeof TABS)[number][0];
const QCLS: Record<string, string> = { Excellent: "bg-green-100 text-green-800", Good: "bg-violet-100 text-violet-800", "Needs work": "bg-amber-100 text-amber-800" };

function Kpi({ label, value, sub, tone = "" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-[#f1e4ef] bg-white p-4">
      <span className="block text-[13px] text-slate-600">{label}</span>
      <b className={`block text-[28px] font-bold leading-tight ${tone}`}>{value}</b>
      {sub && <span className="text-xs text-slate-500">{sub}</span>}
    </div>
  );
}

export default function InternPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db, patch, del } = useData();
  const { closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const openIntern = useInternForm();
  const q = useSearchParams().get("tab");
  const [tab, setTab] = useState<Tab>(TABS.some(([k]) => k === q) ? (q as Tab) : "overview");
  const [period, setPeriod] = useState<"all" | "month" | "30">("all");
  const [comment, setComment] = useState<string | null>(null);
  const i = db.interns.find((x) => x.id === id);
  if (!i) return <Card><Empty>Intern not found. <Link href="/interns" className="underline">Back</Link></Empty></Card>;

  const name = shortName(i);
  const o = onbProgress(db, i), pi = periodInfo(i);
  const st = internStats(db, i);
  const ts = [...st.all].sort(sortTasks);
  const projNames = projectIdsOf(i).map((pid) => db.projects.find((p) => p.id === pid)?.name).filter(Boolean).join(" + ");
  const assign = () => router.push(`/interns/${i.id}/assign`);

  const doneSet = onbDoneSet(db, i);
  const prog = db.portalProgress.find((x) => x.id === i.id);
  const toggle = (docId: string, on: boolean) => {
    const c = { ...i.checklist };
    if (on) c[docId] = true;
    else delete c[docId];
    patch("interns", i.id, { checklist: c });
    // unticking also clears the intern's own tick from the portal
    if (!on && prog?.onboarding?.[docId]) {
      const o = { ...prog.onboarding };
      delete o[docId];
      patch("portalProgress", prog.id, { onboarding: o });
    }
  };
  const remove = async () => {
    if (!(await confirm(<>Delete <b>{i.name}</b>? Their tasks are kept but unassigned.</>))) return;
    for (const t of db.tasks.filter((x) => x.internId === i.id)) await patch("tasks", t.id, { internId: null });
    await del("interns", i.id);
    closeModal();
    toast("Deleted");
    router.push("/interns");
  };

  const cols: [string, Task[], string][] = [
    ["To do", ts.filter((t) => t.status === "Backlog" || t.status === "Active"), "bg-blue-500"],
    ["In progress", ts.filter((t) => t.status === "In Progress" || t.status === "On Hold"), "bg-violet-700"],
    ["In review", ts.filter((t) => t.status === "In Review"), "bg-pink-500"],
    ["Done", st.done.slice().sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || "")), "bg-green-600"],
  ];

  // performance period
  const pFrom = period === "all" ? i.startDate : period === "month" ? today().slice(0, 8) + "01" : addDays(-30);
  const pTo = addDays(1);
  const ps = internStats(db, i, pFrom, pTo);
  const weeks = weeklyDone(st.all, pFrom, today(), 26);
  const qTotal = ps.quality.reduce((n, [, c]) => n + c, 0);
  const cm = comment ?? i.mentorComment ?? "";

  return (
    <div className="space-y-5">
      <PageHead
        title={
          <span className="inline-flex items-center gap-4 align-middle">
            <Avatar i={i} size={56} />
            <span>{name}</span>
          </span>
        }
        crumb={<><Link href="/interns" className="hover:underline">Interns</Link> <span className="text-[#c4bfe3]">/</span> <b className="text-[#1e1b3a]">{name}</b></>}
        sub={
          <>
            <span className="block">{[i.role && `${i.role} Intern`, projNames, [i.university, i.course].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <button onClick={() => setTab("access")} className="hover:opacity-80"><PortalChip i={i} /></button>
              {fmt(i.startDate)} – {fmt(i.endDate)}
              {i.status === "Active" ? <> · week {pi.week} · <b className={pi.left <= 30 ? "text-red-600" : ""}>{pi.left >= 0 ? `${pi.left} ${plural(pi.left, "day")} left` : "ended"}</b></> : <> · <Badge className={C.istat[i.status]}>{i.status}</Badge></>}
            </span>
          </>
        }
        below={
          <div className="overflow-x-auto">
            <Seg label="Intern sections" value={tab} onChange={setTab} options={TABS} />
          </div>
        }
      >
        <Link href={`/interns/${i.id}/report`} className="flex min-h-[40px] items-center rounded-xl bg-white px-3.5 text-sm font-medium text-[#1e1b3a] ring-1 ring-[#ece6f0] hover:bg-pink-50">↓ Download summary</Link>
        <Btn variant="outline" onClick={() => openIntern(i, remove)}>Edit profile</Btn>
        <Btn onClick={assign}>+ Assign task</Btn>
      </PageHead>

      {tab === "overview" && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Open tasks" value={st.open} sub={`${ts.filter((t) => t.status === "In Progress").length} in progress`} />
            <Kpi label="Waiting for review" value={st.review.length} tone={st.review.length ? "text-pink-600" : ""} sub={st.review[0] ? <Link href={`/interns/review/${st.review[0].id}`} className="font-medium text-pink-700 hover:underline">Review now →</Link> : "Nothing to review"} />
            <Kpi label="Completed" value={st.done.length} sub={`of ${st.all.length} assigned`} tone="text-green-700" />
            <Kpi label="On time" value={st.onTimePct === null ? "—" : `${st.onTimePct}%`} sub={st.timedN ? `${st.onTimeN} of ${st.timedN} with a due date` : "No due dates yet"} tone="text-violet-800" />
          </section>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <Card className="min-w-0 p-5">
              <div className="mb-3 flex items-center gap-2">
                <h2 className="text-lg font-semibold">{name}&apos;s tasks</h2>
                <button onClick={assign} className="ml-auto text-sm font-medium text-pink-700 hover:underline">+ Assign task</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                {cols.map(([label, items, dot]) => (
                  <div key={label} className={`flex min-h-[180px] flex-col gap-2 rounded-2xl p-3 ${label === "In review" ? "bg-[#fdf2f8]" : "bg-[#f7f4fa]"}`}>
                    <div className="flex items-center gap-2 px-1"><span className={`h-2.5 w-2.5 rounded-full ${dot}`} /><b className="text-sm font-semibold">{label}</b><span className="ml-auto rounded-full bg-white px-2 text-xs text-[#4b4769]">{items.length}</span></div>
                    {items.slice(0, 5).map((t) => (
                      <button key={t.id} onClick={() => (t.status === "In Review" ? router.push(`/interns/review/${t.id}`) : openTask(t))} className="flex flex-col gap-1 rounded-xl border border-[#ece6f0] bg-white px-3 py-2.5 text-left hover:border-pink-300">
                        <span className="text-sm font-medium leading-snug">{t.title}</span>
                        <span className="flex items-center gap-2 text-xs text-slate-500">
                          {t.status === "Complete" ? (t.quality ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${QCLS[t.quality]}`}>{t.quality}</span> : fmt(t.completedAt)) : t.dueDate ? `Due ${fmt(t.dueDate)}` : "No due date"}
                          {t.status === "In Review" && <span className="ml-auto font-semibold text-pink-700">Review →</span>}
                          {t.status === "On Hold" && <span className="ml-auto font-semibold text-amber-700">On hold</span>}
                        </span>
                      </button>
                    ))}
                    {items.length > 5 && <button onClick={() => setTab("tasks")} className="text-xs font-medium text-pink-700 hover:underline">+{items.length - 5} more</button>}
                  </div>
                ))}
              </div>
            </Card>
            <aside className="min-w-0 space-y-4">
              <Card className="p-5">
                <h2 className="mb-3 text-lg font-semibold">Tasks completed per week</h2>
                <WeekBars weeks={weeklyDone(st.all, i.startDate, today(), 8)} />
              </Card>
              <Card className="p-5">
                <h2 className="mb-2 text-lg font-semibold">Internship</h2>
                <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Period</span><span>{pi.pct}%</span></div>
                <Bar pct={pi.pct} cls="bg-pink-400" />
                <div className="mb-1 mt-3 flex justify-between text-xs text-slate-500"><span>Onboarding</span><span>{o.done}/{o.total}</span></div>
                <Bar pct={o.pct} cls="bg-violet-600" />
                {i.notes && <p className="mt-4 rounded-xl bg-[#f7f4fa] px-3 py-2.5 text-sm text-slate-700"><b>Notes:</b> {i.notes}</p>}
                {i.email && <p className="mt-3 text-xs text-slate-500">{i.email}</p>}
              </Card>
            </aside>
          </div>
        </>
      )}

      {tab === "tasks" && (
        <Card className="py-1">
          {ts.length ? (
            <ul className="divide-y divide-[#f4eef3]">
              {[...ts.filter((t) => t.status !== "Complete"), ...st.done].map((t) => <TaskRow key={t.id} task={t} />)}
            </ul>
          ) : (
            <Empty>No tasks yet. <button onClick={assign} className="font-medium text-pink-700 underline">Assign the first one</button></Empty>
          )}
        </Card>
      )}

      {tab === "onboarding" && (
        <Card className="pt-1">
          <div className="flex items-center justify-between pt-3">
            <p className="text-sm text-slate-600">{o.done} of {o.total} required documents done</p>
            <Link href="/interns/onboarding" className="text-sm text-slate-500 hover:text-slate-900">Manage documents →</Link>
          </div>
          {o.total ? (
            ONB_STAGES.map((stg) => {
              const docs = db.onboarding.filter((d) => d.stage === stg && d.required);
              if (!docs.length) return null;
              return (
                <div key={stg}>
                  <p className="mb-1 mt-3 text-xs font-semibold text-slate-500">{stg}</p>
                  <ul>
                    {docs.map((d) => {
                      const on = doneSet.has(d.id);
                      const byIntern = !i.checklist?.[d.id] && !!prog?.onboarding?.[d.id];
                      return (
                        <li key={d.id}>
                          <label className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-pink-50/60">
                            <input type="checkbox" checked={on} onChange={(e) => toggle(d.id, e.target.checked)} className="h-4 w-4 accent-pink-600" />
                            <span className={`text-sm ${on ? "text-slate-400 line-through" : ""}`}>{d.title}</span>
                            {byIntern && <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">Ticked by {name}</span>}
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
      )}

      {tab === "access" && <PortalAccessTab i={i} />}

      {tab === "performance" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Seg label="Period" value={period} onChange={setPeriod} options={[["all", "Whole internship"], ["month", "This month"], ["30", "Last 30 days"]] as const} accent />
            <Link href={`/interns/${i.id}/report`} className="ml-auto flex min-h-[40px] items-center rounded-xl bg-[#1e1b3a] px-4 text-sm font-medium text-white">↓ Summary for HR (PDF)</Link>
          </div>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Tasks completed" value={ps.done.length} sub={`${st.all.length} assigned in total`} tone="text-green-700" />
            <Kpi label="On time" value={ps.onTimePct === null ? "—" : `${ps.onTimePct}%`} sub={ps.timedN ? `${ps.onTimeN} of ${ps.timedN}` : "No due dates"} tone="text-violet-800" />
            <Kpi label="Avg. time to finish" value={ps.avgDays === null ? "—" : ps.avgDays} sub="days, start → hand-in" tone="text-amber-700" />
            <Kpi label="Sent back" value={ps.done.reduce((n, t) => n + (t.sentBack ?? 0), 0)} sub="times, on completed tasks" tone="text-rose-700" />
          </section>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="min-w-0 p-5">
              <h2 className="mb-3 text-lg font-semibold">Tasks completed per week</h2>
              <WeekBars weeks={weeks} height="h-48" />
            </Card>
            <Card className="min-w-0 p-5">
              <h2 className="mb-3 text-lg font-semibold">Review quality</h2>
              {qTotal ? (
                <ul className="space-y-3">
                  {[...ps.quality].reverse().map(([q, n]) => (
                    <li key={q} className="grid grid-cols-[90px_minmax(0,1fr)_24px] items-center gap-3 text-sm">
                      <span>{q}</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-[#f4f2f8]"><span className={`block h-full rounded-full ${q === "Excellent" ? "bg-green-600" : q === "Good" ? "bg-violet-700" : "bg-amber-500"}`} style={{ width: `${(n / qTotal) * 100}%` }} /></span>
                      <b className="text-right">{n}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No ratings yet. You rate a task when you mark it complete on the review page.</p>
              )}
            </Card>
          </div>
          <Card className="min-w-0 px-0 pb-2 pt-5">
            <h2 className="mb-3 px-5 text-lg font-semibold">Completed tasks</h2>
            {ps.done.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="bg-[#faf8fc] text-left text-xs text-slate-500"><th className="px-5 py-2.5 font-medium">Task</th><th className="px-2 py-2.5 font-medium">Module</th><th className="px-2 py-2.5 font-medium">Done</th><th className="px-2 py-2.5 font-medium">On time</th><th className="px-5 py-2.5 font-medium">Quality</th></tr></thead>
                  <tbody>
                    {ps.done.slice().sort((a, b) => (a.completedAt || "").localeCompare(b.completedAt || "")).map((t) => {
                      const ot = onTime(t);
                      return (
                        <tr key={t.id} className="border-t border-[#f4eef3]">
                          <td className="px-5 py-2.5"><button onClick={() => openTask(t)} className="text-left hover:underline">{t.title}</button></td>
                          <td className="px-2 py-2.5 text-slate-600">{subLabel(db.projects, t) || db.projects.find((p) => p.id === t.projectId)?.name || "—"}</td>
                          <td className="whitespace-nowrap px-2 py-2.5">{fmt(t.completedAt)}</td>
                          <td className="px-2 py-2.5">{ot === null ? <span className="text-slate-300">—</span> : ot ? <span className="text-green-700">Yes</span> : <span className="font-medium text-red-600">Late</span>}</td>
                          <td className="px-5 py-2.5">{t.quality ? <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${QCLS[t.quality]}`}>{t.quality}</span> : <span className="text-slate-300">—</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No completed tasks in this period.</Empty>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Mentor comments</h2>
            <p className="mb-2 text-xs text-slate-500">Goes into the HR summary.</p>
            <textarea rows={4} className={inputCls} value={cm} onChange={(e) => setComment(e.target.value)} placeholder={`e.g. Quick learner who asks good questions. Next focus: writing tests.`} />
            <div className="mt-2 flex justify-end">
              <Btn disabled={comment === null || comment === (i.mentorComment ?? "")} onClick={async () => { await patch("interns", i.id, { mentorComment: cm.trim() }); setComment(null); toast("Comment saved"); }}>Save comment</Btn>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { TaskCard, TaskRow, useTaskActions } from "@/components/tasks";
import { Btn, Card, Empty, PageHead, Seg } from "@/components/ui";
import { addDays, overdue, sortTasks, today } from "@/lib/format";
import { C } from "@/lib/styles";
import { TASK_STATUSES, type Task, type TaskStatus } from "@/lib/types";

const FILTERS = ["Open", "Overdue", ...TASK_STATUSES, "All"] as const;
const fMatch = (f: string, t: Task) => f === "All" || (f === "Open" ? t.status !== "Complete" : f === "Overdue" ? overdue(t) : t.status === f);
const byDone = (a: Task, b: Task) => (b.completedAt || "").localeCompare(a.completedAt || "");

export default function TasksPage() {
  const { db } = useData();
  const { openTask, setStatus } = useTaskActions();
  const { toast } = useUi();
  const [view, setView] = useState<"board" | "list">("board");
  const [filter, setFilter] = useState<string>("Open");
  const [proj, setProj] = useState("");
  const [owner, setOwner] = useState<"Everyone" | "Mine" | "Interns">("Everyone");
  const [allDone, setAllDone] = useState(false);
  const [over, setOver] = useState<string | null>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem("mylifesrh-taskview");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v === "list" || v === "board") setView(v);
    } catch {}
  }, []);
  const switchView = (v: "board" | "list") => {
    setView(v);
    try {
      localStorage.setItem("mylifesrh-taskview", v);
    } catch {}
  };

  const scope = db.tasks.filter((t) => (!proj || t.projectId === proj) && (owner === "Everyone" || (owner === "Mine" ? !t.internId : !!t.internId)));
  const od = scope.filter(overdue).length;
  const openN = scope.filter((t) => t.status !== "Complete").length;
  const dueToday = scope.filter((t) => t.status !== "Complete" && t.dueDate === today()).length;

  const drop = async (st: TaskStatus, id: string) => {
    setOver(null);
    const t = db.tasks.find((x) => x.id === id);
    if (t && t.status !== st) {
      await setStatus(t, st);
      toast(`Moved to ${st}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHead
        title="Tasks"
        sub={<>{openN} open · <span className={od ? "font-semibold text-red-600" : ""}>{od} overdue</span> · {dueToday} due today</>}
        below={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[#4b4769]">Show</span>
            <Seg label="Whose tasks" value={owner} onChange={setOwner} options={["Everyone", "Mine", "Interns"] as const} accent />
            <select aria-label="Project" value={proj} onChange={(e) => setProj(e.target.value)} className="min-h-[42px] rounded-xl border border-[#f3d3e6] bg-white px-3 text-[13px]">
              <option value="">All projects</option>
              {db.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        }
      >
        <Seg label="View" value={view} onChange={switchView} options={[["board", "Board"], ["list", "List"]] as const} />
        <Btn onClick={() => openTask(undefined, { projectId: proj || null })}>+ New task</Btn>
      </PageHead>

      {view === "list" && (
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`min-h-[36px] rounded-full px-3 py-1 text-sm ${filter === f ? "bg-[#1e1b3a] text-white" : "bg-white text-slate-600 ring-1 ring-[#ece6f0] hover:bg-pink-50"}`}>
              {f}
              <span className="ml-1 opacity-60">{scope.filter((t) => fMatch(f, t)).length}</span>
            </button>
          ))}
        </div>
      )}

      {view === "board" ? (
        <>
          <div className="-mx-4 overflow-x-auto px-4 pb-2 lg:-mx-8 lg:px-8">
            <div className="grid min-w-[1260px] grid-cols-6 gap-3">
              {TASK_STATUSES.map((st) => {
                let items = scope.filter((t) => t.status === st).sort(st === "Complete" ? byDone : sortTasks);
                const total = items.length;
                const hidden = st === "Complete" && !allDone && total > 5 ? total - 5 : 0;
                if (hidden) items = items.slice(0, 5);
                return (
                  <section
                    key={st}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over !== st) setOver(st); }}
                    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
                    onDrop={(e) => { e.preventDefault(); drop(st, e.dataTransfer.getData("text/plain")); }}
                    className={`flex min-h-[420px] flex-col rounded-2xl p-3 transition ${over === st ? "bg-pink-50 ring-2 ring-pink-400" : st === "In Review" ? "bg-[#fdf2f8]" : "bg-[#f7f4fa]"}`}
                  >
                    <header className="flex items-center justify-between px-1 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${C.statusDot[st]}`} />
                        <h2 className="text-sm font-semibold">{st}</h2>
                        <span className="rounded-full bg-white px-2 text-xs tabular-nums text-[#4b4769]">{total}</span>
                      </div>
                      <button onClick={() => openTask(undefined, { status: st, projectId: proj || null })} aria-label={`Add task to ${st}`} className="flex h-7 w-7 items-center justify-center rounded-md text-lg leading-none text-slate-400 hover:bg-pink-50 hover:text-pink-700">
                        +
                      </button>
                    </header>
                    <div className="flex flex-1 flex-col gap-2.5">
                      {items.length ? items.map((t) => <TaskCard key={t.id} task={t} />) : <p className="rounded-xl border border-dashed border-[#e3dcea] px-3 py-6 text-center text-xs text-slate-400">Drop tasks here</p>}
                    </div>
                    {st === "Complete" && total > 5 && (
                      <button onClick={() => setAllDone((v) => !v)} className="mt-2 rounded-lg py-1.5 text-xs font-medium text-pink-700 hover:bg-pink-50">
                        {allDone ? "Show less" : `Show ${hidden} more`}
                      </button>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-slate-400">Drag a card to another column to change its status. The coloured edge shows priority (red High, amber Medium, grey Low).</p>
        </>
      ) : (
        <GroupedList list={scope.filter((t) => fMatch(filter, t))} />
      )}
    </div>
  );
}

function GroupedList({ list }: { list: Task[] }) {
  const t0 = today(), wk = addDays(7);
  const groups: [string, (x: Task) => boolean, string][] = [
    ["Overdue", (x) => overdue(x), "text-red-600"],
    ["Today", (x) => x.status !== "Complete" && x.dueDate === t0, "text-pink-700"],
    ["This week", (x) => x.status !== "Complete" && !!x.dueDate && x.dueDate > t0 && x.dueDate <= wk, "text-slate-800"],
    ["Later", (x) => x.status !== "Complete" && !!x.dueDate && x.dueDate > wk, "text-slate-800"],
    ["No due date", (x) => x.status !== "Complete" && !x.dueDate, "text-slate-500"],
    ["Completed", (x) => x.status === "Complete", "text-green-700"],
  ];
  const used = new Set<string>();
  const out = groups
    .map(([label, fn, cls]) => {
      const items = list.filter((x) => !used.has(x.id) && fn(x));
      items.forEach((x) => used.add(x.id));
      return { label, cls, items: items.sort(label === "Completed" ? byDone : sortTasks) };
    })
    .filter((g) => g.items.length);
  if (!out.length) return <Card><Empty>No tasks in this view.</Empty></Card>;
  return (
    <div className="space-y-5">
      {out.map((g) => (
        <section key={g.label}>
          <h2 className={`mb-2 flex items-center gap-2 text-sm font-semibold ${g.cls}`}>
            {g.label}
            <span className="rounded-full bg-[#f4f2f8] px-2 text-xs font-medium tabular-nums text-[#4b4769]">{g.items.length}</span>
          </h2>
          <Card className="py-1"><ul className="divide-y divide-slate-100">{g.items.map((x) => <TaskRow key={x.id} task={x} />)}</ul></Card>
        </section>
      ))}
    </div>
  );
}

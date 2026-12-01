"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { daysLeft, dueLabel, fmt, guessLinkType, overdue, plural, safeUrl, withStatusDates } from "@/lib/format";
import { C, TL_SHORT } from "@/lib/styles";
import { PRIORITIES, TASK_LINK_TYPES, TASK_STATUSES, type Task, type TaskLink, type TaskLinkType, type TaskStatus } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { Badge, Btn, Field, Icon, inputCls } from "./ui";

export function useTaskActions() {
  const { db, patch, add, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const setStatus = async (t: Task, status: TaskStatus) => {
    const n = withStatusDates({ ...t, status });
    await patch("tasks", t.id, { status: n.status, startedAt: n.startedAt, completedAt: n.completedAt });
  };
  const openTask = (task?: Task, preset: Partial<Task> = {}) =>
    openModal(
      <TaskForm
        task={task}
        preset={preset}
        onCancel={closeModal}
        onDelete={
          task
            ? async () => {
                if (await confirm(<>Delete <b>{task.title}</b>?</>)) {
                  await del("tasks", task.id);
                  closeModal();
                  toast("Deleted");
                }
              }
            : undefined
        }
        onSave={async (data) => {
          if (task) await patch("tasks", task.id, data);
          else await add("tasks", data);
          closeModal();
          toast(task ? "Saved" : "Task added");
        }}
      />,
      { title: task ? "Edit task" : "New task" },
    );
  return { setStatus, openTask, db };
}

function TaskForm({ task, preset, onSave, onCancel, onDelete }: { task?: Task; preset: Partial<Task>; onSave: (d: Omit<Task, "id">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const o = { ...preset, ...task };
  const [f, setF] = useState({
    title: o.title ?? "",
    projectId: o.projectId ?? "",
    internId: o.internId ?? "",
    status: (o.status ?? "Active") as TaskStatus,
    priority: o.priority ?? "Medium",
    dueDate: o.dueDate ?? "",
    startedAt: o.startedAt ?? "",
    notes: o.notes ?? "",
  });
  const [links, setLinks] = useState<TaskLink[]>(o.links?.length ? o.links : [{ type: "OpenProject", url: "" }]);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.title.trim() || busy) return;
    setBusy(true);
    const d = withStatusDates({
      title: f.title.trim(),
      projectId: f.projectId || null,
      internId: f.internId || null,
      status: f.status,
      priority: f.priority as Task["priority"],
      dueDate: f.dueDate || null,
      startedAt: f.startedAt || null,
      completedAt: task?.completedAt ?? null,
      notes: f.notes.trim(),
      links: links.map((l) => ({ ...l, url: l.url.trim() })).filter((l) => l.url),
    });
    try {
      await onSave(d);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Task">
        <input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} required autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Project">
          <select className={inputCls} value={f.projectId} onChange={(e) => set("projectId", e.target.value)}>
            <option value="">— None —</option>
            {db.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Intern">
          <select className={inputCls} value={f.internId} onChange={(e) => set("internId", e.target.value)}>
            <option value="">— Me —</option>
            {db.interns.map((i) => (
              <option key={i.id} value={i.id}>{i.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value as TaskStatus)}>
            {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={f.priority} onChange={(e) => set("priority", e.target.value as Task["priority"])}>
            {PRIORITIES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Due">
          <input type="date" className={inputCls} value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
        </Field>
        <Field label="Start date">
          <input type="date" className={inputCls} value={f.startedAt} onChange={(e) => set("startedAt", e.target.value)} />
        </Field>
      </div>
      <div>
        <span className="mb-1 block text-xs font-medium text-slate-600">Links</span>
        <div className="space-y-2">
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <select
                className={`${inputCls} !w-36 flex-none`}
                value={l.type}
                onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? { ...x, type: e.target.value as TaskLinkType } : x)))}
              >
                {TASK_LINK_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
              <input
                type="url"
                placeholder="https://"
                className={`${inputCls} min-w-0 flex-1`}
                value={l.url}
                onChange={(e) => {
                  const url = e.target.value;
                  const g = guessLinkType(url);
                  setLinks((ls) => ls.map((x, j) => (j === i ? { url, type: g !== "Other" ? (g as TaskLinkType) : x.type } : x)));
                }}
              />
              <button type="button" aria-label="Remove link" onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))} className="h-10 w-10 flex-none rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600">
                ✕
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setLinks((ls) => [...ls, { type: "Docmost", url: "" }])} className="mt-2 text-sm font-medium text-slate-600 hover:text-slate-900">
          + Add link
        </button>
      </div>
      <Field label="Notes">
        <textarea className={inputCls} rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <FormActions busy={busy} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function FormActions({ busy, onCancel, onDelete, saveLabel = "Save" }: { busy?: boolean; onCancel: () => void; onDelete?: () => void; saveLabel?: string }) {
  return (
    <div className="flex items-center justify-between pt-2">
      <div>{onDelete && <Btn variant="danger" onClick={onDelete}>Delete</Btn>}</div>
      <div className="flex gap-2">
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
        <Btn type="submit" disabled={busy}>{busy ? "Saving…" : saveLabel}</Btn>
      </div>
    </div>
  );
}

export function StatusSelect({ task, small }: { task: Task; small?: boolean }) {
  const { setStatus } = useTaskActions();
  const { toast } = useUi();
  return (
    <select
      aria-label="Status"
      value={task.status}
      onChange={async (e) => {
        await setStatus(task, e.target.value as TaskStatus);
        toast(`Status → ${e.target.value}`);
      }}
      className={small ? "rounded-md border-0 bg-transparent px-1 py-0.5 text-[11px] text-slate-500" : `rounded-full border-0 px-2 py-1 text-xs font-medium ${C.status[task.status]}`}
    >
      {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
    </select>
  );
}

function LinkChips({ task, short }: { task: Task; short?: boolean }) {
  return (
    <>
      {(task.links || [])
        .filter((l) => safeUrl(l.url))
        .map((l, i) => (
          <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" title={`${l.type}: ${l.url}`} className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 hover:underline ${C.tlink[l.type] || C.tlink.Other}`}>
            {short ? TL_SHORT[l.type] || "Link" : l.type} ↗
          </a>
        ))}
    </>
  );
}

export function TaskRow({ task, showProject = true }: { task: Task; showProject?: boolean }) {
  const { db, openTask } = useTaskActions();
  const p = db.projects.find((x) => x.id === task.projectId);
  const it = db.interns.find((x) => x.id === task.internId);
  const od = overdue(task);
  const lbl = dueLabel(task);
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <button onClick={() => openTask(task)} className={`text-left text-sm font-medium hover:underline ${task.status === "Complete" ? "text-slate-400 line-through" : ""}`}>
          {task.title}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {p && showProject && <Link href={`/projects/${p.id}`} className="hover:underline">{p.name}</Link>}
          {it && <Link href={`/interns/${it.id}`} className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800 ring-1 ring-teal-200 hover:underline">Intern: {it.name.split(" ")[0]}</Link>}
          <Badge className={C.prio[task.priority]}>{task.priority}</Badge>
          {task.notes && <span className="truncate">· {task.notes}</span>}
          <LinkChips task={task} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className={`text-xs ${od ? "font-semibold text-red-600" : "text-slate-500"}`}>
          {task.dueDate ? fmt(task.dueDate) : "No due date"}
          {lbl && ` · ${lbl}`}
        </span>
        <StatusSelect task={task} />
      </div>
    </li>
  );
}

export function TaskCard({ task }: { task: Task }) {
  const { db, openTask } = useTaskActions();
  const p = db.projects.find((x) => x.id === task.projectId);
  const it = db.interns.find((x) => x.id === task.internId);
  const done = task.status === "Complete";
  const od = overdue(task);
  const l = daysLeft(task.dueDate);
  const due = !task.dueDate ? "" : done ? fmt(task.dueDate) : l! < 0 ? `${-l!} ${plural(-l!, "day")} overdue` : l === 0 ? "Due today" : l === 1 ? "Due tomorrow" : fmt(task.dueDate);
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={`group relative cursor-grab overflow-hidden rounded-xl border border-pink-100 bg-white p-3 pl-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md hover:shadow-pink-100 active:cursor-grabbing ${done ? "opacity-70" : ""}`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${C.prioBar[task.priority] || "bg-slate-300"}`} title={`Priority: ${task.priority}`} />
      {p && <Link href={`/projects/${p.id}`} className="mb-1 block truncate text-[11px] font-semibold uppercase tracking-wide text-pink-600 hover:underline">{p.name}</Link>}
      <button onClick={() => openTask(task)} className={`block w-full text-left text-sm font-medium leading-snug hover:underline ${done ? "text-slate-400 line-through" : ""}`}>
        {task.title}
      </button>
      {task.notes && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{task.notes}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge className={C.prio[task.priority]}>{task.priority}</Badge>
        {it && <Link href={`/interns/${it.id}`} className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800 ring-1 ring-teal-200 hover:underline">{it.name.split(" ")[0]}</Link>}
        <LinkChips task={task} short />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-pink-50 pt-2">
        <span className={`inline-flex items-center gap-1 text-xs ${od ? "font-semibold text-red-600" : l === 0 || l === 1 ? "font-medium text-amber-700" : "text-slate-500"}`}>
          {task.dueDate ? (<><Icon name="calendar" className="h-3.5 w-3.5" />{due}</>) : <span className="text-slate-300">No due date</span>}
        </span>
        <span className="sm:hidden"><StatusSelect task={task} small /></span>
      </div>
    </div>
  );
}

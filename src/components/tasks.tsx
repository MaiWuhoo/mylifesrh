"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  daysLeft,
  dueLabel,
  fmt,
  guessLinkType,
  overdue,
  plural,
  safeUrl,
  shortName,
  subLabel,
  tickItem,
  today,
  uid,
  withStatusDates,
} from "@/lib/format";
import {
  internEmail,
  mentorDisplayName,
  notifyMessage,
  sendNotify,
} from "@/lib/notify";
import { C, personTone, TL_SHORT } from "@/lib/styles";
import {
  PRIORITIES,
  TASK_LINK_TYPES,
  TASK_STATUSES,
  type CheckItem,
  type Task,
  type TaskLink,
  type TaskEnv,
  type TaskLinkType,
  type TaskStatus,
} from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useRo } from "./providers/ReadOnly";
import { useExtensionReview } from "./extension";
import { pendingExt } from "@/lib/extensions";
import { descMissing, opOf, opUrl } from "@/lib/openproject";
import { TaskDates } from "./taskDates";
import { useUi } from "./providers/UiProvider";
import { Badge, Btn, Field, Icon, inputCls } from "./ui";

export function useTaskActions() {
  const { db, patch, add, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const ro = useRo();
  const setStatus = async (t: Task, status: TaskStatus) => {
    const n = withStatusDates({ ...t, status });
    await patch("tasks", t.id, {
      status: n.status,
      startedAt: n.startedAt,
      completedAt: n.completedAt,
      submittedAt: n.submittedAt ?? null,
      ...(n.returnedAt !== t.returnedAt ? { returnedAt: n.returnedAt } : {}),
    });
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
                if (
                  await confirm(
                    <>
                      Delete <b>{task.title}</b>?
                    </>,
                  )
                ) {
                  await del("tasks", task.id);
                  closeModal();
                  toast("Deleted");
                }
              }
            : undefined
        }
        onSave={async (data, notify) => {
          let id = task?.id ?? "";
          if (task) await patch("tasks", task.id, data);
          else id = await add("tasks", data);
          closeModal();
          const it = data.internId
            ? db.interns.find((i) => i.id === data.internId)
            : undefined;
          // email the intern when you assign them a new task (or move an existing one to them) and tick the box
          if (notify && it && internEmail(it)) {
            const r = await sendNotify({
              kind: "assigned",
              to: internEmail(it),
              taskId: id,
              internName: shortName(it),
              mentorName: mentorDisplayName(),
              title: data.title,
              project: db.projects.find((p) => p.id === data.projectId)?.name,
              module: subLabel(db.projects, data),
              due: data.dueDate,
              priority: data.priority,
              description: data.notes,
              checklist: (data.checklist ?? []).map((c) => c.t),
            });
            if (r.ok)
              await patch("tasks", id, { emailedAt: new Date().toISOString() });
            toast(
              r.ok
                ? `${task ? "Saved" : "Task added"} · emailed ${shortName(it)}`
                : notifyMessage(r, shortName(it)),
            );
          } else toast(task ? "Saved" : "Task added");
        }}
      />,
      {
        title: task
          ? "Edit task"
          : preset.internId
            ? `Assign a task to ${shortName(db.interns.find((i) => i.id === preset.internId) ?? { name: "intern" })}`
            : "New task",
      },
    );
  /** "Mark as done" popup: where the work is now (mentor only). */
  const markDone = (task: Task, opts: { toLive?: boolean } = {}) =>
    openModal(
      <DoneForm
        task={task}
        toLive={opts.toLive}
        onCancel={closeModal}
        onEdit={() => {
          closeModal();
          openTask(task);
        }}
        onSave={async (d) => {
          const n = withStatusDates({
            ...task,
            status: "Complete" as TaskStatus,
            completedAt: d.doneOn || null,
          });
          await patch("tasks", task.id, {
            status: n.status,
            startedAt: n.startedAt,
            completedAt: n.completedAt,
            submittedAt: n.submittedAt ?? null,
            env: d.env,
            envVersion: d.version,
            doneNote: d.note,
            ...(d.tickAll && task.checklist?.length
              ? { checklist: task.checklist.map((c) => tickItem(c, true)) }
              : {}),
          });
          closeModal();
          toast(
            opts.toLive
              ? `Live${d.version ? ` · ${d.version}` : ""}`
              : `Done · ${d.env === "None" ? "no deploy" : d.env}`,
          );
        }}
      />,
      { title: opts.toLive ? "Move to Live" : "Mark as done" },
    );
  if (ro.on)
    return {
      db,
      markDone: () => {},
      setStatus: async () => {},
      openTask: (task?: Task) => {
        if (task)
          openModal(
            <TaskPeek
              task={task}
              mine={task.internId === ro.me}
              who={
                db.interns.find((x) => x.id === task.internId)
                  ? shortName(db.interns.find((x) => x.id === task.internId)!)
                  : "Mentor"
              }
              module={subLabel(db.projects, task) || "—"}
            />,
            { title: "Task" },
          );
      },
    };
  return { setStatus, openTask, markDone, db };
}

export const ENV_INFO: Record<
  TaskEnv,
  { icon: string; label: string; sub: string; cls: string }
> = {
  Staging: {
    icon: "🧪",
    label: "Staging",
    sub: "On staging, not live yet",
    cls: "bg-amber-50 text-amber-800 ring-amber-300",
  },
  Live: {
    icon: "🚀",
    label: "Live",
    sub: "Released to users",
    cls: "bg-green-50 text-green-700 ring-green-300",
  },
  None: {
    icon: "📄",
    label: "No deploy",
    sub: "Docs, research, meetings",
    cls: "bg-slate-50 text-slate-600 ring-slate-200",
  },
};

function DoneForm({
  task,
  toLive,
  onSave,
  onCancel,
  onEdit,
}: {
  task: Task;
  toLive?: boolean;
  onSave: (d: {
    env: TaskEnv;
    version: string;
    doneOn: string;
    note: string;
    tickAll: boolean;
  }) => Promise<void>;
  onCancel: () => void;
  onEdit: () => void;
}) {
  const { db } = useData();
  const p = db.projects.find((x) => x.id === task.projectId);
  const it = db.interns.find((x) => x.id === task.internId);
  const ck = task.checklist ?? [];
  const open = ck.filter((c) => !c.done).length;
  const [env, setEnv] = useState<TaskEnv>(
    toLive ? "Live" : (task.env ?? "Staging"),
  );
  const [version, setVersion] = useState(toLive ? "" : (task.envVersion ?? ""));
  const [doneOn, setDoneOn] = useState(
    toLive ? (task.completedAt ?? today()) : today(),
  );
  const [note, setNote] = useState(task.doneNote ?? "");
  const [tickAll, setTickAll] = useState(true);
  const [busy, setBusy] = useState(false);
  const versions = [
    ...new Set(
      [p?.versionStaging, p?.versionLive, task.envVersion].filter(
        (v): v is string => !!v?.trim(),
      ),
    ),
  ];
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          await onSave({
            env,
            version: env === "None" ? "" : version.trim(),
            doneOn,
            note: note.trim(),
            tickAll: !toLive && open > 0 && tickAll,
          });
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-4"
    >
      <div className="-mt-1 flex items-start gap-3">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-green-100 text-xl font-bold text-green-600">
          {toLive ? "🚀" : "✓"}
        </span>
        <p className="min-w-0 text-sm text-slate-600">
          <b className="block text-[15px] text-[#1e1b3a]">{task.title}</b>
          {[p?.name, it ? shortName(it) : "You"].filter(Boolean).join(" · ")}
        </p>
      </div>
      {!toLive && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">
            Where is it now?
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(["Staging", "Live", "None"] as TaskEnv[]).map((k) => {
              const i = ENV_INFO[k];
              const on = env === k;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setEnv(k)}
                  className={`rounded-2xl p-3 text-left transition ${on ? (k === "Staging" ? "border-2 border-amber-500 bg-amber-50" : k === "Live" ? "border-2 border-green-500 bg-green-50" : "border-2 border-slate-400 bg-slate-50") : "border border-[#e3dceb] bg-white hover:bg-slate-50"}`}
                >
                  <span className="block text-xl" aria-hidden="true">
                    {i.icon}
                  </span>
                  <b className="block text-sm">{i.label}</b>
                  <span className="text-[11.5px] text-slate-500">{i.sub}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={toLive ? "Done on" : "Done on"}>
          <input
            type="date"
            required
            className={inputCls}
            value={doneOn}
            max={today()}
            onChange={(e) => setDoneOn(e.target.value)}
          />
        </Field>
        {env !== "None" && (
          <Field label={`${env} version (optional)`}>
            <input
              className={`${inputCls} font-mono`}
              list="done-versions"
              placeholder="e.g. v5.4.40"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
            <datalist id="done-versions">
              {versions.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </Field>
        )}
      </div>
      {!toLive && open > 0 && (
        <label className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
          <span className="flex-1">
            ☑ {open} of {ck.length} checklist{" "}
            {open === 1 ? "item is" : "items are"} still open
          </span>
          <input
            type="checkbox"
            checked={tickAll}
            onChange={(e) => setTickAll(e.target.checked)}
            className="h-4 w-4 accent-amber-600"
          />
          <b>Tick them all</b>
        </label>
      )}
      {!toLive && (
        <Field label="Note (optional, shows in the report)">
          <input
            className={inputCls}
            placeholder="e.g. MR !214 merged, tested with 3 zones"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onEdit}
          className="min-h-[42px] rounded-xl px-2 text-sm font-semibold text-pink-700 hover:bg-pink-50"
        >
          ✎ Edit task instead
        </button>
        <span className="flex-1" />
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] rounded-xl bg-green-600 px-5 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-60"
        >
          {toLive
            ? "🚀 Move to Live"
            : `✓ Mark as done · ${ENV_INFO[env].label}`}
        </button>
      </div>
    </form>
  );
}

function TaskForm({
  task,
  preset,
  onSave,
  onCancel,
  onDelete,
}: {
  task?: Task;
  preset: Partial<Task>;
  onSave: (d: Omit<Task, "id">, notify: boolean) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { db } = useData();
  const review = useExtensionReview();
  const [notify, setNotify] = useState(true);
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
    subId: o.subId ?? "",
    milestoneId: o.milestoneId ?? "",
    waitingOn: o.waitingOn ?? "",
  });
  const [check, setCheck] = useState<CheckItem[]>(o.checklist ?? []);
  const proj = db.projects.find((p) => p.id === f.projectId);
  const subs = proj
    ? proj.modules.flatMap((m) =>
        m.subs.map(
          (s) => [s.id, s.name ? `${m.name} › ${s.name}` : m.name] as const,
        ),
      )
    : [];
  const miles = proj?.milestones ?? [];
  const waitOpts = db.tasks.filter(
    (t) =>
      t.id !== task?.id &&
      t.status !== "Complete" &&
      (!f.projectId || t.projectId === f.projectId),
  );
  const [links, setLinks] = useState<TaskLink[]>(
    o.links?.length ? o.links : [{ type: "OpenProject", url: "" }],
  );
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((s) => ({ ...s, [k]: v }));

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
      submittedAt: task?.submittedAt ?? null,
      notes: f.notes.trim(),
      subId: subs.some(([id]) => id === f.subId) ? f.subId : null,
      milestoneId: miles.some((m) => m.id === f.milestoneId)
        ? f.milestoneId
        : null,
      waitingOn: f.waitingOn || null,
      checklist: check.map((c) => ({ ...c, t: c.t.trim() })).filter((c) => c.t),
      links: links
        .map((l) => ({ ...l, url: l.url.trim() }))
        .filter((l) => l.url),
    });
    try {
      const it = f.internId
        ? db.interns.find((i) => i.id === f.internId)
        : undefined;
      await onSave(
        d,
        notify && !!it && !(task && task.internId === f.internId),
      );
    } finally {
      setBusy(false);
    }
  };

  const ext = task ? pendingExt(task) : undefined;
  return (
    <form onSubmit={submit} className="space-y-3">
      {task && ext && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
          <span className="min-w-0 flex-1">
            ⏳ Extension asked: move the due date to <b>{fmt(ext.to)}</b> ·{" "}
            {ext.kind}
          </span>
          <button
            type="button"
            onClick={() => {
              onCancel();
              setTimeout(() => review(task), 0);
            }}
            className="min-h-[36px] rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Review request
          </button>
        </div>
      )}
      {task && <TaskDates t={task} />}
      <Field label="Task">
        <input
          className={inputCls}
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
          required
          autoFocus
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Project">
          <select
            className={inputCls}
            value={f.projectId}
            onChange={(e) => {
              set("projectId", e.target.value);
              set("subId", "");
              set("milestoneId", "");
            }}
          >
            <option value="">— None —</option>
            {db.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assign to">
          <select
            className={inputCls}
            value={f.internId}
            onChange={(e) => set("internId", e.target.value)}
          >
            <option value="">Myself</option>
            {db.interns
              .filter((i) => i.status === "Active" || i.id === f.internId)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {shortName(i)}
                  {i.role ? ` (${i.role})` : ""}
                </option>
              ))}
          </select>
        </Field>
        {subs.length > 0 && (
          <Field label="Sub-module">
            <select
              className={inputCls}
              value={f.subId}
              onChange={(e) => set("subId", e.target.value)}
            >
              <option value="">— None —</option>
              {subs.map(([id, l]) => (
                <option key={id} value={id}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        )}
        {miles.length > 0 && (
          <Field label="Milestone">
            <select
              className={inputCls}
              value={f.milestoneId}
              onChange={(e) => set("milestoneId", e.target.value)}
            >
              <option value="">— None —</option>
              {miles.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Waiting on">
          <select
            className={inputCls}
            value={f.waitingOn}
            onChange={(e) => set("waitingOn", e.target.value)}
          >
            <option value="">Nothing</option>
            {waitOpts.map((t) => {
              const who = db.interns.find((i) => i.id === t.internId);
              return (
                <option key={t.id} value={t.id}>
                  {t.title} ({who ? shortName(who) : "Me"})
                </option>
              );
            })}
          </select>
        </Field>
        <Field label="Status">
          <select
            className={inputCls}
            value={f.status}
            onChange={(e) => set("status", e.target.value as TaskStatus)}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select
            className={inputCls}
            value={f.priority}
            onChange={(e) =>
              set("priority", e.target.value as Task["priority"])
            }
          >
            {PRIORITIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Due">
          <input
            type="date"
            className={inputCls}
            value={f.dueDate}
            onChange={(e) => set("dueDate", e.target.value)}
          />
        </Field>
        <Field label="Start date">
          <input
            type="date"
            className={inputCls}
            value={f.startedAt}
            onChange={(e) => set("startedAt", e.target.value)}
          />
        </Field>
      </div>
      <div>
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Links
        </span>
        <div className="space-y-2">
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <select
                className={`${inputCls} !w-36 flex-none`}
                value={l.type}
                onChange={(e) =>
                  setLinks((ls) =>
                    ls.map((x, j) =>
                      j === i
                        ? { ...x, type: e.target.value as TaskLinkType }
                        : x,
                    ),
                  )
                }
              >
                {TASK_LINK_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input
                type="url"
                placeholder="https://"
                className={`${inputCls} min-w-0 flex-1`}
                value={l.url}
                onChange={(e) => {
                  const url = e.target.value;
                  const g = guessLinkType(url);
                  setLinks((ls) =>
                    ls.map((x, j) =>
                      j === i
                        ? {
                            url,
                            type: g !== "Other" ? (g as TaskLinkType) : x.type,
                          }
                        : x,
                    ),
                  );
                }}
              />
              <button
                type="button"
                aria-label="Remove link"
                onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))}
                className="h-10 w-10 flex-none rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            setLinks((ls) => [...ls, { type: "Docmost", url: "" }])
          }
          className="mt-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          + Add link
        </button>
      </div>
      <Field
        label={f.internId ? "Description (the intern sees this)" : "Notes"}
      >
        <textarea
          className={inputCls}
          rows={3}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <ChecklistEditor items={check} onChange={setCheck} />
      {(() => {
        // offer the email when this is a new assignment: a new task, or an existing one moved to another intern
        const it = f.internId
          ? db.interns.find((i) => i.id === f.internId)
          : undefined;
        if (!it || (task && task.internId === f.internId)) return null;
        const to = internEmail(it);
        return (
          <label
            className={`flex items-start gap-2.5 text-sm ${to ? "cursor-pointer" : "opacity-60"}`}
          >
            <input
              type="checkbox"
              checked={notify && !!to}
              disabled={!to}
              onChange={(e) => setNotify(e.target.checked)}
              className="mt-0.5 h-4 w-4 flex-none accent-pink-600"
            />
            <span>
              Notify {shortName(it)} by email
              {to ? (
                <span className="block text-xs text-slate-500">{to}</span>
              ) : (
                <span className="block text-xs text-slate-500">
                  No email on their profile
                </span>
              )}
            </span>
          </label>
        );
      })()}
      <FormActions busy={busy} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function ChecklistEditor({
  items,
  onChange,
}: {
  items: CheckItem[];
  onChange: (v: CheckItem[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const addItem = () => {
    const t = draft.trim();
    if (!t) return;
    onChange([...items, { id: uid(), t, done: false }]);
    setDraft("");
  };
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        Checklist{" "}
        {items.length > 0 && (
          <span className="text-slate-400">
            · {items.filter((c) => c.done).length}/{items.length}
          </span>
        )}
      </span>
      <ul className="space-y-1">
        {items.map((c) => (
          <li key={c.id} className="flex min-h-[36px] items-center gap-2">
            <input
              type="checkbox"
              checked={c.done}
              aria-label={`Done: ${c.t}`}
              onChange={(e) =>
                onChange(
                  items.map((x) =>
                    x.id === c.id ? tickItem(x, e.target.checked) : x,
                  ),
                )
              }
              className="h-4 w-4 flex-none accent-pink-600"
            />
            <input
              value={c.t}
              aria-label="Checklist item"
              onChange={(e) =>
                onChange(
                  items.map((x) =>
                    x.id === c.id ? { ...x, t: e.target.value } : x,
                  ),
                )
              }
              className={`min-w-0 flex-1 rounded-md px-2 py-1 text-sm hover:bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pink-100 ${c.done ? "text-slate-400 line-through" : ""}`}
            />
            <button
              type="button"
              aria-label="Remove item"
              onClick={() => onChange(items.filter((x) => x.id !== c.id))}
              className="h-8 w-8 flex-none rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder="Add an item and press Enter"
          className={`${inputCls} min-w-0 flex-1`}
        />
        <Btn variant="outline" onClick={addItem}>
          Add
        </Btn>
      </div>
    </div>
  );
}

export function FormActions({
  busy,
  onCancel,
  onDelete,
  saveLabel = "Save",
}: {
  busy?: boolean;
  onCancel: () => void;
  onDelete?: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between pt-2">
      <div>
        {onDelete && (
          <Btn variant="danger" onClick={onDelete}>
            Delete
          </Btn>
        )}
      </div>
      <div className="flex gap-2">
        <Btn variant="ghost" onClick={onCancel}>
          Cancel
        </Btn>
        <Btn type="submit" disabled={busy}>
          {busy ? "Saving…" : saveLabel}
        </Btn>
      </div>
    </div>
  );
}

export function StatusSelect({ task, small }: { task: Task; small?: boolean }) {
  const { setStatus, markDone } = useTaskActions();
  const { toast } = useUi();
  return (
    <select
      aria-label="Status"
      value={task.status}
      onChange={async (e) => {
        if (e.target.value === "Complete") return markDone(task);
        await setStatus(task, e.target.value as TaskStatus);
        toast(`Status → ${e.target.value}`);
      }}
      className={
        small
          ? "rounded-md border-0 bg-transparent px-1 py-0.5 text-[11px] text-slate-500"
          : `rounded-full border-0 px-2 py-1 text-xs font-medium ${C.status[task.status]}`
      }
    >
      {TASK_STATUSES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}

function LinkChips({ task, short }: { task: Task; short?: boolean }) {
  const { db } = useData();
  const ro = useRo();
  // a task from OpenProject: "OP #1423 ↗", and a warning if it has no description yet
  const op = !ro.on && task.opId ? opOf(db) : undefined;
  const wp = op?.items.find((i) => i.id === task.opId);
  return (
    <>
      {op && (
        <a
          href={opUrl(op.url, task.opId!)}
          target="_blank"
          rel="noopener noreferrer"
          title="Open this work package in OpenProject"
          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ring-1 hover:underline ${C.tlink.OpenProject || C.tlink.Other}`}
        >
          OP #{task.opId} ↗
        </a>
      )}
      {wp && !wp.closed && descMissing(wp) && (
        <Link
          href="/openproject"
          title="This work package has no description in OpenProject yet"
          className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600 ring-1 ring-red-200 hover:underline"
        >
          ⚠ No description
        </Link>
      )}
      {(task.links || [])
        .filter((l) => safeUrl(l.url))
        .filter(
          (l) =>
            !(
              op &&
              l.type === "OpenProject" &&
              l.url === opUrl(op.url, task.opId!)
            ),
        )
        .map((l, i) => (
          <a
            key={i}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${l.type}: ${l.url}`}
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 hover:underline ${C.tlink[l.type] || C.tlink.Other}`}
          >
            {short ? TL_SHORT[l.type] || "Link" : l.type} ↗
          </a>
        ))}
    </>
  );
}

export function TaskRow({
  task,
  showProject = true,
}: {
  task: Task;
  showProject?: boolean;
}) {
  const ro = useRo();
  const { db, openTask } = useTaskActions();
  const p = db.projects.find((x) => x.id === task.projectId);
  const it = db.interns.find((x) => x.id === task.internId);
  const od = overdue(task);
  const lbl = dueLabel(task);
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <button
          onClick={() => openTask(task)}
          className={`text-left text-sm font-medium hover:underline ${task.status === "Complete" ? "text-slate-400 line-through" : ""}`}
        >
          {task.title}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {p && showProject && !ro.on && (
            <Link href={`/projects/${p.id}`} className="hover:underline">
              {p.name}
            </Link>
          )}
          {it &&
            (ro.on ? (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800 ring-1 ring-teal-200">
                {it.id === ro.me ? "You" : shortName(it)}
              </span>
            ) : (
              <Link
                href={`/interns/${it.id}`}
                className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800 ring-1 ring-teal-200 hover:underline"
              >
                Intern: {shortName(it)}
              </Link>
            ))}
          <Badge className={C.prio[task.priority]}>{task.priority}</Badge>
          {task.notes && <span className="truncate">· {task.notes}</span>}
          <LinkChips task={task} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span
          className={`text-xs ${od ? "font-semibold text-red-600" : "text-slate-500"}`}
        >
          {task.dueDate ? fmt(task.dueDate) : "No due date"}
          {lbl && ` · ${lbl}`}
        </span>
        {ro.on ? (
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            {task.status === "Active" || task.status === "Backlog"
              ? "To do"
              : task.status}
          </span>
        ) : task.status === "In Review" && it ? (
          <Link
            href={`/interns/review/${task.id}`}
            className="rounded-lg bg-pink-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-600"
          >
            Review →
          </Link>
        ) : (
          <StatusSelect task={task} />
        )}
      </div>
    </li>
  );
}

/** Read-only task details for the intern portal. */
function TaskPeek({
  task,
  mine,
  who,
  module,
}: {
  task: Task;
  mine: boolean;
  who: string;
  module: string;
}) {
  const rows: [string, string][] = [
    [
      "Status",
      task.status === "Active" || task.status === "Backlog"
        ? "To do"
        : task.status,
    ],
    ["Priority", task.priority],
    ["Due", task.dueDate ? fmt(task.dueDate) : "No due date"],
    ["Assigned to", mine ? "You" : who],
    ["Module", module],
  ];
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">{task.title}</h3>
      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <TaskDates t={task} />
      {mine ? (
        <Link
          href={`/portal/tasks?task=${task.id}`}
          className="inline-flex min-h-[42px] items-center rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700"
        >
          Open in My Tasks →
        </Link>
      ) : (
        <p className="text-xs text-slate-500">
          This is a teammate&apos;s task. You can see it but not change it.
        </p>
      )}
    </div>
  );
}

export function TaskCard({ task }: { task: Task }) {
  const ro = useRo();
  const { db, openTask, markDone } = useTaskActions();
  const review = useExtensionReview();
  const ext = pendingExt(task);
  const p = db.projects.find((x) => x.id === task.projectId);
  const it = db.interns.find((x) => x.id === task.internId);
  const done = task.status === "Complete";
  const od = overdue(task);
  const l = daysLeft(task.dueDate);
  const sub = subLabel(db.projects, task);
  const wait = task.waitingOn
    ? db.tasks.find((x) => x.id === task.waitingOn && x.status !== "Complete")
    : undefined;
  const ck = task.checklist ?? [];
  const due = !task.dueDate
    ? ""
    : done
      ? fmt(task.dueDate)
      : l! < 0
        ? `${-l!} ${plural(-l!, "day")} overdue`
        : l === 0
          ? "Due today"
          : l === 1
            ? "Due tomorrow"
            : fmt(task.dueDate);
  return (
    <div
      draggable={!ro.on}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className={`group relative cursor-grab overflow-hidden rounded-[14px] border border-[#ece6f0] bg-white p-3 pl-4 transition hover:-translate-y-0.5 hover:shadow-md hover:shadow-pink-100 ${ro.on ? "cursor-default" : ""} active:cursor-grabbing ${done ? "opacity-70" : ""}`}
    >
      <span
        className={`absolute inset-y-0 left-0 w-1 ${C.prioBar[task.priority] || "bg-slate-300"}`}
        title={`Priority: ${task.priority}`}
      />
      <span className="mb-1 flex items-center gap-1.5">
        {p &&
          (ro.on ? (
            <span className="truncate text-[11px] font-bold uppercase tracking-wide text-pink-700">
              {p.name}
            </span>
          ) : (
            <Link
              href={`/projects/${p.id}`}
              className="truncate text-[11px] font-bold uppercase tracking-wide text-pink-700 hover:underline"
            >
              {p.name}
            </Link>
          ))}
        {task.status === "In Review" && it && !ro.on && (
          <Link
            href={`/interns/review/${task.id}`}
            className="ml-auto rounded-md bg-pink-500 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-pink-600"
          >
            REVIEW
          </Link>
        )}
      </span>
      {sub && (
        <span className="mb-1 block truncate text-[11px] text-slate-500">
          {sub}
        </span>
      )}
      <button
        onClick={() => openTask(task)}
        className={`block w-full text-left text-sm font-medium leading-snug hover:underline ${done ? "text-slate-400 line-through" : ""}`}
      >
        {task.title}
      </button>
      {task.notes && (
        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{task.notes}</p>
      )}
      {wait && (
        <p
          className="mt-1.5 truncate rounded-md bg-amber-50 px-2 py-1 text-[11px] text-amber-800"
          title={wait.title}
        >
          ⏳ Waiting on: {wait.title}
        </p>
      )}
      {ext &&
        (ro.on ? (
          <p className="mt-1.5 rounded-md bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">
            Extension asked: {fmt(ext.to)}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => review(task)}
            className="mt-1.5 block w-full rounded-md bg-amber-100 px-2 py-1 text-left text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
          >
            ⏳ Extension asked → {fmt(ext.to)} · Review
          </button>
        ))}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {ck.length > 0 && (
          <span className="rounded-md bg-[#f4f2f8] px-1.5 py-0.5 text-[11px] font-semibold text-[#4b4769]">
            ☑ {ck.filter((c) => c.done).length}/{ck.length}
          </span>
        )}
        {(task.sentBack ?? 0) > 0 && (
          <span
            className="rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700"
            title="Times sent back"
          >
            ↩ {task.sentBack}
          </span>
        )}
        {done && task.env && !ro.on ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${ENV_INFO[task.env].cls}`}
            title={task.doneNote || undefined}
          >
            {ENV_INFO[task.env].icon} {ENV_INFO[task.env].label}
            {task.envVersion ? ` · ${task.envVersion}` : ""}
          </span>
        ) : (
          <Badge className={C.prio[task.priority]}>{task.priority}</Badge>
        )}
        <LinkChips task={task} short />
        <span className="ml-auto flex gap-1.5">
          {!ro.on && !done && (
            <button
              type="button"
              onClick={() => markDone(task)}
              aria-label={`Mark ${task.title} as done`}
              className="min-h-[28px] whitespace-nowrap rounded-lg border border-green-300 bg-green-50 px-2 text-[11.5px] font-bold text-green-700 hover:bg-green-100"
            >
              ✓ Done
            </button>
          )}
          {!ro.on && done && task.env === "Staging" && (
            <button
              type="button"
              onClick={() => markDone(task, { toLive: true })}
              aria-label={`${task.title} is now live`}
              className="min-h-[28px] whitespace-nowrap rounded-lg border border-violet-300 bg-violet-50 px-2 text-[11.5px] font-bold text-violet-700 hover:bg-violet-100"
            >
              🚀 Now live
            </button>
          )}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#f4eef3] pt-2">
        <span
          className={`inline-flex items-center gap-1 text-xs ${od ? "font-semibold text-red-600" : l === 0 || l === 1 ? "font-medium text-amber-700" : "text-slate-500"}`}
        >
          {task.dueDate ? (
            <>
              <Icon name="calendar" className="h-3.5 w-3.5" />
              {due}
            </>
          ) : (
            <span className="text-slate-300">No due date</span>
          )}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {!ro.on && (
            <span className="sm:hidden">
              <StatusSelect task={task} small />
            </span>
          )}
          {it ? (
            <Link
              href={ro.on ? "#" : `/interns/${it.id}`}
              onClick={ro.on ? (e) => e.preventDefault() : undefined}
              title={it.name}
              className={`flex h-7 max-w-[120px] items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-xs font-medium ring-1 hover:underline ${personTone(it.name).soft}`}
            >
              <span
                className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white ${personTone(it.name).solid}`}
              >
                {shortName(it).charAt(0).toUpperCase()}
              </span>
              <span className="truncate">{shortName(it)}</span>
            </Link>
          ) : (
            <span
              title={ro.on ? "Mentor's task" : "Your task"}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1e1b3a] text-[10px] font-bold text-white"
            >
              {ro.on ? "M" : "Me"}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

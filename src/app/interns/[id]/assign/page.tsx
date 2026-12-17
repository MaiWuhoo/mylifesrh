"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { Card, Empty, inputCls } from "@/components/ui";
import {
  daysLeft,
  guessLinkType,
  safeUrl,
  shortName,
  stripProto,
  subLabel,
  uid,
} from "@/lib/format";
import {
  internEmail,
  mentorDisplayName,
  notifyMessage,
  sendNotify,
} from "@/lib/notify";
import {
  PRIORITIES,
  TASK_LINK_TYPES,
  type CheckItem,
  type Priority,
  type Task,
  type TaskLink,
  type TaskLinkType,
} from "@/lib/types";

const PRIO: Record<string, { on: string; chip: string }> = {
  High: {
    on: "border-pink-700 bg-pink-100 text-pink-700",
    chip: "bg-pink-100 text-pink-700",
  },
  Medium: {
    on: "border-amber-800 bg-amber-100 text-amber-800",
    chip: "bg-amber-100 text-amber-800",
  },
  Low: {
    on: "border-sky-800 bg-sky-100 text-sky-800",
    chip: "bg-sky-100 text-sky-800",
  },
};
const LCHIP: Record<string, string> = {
  OpenProject: "bg-sky-100 text-sky-800",
  Docmost: "bg-pink-100 text-pink-800",
  Discord: "bg-indigo-100 text-indigo-800",
  "GitHub / PR": "bg-slate-200 text-slate-800",
  Figma: "bg-purple-100 text-purple-800",
  Other: "bg-[#f1eef6] text-[#4b4769]",
};
const lbl = "mb-1.5 block text-[13px] font-medium text-[#4b4769]";
const field = `${inputCls} min-h-[44px] !rounded-[10px] !border-[#ece6f0]`;
const dashed =
  "min-h-[36px] rounded-[10px] border border-dashed border-[#d9cfe3] px-3 text-[13px] text-[#4b4769] hover:border-pink-400 hover:text-pink-700";

function dueText(d: string) {
  if (!d) return "No due date";
  const l = daysLeft(d)!;
  const s = new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return l === 0 ? "Due today" : l === 1 ? "Due tomorrow" : `Due ${s}`;
}

export default function AssignTaskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db, add, patch } = useData();
  const { toast } = useUi();
  const { user } = useAuth();
  const [notify, setNotify] = useState(true);
  const i0 = db.interns.find((x) => x.id === id);

  const [title, setTitle] = useState("");
  const [who, setWho] = useState(id);
  const [projectId, setProjectId] = useState(i0?.projectId ?? "");
  const [subId, setSubId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [due, setDue] = useState("");
  const [prio, setPrio] = useState<Priority>("Medium");
  const [waitingOn, setWaitingOn] = useState("");
  const [desc, setDesc] = useState("");
  const [check, setCheck] = useState<CheckItem[]>([]);
  const [newItem, setNewItem] = useState<string | null>(null);
  const [links, setLinks] = useState<TaskLink[]>([]);
  const [newLink, setNewLink] = useState<TaskLink | null>(null);
  const [busy, setBusy] = useState(false);

  if (!i0)
    return (
      <Card>
        <Empty>
          Intern not found.{" "}
          <Link href="/interns" className="underline">
            Back
          </Link>
        </Empty>
      </Card>
    );
  const it = db.interns.find((x) => x.id === who);
  const name = it ? shortName(it) : "you";
  const proj = db.projects.find((p) => p.id === projectId);
  const subs = proj
    ? proj.modules.flatMap((m) =>
        m.subs.map(
          (s) => [s.id, s.name ? `${m.name} › ${s.name}` : m.name] as const,
        ),
      )
    : [];
  const waitOpts = db.tasks.filter(
    (t) => t.status !== "Complete" && (!projectId || t.projectId === projectId),
  );
  const waitTask = db.tasks.find((t) => t.id === waitingOn);
  const back = `/interns/${i0.id}`;

  const addItem = () => {
    const t = (newItem ?? "").trim();
    if (t) setCheck((c) => [...c, { id: uid(), t, done: false }]);
    setNewItem("");
  };
  const addLink = () => {
    if (newLink && safeUrl(newLink.url.trim()))
      setLinks((l) => [...l, { ...newLink, url: newLink.url.trim() }]);
    setNewLink({ type: "Docmost", url: "" });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    const pendingLink =
      newLink && safeUrl(newLink.url.trim())
        ? [{ ...newLink, url: newLink.url.trim() }]
        : [];
    const pendingItem = newItem?.trim()
      ? [{ id: uid(), t: newItem.trim(), done: false }]
      : [];
    const data: Omit<Task, "id"> = {
      title: title.trim(),
      projectId: projectId || null,
      internId: who || null,
      status: "Active",
      priority: prio,
      dueDate: due || null,
      startedAt: null,
      completedAt: null,
      submittedAt: null,
      links: [...links, ...pendingLink],
      notes: desc.trim(),
      subId: subId || null,
      milestoneId: milestoneId || null,
      waitingOn: waitingOn || null,
      checklist: [...check, ...pendingItem],
    };
    try {
      const newId = await add("tasks", data);
      const to = it ? internEmail(it) : "";
      if (it && notify && to) {
        const r = await sendNotify({
          kind: "assigned",
          to,
          taskId: newId,
          internName: name,
          mentorName: mentorDisplayName(user?.name),
          title: data.title,
          project: proj?.name,
          module: subLabel(db.projects, data),
          due: data.dueDate,
          priority: data.priority,
          description: data.notes,
          checklist: (data.checklist ?? []).map((c) => c.t),
        });
        if (r.ok)
          await patch("tasks", newId, { emailedAt: new Date().toISOString() });
        toast(
          r.ok
            ? `Task assigned and emailed to ${name}`
            : notifyMessage(r, name),
        );
      } else {
        toast(it ? `Task assigned to ${name}` : "Task added");
      }
      router.push(it ? `/interns/${it.id}` : "/tasks");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <nav aria-label="Breadcrumb" className="text-[13px] text-[#4b4769]">
        <Link href="/interns" className="hover:underline">
          Interns
        </Link>{" "}
        <span className="text-[#c4bfe3]">›</span>{" "}
        <Link href={back} className="hover:underline">
          {shortName(i0)}
        </Link>{" "}
        <span className="text-[#c4bfe3]">›</span>{" "}
        <b className="text-[#1e1b3a]">Assign task</b>
      </nav>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <form
          onSubmit={submit}
          className="min-w-0 space-y-4 rounded-2xl border border-[#f1e4ef] bg-white p-5 sm:p-6"
        >
          <h1 className="text-2xl font-bold">Assign a task</h1>

          <label className="block">
            <span className={lbl}>Title</span>
            <input
              autoFocus
              required
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Pagination for GET /zones"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block min-w-0">
              <span className={lbl}>Assign to</span>
              <select
                className={field}
                value={who}
                onChange={(e) => setWho(e.target.value)}
              >
                {db.interns
                  .filter((x) => x.status === "Active" || x.id === id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {shortName(x)}
                      {x.role ? ` (${x.role})` : ""}
                    </option>
                  ))}
                <option value="">Myself</option>
              </select>
            </label>
            <label className="block min-w-0">
              <span className={lbl}>Project</span>
              <select
                className={field}
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setSubId("");
                  setMilestoneId("");
                  setWaitingOn("");
                }}
              >
                <option value="">— None —</option>
                {db.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className={lbl}>Sub-module</span>
              <select
                className={field}
                value={subId}
                onChange={(e) => setSubId(e.target.value)}
                disabled={!subs.length}
              >
                <option value="">
                  {subs.length ? "— None —" : "No modules in this project"}
                </option>
                {subs.map(([sid, l]) => (
                  <option key={sid} value={sid}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block min-w-0">
              <span className={lbl}>Due date</span>
              <input
                type="date"
                className={field}
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
            <div className="min-w-0">
              <span className={lbl} id="prio-l">
                Priority
              </span>
              <div
                role="radiogroup"
                aria-labelledby="prio-l"
                className="flex gap-1.5"
              >
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={prio === p}
                    onClick={() => setPrio(p)}
                    className={`min-h-[44px] flex-1 rounded-[10px] border text-[13px] font-semibold ${prio === p ? PRIO[p].on : "border-[#ece6f0] bg-white text-[#4b4769] hover:bg-pink-50"}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <label className="block min-w-0">
              <span className={lbl}>Waiting on (optional)</span>
              <select
                className={field}
                value={waitingOn}
                onChange={(e) => setWaitingOn(e.target.value)}
              >
                <option value="">Nothing</option>
                {waitOpts.map((t) => {
                  const w = db.interns.find((x) => x.id === t.internId);
                  return (
                    <option key={t.id} value={t.id}>
                      {t.title} ({w ? shortName(w) : "Mentor"})
                    </option>
                  );
                })}
              </select>
            </label>
          </div>

          {(proj?.milestones?.length ?? 0) > 0 && (
            <label className="block sm:max-w-[calc(66.666%-0.5rem)]">
              <span className={lbl}>Milestone (optional)</span>
              <select
                className={field}
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
              >
                <option value="">— None —</option>
                {proj!.milestones!.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                    {m.end ? ` · ${m.end}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className={lbl}>Description</span>
            <textarea
              rows={3}
              className={`${field} py-2.5`}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder={
                it ? `What ${name} needs to do, and where to start` : "Notes"
              }
            />
          </label>

          <div>
            <span className={lbl}>Checklist</span>
            <ul className="space-y-1.5">
              {check.map((c) => (
                <li
                  key={c.id}
                  className="flex min-h-[40px] items-center gap-3 rounded-[10px] bg-[#faf8fc] px-3"
                >
                  <span
                    className="h-4 w-4 flex-none rounded border-[1.5px] border-[#c4bfe3] bg-white"
                    aria-hidden="true"
                  />
                  <input
                    value={c.t}
                    aria-label="Checklist item"
                    onChange={(e) =>
                      setCheck((l) =>
                        l.map((x) =>
                          x.id === c.id ? { ...x, t: e.target.value } : x,
                        ),
                      )
                    }
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${c.t}`}
                    onClick={() =>
                      setCheck((l) => l.filter((x) => x.id !== c.id))
                    }
                    className="h-8 w-8 flex-none rounded-lg text-slate-400 hover:bg-white hover:text-red-600"
                  >
                    ✕
                  </button>
                </li>
              ))}
              {newItem !== null && (
                <li className="flex min-h-[40px] items-center gap-3 rounded-[10px] bg-[#faf8fc] px-3 ring-2 ring-pink-100">
                  <span
                    className="h-4 w-4 flex-none rounded border-[1.5px] border-[#c4bfe3] bg-white"
                    aria-hidden="true"
                  />
                  <input
                    autoFocus
                    value={newItem}
                    aria-label="New checklist item"
                    placeholder="Type and press Enter"
                    onChange={(e) => setNewItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addItem();
                      }
                      if (e.key === "Escape") setNewItem(null);
                    }}
                    onBlur={() => {
                      if (newItem.trim()) addItem();
                      else setNewItem(null);
                    }}
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
                  />
                </li>
              )}
            </ul>
            <button
              type="button"
              onClick={() => setNewItem("")}
              className={`mt-2 ${dashed}`}
            >
              + Add item
            </button>
          </div>

          <div>
            <span className={lbl}>Links</span>
            <ul className="space-y-1.5">
              {links.map((l, n) => (
                <li
                  key={n}
                  className="flex min-h-[40px] items-center gap-3 rounded-[10px] bg-[#faf8fc] px-3"
                >
                  <span
                    className={`w-[96px] flex-none rounded-md py-0.5 text-center text-[11px] font-semibold ${LCHIP[l.type]}`}
                  >
                    {l.type}
                  </span>
                  <a
                    href={safeUrl(l.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 truncate text-sm hover:underline"
                  >
                    {stripProto(l.url)}
                  </a>
                  <button
                    type="button"
                    aria-label="Remove link"
                    onClick={() => setLinks((x) => x.filter((_, j) => j !== n))}
                    className="h-8 w-8 flex-none rounded-lg text-slate-400 hover:bg-white hover:text-red-600"
                  >
                    ✕
                  </button>
                </li>
              ))}
              {newLink && (
                <li className="flex flex-wrap items-center gap-2 rounded-[10px] bg-[#faf8fc] p-2 ring-2 ring-pink-100">
                  <select
                    aria-label="Link type"
                    className={`${field} !min-h-[38px] !w-36 flex-none`}
                    value={newLink.type}
                    onChange={(e) =>
                      setNewLink({
                        ...newLink,
                        type: e.target.value as TaskLinkType,
                      })
                    }
                  >
                    {TASK_LINK_TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    autoFocus
                    type="url"
                    aria-label="Link URL"
                    placeholder="https://"
                    className={`${field} !min-h-[38px] min-w-[180px] flex-1`}
                    value={newLink.url}
                    onChange={(e) => {
                      const url = e.target.value;
                      const g = guessLinkType(url);
                      setNewLink({
                        url,
                        type:
                          g !== "Other" ? (g as TaskLinkType) : newLink.type,
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addLink();
                      }
                      if (e.key === "Escape") setNewLink(null);
                    }}
                  />
                  <button
                    type="button"
                    onClick={addLink}
                    className="min-h-[38px] rounded-[10px] bg-[#1e1b3a] px-3 text-[13px] font-medium text-white"
                  >
                    Add
                  </button>
                </li>
              )}
            </ul>
            <button
              type="button"
              onClick={() => setNewLink({ type: "Docmost", url: "" })}
              className={`mt-2 ${dashed}`}
            >
              + Add link
            </button>
          </div>

          {it && (
            <label
              className={`flex items-start gap-3 rounded-xl px-1 ${internEmail(it) ? "cursor-pointer" : "opacity-60"}`}
            >
              <input
                type="checkbox"
                checked={notify && !!internEmail(it)}
                disabled={!internEmail(it)}
                onChange={(e) => setNotify(e.target.checked)}
                className="mt-0.5 h-[18px] w-[18px] flex-none accent-pink-600"
              />
              <span className="text-sm">
                <b className="font-medium">Notify {name} by email</b>
                <span className="block text-xs text-slate-500">
                  {internEmail(it)
                    ? `Sends the task details to ${internEmail(it)}`
                    : `No email on ${name}'s profile. Add one in Edit profile or Portal access.`}
                </span>
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-[#f4eef3] pt-4">
            <Link
              href={back}
              className="flex min-h-[44px] items-center rounded-xl border border-[#ece6f0] bg-white px-4 text-sm font-medium hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="min-h-[44px] rounded-xl bg-pink-500 px-5 text-sm font-semibold text-white hover:bg-pink-600 disabled:opacity-50"
            >
              {busy ? "Assigning…" : it ? "Assign task" : "Add task"}
            </button>
          </div>
        </form>

        <aside className="min-w-0 space-y-3 xl:sticky xl:top-6">
          <p className="text-[11px] font-bold tracking-[0.1em] text-[#6b6889]">
            {it ? `HOW ${name.toUpperCase()} WILL SEE IT` : "PREVIEW"}
          </p>
          <div
            className={`rounded-2xl border border-[#ece6f0] border-l-4 bg-white p-4 ${prio === "High" ? "border-l-pink-500" : prio === "Medium" ? "border-l-amber-400" : "border-l-sky-400"}`}
          >
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#f1eef6] px-2 py-0.5 text-[11px] font-semibold text-[#4b4769]">
                To do
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${PRIO[prio].chip}`}
              >
                {prio}
              </span>
              <span
                className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ${due ? "bg-red-50 text-red-700" : "bg-[#f1eef6] text-[#6b6889]"}`}
              >
                {dueText(due)}
              </span>
            </span>
            {proj && (
              <span className="mt-2 block text-[11px] font-bold uppercase text-pink-700">
                {proj.name}
                {subId
                  ? ` · ${subs.find(([s]) => s === subId)?.[1] ?? ""}`
                  : ""}
              </span>
            )}
            <b className="mt-1 block text-base font-semibold leading-snug">
              {title.trim() || "Task title"}
            </b>
            {desc.trim() && (
              <p className="mt-1 line-clamp-2 text-[13px] text-[#4b4769]">
                {desc.trim()}
              </p>
            )}
            {check.length > 0 && (
              <span className="mt-2 inline-block rounded-md bg-[#f4f2f8] px-1.5 py-0.5 text-[11px] font-semibold text-[#4b4769]">
                ☑ 0/{check.length}
              </span>
            )}
            {links.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {links.map((l, n) => (
                  <span
                    key={n}
                    className="rounded-md bg-[#f4f2f8] px-2 py-0.5 text-[11px] font-semibold text-[#1e1b3a]"
                  >
                    {l.type} ↗
                  </span>
                ))}
              </span>
            )}
            {waitTask && (
              <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
                ⏳ Waiting on: {waitTask.title}
              </p>
            )}
            <span className="mt-3 flex justify-end">
              <span className="rounded-lg bg-[#1e1b3a] px-3 py-1.5 text-xs font-semibold text-white">
                Start task
              </span>
            </span>
          </div>
          <div className="rounded-2xl bg-[#f5f3ff] p-4 text-[13px] leading-relaxed text-[#3b3760]">
            {it ? (
              <>
                It appears in {name}&apos;s <b>My Tasks</b>
                {due ? (
                  <>
                    {" "}
                    and on the calendar on{" "}
                    <b>
                      {new Date(due + "T00:00:00").toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}
                    </b>
                  </>
                ) : null}
                .
                {waitTask && (
                  <>
                    {" "}
                    It is set to wait on <b>“{waitTask.title}”</b>.
                  </>
                )}
                {it.portal?.status !== "active" && (
                  <>
                    {" "}
                    {name} has no portal access yet. You can give it in the{" "}
                    <Link
                      href={`/interns/${it.id}?tab=access`}
                      className="font-medium text-pink-700 underline"
                    >
                      Portal access
                    </Link>{" "}
                    tab.
                  </>
                )}
              </>
            ) : (
              <>This task goes to your own board.</>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { FormActions, useTaskActions } from "@/components/tasks";
import { Card, Empty, Field, inputCls, PageHead, Seg } from "@/components/ui";
import { addDays, uid } from "@/lib/format";
import { NOTE_TAGS, type Note, type NoteItem, type Task } from "@/lib/types";

const TAG: Record<string, { pill: string; card: string; check: string }> = {
  Meeting: { pill: "bg-violet-100 text-violet-800", card: "bg-[#faf8ff]", check: "accent-violet-600" },
  Idea: { pill: "bg-amber-100 text-amber-800", card: "bg-[#fffcf3]", check: "accent-amber-600" },
  Reminder: { pill: "bg-pink-100 text-pink-800", card: "bg-[#fff8fb]", check: "accent-pink-600" },
  Intern: { pill: "bg-teal-100 text-teal-800", card: "bg-[#f5fefc]", check: "accent-teal-600" },
  "": { pill: "bg-[#f1eef6] text-[#4b4769]", card: "bg-white", check: "accent-pink-600" },
};
const tagOf = (t: string) => TAG[t] ?? TAG[""];

/** "just now", "3 h ago", "yesterday", "4 days ago", "12 Nov". */
function when(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  const days = Math.round(mins / 1440);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function NotesPage() {
  const { db, add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const [filter, setFilter] = useState<string>("All");
  const [draft, setDraft] = useState("");
  const [tag, setTag] = useState("");
  const [q, setQ] = useState("");

  const ql = q.trim().toLowerCase();
  const list = db.notes
    .filter((n) => (filter === "All" || n.tag === filter) && (!ql || `${n.title} ${n.text} ${n.items.map((i) => i.t).join(" ")}`.toLowerCase().includes(ql)))
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const weekAgo = addDays(-7);
  const pinned = list.filter((n) => n.pinned);
  const recent = list.filter((n) => !n.pinned && (n.createdAt || "") >= weekAgo);
  const older = list.filter((n) => !n.pinned && (n.createdAt || "") < weekAgo);

  const quickAdd = async () => {
    const t = draft.trim();
    if (!t) return;
    await add("notes", { title: t, text: "", tag, pinned: false, items: [], projectId: null });
    setDraft("");
    toast("Note saved");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      quickAdd();
    }
  };

  const openNote = (n?: Note) =>
    openModal(
      <NoteForm
        n={n}
        preset={{ title: n ? n.title : draft.trim(), tag: n ? n.tag : tag }}
        onCancel={closeModal}
        onDelete={n ? async () => { if (await confirm(<>Delete note <b>{n.title}</b>?</>)) { await del("notes", n.id); closeModal(); toast("Deleted"); } } : undefined}
        onSave={async (d) => {
          if (n) await patch("notes", n.id, d);
          else { await add("notes", d); setDraft(""); }
          closeModal();
          toast(n ? "Saved" : "Note saved");
        }}
      />,
      { title: n ? "Edit note" : "New note" },
    );

  /** Creates a Backlog task from a note (or one checklist line), then opens it so a project and due date can be set. */
  const makeTask = async (n: Note, item?: NoteItem) => {
    const data: Omit<Task, "id"> = {
      title: item ? item.t : n.title,
      projectId: n.projectId,
      internId: null,
      status: "Backlog",
      priority: "Medium",
      dueDate: null,
      startedAt: null,
      completedAt: null,
      links: [],
      notes: item ? `From note: ${n.title}` : [n.text, ...n.items.filter((i) => !i.done).map((i) => `- ${i.t}`)].filter(Boolean).join("\n"),
    };
    const id = await add("tasks", data);
    if (item) await patch("notes", n.id, { items: n.items.map((i) => (i.id === item.id ? { ...i, taskId: id } : i)) });
    else await patch("notes", n.id, { taskId: id });
    toast("Task created in Backlog");
    openTask({ id, ...data });
  };

  const toggle = (n: Note, item: NoteItem) => patch("notes", n.id, { items: n.items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)) });

  const grid = (notes: Note[]) => (
    <section className="gap-4 [column-width:300px]">
      {notes.map((n) => {
        const c = tagOf(n.tag);
        return (
          <article key={n.id} className={`mb-4 flex break-inside-avoid flex-col gap-2.5 rounded-2xl border border-[#f1e4ef] p-4 ${c.card}`}>
            <header className="flex items-center gap-2">
              {n.tag && <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${c.pill}`}>{n.tag}</span>}
              {n.projectId && <span className="truncate text-[11px] font-bold uppercase text-pink-700">{db.projects.find((p) => p.id === n.projectId)?.name}</span>}
              <span className="ml-auto whitespace-nowrap text-[11px] text-slate-500">{when(n.createdAt)}</span>
              <button
                onClick={() => patch("notes", n.id, { pinned: !n.pinned })}
                aria-label={n.pinned ? "Unpin" : "Pin"}
                aria-pressed={n.pinned}
                title={n.pinned ? "Unpin" : "Pin to top"}
                className={`-my-1 flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-white ${n.pinned ? "text-pink-500" : "text-slate-300 hover:text-slate-500"}`}
              >
                ★
              </button>
            </header>
            <button onClick={() => openNote(n)} className="text-left text-base font-semibold leading-snug text-[#1e1b3a] hover:underline">{n.title}</button>
            {n.text && <p className="whitespace-pre-line text-sm leading-relaxed text-[#3b3760]">{n.text}</p>}
            {n.items.length > 0 && (
              <ul className="space-y-0.5">
                {n.items.map((i) => (
                  <li key={i.id} className="flex min-h-[34px] items-center gap-2.5 text-sm">
                    <input type="checkbox" checked={i.done} onChange={() => toggle(n, i)} aria-label={i.t} className={`h-[17px] w-[17px] flex-none ${c.check}`} />
                    <span className={`min-w-0 flex-1 ${i.done ? "text-slate-400 line-through" : ""}`}>{i.t}</span>
                    {i.taskId ? (
                      <Link href="/tasks" className="whitespace-nowrap rounded-md bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold text-violet-800">✓ Task</Link>
                    ) : (
                      !i.done && <button onClick={() => makeTask(n, i)} title="Turn this line into a task" className="whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-100">→ Task</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <footer className="flex items-center gap-2 border-t border-[#f1e4ef] pt-2.5 text-xs text-slate-500">
              <button onClick={() => openNote(n)} className="min-h-[34px] rounded-lg px-2 hover:bg-white hover:text-slate-900">Edit</button>
              {n.taskId ? (
                <Link href="/tasks" className="ml-auto rounded-lg bg-violet-100 px-3 py-1.5 font-semibold text-violet-800">✓ Task created</Link>
              ) : (
                <button onClick={() => makeTask(n)} className="ml-auto min-h-[34px] rounded-[9px] border border-[#ece6f0] bg-white px-3 text-[#1e1b3a] hover:border-pink-300">Make task</button>
              )}
            </footer>
          </article>
        );
      })}
    </section>
  );
  const divider = (label: string, n: number, pink = false) => (
    <div className="flex items-center gap-2.5">
      <span className={`text-xs font-semibold tracking-wider ${pink ? "text-pink-700" : "text-[#4b4769]"}`}>{label}</span>
      <span className="rounded-full bg-white px-2 text-xs text-slate-500 ring-1 ring-[#ece6f0]">{n}</span>
      <span className={`h-px flex-1 ${pink ? "bg-[#f3d3e6]" : "bg-[#ece6f0]"}`} />
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHead
        title="Quick Notes"
        sub="Catch it now, sort it later. Turn any line into a task."
        below={
          <div className="space-y-3">
            <div className="flex min-h-[56px] flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 border-pink-300 bg-white px-4 py-2 focus-within:border-pink-500">
              <span className="text-xl leading-none text-pink-500" aria-hidden="true">+</span>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} aria-label="New note" placeholder="Quick note… press Enter to save" className="min-w-[180px] flex-1 bg-transparent py-2 text-[15px] outline-none" />
              <span className="flex flex-wrap gap-1.5" role="group" aria-label="Tag for the new note">
                {NOTE_TAGS.map((t) => (
                  <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? "" : t)} className={`min-h-[36px] rounded-[10px] border px-3 text-[13px] ${tag === t ? `border-transparent font-medium ${tagOf(t).pill}` : "border-[#ece6f0] bg-white text-[#1e1b3a] hover:bg-pink-50"}`}>
                    {t}
                  </button>
                ))}
                <button type="button" onClick={() => openNote()} className="min-h-[36px] rounded-[10px] px-3 text-[13px] text-pink-700 hover:bg-pink-50">More…</button>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Seg label="Filter" value={filter} onChange={setFilter} options={["All", ...NOTE_TAGS]} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes…" aria-label="Search notes" className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#f3d3e6] bg-white px-3 text-sm sm:max-w-xs" />
            </div>
          </div>
        }
      />

      {!list.length ? (
        <Card><Empty>{db.notes.length ? "No notes match." : "No notes yet. Type one above and press Enter."}</Empty></Card>
      ) : (
        <>
          {pinned.length > 0 && (<>{divider("★ PINNED", pinned.length, true)}{grid(pinned)}</>)}
          {recent.length > 0 && (<>{divider("THIS WEEK", recent.length)}{grid(recent)}</>)}
          {older.length > 0 && (<>{divider("EARLIER", older.length)}{grid(older)}</>)}
        </>
      )}
    </div>
  );
}

function NoteForm({ n, preset, onSave, onCancel, onDelete }: { n?: Note; preset: { title: string; tag: string }; onSave: (d: Omit<Note, "id">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const [f, setF] = useState({
    title: preset.title,
    text: n?.text ?? "",
    tag: preset.tag,
    projectId: n?.projectId ?? "",
    pinned: n?.pinned ?? false,
    lines: (n?.items ?? []).map((i) => i.t).join("\n"),
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // keep ticks and task links for lines that did not change
    const old = n?.items ?? [];
    const items: NoteItem[] = f.lines.split("\n").map((t) => t.trim()).filter(Boolean).map((t) => old.find((i) => i.t === t) ?? { id: uid(), t, done: false });
    await onSave({ title: f.title.trim(), text: f.text.trim(), tag: f.tag, projectId: f.projectId || null, pinned: f.pinned, items, taskId: n?.taskId ?? null });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Title"><input autoFocus required className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
      <Field label="Note"><textarea rows={3} className={inputCls} value={f.text} onChange={(e) => set("text", e.target.value)} /></Field>
      <Field label="Checklist (one item per line)"><textarea rows={4} className={inputCls} placeholder={"Ask QA for the UAT date\nShare the API naming guide"} value={f.lines} onChange={(e) => set("lines", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tag">
          <select className={inputCls} value={f.tag} onChange={(e) => set("tag", e.target.value)}>
            <option value="">None</option>
            {NOTE_TAGS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Project">
          <select className={inputCls} value={f.projectId} onChange={(e) => set("projectId", e.target.value)}>
            <option value="">None</option>
            {db.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </div>
      <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" checked={f.pinned} onChange={(e) => set("pinned", e.target.checked)} className="h-4 w-4 accent-pink-600" />Pin to top</label>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}


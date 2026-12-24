"use client";

import { ExtensionBox } from "@/components/portal/extensionBox";
import { TaskDates } from "@/components/taskDates";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ActionButton,
  COL_STYLE,
  DueChip,
  PrioChip,
  StatusChip,
  useMove,
} from "@/components/portal/bits";
import { usePortal } from "@/components/portal/PortalProvider";
import { useUi } from "@/components/providers/UiProvider";
import { Seg } from "@/components/ui";
import {
  tickItem,
  fmt,
  guessLinkType,
  safeUrl,
  stripProto,
  today,
  uid,
} from "@/lib/format";
import { colOf, PORTAL_COLS, type PortalView } from "@/lib/portal";
import { TASK_LINK_TYPES, type Task, type TaskLinkType } from "@/lib/types";

const when = (iso: string) => {
  const d = new Date(iso);
  return iso.slice(0, 10) === today()
    ? `today, ${d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })}`
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
function subName(v: PortalView, t: Task) {
  if (!t.subId) return "";
  for (const p of v.projects)
    for (const m of p.modules) {
      const s = m.subs.find((x) => x.id === t.subId);
      if (s) return s.name ? `${m.name} › ${s.name}` : m.name;
    }
  return "";
}

export default function PortalTasks() {
  const { view, tasks, team, readOnly } = usePortal();
  const { openModal } = useUi();
  const qs = useSearchParams();
  const [proj, setProj] = useState("");
  const [scope, setScope] = useState<"mine" | "team">("mine");
  const [sel, setSel] = useState<string | null>(qs.get("task"));
  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[role=dialog]"))
        setSel(null);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [sel]);
  if (!view) return null;

  const multi = view.projects.length > 1;
  const list = (scope === "mine" ? tasks : team).filter(
    (t) => !proj || t.projectId === proj,
  );
  const all = [...tasks, ...team];
  const selected = all.find((t) => t.id === sel) ?? null;
  const who = (t: Task) =>
    t.internId === view.internId
      ? "You"
      : (view.team.find((m) => m.id === t.internId)?.name ??
        (t.internId ? "Team-mate" : view.mentorName));
  const projOptions: [string, string][] = [
    ["", "All projects"],
    ...view.projects.map((p) => [p.id, p.name] as [string, string]),
  ];

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] bg-[#e6f6f2] px-5 py-5 sm:px-7">
        <div>
          <h1 className="text-[26px] font-bold leading-tight sm:text-3xl">
            My Tasks<span className="text-teal-600">_</span>
          </h1>
          <p className="mt-1.5 text-[15px] text-[#4b4769]">
            {view.perms.seeTeam && view.team.length
              ? "Your tasks, and what your team-mates are working on"
              : "Everything your mentor has assigned to you"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view.perms.seeTeam && view.team.length > 0 && (
            <Seg
              label="Whose tasks"
              value={scope}
              onChange={(v) => {
                setScope(v);
                setSel(null);
              }}
              options={
                [
                  ["mine", "My tasks"],
                  ["team", "Team tasks"],
                ] as const
              }
            />
          )}
          {multi && (
            <div className="max-w-full overflow-x-auto">
              <Seg
                label="Project"
                value={proj}
                onChange={setProj}
                options={projOptions}
              />
            </div>
          )}
          {view.perms.ownTasks && scope === "mine" && (
            <button
              disabled={readOnly}
              onClick={() =>
                openModal(<OwnTaskForm />, { title: "Add my own task" })
              }
              className="min-h-[42px] rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
            >
              + Add my own task
            </button>
          )}
        </div>
      </section>

      <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 overflow-x-auto pb-2">
          <div className="grid min-w-[760px] grid-cols-4 gap-3">
            {PORTAL_COLS.map(([c, label]) => {
              const items = list
                .filter((t) => colOf(t) === c)
                .sort((a, b) =>
                  c === "done"
                    ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "")
                    : (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
                );
              return (
                <section
                  key={c}
                  aria-label={label}
                  className={`flex min-h-[420px] flex-col gap-2.5 rounded-2xl p-3 ${COL_STYLE[c].bg}`}
                >
                  <header className="flex items-center gap-2 px-1">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${COL_STYLE[c].dot}`}
                    />
                    <b className="text-sm font-semibold">{label}</b>
                    <span className="ml-auto rounded-full bg-white px-2 text-xs text-[#4b4769]">
                      {items.length}
                    </span>
                  </header>
                  {items.map((t) => {
                    const waits = t.waitingOn
                      ? all.find((x) => x.id === t.waitingOn)
                      : undefined;
                    const blocked = waits && waits.status !== "Complete";
                    const blocks = all.filter(
                      (x) =>
                        x.waitingOn === t.id &&
                        x.status !== "Complete" &&
                        x.internId !== t.internId,
                    );
                    const p = view.projects.find((x) => x.id === t.projectId);
                    const isNew =
                      scope === "mine" &&
                      t.status === "Active" &&
                      !t.startedAt &&
                      (t.createdAt ?? "") >=
                        new Date(Date.now() - 3 * 864e5).toISOString();
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSel(t.id)}
                        aria-pressed={sel === t.id}
                        className={`flex flex-col gap-1.5 rounded-[14px] border bg-white p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md ${sel === t.id ? "border-teal-500 ring-2 ring-teal-100" : "border-[#e3efec]"}`}
                      >
                        <span className="flex flex-wrap items-center gap-1.5">
                          <PrioChip p={t.priority} />
                          {isNew && (
                            <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              NEW
                            </span>
                          )}
                          {(multi || !proj) && p && (
                            <span className="truncate text-[10px] font-bold uppercase tracking-wide text-teal-700">
                              {p.name}
                            </span>
                          )}
                        </span>
                        <b className="text-sm font-semibold leading-snug">
                          {t.title}
                        </b>
                        <span className="flex flex-wrap gap-1.5">
                          {blocked && (
                            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                              ⏳ Waiting on {who(waits!)}
                            </span>
                          )}
                          {blocks.length > 0 && (
                            <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">
                              {who(blocks[0])} needs this
                            </span>
                          )}
                          {(t.checklist?.length ?? 0) > 0 && (
                            <span className="rounded-md bg-[#f1eef6] px-1.5 py-0.5 text-[11px] font-semibold text-[#4b4769]">
                              ☑ {t.checklist!.filter((x) => x.done).length}/
                              {t.checklist!.length}
                            </span>
                          )}
                          {(t.sentBack ?? 0) > 0 &&
                            t.status === "In Progress" && (
                              <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">
                                Sent back
                              </span>
                            )}
                        </span>
                        <span className="flex items-center gap-2">
                          <DueChip t={t} />
                          {scope === "team" && (
                            <span className="ml-auto truncate text-[11px] text-slate-500">
                              {who(t)}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                  {!items.length && (
                    <p className="rounded-xl border border-dashed border-[#d6e3e0] px-3 py-6 text-center text-xs text-slate-400">
                      Nothing here
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        {/* detail: side panel on wide screens, bottom sheet on small ones */}
        <div
          className={`${selected ? "fixed inset-0 z-40 flex items-end bg-black/30 sm:items-stretch sm:justify-end 2xl:static 2xl:z-auto 2xl:block 2xl:bg-transparent" : "hidden 2xl:block"}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSel(null);
          }}
        >
          <div className="fade max-h-[88vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:h-full sm:max-h-none sm:w-[440px] sm:rounded-none 2xl:sticky 2xl:top-6 2xl:h-auto 2xl:max-h-[calc(100vh-3rem)] 2xl:w-auto 2xl:rounded-2xl 2xl:border 2xl:border-[#e3efec] 2xl:shadow-none">
            {selected ? (
              <Detail
                key={selected.id}
                t={selected}
                who={who}
                sub={subName(view, selected)}
                onClose={() => setSel(null)}
              />
            ) : (
              <p className="p-8 text-center text-sm text-slate-500">
                Pick a task to see its details, links and comments.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Detail({
  t,
  who,
  sub,
  onClose,
}: {
  t: Task;
  who: (t: Task) => string;
  sub: string;
  onClose: () => void;
}) {
  const { view, tasks, team, update, readOnly } = usePortal();
  const { toast } = useUi();
  const move = useMove();
  const [note, setNote] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [link, setLink] = useState({
    type: "Docmost" as TaskLinkType,
    url: "",
  });
  if (!view) return null;
  const mine = t.internId === view.internId;
  const canTalk = mine && !readOnly && view.perms.comment;
  const canTick =
    mine && !readOnly && t.status !== "Complete" && t.status !== "In Review";
  const all = [...tasks, ...team];
  const waits = t.waitingOn ? all.find((x) => x.id === t.waitingOn) : undefined;
  const blocks = all.filter(
    (x) => x.waitingOn === t.id && x.status !== "Complete" && x.id !== t.id,
  );
  const p = view.projects.find((x) => x.id === t.projectId);
  const lastBack =
    (t.sentBack ?? 0) > 0 && t.status === "In Progress"
      ? [...(t.comments ?? [])].reverse().find((c) => c.by === "mentor")
      : undefined;
  const save = async (patch: Partial<Task>, ok?: string) => {
    try {
      await update(t, patch);
      if (ok) toast(ok);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save");
    }
  };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!msg.trim()) return;
    await save({
      comments: [
        ...(t.comments ?? []),
        {
          id: uid(),
          by: view.internId,
          t: msg.trim(),
          at: new Date().toISOString(),
        },
      ],
    });
    setMsg("");
  };
  const addLink = async (e: FormEvent) => {
    e.preventDefault();
    const url = link.url.trim();
    if (!safeUrl(url)) return toast("Paste a full link starting with https://");
    await save(
      { internLinks: [...(t.internLinks ?? []), { type: link.type, url }] },
      "Link added",
    );
    setLink({ type: "Docmost", url: "" });
  };
  const lbl = "text-[11px] font-bold tracking-[0.1em] text-[#4b4769]";
  const nv = note ?? t.internNotes ?? "";

  return (
    <div className="space-y-4 p-5">
      <div className="flex items-start gap-2">
        <span className="flex flex-1 flex-wrap items-center gap-1.5">
          <StatusChip t={t} />
          <PrioChip p={t.priority} />
          <DueChip t={t} />
        </span>
        <button
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 h-9 w-9 flex-none rounded-lg text-slate-400 hover:bg-slate-100 2xl:hidden"
        >
          ✕
        </button>
      </div>
      <div>
        <h2 className="text-xl font-bold leading-snug">{t.title}</h2>
        <p className="mt-1 text-xs text-slate-500">
          {[
            p?.name,
            sub,
            t.createdAt ? `assigned ${fmt(t.createdAt.slice(0, 10))}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {!mine && (
        <p className="inline-block rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800">
          Read only · this is {who(t)}&apos;s task
        </p>
      )}
      {lastBack && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm">
          <b className="block text-red-900">Sent back by {view.mentorName}</b>
          <span className="whitespace-pre-line text-red-800">{lastBack.t}</span>
        </div>
      )}
      {t.notes && (
        <p className="whitespace-pre-line text-sm leading-relaxed text-[#3b3760]">
          {t.notes}
        </p>
      )}
      {waits && waits.status !== "Complete" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm">
          <b className="block text-amber-900">Waiting on {who(waits)}</b>
          <span className="text-amber-800">
            “{waits.title}” is{" "}
            {waits.status === "In Review"
              ? "in review"
              : waits.status.toLowerCase()}
            . You can prepare, but finish after it is done.
          </span>
        </div>
      )}
      {t.waitingOn && !waits && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          This task waits on another task. Ask {view.mentorName} when it is
          ready.
        </div>
      )}
      {blocks.length > 0 && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-3 text-sm">
          <b className="block text-teal-900">
            {blocks.map(who).join(", ")} {blocks.length > 1 ? "need" : "needs"}{" "}
            this
          </b>
          <span className="text-teal-800">
            For “{blocks[0].title}”. Submit it for review when it is done so
            they can continue.
          </span>
        </div>
      )}

      <TaskDates t={t} />

      <ExtensionBox t={t} />

      {(t.checklist?.length ?? 0) > 0 && (
        <div>
          <p className={lbl}>
            CHECKLIST · {t.checklist!.filter((c) => c.done).length}/
            {t.checklist!.length}
          </p>
          <ul className="mt-1.5">
            {t.checklist!.map((c) => (
              <li key={c.id}>
                <label
                  className={`flex min-h-[38px] items-center gap-3 text-sm ${canTick ? "cursor-pointer" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={c.done}
                    disabled={!canTick}
                    onChange={(e) =>
                      save({
                        checklist: t.checklist!.map((x) =>
                          x.id === c.id ? tickItem(x, e.target.checked) : x,
                        ),
                      })
                    }
                    className="h-[18px] w-[18px] accent-teal-600"
                  />
                  <span className={c.done ? "text-slate-400 line-through" : ""}>
                    {c.t}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mine && (
        <div>
          <p className={lbl}>MY NOTES</p>
          <textarea
            rows={3}
            disabled={!canTalk}
            value={nv}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What you tried, what's left, questions…"
            className="mt-1.5 w-full rounded-xl border border-[#e3efec] px-3 py-2 text-sm focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
          />
          {note !== null && note !== (t.internNotes ?? "") && (
            <div className="mt-1 flex justify-end">
              <button
                onClick={async () => {
                  await save({ internNotes: note.trim() }, "Note saved");
                  setNote(null);
                }}
                className="min-h-[36px] rounded-[10px] border border-[#e3efec] px-3 text-[13px] font-medium hover:bg-teal-50"
              >
                Save note
              </button>
            </div>
          )}
        </div>
      )}
      {!mine && t.internNotes && (
        <div>
          <p className={lbl}>{who(t).toUpperCase()}&apos;S NOTES</p>
          <p className="mt-1 whitespace-pre-line text-sm text-[#3b3760]">
            {t.internNotes}
          </p>
        </div>
      )}

      <div>
        <p className={lbl}>LINKS</p>
        <ul className="mt-1.5 space-y-1.5">
          {[
            ...t.links.map((l) => ({ ...l, by: view.mentorName })),
            ...(t.internLinks ?? []).map((l) => ({
              ...l,
              by: mine ? "You" : who(t),
            })),
          ].map((l, n) => (
            <li key={n}>
              <a
                href={safeUrl(l.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[40px] items-center gap-2.5 rounded-[10px] bg-[#f4f7f6] px-3 text-sm hover:bg-teal-50"
              >
                <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold">
                  {l.type}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {stripProto(l.url)}
                </span>
                <span className="text-[11px] text-slate-500">{l.by}</span>↗
              </a>
            </li>
          ))}
          {!t.links.length && !(t.internLinks ?? []).length && (
            <li className="text-sm text-slate-400">No links yet.</li>
          )}
        </ul>
        {canTalk && (
          <form
            onSubmit={addLink}
            className="mt-2 flex flex-wrap gap-2 rounded-xl border border-dashed border-teal-300 p-2"
          >
            <select
              aria-label="Link type"
              value={link.type}
              onChange={(e) =>
                setLink({ ...link, type: e.target.value as TaskLinkType })
              }
              className="min-h-[40px] rounded-[10px] border border-[#e3efec] bg-white px-2 text-sm"
            >
              {TASK_LINK_TYPES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input
              aria-label="Link"
              type="url"
              placeholder="Paste a link, e.g. your Docmost page"
              value={link.url}
              onChange={(e) => {
                const url = e.target.value;
                const g = guessLinkType(url);
                setLink({
                  url,
                  type: g !== "Other" ? (g as TaskLinkType) : link.type,
                });
              }}
              className="min-h-[40px] min-w-[160px] flex-1 rounded-[10px] border border-[#e3efec] px-3 text-sm"
            />
            <button className="min-h-[40px] rounded-[10px] bg-[#1e1b3a] px-3 text-[13px] font-semibold text-white">
              + Add link
            </button>
          </form>
        )}
      </div>

      <div className="border-t border-[#eef2f1] pt-4">
        <p className={lbl}>COMMENTS</p>
        <ul className="mt-2 space-y-2">
          {(t.comments ?? []).map((c) => {
            const me = c.by === view.internId;
            const name =
              c.by === "mentor"
                ? view.mentorName
                : me
                  ? "You"
                  : (view.team.find((m) => m.id === c.by)?.name ?? "Intern");
            return (
              <li
                key={c.id}
                className={`rounded-xl px-3.5 py-2.5 ${me ? "ml-8 bg-[#e6f6f2]" : "mr-8 bg-[#f4f2f8]"}`}
              >
                <span className="block text-[11px] text-slate-500">
                  {name} · {when(c.at)}
                </span>
                <span className="whitespace-pre-line text-sm">{c.t}</span>
              </li>
            );
          })}
          {!(t.comments ?? []).length && (
            <li className="text-sm text-slate-400">No comments yet.</li>
          )}
        </ul>
        {canTalk && (
          <form onSubmit={send} className="mt-2 flex gap-2">
            <input
              aria-label="Comment"
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder="Ask your mentor…"
              className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#e3efec] px-3 text-sm focus:border-teal-400 focus:outline-none"
            />
            <button className="min-h-[42px] rounded-xl border border-[#e3efec] px-4 text-sm font-medium hover:bg-teal-50">
              Send
            </button>
          </form>
        )}
      </div>

      {mine && (
        <div className="space-y-2 border-t border-[#eef2f1] pt-4">
          <ActionButton t={t} full />
          {t.status === "In Progress" && view.perms.status && !readOnly && (
            <button
              onClick={() => move(t, "Active")}
              className="min-h-[38px] w-full rounded-[10px] text-[13px] text-slate-500 hover:bg-slate-50"
            >
              Move back to To do
            </button>
          )}
          {t.status === "In Review" && (
            <p className="text-center text-xs text-slate-500">
              Sent {t.submittedAt ? when(t.submittedAt) : ""}. {view.mentorName}{" "}
              will mark it complete or send it back with a comment.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function OwnTaskForm() {
  const { view, create } = usePortal();
  const { closeModal, toast } = useUi();
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(view?.projects[0]?.id ?? "");
  const [due, setDue] = useState("");
  if (!view) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await create({
      title: title.trim(),
      projectId: projectId || null,
      internId: view.internId,
      status: "Active",
      priority: "Medium",
      dueDate: due || null,
      startedAt: null,
      completedAt: null,
      submittedAt: null,
      links: [],
      notes: "",
      checklist: [],
      comments: [],
    });
    closeModal();
    toast("Task added");
  };
  const f =
    "min-h-[42px] w-full rounded-xl border border-[#e3efec] px-3 text-sm";
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Task
        </span>
        <input
          autoFocus
          required
          className={f}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Project
          </span>
          <select
            className={f}
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            {view.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">
            Due
          </span>
          <input
            type="date"
            className={f}
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={closeModal}
          className="min-h-[42px] rounded-xl px-4 text-sm"
        >
          Cancel
        </button>
        <button className="min-h-[42px] rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white">
          Add task
        </button>
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import { MilestoneTimeline } from "@/components/milestoneTimeline";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { FormActions, TaskRow, useTaskActions } from "@/components/tasks";
import {
  Badge,
  Bar,
  Btn,
  Card,
  Empty,
  Field,
  inputCls,
  SecHead,
} from "@/components/ui";
import { fmt, sortTasks, today, uid } from "@/lib/format";
import {
  currentVersion,
  daysFrom,
  KIND_STYLE,
  milestonePct,
  projectMilestones,
  shiftDate,
  STATUS_STYLE,
  versionGroups,
  type VersionGroup,
} from "@/lib/milestones";
import { MILESTONE_KINDS, type Milestone, type Project } from "@/lib/types";

/** Project timeline on the project page, one version at a time. Status and progress come from the linked tasks. */
export function MilestoneSection({ p }: { p: Project }) {
  const { db, patch } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const [sel, setSel] = useState<string | null>(null);
  const [pickedVer, setPickedVer] = useState<string | null>(null);
  const all = projectMilestones(p, db.tasks);
  const groups = versionGroups(all);
  const cur = currentVersion(groups);
  const group: VersionGroup | undefined =
    groups.find((g) => g.key === pickedVer) ?? cur;
  const ms = group?.items ?? [];
  const pct = milestonePct(ms);
  const doneN = ms.filter((m) => m.status === "Completed").length;
  const raw = p.milestones ?? [];
  const versions = groups.map((g) => g.key).filter(Boolean);
  const save = (d: Partial<Project>) => patch("projects", p.id, d);
  const saveList = (list: Milestone[]) => save({ milestones: list });

  // Done versions after the last two go into a "Past versions" picker.
  const doneGroups = groups.filter((g) => g.done);
  const pastHidden = new Set(
    doneGroups.slice(0, Math.max(0, doneGroups.length - 2)).map((g) => g.key),
  );
  const tabs = groups.filter(
    (g) => !pastHidden.has(g.key) || g.key === group?.key,
  );
  const past = groups.filter((g) => pastHidden.has(g.key));

  const openM = (m?: Milestone, version?: string) =>
    openModal(
      <MilestoneForm
        m={m}
        version={m ? (m.version ?? "") : (version ?? group?.key ?? "")}
        versions={versions}
        taskCount={
          m ? db.tasks.filter((t) => t.milestoneId === m.id).length : 0
        }
        onCancel={closeModal}
        onDelete={
          m
            ? async () => {
                const linked = db.tasks.filter((t) => t.milestoneId === m.id);
                if (
                  !(await confirm(
                    <>
                      Delete milestone <b>{m.title}</b>?
                      {linked.length ? (
                        <> Its {linked.length} task(s) are kept but unlinked.</>
                      ) : null}
                    </>,
                  ))
                )
                  return;
                for (const t of linked)
                  await patch("tasks", t.id, { milestoneId: null });
                await saveList(raw.filter((x) => x.id !== m.id));
                if (sel === m.id) setSel(null);
                closeModal();
                toast("Milestone deleted");
              }
            : undefined
        }
        onSave={async (d) => {
          await saveList(
            m
              ? raw.map((x) => (x.id === m.id ? { ...x, ...d } : x))
              : [...raw, { id: uid(), ...d }],
          );
          setPickedVer(d.version ?? "");
          closeModal();
          toast(m ? "Saved" : "Milestone added");
        }}
      />,
      { title: m ? "Edit milestone" : "New milestone" },
    );

  const openVersion = () =>
    openModal(
      <VersionForm
        groups={groups}
        onCancel={closeModal}
        onSave={async ({ version, start, copyFrom }) => {
          const src = groups.find((g) => g.key === copyFrom);
          if (src && src.items.length) {
            const base = src.items
              .map((x) => x.start || x.end || "")
              .filter(Boolean)
              .sort()[0];
            const shift = base && start ? daysFrom(base, start) : 0;
            const copies: Milestone[] = src.items.map((x) => ({
              id: uid(),
              title: src.key ? x.title.split(src.key).join(version) : x.title,
              kind: x.kind,
              start: shiftDate(x.start, shift),
              end: shiftDate(x.end, shift),
              notes: x.notes,
              doneOn: null,
              version,
            }));
            await saveList([...raw, ...copies]);
            setPickedVer(version);
            setSel(null);
            closeModal();
            toast(`Ver ${version} created with ${copies.length} milestones`);
          } else {
            closeModal();
            setPickedVer(version);
            openM(undefined, version);
          }
        }}
      />,
      { title: "New version" },
    );

  const picked = ms.find((m) => m.id === sel);
  const pickedTasks = picked
    ? db.tasks.filter((t) => t.milestoneId === picked.id).sort(sortTasks)
    : [];
  const unlinked = all.length
    ? db.tasks.filter(
        (t) =>
          t.projectId === p.id && !t.milestoneId && t.status !== "Complete",
      ).length
    : 0;
  // "Ver.1.1.4", "v1.1.4" and "1.1.4" count as the same version; the update keeps your prefix style.
  const bare = (v: string) => v.trim().replace(/^v(er)?\.?\s*/i, "");
  const prefix = (p.versionLive.match(/^\s*v(er)?\.?\s*/i) ?? [""])[0].trim();
  const liveFor = (v: string) =>
    prefix ? `${prefix}${/\.$/.test(prefix) ? "" : " "}${v}` : v;
  const askLive =
    group &&
    group.key &&
    group.released &&
    bare(p.versionLive) !== bare(group.key) &&
    !(p.liveAskSkipped ?? []).includes(group.key);

  return (
    <section>
      <SecHead
        icon="calendar"
        title="Project Timeline"
        right={
          <div className="flex flex-wrap gap-2">
            <Btn variant="outline" onClick={openVersion}>
              + New version
            </Btn>
            <Btn variant="outline" onClick={() => openM()}>
              + Milestone
            </Btn>
          </div>
        }
      />
      <Card>
        {all.length && group ? (
          <div className="space-y-4">
            <div
              className="flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Versions"
            >
              {tabs.map((g) => {
                const on = g.key === group.key;
                return (
                  <button
                    key={g.key || "none"}
                    role="tab"
                    aria-selected={on}
                    onClick={() => {
                      setPickedVer(g.key);
                      setSel(null);
                    }}
                    className={`min-h-[38px] rounded-full px-3.5 text-sm font-medium ${on ? "bg-[#1e1b3a] text-white" : g.done ? "bg-green-50 text-green-800 ring-1 ring-green-200 hover:bg-green-100" : "bg-white text-slate-700 ring-1 ring-[#ece6f0] hover:bg-pink-50"}`}
                  >
                    {g.done && "✓ "}
                    {g.label}
                    {g === cur && !g.done && (
                      <span
                        className={`ml-1.5 rounded-full px-1.5 text-[10px] font-semibold ${on ? "bg-pink-500 text-white" : "bg-pink-100 text-pink-700"}`}
                      >
                        current
                      </span>
                    )}
                  </button>
                );
              })}
              {past.length > 0 && (
                <select
                  aria-label="Past versions"
                  value=""
                  onChange={(e) => {
                    setPickedVer(e.target.value);
                    setSel(null);
                  }}
                  className="min-h-[38px] rounded-full border border-[#ece6f0] bg-white px-3 text-sm text-slate-600"
                >
                  <option value="">Past versions ({past.length})</option>
                  {past.map((g) => (
                    <option key={g.key || "none"} value={g.key}>
                      ✓ {g.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {askLive && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900 ring-1 ring-green-200">
                <span className="min-w-0 flex-1">
                  <b>{group.label}</b> is released. Update the project&apos;s
                  Live version from{" "}
                  <code className="font-mono">{p.versionLive || "—"}</code> to{" "}
                  <code className="font-mono font-semibold">
                    {liveFor(group.key)}
                  </code>
                  ?
                </span>
                <Btn
                  onClick={async () => {
                    await save({ versionLive: liveFor(group.key) });
                    toast(`Live version is now ${liveFor(group.key)}`);
                  }}
                >
                  Update Live version
                </Btn>
                <Btn
                  variant="ghost"
                  onClick={() =>
                    save({
                      liveAskSkipped: [...(p.liveAskSkipped ?? []), group.key],
                    })
                  }
                >
                  Not now
                </Btn>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="text-sm text-slate-500">
                {group.done ? (
                  <>
                    All milestones of <b>{group.label}</b> are completed.
                  </>
                ) : (
                  "Status and progress update by themselves from the tasks linked to each milestone."
                )}
              </p>
              <div className="min-w-[200px]">
                <p className="text-xs text-slate-500">
                  {group.key ? `${group.label} progress` : "Timeline progress"}
                </p>
                <p className="text-2xl font-bold">{pct}%</p>
                <Bar
                  pct={pct}
                  cls={group.done ? "bg-green-600" : "bg-pink-500"}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {doneN} of {ms.length} milestones completed
                </p>
              </div>
            </div>

            <MilestoneTimeline
              items={ms}
              selected={sel}
              onSelect={(id) => setSel((s) => (s === id ? null : id))}
            />

            {picked ? (
              <div className="rounded-xl border border-pink-100 bg-pink-50/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{picked.title}</p>
                    <p className="text-xs text-slate-500">
                      {picked.kind} · {picked.status}
                      {picked.doneOn ? ` on ${fmt(picked.doneOn)}` : ""}
                      {picked.manual ? " (set by hand)" : ""}
                    </p>
                    {picked.notes && (
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-600">
                        {picked.notes}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Btn
                      variant="outline"
                      onClick={() =>
                        openTask(undefined, {
                          projectId: p.id,
                          milestoneId: picked.id,
                          dueDate: picked.end,
                        })
                      }
                    >
                      + Task here
                    </Btn>
                    <Btn
                      variant="outline"
                      onClick={() => openM(raw.find((x) => x.id === picked.id))}
                    >
                      Edit
                    </Btn>
                  </div>
                </div>
                {pickedTasks.length ? (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg bg-white px-2">
                    {pickedTasks.map((t) => (
                      <TaskRow key={t.id} task={t} showProject={false} />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    No tasks linked yet. Add one here, or pick this milestone
                    when you create or edit a task.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Click a milestone to see its tasks.
                {unlinked
                  ? ` ${unlinked} open task(s) in this project aren't linked to a milestone.`
                  : ""}
              </p>
            )}

            <details className="group rounded-xl border border-slate-100">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium text-slate-700 hover:bg-pink-50/50 [&::-webkit-details-marker]:hidden">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 flex-none text-slate-400 transition group-open:rotate-90"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
                <span className="flex-1">
                  All milestones{group.key ? ` in ${group.label}` : ""} (
                  {ms.length})
                </span>
                <span className="text-xs font-normal text-slate-500">
                  {doneN} done
                  {ms.some((m) => m.overdue)
                    ? ` · ${ms.filter((m) => m.overdue).length} overdue`
                    : ""}
                </span>
              </summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-100 px-3">
                {ms.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-center gap-3 py-2.5"
                  >
                    <span
                      className={`h-2.5 w-2.5 flex-none rounded-full ${KIND_STYLE[m.kind].dot}`}
                      aria-hidden="true"
                    />
                    <button
                      onClick={() => setSel(m.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block font-medium hover:underline">
                        {m.title}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {m.kind} ·{" "}
                        {m.start && m.end && m.start !== m.end
                          ? `${fmt(m.start)} – ${fmt(m.end)}`
                          : fmt(m.end || m.start) || "No date"}
                        {m.total ? ` · ${m.done}/${m.total} tasks` : ""}
                      </span>
                    </button>
                    <Badge className={STATUS_STYLE[m.status]}>{m.status}</Badge>
                    {m.overdue && (
                      <span className="text-xs font-semibold text-red-600">
                        Overdue
                      </span>
                    )}
                    <Btn
                      variant="ghost"
                      onClick={() => openM(raw.find((x) => x.id === m.id))}
                    >
                      Edit
                    </Btn>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        ) : (
          <Empty>
            No milestones yet. Click &quot;+ New version&quot; to start one
            (e.g. 2.7.6), then add its stages: design, development, testing,
            release.
          </Empty>
        )}
      </Card>
    </section>
  );
}

function VersionForm({
  groups,
  onSave,
  onCancel,
}: {
  groups: VersionGroup[];
  onSave: (d: {
    version: string;
    start: string;
    copyFrom: string;
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const named = groups.filter((g) => g.items.length);
  const last = named[named.length - 1];
  const [version, setVersion] = useState("");
  const [start, setStart] = useState(today());
  const [copyFrom, setCopyFrom] = useState(last ? last.key || "__none" : "");
  const [busy, setBusy] = useState(false);
  const taken = groups.some(
    (g) => g.key && g.key.toLowerCase() === version.trim().toLowerCase(),
  );
  const src = named.find((g) => (g.key || "__none") === copyFrom);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const v = version.trim().replace(/^ver\.?\s*/i, "");
        if (!v || taken || busy) return;
        setBusy(true);
        try {
          await onSave({
            version: v,
            start,
            copyFrom: src ? src.key : "\u0000",
          });
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3"
    >
      <Field label="Version">
        <input
          autoFocus
          required
          className={inputCls}
          placeholder={last?.key ? `e.g. after ${last.key}` : "e.g. 2.7.6"}
          value={version}
          onChange={(e) => setVersion(e.target.value)}
        />
      </Field>
      {taken && (
        <p className="text-xs text-red-600">
          This version already exists. Pick its tab instead.
        </p>
      )}
      <Field label="Copy milestones from">
        <select
          className={inputCls}
          value={copyFrom}
          onChange={(e) => setCopyFrom(e.target.value)}
        >
          <option value="">Don&apos;t copy, start empty</option>
          {named.map((g) => (
            <option key={g.key || "none"} value={g.key || "__none"}>
              {g.label} ({g.items.length} milestones)
            </option>
          ))}
        </select>
      </Field>
      {src && (
        <>
          <Field label="New version starts on">
            <input
              type="date"
              className={inputCls}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </Field>
          <p className="text-xs text-slate-500">
            Copies{" "}
            {src.items
              .map((m) => m.title)
              .slice(0, 4)
              .join(", ")}
            {src.items.length > 4 ? "…" : ""}, with the same gaps between dates,
            moved to start on this day. Tasks aren&apos;t copied.
          </p>
        </>
      )}
      <FormActions
        busy={busy}
        onCancel={onCancel}
        saveLabel={src ? "Create version" : "Next: add milestone"}
      />
    </form>
  );
}

function MilestoneForm({
  m,
  version,
  versions,
  taskCount,
  onSave,
  onCancel,
  onDelete,
}: {
  m?: Milestone;
  version: string;
  versions: string[];
  taskCount: number;
  onSave: (d: Omit<Milestone, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    title: m?.title ?? "",
    kind: m?.kind ?? "Development",
    start: m?.start ?? "",
    end: m?.end ?? "",
    notes: m?.notes ?? "",
    done: !!m?.doneOn,
    version,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((s) => ({ ...s, [k]: v }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.title.trim() || busy) return;
        setBusy(true);
        try {
          await onSave({
            title: f.title.trim(),
            kind: f.kind,
            start: f.start || null,
            end: f.end || f.start || null,
            notes: f.notes.trim(),
            doneOn: f.done ? (m?.doneOn ?? today()) : null,
            version: f.version.trim().replace(/^ver\.?\s*/i, ""),
          });
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3"
    >
      <Field label="Milestone">
        <input
          autoFocus
          required
          className={inputCls}
          placeholder="e.g. Enhancement Manage User & Profile API"
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <select
            className={inputCls}
            value={f.kind}
            onChange={(e) => set("kind", e.target.value as Milestone["kind"])}
          >
            {MILESTONE_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Version">
          <input
            list="ms-versions"
            className={inputCls}
            placeholder="e.g. 2.7.6"
            value={f.version}
            onChange={(e) => set("version", e.target.value)}
          />
          <datalist id="ms-versions">
            {versions.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start">
          <input
            type="date"
            className={inputCls}
            value={f.start}
            onChange={(e) => set("start", e.target.value)}
          />
        </Field>
        <Field label="End">
          <input
            type="date"
            className={inputCls}
            value={f.end}
            min={f.start || undefined}
            onChange={(e) => set("end", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Notes (optional)">
        <textarea
          rows={2}
          className={inputCls}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={f.done}
          onChange={(e) => set("done", e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-pink-600"
        />
        <span>
          Mark as completed by hand
          <span className="block text-xs text-slate-400">
            {taskCount
              ? `Not needed: it completes by itself when its ${taskCount} task(s) are done.`
              : "For a milestone with no tasks, such as a release."}
          </span>
        </span>
      </label>
      <FormActions busy={busy} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

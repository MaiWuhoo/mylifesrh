"use client";

import { TimelineSync } from "./integrations";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useRo } from "@/components/providers/ReadOnly";
import { useUi } from "@/components/providers/UiProvider";
import { TaskRow, useTaskActions } from "@/components/tasks";
import {
  daysBetween,
  fmt,
  iso,
  onProject,
  shortName,
  sortTasks,
  today,
  uid,
} from "@/lib/format";
import {
  currentVersion,
  daysFrom,
  milestonePct,
  projectMilestones,
  shiftDate,
  versionGroups,
  type MilestoneView,
  type VersionGroup,
} from "@/lib/milestones";
import {
  MILESTONE_KINDS,
  type Milestone,
  type Project,
  type Task,
} from "@/lib/types";

/* ------------------------------ looks ------------------------------ */
const KIND_BAR: Record<string, string> = {
  Design: "bg-sky-400",
  Development: "bg-emerald-400",
  Testing: "bg-violet-500",
  Enhancement: "bg-pink-400",
  Release: "bg-[#1e1b3a]",
};
const KIND_DOT: Record<string, string> = {
  Design: "text-sky-500",
  Development: "text-emerald-500",
  Testing: "text-violet-500",
  Enhancement: "text-pink-500",
  Release: "text-[#1e1b3a]",
};
const ST_CHIP: Record<string, string> = {
  Completed: "bg-green-50 text-green-700",
  "In Progress": "bg-violet-50 text-violet-700",
  Upcoming: "bg-slate-100 text-slate-600",
};
const inp =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";
const card = "min-w-0 rounded-2xl border border-[#efe9f3] bg-white";
const D = (s: string) => new Date(s + "T00:00:00");
const plus = (s: string, n: number) => {
  const d = D(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const diff = (a: string, b: string) => Math.round((+D(b) - +D(a)) / 864e5);
const short = (s: string) =>
  D(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const range = (m: { start: string | null; end: string | null }) =>
  m.start && m.end && m.start !== m.end
    ? `${short(m.start)} – ${short(m.end)}`
    : m.end || m.start
      ? short((m.end || m.start)!)
      : "No date";
const mPct = (m: MilestoneView) =>
  m.status === "Completed"
    ? 100
    : m.total
      ? Math.round((m.done / m.total) * 100)
      : 0;

/* ------------------------------ section ------------------------------ */
/** Project timeline on the project page, one version at a time. Status and progress come from the linked tasks. */
/** Finished late or early against the milestone's end date. */
export function doneTiming(
  m: MilestoneView,
): { label: string; late: boolean } | null {
  if (m.status !== "Completed" || !m.doneOn || !m.end) return null;
  const d = daysBetween(m.end, m.doneOn.slice(0, 10));
  if (d > 0) return { label: `Late ${d}d`, late: true };
  if (d < 0) return { label: `Early ${-d}d`, late: false };
  return null;
}
function TimingTag({ m }: { m: MilestoneView }) {
  const x = doneTiming(m);
  if (!x) return null;
  return (
    <span
      className={`flex-none rounded px-1 text-[10px] font-bold ${x.late ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}
    >
      {x.label}
    </span>
  );
}

export function MilestoneSection({ p }: { p: Project }) {
  const ro = useRo();
  const { db, patch } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const [sel, setSel] = useState<string | null>(null);
  const [pickedVer, setPickedVer] = useState<string | null>(null);
  // ?ms=<id> (from the Timeline page) opens that milestone and its version
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("ms");
    const m = id ? (p.milestones ?? []).find((x) => x.id === id) : null;
    if (!m) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setSel(m.id);
    setPickedVer(m.version ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [p.milestones]);
  const [scale, setScale] = useState<"day" | "week" | "month">("week");
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
  const [calM, setCalM] = useState(today().slice(0, 7));
  const all = projectMilestones(p, db.tasks);
  const groups = versionGroups(all);
  const cur = currentVersion(groups);
  const group: VersionGroup | undefined =
    groups.find((g) => g.key === pickedVer) ?? cur;
  const ms = group?.items ?? [];
  const pct = milestonePct(ms);
  const raw = p.milestones ?? [];
  const versions = groups.map((g) => g.key).filter(Boolean);
  const save = (d: Partial<Project>) => patch("projects", p.id, d);
  const saveList = (list: Milestone[]) => save({ milestones: list });
  /** Marks a milestone done (today) or not done, without opening the form. */
  const toggleDone = async (m: MilestoneView) => {
    const open = db.tasks.filter(
      (t) => t.milestoneId === m.id && t.status !== "Complete",
    ).length;
    if (
      !m.manual &&
      open &&
      !(await confirm(
        <>
          <b>{m.title}</b> still has {open} open task(s). Mark it done anyway?
        </>,
        { title: "Mark as done", yes: "Mark as done" },
      ))
    )
      return;
    await saveList(
      raw.map((x) =>
        x.id === m.id ? { ...x, doneOn: m.manual ? null : today() } : x,
      ),
    );
    toast(m.manual ? "Marked as not done" : "Marked as done");
  };
  const ptasks = db.tasks.filter((t) => t.projectId === p.id);

  const doneGroups = groups.filter((g) => g.done);
  const pastHidden = new Set(
    doneGroups.slice(0, Math.max(0, doneGroups.length - 2)).map((g) => g.key),
  );
  const tabs = groups.filter(
    (g) => !pastHidden.has(g.key) || g.key === group?.key,
  );
  const past = groups.filter((g) => pastHidden.has(g.key));

  /** Asks, unlinks its tasks and deletes the milestone. True when deleted. */
  const delM = async (m: Milestone) => {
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
      return false;
    for (const t of linked) await patch("tasks", t.id, { milestoneId: null });
    await saveList(raw.filter((x) => x.id !== m.id));
    if (sel === m.id) setSel(null);
    toast("Milestone deleted");
    return true;
  };

  const openM = (m?: Milestone, version?: string) =>
    openModal(
      <MilestoneForm
        m={m}
        view={m ? all.find((x) => x.id === m.id) : undefined}
        version={m ? (m.version ?? "") : (version ?? group?.key ?? "")}
        versions={versions}
        tasks={ptasks}
        onCancel={closeModal}
        onNewTask={
          m
            ? () => {
                closeModal();
                openTask(undefined, {
                  projectId: p.id,
                  milestoneId: m.id,
                  dueDate: m.end,
                });
              }
            : undefined
        }
        onDelete={
          m
            ? async () => {
                if (await delM(m)) closeModal();
              }
            : undefined
        }
        onSave={async (d, links) => {
          const id = m?.id ?? uid();
          await saveList(
            m
              ? raw.map((x) => (x.id === m.id ? { ...x, ...d } : x))
              : [...raw, { id, ...d }],
          );
          for (const t of ptasks) {
            const want = links.includes(t.id);
            if (want && t.milestoneId !== id)
              await patch("tasks", t.id, { milestoneId: id });
            if (!want && t.milestoneId === id)
              await patch("tasks", t.id, { milestoneId: null });
          }
          setPickedVer(d.version ?? "");
          closeModal();
          toast(m ? "Saved" : "Milestone added");
        }}
      />,
      { title: m ? "Edit Milestone" : "Add Milestone", wide: true },
    );

  const openVersion = () =>
    openModal(
      <VersionForm
        groups={groups}
        projectName={p.name}
        onCancel={closeModal}
        onSave={async ({ version, start, copyFrom, pick, askLive }) => {
          if (!askLive)
            await save({
              liveAskSkipped: [...(p.liveAskSkipped ?? []), version],
            });
          const src = groups.find((g) => g.key === copyFrom);
          const items = src ? src.items.filter((x) => pick.includes(x.id)) : [];
          if (items.length) {
            const base = items
              .map((x) => x.start || x.end || "")
              .filter(Boolean)
              .sort()[0];
            const shift = base && start ? daysFrom(base, start) : 0;
            const copies: Milestone[] = items.map((x) => ({
              id: uid(),
              title: src!.key ? x.title.split(src!.key).join(version) : x.title,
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
      { title: "New version", wide: true },
    );

  const openRename = () => {
    if (!group) return;
    const from = group.key;
    const live = !!from && bare(p.versionLive) === bare(from);
    openModal(
      <RenameVersionForm
        from={from}
        label={group.label}
        count={group.items.length}
        titlesHave={!!from && group.items.some((x) => x.title.includes(from))}
        live={live ? p.versionLive : ""}
        taken={groups.map((g) => g.key).filter((k) => k && k !== from)}
        onCancel={closeModal}
        onSave={async ({ to, titles, updateLive }) => {
          await save({
            milestones: raw.map((x) =>
              (x.version ?? "").trim() === from
                ? {
                    ...x,
                    version: to,
                    title:
                      titles && from ? x.title.split(from).join(to) : x.title,
                  }
                : x,
            ),
            ...(p.liveAskSkipped?.includes(from)
              ? {
                  liveAskSkipped: p.liveAskSkipped.map((v) =>
                    v === from ? to : v,
                  ),
                }
              : {}),
            ...(updateLive ? { versionLive: liveFor(to) } : {}),
          });
          setPickedVer(to);
          closeModal();
          toast(`Renamed to Ver ${to}`);
        }}
      />,
      { title: from ? `Rename ${group.label}` : "Name this version" },
    );
  };

  const picked = ms.find((m) => m.id === sel);
  const pickedTasks = picked
    ? db.tasks.filter((t) => t.milestoneId === picked.id).sort(sortTasks)
    : [];
  const unlinked = all.length
    ? ptasks.filter((t) => !t.milestoneId && t.status !== "Complete").length
    : 0;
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

  // version numbers
  const t0 = today();
  const dates = ms.flatMap((m) => [m.start, m.end]).filter(Boolean) as string[];
  const vFrom = dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : t0;
  const vTo = dates.length
    ? dates.reduce((a, b) => (a > b ? a : b))
    : plus(t0, 14);
  const vTasks = ptasks.filter((t) => ms.some((m) => m.id === t.milestoneId));
  const vDone = vTasks.filter((t) => t.status === "Complete").length;
  const nDone = ms.filter((m) => m.status === "Completed").length;
  const nProg = ms.filter((m) => m.status === "In Progress").length;
  const left = diff(t0, vTo);

  // gantt columns
  const unit = scale === "day" ? 1 : scale === "week" ? 7 : 30;
  let g0 = vFrom;
  if (scale === "week") g0 = plus(vFrom, -((D(vFrom).getDay() + 6) % 7));
  if (scale === "month") g0 = vFrom.slice(0, 8) + "01";
  const cols: { label: string; from: string }[] = [];
  for (let d = g0, k = 0; d <= vTo && k < 60; k++) {
    cols.push({
      label:
        scale === "month"
          ? D(d).toLocaleDateString("en-GB", { month: "short" })
          : short(d),
      from: d,
    });
    d =
      scale === "month"
        ? iso(new Date(D(d).getFullYear(), D(d).getMonth() + 1, 1))
        : plus(d, unit);
  }
  const gEnd =
    scale === "month"
      ? iso(
          new Date(
            D(cols[cols.length - 1].from).getFullYear(),
            D(cols[cols.length - 1].from).getMonth() + 1,
            1,
          ),
        )
      : plus(cols[cols.length - 1].from, unit);
  const span = Math.max(1, diff(g0, gEnd));
  const pos = (d: string) =>
    Math.max(0, Math.min(100, (diff(g0, d) / span) * 100));
  const bar = (a: string, b: string) => ({
    left: `${pos(a)}%`,
    width: `${Math.max(1.5, pos(plus(b, 1)) - pos(a))}%`,
  });
  const todayIn = t0 >= g0 && t0 < gEnd;

  // calendar
  const cFirst = `${calM}-01`;
  const cStart = plus(cFirst, -((D(cFirst).getDay() + 6) % 7));
  const cells: string[] = [];
  for (let k = 0; k < 42; k++) cells.push(plus(cStart, k));
  const marks = new Map<string, string>();
  for (const m of ms)
    if (m.end || m.start) marks.set((m.end || m.start)!, "bg-purple-500");
  for (const t of ptasks)
    if (t.dueDate && t.status !== "Complete" && !marks.has(t.dueDate))
      marks.set(t.dueDate, "bg-pink-400");
  const events = db.events
    .filter((e) => e.projectId === p.id && e.date >= t0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  const upMs = ms
    .filter(
      (m) =>
        m.status !== "Completed" &&
        (m.end || m.start) &&
        (m.end || m.start)! >= t0,
    )
    .slice(0, 3 - Math.min(3, events.length));
  const team = db.interns.filter(
    (i) => onProject(i, p.id) && i.status !== "Completed",
  );

  const verRange = dates.length
    ? `${short(vFrom)} – ${short(vTo)} ${vTo.slice(0, 4)}`
    : "No dates yet";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold">Project Timeline</h2>
          <p className="text-sm text-[#4b4769]">
            Milestones grouped by version. Pick a version to see its roadmap.
            Status and progress come from the linked tasks.
          </p>
        </div>
        <div
          role="group"
          aria-label="Scale"
          className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
        >
          {(
            [
              ["day", "Day"],
              ["week", "Week"],
              ["month", "Month"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={scale === k}
              onClick={() => setScale(k)}
              className={`min-h-[36px] rounded-[9px] px-3.5 text-sm ${scale === k ? "bg-pink-600 font-semibold text-white" : "text-slate-700"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <span className="flex min-h-[42px] items-center gap-2 rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm">
          📅 {verRange}
        </span>
      </div>

      <div className={`${card} flex flex-wrap items-center gap-2 p-2`}>
        <span className="px-2 text-[13px] font-semibold text-slate-500">
          Version
        </span>
        <div
          role="tablist"
          aria-label="Versions"
          className="flex flex-wrap gap-1.5"
        >
          {tabs.map((g) => {
            const on = g.key === group?.key;
            return (
              <button
                key={g.key || "none"}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setPickedVer(g.key);
                  setSel(null);
                }}
                className={`flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ${on ? "bg-pink-600 text-white" : g.done ? "border border-green-200 bg-green-50 text-green-800" : "border border-[#e7e1ee] bg-white"}`}
              >
                {g.done && "✓ "}
                {g.label}
                {g === cur && !g.done && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-bold ${on ? "bg-white/25" : "bg-pink-100 text-pink-700"}`}
                  >
                    Current
                  </span>
                )}
                {g.released && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-bold ${on ? "bg-white/25" : "bg-green-100 text-green-700"}`}
                  >
                    Live
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {past.length > 0 && (
          <select
            aria-label="Past versions"
            value=""
            onChange={(e) => {
              setPickedVer(e.target.value);
              setSel(null);
            }}
            className="min-h-[38px] rounded-full border border-[#e7e1ee] bg-white px-3 text-sm text-slate-600"
          >
            <option value="">Past versions ({past.length})</option>
            {past.map((g) => (
              <option key={g.key || "none"} value={g.key}>
                ✓ {g.label}
              </option>
            ))}
          </select>
        )}
        <span className="flex-1" />
        {!ro.on && <TimelineSync p={p} />}
        {!ro.on && group && (
          <button
            type="button"
            onClick={openRename}
            className="min-h-[38px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            ✎ {group.key ? "Rename version" : "Name version"}
          </button>
        )}
        {!ro.on && (
          <button
            type="button"
            onClick={openVersion}
            className="min-h-[38px] rounded-xl border border-pink-300 px-3 text-sm font-semibold text-pink-700 hover:bg-pink-50"
          >
            + New version
          </button>
        )}
      </div>

      {askLive && group && !ro.on && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900 ring-1 ring-green-200">
          <span className="min-w-0 flex-1">
            <b>{group.label}</b> is released. Update the project&apos;s Live
            version from{" "}
            <code className="font-mono">{p.versionLive || "—"}</code> to{" "}
            <code className="font-mono font-semibold">
              {liveFor(group.key)}
            </code>
            ?
          </span>
          <button
            type="button"
            onClick={async () => {
              await save({ versionLive: liveFor(group.key) });
              toast(`Live version is now ${liveFor(group.key)}`);
            }}
            className="min-h-[40px] rounded-xl bg-green-600 px-4 font-semibold text-white"
          >
            Update Live version
          </button>
          <button
            type="button"
            onClick={() =>
              save({ liveAskSkipped: [...(p.liveAskSkipped ?? []), group.key] })
            }
            className="min-h-[40px] rounded-xl px-3 font-medium hover:bg-green-100"
          >
            Not now
          </button>
        </div>
      )}

      {all.length && group ? (
        <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_290px]">
          <div className="min-w-0 space-y-4">
            <div
              className={`${card} flex flex-wrap items-center gap-x-8 gap-y-3 p-4`}
            >
              <div className="flex items-center gap-3">
                <div className="relative h-14 w-14">
                  <svg
                    viewBox="0 0 36 36"
                    className="h-14 w-14 -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="18"
                      cy="18"
                      r="15.9"
                      fill="none"
                      stroke="#f1eef5"
                      strokeWidth="4"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.9"
                      fill="none"
                      stroke={group.done ? "#16a34a" : "#ec4899"}
                      strokeWidth="4"
                      strokeDasharray={`${pct} 100`}
                      strokeLinecap="round"
                    />
                  </svg>
                  <b className="absolute inset-0 flex items-center justify-center text-xs">
                    {pct}%
                  </b>
                </div>
                <div>
                  <b className="block">
                    {group.key
                      ? `${group.label} progress`
                      : "Timeline progress"}
                  </b>
                  <span className="text-[13px] text-slate-500">
                    {vDone} of {vTasks.length} tasks done
                  </span>
                </div>
              </div>
              {(
                [
                  [ms.length, "Milestones", ""],
                  [nDone, "Completed", "text-green-600"],
                  [nProg, "In Progress", "text-violet-600"],
                  [ms.length - nDone - nProg, "Upcoming", "text-slate-500"],
                ] as const
              ).map(([n, l, c]) => (
                <div key={l}>
                  <b className={`block text-2xl ${c}`}>{n}</b>
                  <span className="text-[13px] text-slate-500">{l}</span>
                </div>
              ))}
              <div>
                <b className="block text-2xl">
                  {group.done ? "✓" : left >= 0 ? left : -left}
                </b>
                <span className="text-[13px] text-slate-500">
                  {group.done
                    ? "All done"
                    : left >= 0
                      ? `days left · ${short(vTo)}`
                      : "days late"}
                </span>
              </div>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
              <section className={`${card} p-4`}>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="font-semibold">Milestones ({ms.length})</h3>
                  {!ro.on && (
                    <button
                      type="button"
                      onClick={() => openM()}
                      className="min-h-[34px] rounded-lg px-2 text-[13px] font-semibold text-pink-600 hover:bg-pink-50"
                    >
                      + Add Milestone
                    </button>
                  )}
                </div>
                {ms.map((m) => {
                  const pc = mPct(m);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSel(sel === m.id ? null : m.id)}
                      className={`flex w-full gap-2.5 border-t border-[#f3eff6] py-2.5 text-left first:border-0 ${sel === m.id ? "bg-pink-50/60" : "hover:bg-slate-50/60"}`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full text-[10px] font-bold ${m.status === "Completed" ? "bg-green-500 text-white" : m.status === "In Progress" ? "border-[3px] border-violet-500" : "border-2 border-slate-300"}`}
                      >
                        {m.status === "Completed" ? "✓" : ""}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-1">
                          <b
                            className={`text-sm leading-snug ${m.status === "Completed" ? "text-slate-500" : ""}`}
                          >
                            {m.title}
                          </b>
                          <span
                            className={`flex-none rounded-full px-2 py-0.5 text-[10px] font-semibold ${m.overdue ? "bg-red-50 text-red-700" : ST_CHIP[m.status]}`}
                          >
                            {m.overdue ? "Overdue" : m.status}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                          {m.kind}
                          {m.status === "Completed" && m.doneOn && (
                            <>
                              {" "}
                              · done{" "}
                              {new Date(
                                m.doneOn.slice(0, 10) + "T00:00:00",
                              ).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "short",
                              })}
                            </>
                          )}
                          <TimingTag m={m} />
                        </span>
                        <span className="mt-0.5 flex justify-between text-xs">
                          <span>📅 {range(m)}</span>
                          <b>{pc}%</b>
                        </span>
                        <span className="mt-1 block h-1 rounded-full bg-slate-100">
                          <span
                            className={`block h-1 rounded-full ${m.status === "Completed" ? "bg-green-500" : (KIND_BAR[m.kind] ?? "bg-pink-400")}`}
                            style={{ width: `${pc}%` }}
                          />
                        </span>
                      </span>
                    </button>
                  );
                })}
              </section>

              <section className={`${card} p-4`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Project Timeline (Gantt)</h3>
                  <span className="flex flex-wrap gap-3 text-xs text-slate-600">
                    {MILESTONE_KINDS.filter((k) =>
                      ms.some((m) => m.kind === k),
                    ).map((k) => (
                      <span key={k}>
                        <span className={KIND_DOT[k]}>●</span> {k}
                      </span>
                    ))}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <div
                    style={{
                      minWidth: Math.max(
                        520,
                        200 + cols.length * (scale === "day" ? 34 : 70),
                      ),
                    }}
                  >
                    <div
                      className="grid border-b border-slate-200 pb-1 text-[11px] font-semibold text-slate-500"
                      style={{
                        gridTemplateColumns: `180px repeat(${cols.length}, minmax(0,1fr))`,
                      }}
                    >
                      <span>Milestone / Task</span>
                      {cols.map((c) => (
                        <span key={c.from} className="truncate text-center">
                          {c.label}
                        </span>
                      ))}
                    </div>
                    <div className="relative">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 grid"
                        style={{
                          left: 180,
                          gridTemplateColumns: `repeat(${cols.length}, minmax(0,1fr))`,
                        }}
                      >
                        {cols.map((c) => (
                          <span
                            key={c.from}
                            className="border-l border-[#f1edf6]"
                          />
                        ))}
                      </div>
                      {todayIn && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-0"
                          style={{ left: 180 }}
                        >
                          <div
                            className="absolute inset-y-0 w-0.5 bg-pink-500"
                            style={{ left: `${pos(t0)}%` }}
                          >
                            <span className="absolute -top-0.5 left-1 whitespace-nowrap rounded bg-pink-500 px-1 text-[9px] font-bold text-white">
                              Today
                            </span>
                          </div>
                        </div>
                      )}
                      {ms.map((m) => {
                        const kids = ptasks.filter(
                          (t) => t.milestoneId === m.id,
                        );
                        const opened = !!openRows[m.id];
                        const a = m.start || m.end,
                          b = m.end || m.start;
                        return (
                          <div key={m.id}>
                            <div
                              className="grid min-h-[38px] items-center border-b border-[#f6f3f9]"
                              style={{
                                gridTemplateColumns: "180px minmax(0,1fr)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenRows({ ...openRows, [m.id]: !opened })
                                }
                                disabled={!kids.length}
                                aria-expanded={opened}
                                className="flex min-w-0 items-center gap-1 pr-2 text-left text-[13px] font-semibold"
                              >
                                <span className="w-3 text-slate-400">
                                  {kids.length ? (opened ? "▾" : "▸") : ""}
                                </span>
                                {m.status === "Completed" ? (
                                  <span className="text-green-600">✓</span>
                                ) : (
                                  <span className={KIND_DOT[m.kind]}>◆</span>
                                )}
                                <span
                                  className={`truncate ${m.status === "Completed" ? "text-slate-400" : ""}`}
                                >
                                  {m.title}
                                </span>
                              </button>
                              <div className="relative h-6">
                                {a && b && (
                                  <button
                                    type="button"
                                    onClick={() => setSel(m.id)}
                                    title={`${m.title} · ${range(m)}`}
                                    className={`absolute top-0 flex h-6 items-center gap-1 overflow-hidden whitespace-nowrap rounded-md px-1.5 text-[10px] font-bold text-white ${m.status === "Completed" ? "bg-green-500" : (KIND_BAR[m.kind] ?? "bg-pink-400")}`}
                                    style={bar(a, b)}
                                  >
                                    {m.status === "Completed"
                                      ? "✓ Done"
                                      : `${mPct(m)}%`}
                                    {doneTiming(m) && (
                                      <span
                                        className={`rounded px-1 ${doneTiming(m)!.late ? "bg-red-600" : "bg-green-700"}`}
                                      >
                                        {doneTiming(m)!.label}
                                      </span>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                            {opened &&
                              kids.map((t) => {
                                const s =
                                  (t.startedAt || t.createdAt || "").slice(
                                    0,
                                    10,
                                  ) || t.dueDate;
                                const e =
                                  t.dueDate ||
                                  (t.completedAt || "").slice(0, 10) ||
                                  s;
                                return (
                                  <div
                                    key={t.id}
                                    className="grid min-h-[32px] items-center border-b border-[#f9f7fb]"
                                    style={{
                                      gridTemplateColumns:
                                        "180px minmax(0,1fr)",
                                    }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openTask(t)}
                                      className="truncate pl-7 pr-2 text-left text-xs text-slate-600 hover:underline"
                                    >
                                      {t.title}
                                    </button>
                                    <div className="relative h-4">
                                      {s && e && (
                                        <span
                                          className={`absolute top-0 h-4 rounded ${t.status === "Complete" ? "bg-green-300" : "bg-pink-200"}`}
                                          style={bar(s < e ? s : e, e)}
                                          title={`${t.title} · ${t.status}`}
                                        />
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Click ▸ to show a milestone&apos;s tasks. Click a bar to open
                  the milestone.
                </p>
              </section>
            </div>

            <p className="text-xs text-slate-400">
              Click a milestone to see its tasks.
              {unlinked
                ? ` ${unlinked} open task(s) in this project aren't linked to a milestone.`
                : ""}
            </p>
            {picked && (
              <MilestoneDialog
                m={picked}
                tasks={pickedTasks}
                list={ms}
                project={p.name}
                ro={ro.on}
                onPick={setSel}
                onClose={() => setSel(null)}
                onDone={() => toggleDone(picked)}
                onTask={() =>
                  openTask(undefined, {
                    projectId: p.id,
                    milestoneId: picked.id,
                    dueDate: picked.end,
                  })
                }
                onEdit={() => openM(raw.find((x) => x.id === picked.id))}
                onDelete={() => {
                  const r = raw.find((x) => x.id === picked.id);
                  if (r) void delM(r);
                }}
              />
            )}
          </div>

          <aside className="grid gap-4 md:grid-cols-3 2xl:grid-cols-1">
            <section className={`${card} p-4`}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold">Calendar</h3>
                <span className="flex items-center gap-1 text-[13px] font-semibold">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setCalM(
                        iso(
                          new Date(+calM.slice(0, 4), +calM.slice(5, 7) - 2, 1),
                        ).slice(0, 7),
                      )
                    }
                    className="h-7 w-7 rounded hover:bg-slate-100"
                  >
                    ‹
                  </button>
                  {D(cFirst).toLocaleDateString("en-GB", {
                    month: "long",
                    year: "numeric",
                  })}
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setCalM(
                        iso(
                          new Date(+calM.slice(0, 4), +calM.slice(5, 7), 1),
                        ).slice(0, 7),
                      )
                    }
                    className="h-7 w-7 rounded hover:bg-slate-100"
                  >
                    ›
                  </button>
                </span>
              </div>
              <div className="grid grid-cols-7 gap-y-0.5 text-center text-xs">
                {["M", "T", "W", "T", "F", "S", "S"].map((w, k) => (
                  <span key={k} className="py-1 font-semibold text-slate-500">
                    {w}
                  </span>
                ))}
                {cells.map((d) => (
                  <span
                    key={d}
                    className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full ${d === t0 ? "bg-pink-600 font-bold text-white" : d.slice(0, 7) === calM ? "" : "text-slate-300"}`}
                  >
                    {+d.slice(8)}
                    {marks.has(d) && (
                      <span
                        className={`absolute bottom-0.5 h-1 w-1 rounded-full ${d === t0 ? "bg-white" : marks.get(d)}`}
                      />
                    )}
                  </span>
                ))}
              </div>
              <p className="mt-2 flex gap-3 text-[11px] text-slate-500">
                <span>
                  <span className="text-purple-500">●</span> Milestone
                </span>
                <span>
                  <span className="text-pink-400">●</span> Task due
                </span>
              </p>
            </section>
            <section className={`${card} p-4`}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold">Upcoming</h3>
                <Link
                  href={`${ro.base}/calendar`}
                  className="text-[13px] font-semibold text-pink-600 hover:underline"
                >
                  View all →
                </Link>
              </div>
              {events.length || upMs.length ? (
                <ul className="space-y-2">
                  {events.map((e) => (
                    <li key={e.id} className="flex items-center gap-2.5">
                      <span className="w-10 flex-none rounded-lg bg-pink-50 py-1 text-center leading-tight text-pink-700">
                        <b className="block text-sm">{+e.date.slice(8)}</b>
                        <span className="text-[9px] font-bold uppercase">
                          {D(e.date).toLocaleDateString("en-GB", {
                            month: "short",
                          })}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-[13px]">{e.title}</b>
                        <span className="text-[11px] text-slate-500">
                          {[e.type, e.time].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </li>
                  ))}
                  {upMs.map((m) => (
                    <li key={m.id} className="flex items-center gap-2.5">
                      <span className="w-10 flex-none rounded-lg bg-purple-50 py-1 text-center leading-tight text-purple-700">
                        <b className="block text-sm">
                          {+(m.end || m.start)!.slice(8)}
                        </b>
                        <span className="text-[9px] font-bold uppercase">
                          {D((m.end || m.start)!).toLocaleDateString("en-GB", {
                            month: "short",
                          })}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-[13px]">{m.title}</b>
                        <span className="text-[11px] text-slate-500">
                          {m.kind} milestone
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Nothing coming up.</p>
              )}
            </section>
            <section className={`${card} p-4`}>
              <h3 className="mb-2 font-semibold">
                Project Team ({team.length + 1})
              </h3>
              <ul className="space-y-2">
                <li className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1e1b3a] text-xs font-bold text-white">
                    {(db.profile[0]?.name || "You").charAt(0)}
                  </span>
                  <span className="flex-1 text-sm">
                    <b className="block">{db.profile[0]?.name || "You"}</b>
                    <span className="text-xs text-slate-500">
                      {p.role === "PIC" ? "Project Owner" : "Developer"}
                    </span>
                  </span>
                  <span className="rounded-md bg-pink-50 px-2 py-0.5 text-[11px] font-semibold text-pink-700">
                    Mentor
                  </span>
                </li>
                {team.map((i) => (
                  <li key={i.id} className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                      {shortName(i).charAt(0)}
                    </span>
                    <span className="flex-1 text-sm">
                      <b className="block">{shortName(i)}</b>
                      <span className="text-xs text-slate-500">
                        {i.role || "Intern"}
                      </span>
                    </span>
                    <span className="rounded-md bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                      Active
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      ) : (
        <section className={`${card} p-8 text-center text-sm text-slate-500`}>
          No milestones yet. Click <b>+ New version</b> to start one (e.g.
          2.7.6), then add its stages: design, development, testing, release.
        </section>
      )}
    </div>
  );
}

/* ------------------------------ forms ------------------------------ */
function Chips<T extends string>({
  value,
  onChange,
  items,
  cls,
}: {
  value: T;
  onChange: (v: T) => void;
  items: readonly T[];
  cls?: (v: T) => string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-medium ${value === v ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200 bg-white"}`}
        >
          {cls && <span className={`h-2 w-2 rounded-full ${cls(v)}`} />}
          {v}
        </button>
      ))}
    </div>
  );
}
function Foot({
  busy,
  onCancel,
  onDelete,
  label,
}: {
  busy: boolean;
  onCancel: () => void;
  onDelete?: () => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="min-h-[44px] rounded-xl px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          Delete
        </button>
      )}
      <span className="flex-1" />
      <button
        type="button"
        onClick={onCancel}
        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={busy}
        className="min-h-[44px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}

function RenameVersionForm({
  from,
  label,
  count,
  titlesHave,
  live,
  taken,
  onSave,
  onCancel,
}: {
  from: string;
  label: string;
  count: number;
  titlesHave: boolean;
  /** The project's Live version text when it matches this version, else "". */
  live: string;
  taken: string[];
  onSave: (d: {
    to: string;
    titles: boolean;
    updateLive: boolean;
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(from);
  const [titles, setTitles] = useState(true);
  const [updateLive, setUpdateLive] = useState(true);
  const [busy, setBusy] = useState(false);
  const to = name.trim().replace(/^v(er)?\.?\s*/i, "");
  const clash = taken.some((k) => k.toLowerCase() === to.toLowerCase());
  const same = to === from;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!to || clash || same || busy) return;
        setBusy(true);
        try {
          await onSave({
            to,
            titles: titlesHave && titles,
            updateLive: !!live && updateLive,
          });
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3.5"
    >
      <p className="-mt-2 text-sm text-slate-500">
        {from ? (
          <>
            All {count} {count === 1 ? "milestone" : "milestones"} in{" "}
            <b>{label}</b> move to the new name. Their tasks stay linked.
          </>
        ) : (
          <>
            Give the {count} {count === 1 ? "milestone" : "milestones"} with no
            version a version name.
          </>
        )}
      </p>
      <label className="block text-sm font-semibold">
        Version name
        <span className="mt-1 flex items-center gap-2">
          <span className="text-sm font-normal text-slate-500">Ver</span>
          <input
            autoFocus
            required
            className={inp}
            placeholder="e.g. 2.7.6"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </span>
        {clash && (
          <span className="mt-1 block text-xs text-red-600">
            Ver {to} already exists. Pick another name.
          </span>
        )}
      </label>
      {titlesHave && (
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-pink-600"
            checked={titles}
            onChange={(e) => setTitles(e.target.checked)}
          />
          <span>
            Also change &quot;{from}&quot; in milestone titles
            {to && !same ? (
              <span className="block text-xs text-slate-500">
                e.g. Release {from} → Release {to}
              </span>
            ) : null}
          </span>
        </label>
      )}
      {live && (
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-pink-600"
            checked={updateLive}
            onChange={(e) => setUpdateLive(e.target.checked)}
          />
          <span>
            Update the project&apos;s Live version too
            <span className="block text-xs text-slate-500">
              It is {live} now.
            </span>
          </span>
        </label>
      )}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!to || clash || same || busy}
          className="min-h-[44px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Rename"}
        </button>
      </div>
    </form>
  );
}

function VersionForm({
  groups,
  projectName,
  onSave,
  onCancel,
}: {
  groups: VersionGroup[];
  projectName: string;
  onSave: (d: {
    version: string;
    start: string;
    copyFrom: string;
    pick: string[];
    askLive: boolean;
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const named = groups.filter((g) => g.items.length);
  const last = named[named.length - 1];
  const recent = named.slice(-2).reverse();
  const [version, setVersion] = useState("");
  const [start, setStart] = useState(today());
  const [copyFrom, setCopyFrom] = useState(last ? last.key || "__none" : "");
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [askLive, setAskLive] = useState(true);
  const [busy, setBusy] = useState(false);
  const taken = groups.some(
    (g) => g.key && g.key.toLowerCase() === version.trim().toLowerCase(),
  );
  const src = named.find((g) => (g.key || "__none") === copyFrom);
  const base = src
    ? src.items
        .map((x) => x.start || x.end || "")
        .filter(Boolean)
        .sort()[0]
    : "";
  const shift = base && start ? daysFrom(base, start) : 0;
  const preview = src
    ? src.items.map((m) => ({
        m,
        s: shiftDate(m.start, shift),
        e: shiftDate(m.end, shift),
      }))
    : [];
  const pick = preview.filter((x) => !off[x.m.id]);
  const target = pick
    .map((x) => x.e || x.s || "")
    .filter(Boolean)
    .sort()
    .pop();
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
            pick: pick.map((x) => x.m.id),
            askLive,
          });
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3.5"
    >
      <p className="-mt-2 text-sm text-slate-500">
        Start the next version of {projectName}. Milestones can be copied.
      </p>
      <label className="block text-sm font-semibold">
        Version
        <input
          autoFocus
          required
          className={`${inp} mt-1`}
          placeholder={last?.key ? `e.g. after ${last.key}` : "e.g. 2.7.6"}
          value={version}
          onChange={(e) => setVersion(e.target.value)}
        />
        {last?.key && (
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Next after {last.label}
          </span>
        )}
        {taken && (
          <span className="mt-1 block text-xs text-red-600">
            This version already exists. Pick its tab instead.
          </span>
        )}
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Copy milestones from</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {recent.map((g) => (
            <button
              key={g.key || "none"}
              type="button"
              aria-pressed={copyFrom === (g.key || "__none")}
              onClick={() => setCopyFrom(g.key || "__none")}
              className={`min-h-[38px] rounded-xl border px-3 text-[13px] font-semibold ${copyFrom === (g.key || "__none") ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200"}`}
            >
              {g.label}
            </button>
          ))}
          {named.length > 2 && (
            <select
              aria-label="Older version"
              value={
                recent.some((g) => (g.key || "__none") === copyFrom) ||
                !copyFrom
                  ? ""
                  : copyFrom
              }
              onChange={(e) => e.target.value && setCopyFrom(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 px-2 text-[13px]"
            >
              <option value="">Older…</option>
              {named.slice(0, -2).map((g) => (
                <option key={g.key || "none"} value={g.key || "__none"}>
                  {g.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            aria-pressed={!copyFrom}
            onClick={() => setCopyFrom("")}
            className={`min-h-[38px] rounded-xl border px-3 text-[13px] font-semibold ${!copyFrom ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200"}`}
          >
            Don&apos;t copy
          </button>
        </div>
      </fieldset>
      {src && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Starts on
              <input
                type="date"
                className={`${inp} mt-1`}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <div className="text-sm font-semibold">
              Target release
              <div
                className={`${inp} mt-1 flex items-center bg-slate-50 font-normal`}
              >
                {target ? fmt(target) : "—"}
              </div>
            </div>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">
              Milestones to copy (same gaps between dates)
            </legend>
            <ul className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {preview.map(({ m, s, e }) => (
                <li key={m.id}>
                  <label className="flex min-h-[42px] cursor-pointer items-center gap-3 px-3 text-sm">
                    <input
                      type="checkbox"
                      checked={!off[m.id]}
                      onChange={() => setOff({ ...off, [m.id]: !off[m.id] })}
                      className="h-4 w-4 accent-pink-600"
                    />
                    <span className="flex-1">
                      {src.key && version.trim()
                        ? m.title
                            .split(src.key)
                            .join(version.trim().replace(/^ver\.?\s*/i, ""))
                        : m.title}
                    </span>
                    <span className="text-xs text-slate-500">
                      {range({ start: s, end: e })}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-slate-500">
              Tasks aren&apos;t copied.
            </p>
          </fieldset>
        </>
      )}
      <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-3 text-sm">
        <input
          type="checkbox"
          checked={askLive}
          onChange={(e) => setAskLive(e.target.checked)}
          className="h-4 w-4 accent-pink-600"
        />
        <span>
          <b>Ask to update Live version on release</b>{" "}
          <span className="text-slate-500">
            When its Release milestone is done, offer to set Live to this
            version.
          </span>
        </span>
      </label>
      <Foot
        busy={busy}
        onCancel={onCancel}
        label={src && pick.length ? "Create version" : "Next: add milestone"}
      />
    </form>
  );
}

function MilestoneForm({
  m,
  view,
  version,
  versions,
  tasks,
  onSave,
  onCancel,
  onDelete,
  onNewTask,
}: {
  m?: Milestone;
  view?: MilestoneView;
  version: string;
  versions: string[];
  tasks: Task[];
  onSave: (d: Omit<Milestone, "id">, links: string[]) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
  onNewTask?: () => void;
}) {
  const { db } = useData();
  const [f, setF] = useState({
    title: m?.title ?? "",
    kind: m?.kind ?? "Development",
    start: m?.start ?? "",
    end: m?.end ?? "",
    notes: m?.notes ?? "",
    done: !!m?.doneOn,
    version,
  });
  const [links, setLinks] = useState<string[]>(
    m ? tasks.filter((t) => t.milestoneId === m.id).map((t) => t.id) : [],
  );
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((s) => ({ ...s, [k]: v }));
  const who = (t: Task) => {
    const i = t.internId
      ? db.interns.find((x) => x.id === t.internId)
      : undefined;
    return i ? shortName(i) : "You";
  };
  const choices = tasks
    .filter(
      (t) =>
        links.includes(t.id) ||
        (!t.milestoneId && t.status !== "Complete") ||
        all,
    )
    .sort(sortTasks);
  const status = view ? view.status : "Upcoming";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.title.trim() || busy) return;
        setBusy(true);
        try {
          await onSave(
            {
              title: f.title.trim(),
              kind: f.kind,
              start: f.start || null,
              end: f.end || f.start || null,
              notes: f.notes.trim(),
              doneOn: f.done ? (m?.doneOn ?? today()) : null,
              version: f.version.trim().replace(/^ver\.?\s*/i, ""),
            },
            links,
          );
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3.5"
    >
      <p className="-mt-2 text-sm text-slate-500">
        A stage of {f.version ? `Ver ${f.version}` : "the project"}. Progress
        comes from its tasks.
      </p>
      <label className="block text-sm font-semibold">
        Milestone
        <input
          autoFocus
          required
          className={`${inp} mt-1`}
          placeholder="e.g. Testing 2"
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
        />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Type</legend>
        <div className="mt-1">
          <Chips
            value={f.kind}
            onChange={(v) => set("kind", v)}
            items={MILESTONE_KINDS}
            cls={(v) => KIND_BAR[v] ?? "bg-pink-400"}
          />
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Version
          <input
            list="ms-versions"
            className={`${inp} mt-1`}
            placeholder="e.g. 2.7.6"
            value={f.version}
            onChange={(e) => set("version", e.target.value)}
          />
          <datalist id="ms-versions">
            {versions.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </label>
        <div className="text-sm font-semibold">
          Status
          <div
            className={`${inp} mt-1 flex items-center justify-between bg-slate-50 font-normal`}
          >
            {f.done ? "Completed" : status}{" "}
            <span className="text-xs text-slate-500">(automatic)</span>
          </div>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Start date
          <input
            type="date"
            className={`${inp} mt-1`}
            value={f.start ?? ""}
            onChange={(e) => set("start", e.target.value)}
          />
        </label>
        <label className="block text-sm font-semibold">
          End date
          <input
            type="date"
            className={`${inp} mt-1`}
            value={f.end ?? ""}
            min={f.start || undefined}
            onChange={(e) => set("end", e.target.value)}
          />
        </label>
      </div>
      <label className="block text-sm font-semibold">
        Notes
        <textarea
          rows={2}
          className={`${inp} mt-1 py-2`}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Optional"
        />
      </label>
      <fieldset>
        <legend className="flex w-full items-center justify-between text-sm font-semibold">
          <span>Link tasks</span>
          <label className="flex items-center gap-1.5 text-xs font-normal text-slate-500">
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => setAll(e.target.checked)}
              className="h-3.5 w-3.5 accent-pink-600"
            />
            Show linked to other milestones and done
          </label>
        </legend>
        <ul className="mt-1 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
          {choices.map((t) => (
            <li key={t.id}>
              <label className="flex min-h-[42px] cursor-pointer items-center gap-3 px-3 text-sm">
                <input
                  type="checkbox"
                  checked={links.includes(t.id)}
                  onChange={() =>
                    setLinks(
                      links.includes(t.id)
                        ? links.filter((x) => x !== t.id)
                        : [...links, t.id],
                    )
                  }
                  className="h-4 w-4 accent-pink-600"
                />
                <span
                  className={`min-w-0 flex-1 truncate ${t.status === "Complete" ? "text-slate-400 line-through" : ""}`}
                >
                  {t.title}
                </span>
                <span className="text-xs text-slate-500">{who(t)}</span>
              </label>
            </li>
          ))}
          {!choices.length && (
            <li className="px-3 py-3 text-sm text-slate-500">
              No free tasks in this project.
            </li>
          )}
        </ul>
        {onNewTask && (
          <button
            type="button"
            onClick={onNewTask}
            className="mt-1.5 text-[13px] font-semibold text-pink-600 hover:underline"
          >
            + Create a new task here
          </button>
        )}
      </fieldset>
      <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
        <input
          type="checkbox"
          checked={f.done}
          onChange={(e) => set("done", e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-pink-600"
        />
        <span>
          <b>Mark as completed by hand</b>
          <span className="block text-xs text-slate-500">
            {links.length
              ? `It also completes by itself when its ${links.length} task(s) are done. Tick this to finish it now.`
              : "Only for a milestone with no tasks, such as a release."}
          </span>
        </span>
      </label>
      <Foot
        busy={busy}
        onCancel={onCancel}
        onDelete={onDelete}
        label={m ? "Save" : "Add Milestone"}
      />
    </form>
  );
}

/* -------------------- current timeline (intern overview) -------------------- */
const KIND_HEX: Record<string, string> = {
  Design: "#0ea5e9",
  Development: "#10b981",
  Testing: "#8b5cf6",
  Enhancement: "#ec4899",
  Release: "#1e1b3a",
};

/** The current version's milestones in one row, for the intern's project overview. */
export function CurrentTimeline({
  items,
  onOpen,
}: {
  items: MilestoneView[];
  onOpen?: () => void;
}) {
  if (!items.length) return null;
  const t0 = today();
  const ver = items[0]?.version;
  const doneN = items.filter((m) => m.status === "Completed").length;
  const dates = items
    .flatMap((m) => [m.start, m.end])
    .filter(Boolean) as string[];
  const first = dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : null;
  const last = dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null;
  // the milestone happening now (or next) gets the Today tag
  const nowIdx = items.findIndex(
    (m) => m.status !== "Completed" && (m.end ?? m.start ?? "9999") >= t0,
  );
  const kinds = MILESTONE_KINDS.filter((k) => items.some((m) => m.kind === k));
  return (
    <section className="rounded-[18px] border-2 border-teal-200 bg-white p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-teal-100 text-teal-700">
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">Current timeline</h2>
          <p className="text-[13px] text-slate-600">
            {ver ? `Ver ${ver} · ` : ""}what the team is working on now.
            {onOpen ? " Tap a milestone to see the tasks." : ""}
          </p>
        </div>
        <p className="text-sm">
          <b className="text-lg">{doneN}</b> of {items.length} done
        </p>
      </div>
      {first && last && (
        <div className="mt-3 flex justify-between gap-2 text-xs text-slate-600">
          <span>{fmt(first)}</span>
          <span className="font-semibold text-teal-700">Today · {fmt(t0)}</span>
          <span>{fmt(last)}</span>
        </div>
      )}
      <div className="mt-2 overflow-x-auto rounded-2xl bg-[#f6f7fb] p-4">
        <ol
          className="relative grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${items.length}, minmax(170px, 1fr))`,
          }}
        >
          <span
            aria-hidden="true"
            className="absolute left-0 right-0 top-[29px] border-t border-[#cfd3e0]"
          />
          {items.map((m, k) => {
            const c = KIND_HEX[m.kind] ?? "#0d9488";
            const pct =
              m.status === "Completed"
                ? 100
                : m.total
                  ? Math.round((m.done / m.total) * 100)
                  : 0;
            const when = m.end ?? m.start;
            const range =
              m.start && m.end && m.start !== m.end
                ? `${fmt(m.start)} – ${fmt(m.end)}`
                : fmt(when);
            const status =
              m.status === "Completed"
                ? "Completed"
                : m.overdue
                  ? "Late"
                  : m.status;
            const Inner = (
              <>
                <b className="text-[15px] leading-snug">{m.title}</b>
                <span className="text-xs font-semibold" style={{ color: c }}>
                  {m.kind}
                </span>
                <span className="text-xs text-slate-600">{range}</span>
                <span className="mt-auto block h-1.5 rounded-full bg-[#eef0f6]">
                  <span
                    className="block h-1.5 rounded-full bg-green-600"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span
                  className={`text-xs ${m.overdue && m.status !== "Completed" ? "font-semibold text-red-700" : "text-[#1e1b3a]"}`}
                >
                  {status}
                  {m.total ? ` · ${m.done}/${m.total} tasks` : ""}
                </span>
              </>
            );
            const box =
              "flex min-h-[140px] w-full flex-col gap-1 rounded-xl border border-[#e6e3ee] bg-white px-3.5 py-3 text-left text-[#1e1b3a]";
            return (
              <li
                key={m.id}
                className="relative flex flex-col items-center gap-2"
              >
                <span className="text-xs text-slate-600">{fmt(when)}</span>
                <span
                  className="relative h-3 w-3 rounded-full border-2 border-[#f6f7fb]"
                  style={{ background: c }}
                />
                {k === nowIdx && (
                  <span className="absolute left-[calc(50%+12px)] top-5 rounded-md bg-teal-600 px-1.5 text-[11px] font-bold text-white">
                    Now
                  </span>
                )}
                {onOpen ? (
                  <button
                    type="button"
                    onClick={onOpen}
                    className={`${box} hover:border-teal-300`}
                    style={{ borderTop: `3px solid ${c}` }}
                  >
                    {Inner}
                  </button>
                ) : (
                  <div className={box} style={{ borderTop: `3px solid ${c}` }}>
                    {Inner}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        {kinds.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: KIND_HEX[k] }}
            />
            {k}
          </span>
        ))}
        <span className="ml-auto text-slate-500">
          Only the current version shows. Later versions appear when they start.
        </span>
      </div>
    </section>
  );
}

/* -------------------- milestone popup -------------------- */
const KIND_ICON: Record<string, string> = {
  Design: "✎",
  Development: "</>",
  Testing: "⚗",
  Enhancement: "✦",
  Release: "◆",
};

/** Milestone details as a popup over the timeline (no scrolling down to a panel). */
function MilestoneDialog({
  m,
  tasks,
  list,
  project,
  ro,
  onPick,
  onClose,
  onDone,
  onTask,
  onEdit,
  onDelete,
}: {
  m: MilestoneView;
  tasks: Task[];
  list: MilestoneView[];
  project: string;
  ro: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
  onDone: () => void;
  onTask: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const idx = list.findIndex((x) => x.id === m.id);
  const prev = idx > 0 ? list[idx - 1] : undefined;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : undefined;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // another popup (task form, confirm) on top handles its own keys
      if (
        document.querySelector(
          '[role="dialog"][aria-modal="true"]:not([data-ms])',
        )
      )
        return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && prev) onPick(prev.id);
      if (e.key === "ArrowRight" && next) onPick(next.id);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, onPick, prev, next]);
  const sd = (d: string) =>
    new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  const t0 = today();
  const c = KIND_HEX[m.kind] ?? "#db2777";
  const done = m.status === "Completed";
  const pct = done ? 100 : m.total ? Math.round((m.done / m.total) * 100) : 0;
  const a = m.start || m.end;
  const b = m.end || m.start;
  const when = !a
    ? ["When", "No date", ""]
    : done
      ? ["Finished", m.doneOn ? sd(m.doneOn) : "Done", "text-green-700"]
      : a > t0
        ? (() => {
            const n = daysBetween(t0, a);
            return [
              "Starts in",
              n === 1 ? "Tomorrow" : `${n} days`,
              "text-violet-700",
            ];
          })()
        : b! >= t0
          ? (() => {
              const n = daysBetween(t0, b!);
              return [
                "Days left",
                n === 0 ? "Ends today" : `${n} ${n === 1 ? "day" : "days"}`,
                "text-pink-700",
              ];
            })()
          : ["Late by", `${daysBetween(b!, t0)} days`, "text-red-700"];
  const timing = doneTiming(m);
  const chipCls =
    m.overdue && !done ? "bg-red-50 text-red-700" : ST_CHIP[m.status];
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#1e1b3a]/40 sm:items-start sm:p-4 sm:pt-[8vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        data-ms=""
        aria-label={m.title}
        className="fade max-h-[88vh] w-full overflow-y-auto rounded-t-[22px] bg-white shadow-2xl sm:max-w-[760px] sm:rounded-[22px]"
        style={{ borderTop: `5px solid ${c}` }}
      >
        <div className="flex items-start gap-3.5 px-6 pb-4 pt-5">
          <span
            className="flex h-[46px] w-[46px] flex-none items-center justify-center rounded-[13px] text-lg font-bold"
            style={{ background: `${c}1f`, color: c }}
          >
            {KIND_ICON[m.kind] ?? "◆"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold leading-tight">{m.title}</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${chipCls}`}
              >
                {m.overdue && !done ? "Overdue" : m.status}
              </span>
              {m.version && (
                <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-[11.5px] font-bold text-pink-700">
                  Ver {m.version}
                </span>
              )}
              {timing && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${timing.late ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}
                >
                  {timing.label}
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-slate-500">
              {project} · {m.kind} milestone
              {idx >= 0 ? ` · ${idx + 1} of ${list.length}` : ""}
              {m.manual ? " · marked done by hand" : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="Previous milestone"
            disabled={!prev}
            onClick={() => prev && onPick(prev.id)}
            className="h-9 w-9 flex-none rounded-[10px] border border-[#efe7f1] disabled:opacity-30"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next milestone"
            disabled={!next}
            onClick={() => next && onPick(next.id)}
            className="h-9 w-9 flex-none rounded-[10px] border border-[#efe7f1] disabled:opacity-30"
          >
            ›
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="h-9 w-9 flex-none text-lg text-slate-400 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 px-6 pb-4 sm:grid-cols-4">
          {(
            [
              [
                "Dates",
                a ? (a === b ? sd(a) : `${sd(a)} – ${sd(b!)}`) : "No date",
                "",
              ],
              when,
              ["Progress", `${pct}%`, ""],
              [
                "Next",
                next
                  ? `${next.kind === "Release" ? "◆ " : ""}${next.title}`
                  : "—",
                "",
              ],
            ] as string[][]
          ).map(([k, v, cls]) => (
            <div
              key={k}
              className="min-w-0 rounded-[14px] border border-[#efe7f1] px-3 py-2.5"
            >
              <span className="text-[11.5px] text-slate-500">{k}</span>
              <b className={`block truncate text-[15px] ${cls}`} title={v}>
                {v}
              </b>
            </div>
          ))}
        </div>

        <div className="px-6 pb-2">
          <div className="mb-2 flex items-center gap-2">
            <b className="flex-1 text-[15px]">
              Tasks in this milestone ({tasks.length})
            </b>
            {m.total > 0 && (
              <span className="text-[12.5px] text-slate-500">
                {m.done} of {m.total} done
              </span>
            )}
          </div>
          <div className="mb-2.5 h-[7px] rounded-full bg-[#eef0f6]">
            <div
              className="h-[7px] rounded-full bg-green-600"
              style={{ width: `${pct}%` }}
            />
          </div>
          {tasks.length ? (
            <ul className="divide-y divide-slate-100 rounded-xl border border-[#f1eaf3] px-2">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} showProject={false} />
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-[#faf6fb] px-3.5 py-3 text-sm text-slate-500">
              No tasks linked yet.
              {ro ? "" : " Use + Task here, or link tasks in Edit."}
            </p>
          )}
        </div>

        {m.notes && (
          <div className="px-6 pb-4 pt-2">
            <b className="mb-1.5 block text-[13px]">Notes</b>
            <p className="whitespace-pre-line rounded-xl border border-[#efe7f1] px-3 py-2.5 text-[13px] text-slate-600">
              {m.notes}
            </p>
          </div>
        )}

        {!ro && (
          <div className="sticky bottom-0 mt-2 flex flex-wrap items-center gap-2.5 border-t border-[#f1eaf3] bg-[#fdfbfe] px-6 py-3.5">
            <button
              type="button"
              onClick={onDelete}
              className="min-h-[42px] rounded-[11px] border border-red-200 bg-white px-3.5 text-[13.5px] text-red-700 hover:bg-red-50"
            >
              Delete
            </button>
            <span className="flex-1" />
            <button
              type="button"
              onClick={onEdit}
              className="min-h-[42px] rounded-[11px] border border-[#e7e1ee] bg-white px-4 text-[13.5px] font-semibold hover:bg-slate-50"
            >
              ✎ Edit
            </button>
            <button
              type="button"
              onClick={onTask}
              className="min-h-[42px] rounded-[11px] border border-pink-300 bg-white px-4 text-[13.5px] font-semibold text-pink-700 hover:bg-pink-50"
            >
              + Task here
            </button>
            {done && !m.manual ? (
              <span className="flex min-h-[42px] items-center rounded-[11px] bg-green-50 px-3.5 text-[13.5px] font-semibold text-green-700">
                ✓ Done (all its tasks are complete)
              </span>
            ) : (
              <button
                type="button"
                onClick={onDone}
                className={`min-h-[42px] rounded-[11px] px-4 text-[13.5px] font-semibold ${m.manual ? "border border-slate-300 bg-white text-slate-700" : "bg-green-600 text-white hover:bg-green-700"}`}
              >
                {m.manual ? "Mark as not done" : "✓ Mark as done"}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

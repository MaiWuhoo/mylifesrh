"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { OpDraft } from "@/components/opDraft";
import { OpSettingsForm, useOpSync } from "@/components/openproject";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import {
  descMissing,
  isHidden,
  MIN_DESC,
  opOf,
  opUrl,
} from "@/lib/openproject";
import type { OpItem, Task } from "@/lib/types";

const card = "rounded-[18px] border border-[#efe7f1] bg-white";
type Tab = "missing" | "doneMissing" | "open" | "all" | "new" | "hidden";

const TYPE: Record<string, string> = {
  task: "bg-blue-100 text-blue-700",
  feature: "bg-green-100 text-green-700",
  bug: "bg-red-100 text-red-600",
  epic: "bg-violet-100 text-violet-700",
};
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0
    ? "today"
    : d === 1
      ? "yesterday"
      : d < 7
        ? `${d} days ago`
        : d < 14
          ? "1 week ago"
          : `${Math.floor(d / 7)} weeks ago`;
};
const when = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "never";

export default function OpenProjectPage() {
  const { db, add, patch, del } = useData();
  const { openModal, closeModal, confirm, toast } = useUi();
  const { run, busy } = useOpSync();
  const op = opOf(db);
  const [tab, setTab] = useState<Tab>("missing");
  const [pick, setPick] = useState("");
  // which project groups are folded; remembered in this browser
  const [shut, setShut] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("orvexa-op-shut") || "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v && typeof v === "object") setShut(v);
    } catch {}
  }, []);
  const fold = (next: Record<string, boolean>) => {
    setShut(next);
    try {
      localStorage.setItem("orvexa-op-shut", JSON.stringify(next));
    } catch {}
  };
  const [q, setQ] = useState("");

  const settings = () =>
    openModal(<OpSettingsForm onClose={closeModal} />, {
      title: "⚙ OpenProject settings",
      wide: true,
    });

  if (!op)
    return (
      <div className="space-y-4">
        <h1 className="text-[28px] font-bold text-[#1e1b3a]">
          OpenProject<span className="text-pink-600">_</span>
        </h1>
        <div className={`${card} max-w-xl space-y-3 p-6`}>
          <b className="text-lg">Connect your OpenProject</b>
          <p className="text-sm text-slate-600">
            See every work package assigned to you, and which ones still need a
            description. You need an API token from OP → My account → Access
            tokens.
          </p>
          <button
            type="button"
            onClick={settings}
            className="min-h-[44px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white hover:bg-pink-700"
          >
            ⚙ Set up
          </button>
        </div>
      </div>
    );

  // hidden ones (you're not on them) only show in the Hidden tab
  const hiddenList = op.items.filter((i) => isHidden(op, i));
  const base = op.items.filter((i) => !isHidden(op, i));
  const open = base.filter((i) => !i.closed);
  const missing = open.filter(descMissing);
  // finished in OP but never described
  const doneMissing = base.filter((i) => i.closed && descMissing(i));
  const isNew = (i: OpItem) => !!op.prevSync && i.createdAt > op.prevSync;
  const fresh = open.filter(isNew);
  const projName = (n: string) =>
    db.projects.find((p) => p.id === op.projectMap[n])?.name;
  const taskOf = (id: number) => db.tasks.find((t) => t.opId === id);
  // one group per project of yours; an OP project you haven't matched is its own group
  const gk = (i: OpItem) => op.projectMap[i.project] || `op:${i.project}`;
  const gName = (k: string) =>
    db.projects.find((p) => p.id === k)?.name ?? k.replace(/^op:/, "");
  const doneRecent = base.filter(
    // within 30 days of the last sync
    (i) =>
      i.closed &&
      Date.parse(op.lastSync ?? i.updatedAt) - Date.parse(i.updatedAt) <
        30 * 864e5,
  ).length;
  const openIn = (k: string) => open.filter((i) => gk(i) === k).length;
  const pool = tab === "hidden" ? hiddenList : base;
  const projectsSeen = [...new Set(pool.map(gk))].sort(
    (a, b) =>
      Number(a.startsWith("op:")) - Number(b.startsWith("op:")) ||
      gName(a).localeCompare(gName(b)),
  );
  const ql = q.trim().toLowerCase();
  const shown = (
    tab === "missing"
      ? missing
      : tab === "doneMissing"
        ? doneMissing
        : tab === "new"
          ? fresh
          : tab === "open"
            ? open
            : pool
  ).filter(
    (i) =>
      (!pick || gk(i) === pick) &&
      (!ql || `#${i.id} ${i.subject}`.toLowerCase().includes(ql)),
  );
  const groups = projectsSeen
    .map((p) => ({
      p,
      list: shown
        .filter((i) => gk(i) === p)
        .sort(
          (a, b) =>
            Number(a.closed) - Number(b.closed) ||
            Number(descMissing(b)) - Number(descMissing(a)) ||
            b.updatedAt.localeCompare(a.updatedAt),
        ),
    }))
    .filter((g) => g.list.length);
  // folded: what you chose, else folded when everything in it is finished
  // (the Hidden tab folds on its own, open to start with)
  const fk = (k: string) => (tab === "hidden" ? `hidden:${k}` : k);
  const isShutOf = (k: string) =>
    shut[fk(k)] ?? (tab === "all" && openIn(k) === 0);
  const allShut = groups.length > 0 && groups.every((g) => isShutOf(g.p));

  // a task made from it that you never touched goes too
  const untouched = (ids: number[]) =>
    db.tasks.filter(
      (t) =>
        t.opId &&
        ids.includes(t.opId) &&
        (t.status === "Active" || t.status === "Backlog") &&
        !t.startedAt,
    );
  const dropTasks = async (ids: number[]) => {
    const ts = untouched(ids);
    for (const t of ts) await del("tasks", t.id);
    return ts.length;
  };
  const hide = async (i: OpItem) => {
    const ts = untouched([i.id]);
    if (
      ts.length &&
      !(await confirm(
        <>
          Hide <b>#{i.id}</b> here? Its task “{ts[0].title}” will be removed
          too. OpenProject is not changed.
        </>,
        { title: "Hide work package", yes: "Hide" },
      ))
    )
      return;
    await patch("opsync", op.id, { hidden: [...(op.hidden ?? []), i.id] });
    await dropTasks([i.id]);
    toast(`#${i.id} hidden · it's in the Hidden tab`);
  };
  const unhide = async (i: OpItem) => {
    await patch("opsync", op.id, {
      hidden: (op.hidden ?? []).filter((x) => x !== i.id),
      // hidden with its whole project: show the project again
      hiddenProjects: (op.hiddenProjects ?? []).filter((x) => x !== i.project),
    });
    toast(`#${i.id} is back`);
  };
  const hideGroup = async (k: string) => {
    const names = [
      ...new Set(base.filter((i) => gk(i) === k).map((i) => i.project)),
    ];
    const ids = op.items
      .filter((i) => names.includes(i.project))
      .map((i) => i.id);
    const n = untouched(ids).length;
    if (
      !(await confirm(
        <>
          Hide every work package from <b>{names.join(", ")}</b>? New ones from
          it won&apos;t show or make tasks either.
          {n > 0 &&
            ` ${n} untouched task${n > 1 ? "s" : ""} made from them will be removed.`}{" "}
          OpenProject is not changed.
        </>,
        { title: "Hide project", yes: "Hide project" },
      ))
    )
      return;
    await patch("opsync", op.id, {
      hiddenProjects: [...new Set([...(op.hiddenProjects ?? []), ...names])],
    });
    await dropTasks(ids);
    toast(`${gName(k)} hidden · it's in the Hidden tab`);
  };
  const unhideGroup = async (k: string) => {
    const mineHere = hiddenList.filter((i) => gk(i) === k);
    const names = mineHere.map((i) => i.project);
    const ids = mineHere.map((i) => i.id);
    await patch("opsync", op.id, {
      hidden: (op.hidden ?? []).filter((x) => !ids.includes(x)),
      hiddenProjects: (op.hiddenProjects ?? []).filter(
        (x) => !names.includes(x),
      ),
    });
    toast(`${gName(k)} is back`);
  };

  const makeTask = async (i: OpItem) => {
    const projectId = op.projectMap[i.project];
    if (!projectId) return settings();
    await add("tasks", {
      title: i.subject,
      projectId,
      internId: null,
      status: "Active",
      priority: "Medium",
      dueDate: i.due ?? null,
      startedAt: null,
      completedAt: null,
      links: [{ type: "OpenProject", url: opUrl(op.url, i.id) }],
      notes: "",
      opId: i.id,
    } as Omit<Task, "id">);
    if (op.noTask?.includes(i.id))
      await patch("opsync", op.id, {
        noTask: op.noTask.filter((x) => x !== i.id),
      });
    toast(`Task made for #${i.id}`);
  };

  const stats: [string, number, string, string][] = [
    [
      "Open in OP",
      open.length,
      `assigned to you in ${new Set(open.map(gk)).size} project${new Set(open.map(gk)).size === 1 ? "" : "s"}`,
      "text-[#1e1b3a]",
    ],
    [
      "⚠ No description",
      missing.length,
      missing.length ? "write these in OP" : "all described ✓",
      missing.length ? "text-red-600" : "text-green-600",
    ],
    [
      "New since last sync",
      fresh.length,
      op.prevSync ? `since ${when(op.prevSync)}` : "first sync",
      "text-pink-600",
    ],
    [
      "Closed in last 30 days",
      doneRecent,
      "their tasks are Complete",
      "text-[#1e1b3a]",
    ],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight text-[#1e1b3a]">
            OpenProject<span className="text-pink-600">_</span>
          </h1>
          <p className="text-sm text-[#6b6889]">
            Your work packages from OP, and the ones that still need a
            description.
          </p>
        </div>
        <span
          className={`rounded-xl border px-3 py-2 text-[13px] font-semibold ${op.lastError ? "border-red-200 bg-red-50 text-red-700" : "border-green-200 bg-green-50 text-green-700"}`}
          title={op.lastError ?? undefined}
        >
          {op.lastError
            ? `✕ ${op.lastError}`
            : `● ${new URL(op.url).host} · synced ${when(op.lastSync)}`}
        </span>
        <button
          type="button"
          onClick={settings}
          className="min-h-[42px] rounded-xl border border-[#e3dceb] bg-white px-4 text-sm font-semibold hover:bg-slate-50"
        >
          ⚙ Settings
        </button>
        <button
          type="button"
          onClick={() => run()}
          disabled={busy}
          className="min-h-[42px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-60"
        >
          {busy ? "Syncing…" : "↻ Sync now"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([l, v, sub, cls]) => (
          <div key={l} className={`${card} px-4 py-3`}>
            <div className="text-xs text-[#6b6889]">{l}</div>
            <b className={`block text-[26px] leading-tight ${cls}`}>{v}</b>
            <div className="text-[11.5px] text-[#8a87a6]">{sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Show" className="flex flex-wrap gap-2">
          {(
            [
              ["missing", "⚠ No description", missing.length],
              ["doneMissing", "✓ Done, no description", doneMissing.length],
              ["open", "Open", open.length],
              ["all", "All, with finished", base.length],
              ["new", "New since last sync", fresh.length],
              ...(hiddenList.length || tab === "hidden"
                ? [["hidden", "Hidden", hiddenList.length]]
                : []),
            ] as [Tab, string, number][]
          ).map(([id, l, n]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-[36px] rounded-full px-4 text-[13px] font-semibold ${tab === id ? "bg-[#1e1b3a] text-white" : "border border-[#efe7f1] bg-white text-[#4b4769] hover:bg-pink-50"}`}
            >
              {l}
              <span
                className={`ml-1.5 rounded-full px-1.5 text-[11px] ${tab === id ? "bg-white text-[#1e1b3a]" : id === "missing" && n ? "bg-red-100 text-red-600" : "bg-slate-100"}`}
              >
                {n}
              </span>
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <label className="flex min-h-[38px] min-w-[220px] items-center gap-2 rounded-xl border border-[#e3dceb] bg-white px-3">
          <span aria-hidden="true" className="text-slate-400">
            ⌕
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search #id or subject…"
            aria-label="Search work packages"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>

      {projectsSeen.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {[
            ["", "All projects"],
            ...projectsSeen.map((p) => [p, gName(p)]),
          ].map(([id, name]) => (
            <button
              key={id || "all"}
              type="button"
              aria-pressed={pick === id}
              onClick={() => setPick(id)}
              className={`min-h-[32px] rounded-full px-3 text-[12.5px] font-semibold ${pick === id ? "bg-pink-600 text-white" : "border border-[#efe7f1] bg-white hover:bg-pink-50"}`}
            >
              {name}
            </button>
          ))}
          <span className="flex-1" />
          <span className="text-xs text-[#6b6889]">
            No description = empty, only the template, or under {MIN_DESC}{" "}
            characters of your own (e.g. “TBD”)
          </span>
        </div>
      )}

      {!groups.length && (
        <p
          className={`${card} p-8 text-center text-sm ${(tab === "missing" || tab === "doneMissing") && !ql && !pick ? "text-green-700" : "text-slate-500"}`}
        >
          {tab === "missing" && !ql && !pick
            ? "Every open work package has a description. 🎉"
            : tab === "doneMissing" && !ql && !pick
              ? "Every finished work package has a description. 🎉"
              : !op.lastSync
                ? "Not synced yet. Tap ↻ Sync now."
                : "Nothing here."}
        </p>
      )}

      {groups.length > 1 && (
        <div className="-mb-2 flex justify-end">
          <button
            type="button"
            onClick={() =>
              fold(Object.fromEntries(groups.map((g) => [fk(g.p), !allShut])))
            }
            className="min-h-[32px] rounded-lg px-2 text-xs font-semibold text-[#6b6889] hover:bg-white hover:text-pink-700"
          >
            {allShut ? "▸ Expand all" : "▾ Collapse all"}
          </button>
        </div>
      )}

      {groups.map(({ p, list }) => {
        const mine = !p.startsWith("op:");
        const opNames = [...new Set(list.map((i) => i.project))];
        const miss = list.filter(descMissing).length;
        const isShut = isShutOf(p);
        const nOpen = list.filter((i) => !i.closed).length;
        return (
          <section key={p} className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 pr-4">
              <button
                type="button"
                aria-expanded={!isShut}
                onClick={() => fold({ ...shut, [fk(p)]: !isShut })}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left hover:bg-pink-50/60"
              >
                <span
                  aria-hidden="true"
                  className={`text-xs text-[#8a87a6] transition-transform ${isShut ? "" : "rotate-90"}`}
                >
                  ▶
                </span>
                <b className="text-[15px] text-[#1e1b3a]">{gName(p)}</b>
                <span className="rounded-full bg-slate-100 px-2 text-[11px] font-semibold text-slate-600">
                  {nOpen === list.length
                    ? list.length
                    : nOpen
                      ? `${nOpen} open · ${list.length - nOpen} done`
                      : `${list.length} done`}
                </span>
                {mine && (
                  <span
                    className="truncate text-xs text-[#8a87a6]"
                    title={opNames.join("\n")}
                  >
                    ·{" "}
                    {opNames.length === 1
                      ? `${opNames[0]} in OP`
                      : `${opNames.length} OP projects`}
                  </span>
                )}
              </button>
              {tab === "hidden" ? (
                <button
                  type="button"
                  onClick={() => unhideGroup(p)}
                  className="min-h-[36px] rounded-lg px-2 text-xs font-semibold text-pink-700 hover:bg-pink-50"
                >
                  Unhide all
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => hideGroup(p)}
                  title="You're not on this project: hide all its work packages here"
                  className="min-h-[36px] rounded-lg px-2 text-xs font-semibold text-[#8a87a6] hover:bg-slate-50 hover:text-[#1e1b3a]"
                >
                  Hide project
                </button>
              )}
              {!mine && tab !== "hidden" && (
                <button
                  type="button"
                  onClick={settings}
                  className="min-h-[36px] text-xs font-semibold text-amber-700 hover:underline"
                >
                  Not matched to a project: match it
                </button>
              )}
              {miss > 0 && (
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11.5px] font-bold text-red-600">
                  {miss} without description
                </span>
              )}
            </div>
            {!isShut && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-[13px]">
                  <thead>
                    <tr className="bg-[#fdf2f8] text-left text-xs font-bold text-[#1e1b3a]">
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-2 py-2.5">Type</th>
                      <th className="px-2 py-2.5">Subject</th>
                      <th className="px-2 py-2.5">Status</th>
                      <th className="px-2 py-2.5">Description</th>
                      <th className="px-2 py-2.5">In OrvexaPath</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f4eef6]">
                    {list.map((i) => {
                      const t = taskOf(i.id);
                      return (
                        <tr
                          key={i.id}
                          className={
                            i.closed ? "bg-slate-50/60 text-slate-500" : ""
                          }
                        >
                          <td className="px-4 py-2.5 font-mono text-[#6b6889]">
                            #{i.id}
                          </td>
                          <td className="px-2 py-2.5">
                            {i.type && (
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${TYPE[i.type.toLowerCase()] ?? "bg-slate-100 text-slate-600"}`}
                              >
                                {i.type}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2.5">
                            <b className="text-[#1e1b3a]">{i.subject}</b>
                            {isNew(i) && (
                              <span className="ml-1.5 rounded-md bg-pink-50 px-1.5 py-0.5 text-[10.5px] font-bold text-pink-600">
                                NEW
                              </span>
                            )}
                            <span className="block text-[11.5px] text-[#8a87a6]">
                              {opNames.length > 1 && `${i.project} · `}
                              Created {ago(i.createdAt)}
                              {i.due
                                ? ` · due ${new Date(i.due + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
                                : ""}
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap px-2 py-2.5 ${i.closed ? "font-semibold text-green-700" : "text-[#4b4769]"}`}
                          >
                            {i.closed && "✓ "}
                            {i.status}
                          </td>
                          <td className="px-2 py-2.5">
                            <DescBadge i={i} />
                          </td>
                          <td className="px-2 py-2.5 text-xs">
                            {t ? (
                              <Link
                                href={`/tasks?task=${t.id}`}
                                className="font-semibold text-slate-600 hover:text-pink-700"
                              >
                                ✓ Task · {t.status}
                              </Link>
                            ) : mine && !i.closed && tab !== "hidden" ? (
                              <button
                                type="button"
                                onClick={() => makeTask(i)}
                                title={
                                  op.noTask?.includes(i.id)
                                    ? "You deleted its task, so sync won't make one. Make it again?"
                                    : "Make a task for this work package"
                                }
                                className="min-h-[32px] whitespace-nowrap rounded-lg border border-dashed border-[#d9cfe3] px-2 font-semibold text-[#6b6889] hover:border-pink-300 hover:text-pink-700"
                              >
                                ＋ Make task
                              </button>
                            ) : (
                              <span className="text-slate-400">
                                {!mine && !i.closed
                                  ? "Match project for a task"
                                  : "No task"}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            {descMissing(i) && tab !== "hidden" && (
                              <button
                                type="button"
                                onClick={() =>
                                  openModal(<OpDraft item={i} op={op} />, {
                                    title: `📋 Draft for #${i.id} · ${i.subject}`,
                                    wide: true,
                                  })
                                }
                                className="mr-1.5 inline-flex min-h-[36px] items-center rounded-[10px] bg-pink-600 px-3 text-[12.5px] font-semibold text-white hover:bg-pink-700"
                              >
                                📋 Draft
                              </button>
                            )}
                            <a
                              href={opUrl(op.url, i.id)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] items-center whitespace-nowrap rounded-[10px] border border-pink-300 px-3 text-[12.5px] font-semibold text-pink-600 hover:bg-pink-50"
                            >
                              ✎ {descMissing(i) ? "Write in OP" : "Open in OP"}{" "}
                              ↗
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                tab === "hidden" ? unhide(i) : hide(i)
                              }
                              title={
                                tab === "hidden"
                                  ? "Show it again"
                                  : "You're not on this one: hide it here (OP is not changed)"
                              }
                              aria-label={`${tab === "hidden" ? "Unhide" : "Hide"} #${i.id}`}
                              className="ml-1.5 inline-flex min-h-[36px] items-center rounded-[10px] px-2 text-[12px] font-semibold text-[#8a87a6] hover:bg-slate-100 hover:text-[#1e1b3a]"
                            >
                              {tab === "hidden" ? "Unhide" : "Hide"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}

      <p className="px-1 text-xs text-[#6b6889]">
        After you write the description in OP, it drops off the list at the next
        sync. Nothing is ever changed in OpenProject from here.
      </p>
    </div>
  );
}

/** Empty, only the template, too short, or how many of its sections you filled. */
function DescBadge({ i }: { i: OpItem }) {
  const secs = i.sections ?? [];
  const filled = secs.filter((x) => x.filled);
  const gaps = secs.filter((x) => !x.filled).map((x) => x.h);
  const pill =
    "whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-bold";
  if (i.descLen === 0)
    return i.template ? (
      <span
        className={`${pill} bg-red-50 text-red-600`}
        title="Only the template's headings and <placeholders>: nothing written yet"
      >
        Template only
      </span>
    ) : (
      <span className={`${pill} bg-red-50 text-red-600`}>Empty</span>
    );
  if (descMissing(i))
    return (
      <span
        className={`${pill} bg-amber-50 text-amber-700`}
        title={i.descPreview}
      >
        Too short · “{i.descPreview}”
      </span>
    );
  if (secs.length)
    return (
      <span
        className={`text-[11.5px] font-semibold ${gaps.length ? "text-amber-700" : "text-green-700"}`}
        title={
          gaps.length
            ? `Not filled yet: ${gaps.join(", ")}`
            : "Every section filled"
        }
      >
        ✓ {filled.length}/{secs.length} sections
        {gaps.length > 0 && (
          <span className="block max-w-[180px] truncate text-[11px] font-normal text-[#8a87a6] first-letter:uppercase">
            {gaps.map((g) => g.replace(/^\d+\.\s*/, "")).join(", ")} empty
          </span>
        )}
      </span>
    );
  return (
    <span className="text-[11.5px] font-semibold text-green-700">
      ✓ Written
    </span>
  );
}

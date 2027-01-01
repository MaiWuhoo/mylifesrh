"use client";

import Link from "next/link";
import { useState } from "react";
import { OpSettingsForm, useOpSync } from "@/components/openproject";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { descMissing, MIN_DESC, opOf, opUrl } from "@/lib/openproject";
import type { OpItem } from "@/lib/types";

const card = "rounded-[18px] border border-[#efe7f1] bg-white";
type Tab = "missing" | "all" | "new";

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
  const { db } = useData();
  const { openModal, closeModal } = useUi();
  const { run, busy } = useOpSync();
  const op = opOf(db);
  const [tab, setTab] = useState<Tab>("missing");
  const [pick, setPick] = useState("");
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

  const open = op.items.filter((i) => !i.closed);
  const missing = open.filter(descMissing);
  const isNew = (i: OpItem) => !!op.prevSync && i.createdAt > op.prevSync;
  const fresh = open.filter(isNew);
  const projName = (n: string) =>
    db.projects.find((p) => p.id === op.projectMap[n])?.name;
  const taskOf = (id: number) => db.tasks.find((t) => t.opId === id);
  const projectsSeen = [...new Set(open.map((i) => i.project))].sort((a, b) =>
    (projName(a) ?? a).localeCompare(projName(b) ?? b),
  );
  const ql = q.trim().toLowerCase();
  const shown = (
    tab === "missing" ? missing : tab === "new" ? fresh : open
  ).filter(
    (i) =>
      (!pick || i.project === pick) &&
      (!ql || `#${i.id} ${i.subject}`.toLowerCase().includes(ql)),
  );
  const groups = projectsSeen
    .map((p) => ({ p, list: shown.filter((i) => i.project === p) }))
    .filter((g) => g.list.length);

  const stats: [string, number, string, string][] = [
    [
      "Open in OP",
      open.length,
      `assigned to you in ${projectsSeen.length} project${projectsSeen.length === 1 ? "" : "s"}`,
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
      op.items.length - open.length,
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
              ["all", "All open", open.length],
              ["new", "New since last sync", fresh.length],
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
            ...projectsSeen.map((p) => [p, projName(p) ?? p]),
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
            No description = empty, or under {MIN_DESC} characters (e.g. “TBD”)
          </span>
        </div>
      )}

      {!groups.length && (
        <p
          className={`${card} p-8 text-center text-sm ${tab === "missing" && !ql && !pick ? "text-green-700" : "text-slate-500"}`}
        >
          {tab === "missing" && !ql && !pick
            ? "Every open work package has a description. 🎉"
            : !op.lastSync
              ? "Not synced yet. Tap ↻ Sync now."
              : "Nothing here."}
        </p>
      )}

      {groups.map(({ p, list }) => {
        const mine = projName(p);
        const miss = list.filter(descMissing).length;
        return (
          <section key={p} className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <b className="text-[15px] text-[#1e1b3a]">{mine ?? p}</b>
              {mine && (
                <span className="text-xs text-[#8a87a6]">· {p} in OP</span>
              )}
              {!mine && (
                <button
                  type="button"
                  onClick={settings}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  Not matched to a project: match it
                </button>
              )}
              <span className="flex-1" />
              {miss > 0 && (
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11.5px] font-bold text-red-600">
                  {miss} without description
                </span>
              )}
            </div>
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
                      <tr key={i.id}>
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
                            Created {ago(i.createdAt)}
                            {i.due
                              ? ` · due ${new Date(i.due + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
                              : ""}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-[#4b4769]">
                          {i.status}
                        </td>
                        <td className="px-2 py-2.5">
                          {i.descLen === 0 ? (
                            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11.5px] font-bold text-red-600">
                              Empty
                            </span>
                          ) : descMissing(i) ? (
                            <span
                              className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11.5px] font-bold text-amber-700"
                              title={i.descPreview}
                            >
                              Too short · “{i.descPreview}”
                            </span>
                          ) : (
                            <span className="text-[11.5px] font-semibold text-green-700">
                              ✓ Written
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-xs">
                          {t ? (
                            <Link
                              href={`/tasks?task=${t.id}`}
                              className="font-semibold text-slate-600 hover:text-pink-700"
                            >
                              ✓ Task · {t.status}
                            </Link>
                          ) : (
                            <span className="text-slate-400">
                              {op.autoTasks && !mine
                                ? "Match project for a task"
                                : "No task"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <a
                            href={opUrl(op.url, i.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center whitespace-nowrap rounded-[10px] border border-pink-300 px-3 text-[12.5px] font-semibold text-pink-600 hover:bg-pink-50"
                          >
                            ✎ {descMissing(i) ? "Write in OP" : "Open in OP"} ↗
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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

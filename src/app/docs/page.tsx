"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import { chipStyle, DocChip } from "@/components/docStatus";
import { downloadText, toCsv } from "@/lib/csv";
import {
  addCount,
  docInfo,
  docLink,
  docStatus,
  docTypesOf,
  dueSoon,
  emptyCount,
  moduleCount,
  moduleNeeds,
  pctOf,
  projectCount,
  subNeeds,
  type DocCount,
  type DocHolder,
  type DocStatus,
} from "@/lib/docs";
import { today } from "@/lib/format";
import type { DocKey, Module, Project } from "@/lib/types";

const card = "rounded-[18px] border border-[#efe7f1] bg-white";
const OPEN_KEY = "OrvexaPath-docs-open";
type Tab = "all" | "overview" | "write" | "releases";
const TABS: [Tab, string][] = [
  ["all", "All docs"],
  ["overview", "Overview"],
  ["write", "To write"],
  ["releases", "Releases"],
];

const sum = (a: DocCount, b: DocCount) => {
  (Object.keys(a) as (keyof DocCount)[]).forEach((k) => (a[k] += b[k]));
  return a;
};
const tone = (c: DocCount) => {
  const p = pctOf(c);
  return p === 100 ? "#16a34a" : p >= 50 ? "#b45309" : "#dc2626";
};
const modHref = (p: Project, m?: Module) =>
  `/projects/${p.id}?tab=modules${m ? `&mod=${m.id}` : ""}`;
const fmtDue = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
const daysTo = (d: string) =>
  Math.round(
    (new Date(d + "T00:00:00").getTime() -
      new Date(today() + "T00:00:00").getTime()) /
      864e5,
  );

/** Every row of a module: its own docs (if any), then each sub-module. */
function rowsOf(p: Project, m: Module) {
  const keys = docTypesOf(p);
  const own = moduleNeeds(keys, m);
  const rows: { id: string; name: string; h: DocHolder; need: DocKey[] }[] = [];
  if (own.length) rows.push({ id: m.id, name: "Module docs", h: m, need: own });
  for (const s of m.subs)
    rows.push({
      id: s.id,
      name: s.name || "(no name)",
      h: s,
      need: subNeeds(keys, m, s),
    });
  return rows;
}

/** Small bar with "done/need". */
function Ready({ c, wide }: { c: DocCount; wide?: boolean }) {
  const p = pctOf(c);
  if (!c.need)
    return <span className="text-xs text-[#8a87a6]">Nothing needed</span>;
  return (
    <span className="flex items-center justify-end gap-2">
      <span
        className={`h-1.5 rounded-full bg-[#eef0f6] ${wide ? "w-[120px]" : "w-[60px]"}`}
      >
        <span
          className="block h-1.5 rounded-full"
          style={{ width: `${p}%`, background: tone(c) }}
        />
      </span>
      <b
        className="min-w-[42px] text-right text-[13px]"
        style={{ color: tone(c) }}
      >
        {c.done}/{c.need}
      </b>
    </span>
  );
}

const MARK: Record<DocStatus, string> = {
  done: "✓",
  review: "↻",
  draft: "✎",
  missing: "✕",
  na: "—",
};

export default function DocsTrackerPage() {
  const { db } = useData();
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [pick, setPick] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [open, setOpen] = useState<string[]>([]);

  // Which modules you left open, kept for next time.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]");
        if (Array.isArray(v)) setOpen(v.filter((x) => typeof x === "string"));
      } catch {
        /* nothing saved */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const keepOpen = (v: string[]) => {
    setOpen(v);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(v));
    } catch {
      /* storage blocked */
    }
  };
  const toggle = (id: string) =>
    keepOpen(open.includes(id) ? open.filter((x) => x !== id) : [...open, id]);

  const projects = db.projects
    .filter((p) => p.modules.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  const inView = projects.filter((p) => !pick || p.id === pick);
  const allMods = inView.flatMap((p) =>
    p.modules.map((m) => ({ p, m, c: moduleCount(m, docTypesOf(p), p) })),
  );

  const total = inView.reduce((c, p) => sum(c, projectCount(p)), emptyCount());
  const fullMods = allMods.filter((x) => x.c.need && x.c.done === x.c.need);

  const needle = q.trim().toLowerCase();
  const matches = (m: Module) =>
    !needle ||
    m.name.toLowerCase().includes(needle) ||
    m.subs.some((s) => s.name.toLowerCase().includes(needle));
  const shownMods = (p: Project) =>
    p.modules.filter(
      (m) =>
        matches(m) &&
        (!missingOnly || moduleCount(m, docTypesOf(p), p).missing > 0),
    );

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["Project", "Module", "Sub-module", "Document", "Status", "Link"],
    ];
    for (const p of inView)
      for (const m of p.modules)
        for (const r of rowsOf(p, m))
          for (const k of r.need)
            rows.push([
              p.name,
              m.name,
              r.h === m ? "(module)" : r.name,
              docInfo(k, p).long,
              docStatus(r.h, k, p),
              docLink(r.h, k),
            ]);
    downloadText(`docs-tracker-${today()}.csv`, toCsv(rows));
  };

  // Every needed doc that isn't done, soonest module due date first.
  const toWrite = inView.flatMap((p) =>
    p.modules.flatMap((m) =>
      rowsOf(p, m).flatMap((r) =>
        r.need
          .filter((k) => docStatus(r.h, k, p) !== "done")
          .filter(
            () =>
              !needle || `${m.name} ${r.name}`.toLowerCase().includes(needle),
          )
          .map((k) => ({ p, m, r, k, s: docStatus(r.h, k, p) })),
      ),
    ),
  );
  toWrite.sort(
    (a, b) =>
      (a.m.due ?? "9999").localeCompare(b.m.due ?? "9999") ||
      (a.s === "missing" ? 0 : 1) - (b.s === "missing" ? 0 : 1),
  );

  const stats: [string, string, string, string][] = [
    [
      "Docs ready",
      `${total.done} / ${total.need}`,
      `${pctOf(total)}% across ${inView.length} ${inView.length === 1 ? "project" : "projects"}`,
      "text-green-600",
    ],
    [
      "Being written",
      String(total.draft + total.review),
      "draft or in review",
      "text-amber-700",
    ],
    ["Missing", String(total.missing), "not started yet", "text-red-600"],
    [
      "Modules all ready",
      `${fullMods.length} / ${allMods.length}`,
      "every needed doc done",
      "text-[#1e1b3a]",
    ],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight text-[#1e1b3a]">
            Docs tracker<span className="text-pink-600">_</span>
          </h1>
          <p className="text-sm text-[#6b6889]">
            Overall view of every project&apos;s documents. To change anything,
            open the project&apos;s Modules tab.
          </p>
        </div>
        <span className="rounded-full border border-[#efe7f1] bg-white px-3 py-1.5 text-xs font-semibold text-[#6b6889]">
          👁 View only
        </span>
        <button
          type="button"
          onClick={exportCsv}
          className="min-h-[40px] rounded-xl border border-pink-300 bg-white px-4 text-sm font-semibold text-pink-700 hover:bg-pink-50"
        >
          ⇩ Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value, sub, cls]) => (
          <div key={label} className={`${card} px-4 py-3`}>
            <div className="text-xs text-[#6b6889]">{label}</div>
            <b className={`block text-[26px] leading-tight ${cls}`}>{value}</b>
            <div className="text-[11.5px] text-[#8a87a6]">{sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="View" className="flex flex-wrap gap-2">
          {TABS.map(([id, l]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-[36px] rounded-full px-4 text-[13px] font-semibold ${tab === id ? "bg-[#1e1b3a] text-white" : "border border-[#efe7f1] bg-white text-[#4b4769] hover:bg-pink-50"}`}
            >
              {l}
              {id === "write" && toWrite.length > 0 && (
                <span className="ml-1.5 rounded-full bg-red-100 px-1.5 text-[11px] text-red-600">
                  {toWrite.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <label className="flex min-h-[38px] min-w-[200px] items-center gap-2 rounded-xl border border-[#e3dceb] bg-white px-3">
          <span aria-hidden="true" className="text-slate-400">
            ⌕
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search module…"
            aria-label="Search module"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        {tab === "all" && (
          <>
            <button
              type="button"
              onClick={() =>
                keepOpen(inView.flatMap((p) => p.modules.map((m) => m.id)))
              }
              className="min-h-[38px] rounded-xl border border-[#e3dceb] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50"
            >
              ▾ Expand all
            </button>
            <button
              type="button"
              onClick={() => keepOpen([])}
              className="min-h-[38px] rounded-xl border border-[#e3dceb] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50"
            >
              ▸ Collapse all
            </button>
          </>
        )}
      </div>

      {projects.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {[
            ["", "All projects"] as const,
            ...projects.map((p) => [p.id, p.name] as const),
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
          {tab === "all" && (
            <button
              type="button"
              role="switch"
              aria-checked={missingOnly}
              onClick={() => setMissingOnly(!missingOnly)}
              className="flex min-h-[36px] items-center gap-2 px-1 text-[13px] font-semibold"
            >
              <span
                className={`relative inline-block h-5 w-9 rounded-full transition ${missingOnly ? "bg-pink-600" : "bg-slate-200"}`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${missingOnly ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
              Missing only
            </button>
          )}
        </div>
      )}

      {!inView.length && (
        <p className={`${card} p-8 text-center text-sm text-slate-500`}>
          No modules yet. Add modules in a project&apos;s Modules tab.
        </p>
      )}

      {/* ------------------------------ all docs ------------------------------ */}
      {tab === "all" &&
        inView.map((p) => {
          const keys = docTypesOf(p);
          const mods = shownMods(p);
          if (!mods.length && (needle || missingOnly)) return null;
          const pc = projectCount(p, keys);
          return (
            <section key={p.id} className={`${card} space-y-2.5 p-4`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-pink-50 font-bold text-pink-600">
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[17px] text-[#1e1b3a]">{p.name}</b>
                    <span className="rounded-md bg-[#f6f3f8] px-2 py-0.5 text-[11.5px] text-[#6b6889]">
                      {p.modules.length}{" "}
                      {p.modules.length === 1 ? "module" : "modules"}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="mr-0.5 text-[11.5px] text-[#8a87a6]">
                      Tracks
                    </span>
                    {keys.map((k) => {
                      const t = docInfo(k, p);
                      return (
                        <span
                          key={k}
                          title={t.long}
                          className="rounded-md px-1.5 py-0.5 text-[10.5px] font-bold"
                          style={{ background: t.bg, color: t.c }}
                        >
                          {t.label}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div className="text-right">
                  <b className="text-[14px]" style={{ color: tone(pc) }}>
                    {pc.done} of {pc.need} ready
                  </b>
                  <div className="mt-1 h-[7px] w-[140px] rounded-full bg-[#eef0f6]">
                    <div
                      className="h-[7px] rounded-full"
                      style={{ width: `${pctOf(pc)}%`, background: tone(pc) }}
                    />
                  </div>
                </div>
                <Link
                  href={modHref(p)}
                  className="text-[13px] font-semibold text-pink-600 hover:underline"
                >
                  Open Modules ↗
                </Link>
              </div>

              {mods.map((m) => {
                const c = moduleCount(m, keys, p);
                const on = open.includes(m.id);
                const rows = rowsOf(p, m).filter(
                  (r) =>
                    (!missingOnly ||
                      r.need.some((k) => docStatus(r.h, k, p) === "missing")) &&
                    (!needle ||
                      m.name.toLowerCase().includes(needle) ||
                      r.name.toLowerCase().includes(needle)),
                );
                return (
                  <div
                    key={m.id}
                    className={`overflow-hidden rounded-[14px] border ${on ? "border-pink-200" : "border-[#f1ebf4]"}`}
                  >
                    <button
                      type="button"
                      aria-expanded={on}
                      onClick={() => toggle(m.id)}
                      className={`grid min-h-[50px] w-full grid-cols-[20px_1fr_auto] items-center gap-3 px-3.5 text-left sm:grid-cols-[20px_1fr_auto_150px_60px] ${on ? "bg-[#fdf7fb]" : "bg-white hover:bg-[#fdfafd]"}`}
                    >
                      <span
                        aria-hidden="true"
                        className="text-[12px] text-[#6b6889]"
                      >
                        {on ? "▾" : "▸"}
                      </span>
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        <b className="text-[14px] text-[#1e1b3a]">{m.name}</b>
                        <span className="text-[11.5px] text-[#8a87a6]">
                          {m.subs.length}{" "}
                          {m.subs.length === 1 ? "sub-module" : "sub-modules"}
                          {m.due ? ` · due ${fmtDue(m.due)}` : ""}
                        </span>
                        {dueSoon(m.due) && c.missing > 0 && (
                          <span className="text-[11px] font-semibold text-pink-700">
                            ⚑ due soon
                          </span>
                        )}
                      </span>
                      <span
                        className={`text-[12px] font-semibold ${!c.need ? "text-[#8a87a6]" : c.missing ? "text-red-600" : c.done === c.need ? "text-green-600" : "text-amber-700"}`}
                      >
                        {!c.need
                          ? "Nothing needed"
                          : c.missing
                            ? `${c.missing} missing`
                            : c.done === c.need
                              ? "All ready ✓"
                              : `${c.need - c.done} in progress`}
                      </span>
                      <span className="hidden h-1.5 rounded-full bg-[#eef0f6] sm:block">
                        <span
                          className="block h-1.5 rounded-full"
                          style={{
                            width: `${pctOf(c)}%`,
                            background: tone(c),
                          }}
                        />
                      </span>
                      <b
                        className="hidden text-right text-[13px] sm:block"
                        style={{ color: tone(c) }}
                      >
                        {c.done}/{c.need}
                      </b>
                    </button>
                    {on && (
                      <div className="border-t border-[#f4eef6]">
                        {rows.map((r) => {
                          const rc = addCount(emptyCount(), r.h, r.need, p);
                          const isMod = r.h === m;
                          return (
                            <div
                              key={r.id}
                              className="grid grid-cols-[40px_1fr] items-center gap-x-3 gap-y-1.5 border-t border-[#f8f4fa] px-3.5 py-2 first:border-0 sm:grid-cols-[40px_200px_1fr_90px]"
                            >
                              <span
                                className={`flex h-7 w-[34px] items-center justify-center rounded-lg text-[12px] font-bold ${isMod ? "bg-violet-50 text-violet-600" : "bg-pink-50 text-pink-600"}`}
                              >
                                {isMod
                                  ? "◈"
                                  : String(
                                      m.subs.findIndex((s) => s.id === r.id) +
                                        1,
                                    ).padStart(2, "0")}
                              </span>
                              <span
                                className={`text-[13px] ${isMod ? "font-semibold text-violet-700" : "font-semibold text-[#1e1b3a]"}`}
                              >
                                {r.name}
                              </span>
                              <span className="col-span-2 flex flex-wrap gap-1.5 sm:col-span-1">
                                {r.need.length ? (
                                  r.need.map((k) => (
                                    <DocChip
                                      key={k}
                                      h={r.h}
                                      t={docInfo(k, p)}
                                      p={p}
                                      where={
                                        isMod ? m.name : `${m.name} › ${r.name}`
                                      }
                                    />
                                  ))
                                ) : (
                                  <span className="text-xs text-[#8a87a6]">
                                    No documents needed
                                  </span>
                                )}
                              </span>
                              <span className="col-span-2 sm:col-span-1">
                                {rc.need > 0 && <Ready c={rc} />}
                              </span>
                            </div>
                          );
                        })}
                        {!rows.length && (
                          <p className="px-4 py-4 text-center text-sm text-slate-500">
                            {m.subs.length
                              ? "Nothing matches."
                              : "No sub-modules yet."}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {!mods.length && (
                <p className="py-3 text-center text-sm text-slate-500">
                  No modules match.
                </p>
              )}
            </section>
          );
        })}

      {/* ------------------------------ overview ------------------------------ */}
      {tab === "overview" && inView.length > 0 && (
        <section className={`${card} space-y-3 p-4`}>
          <p className="text-[13px] text-[#6b6889]">
            How far along each doc type is, per project. The darker the box, the
            more of it is done.
          </p>
          {inView.map((p) => {
            const keys = docTypesOf(p);
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-2 border-t border-[#f4eef6] pt-3 first:border-0 first:pt-0"
              >
                <Link
                  href={modHref(p)}
                  className="w-[170px] text-[14px] font-bold text-[#1e1b3a] hover:text-pink-700"
                >
                  {p.name}
                </Link>
                {keys.map((k) => {
                  const t = docInfo(k, p);
                  const c = p.modules.reduce(
                    (x, m) =>
                      rowsOf(p, m).reduce(
                        (y, r) =>
                          r.need.includes(k) ? addCount(y, r.h, [k], p) : y,
                        x,
                      ),
                    emptyCount(),
                  );
                  const pct = pctOf(c);
                  return (
                    <span
                      key={k}
                      title={`${t.long}: ${c.done} of ${c.need} done`}
                      className="flex min-h-[56px] min-w-[86px] flex-col items-center justify-center rounded-xl px-2 text-center"
                      style={{
                        background: c.need
                          ? `color-mix(in srgb, ${t.c} ${Math.round(8 + pct * 0.8)}%, white)`
                          : "#f8fafc",
                        color: c.need && pct >= 55 ? "#fff" : t.c,
                      }}
                    >
                      <b className="text-[12px]">{t.label}</b>
                      <span className="text-[15px] font-bold">
                        {c.need ? `${pct}%` : "—"}
                      </span>
                      <span className="text-[10.5px] opacity-80">
                        {c.need ? `${c.done}/${c.need}` : "not used"}
                      </span>
                    </span>
                  );
                })}
                <span className="flex-1" />
                <Ready c={projectCount(p, keys)} wide />
              </div>
            );
          })}
        </section>
      )}

      {/* ------------------------------ to write ------------------------------ */}
      {tab === "write" && inView.length > 0 && (
        <section className={`${card} p-4`}>
          {toWrite.length ? (
            <ul className="divide-y divide-[#f4eef6]">
              {toWrite.map(({ p, m, r, k, s }) => {
                const t = docInfo(k, p);
                const d = m.due ? daysTo(m.due) : null;
                return (
                  <li
                    key={`${r.id}:${k}`}
                    className="flex flex-wrap items-center gap-3 py-2.5"
                  >
                    <span
                      className="inline-flex min-h-[30px] min-w-[78px] items-center justify-center gap-1 rounded-[9px] px-2 text-[12px] font-bold"
                      style={chipStyle(t, s)}
                    >
                      {MARK[s]} {t.label}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="text-[13.5px] text-[#1e1b3a]">{t.long}</b>
                      <span className="block text-[12px] text-[#6b6889]">
                        {p.name} › {m.name}
                        {r.h !== m ? ` › ${r.name}` : ""}
                      </span>
                    </span>
                    <span
                      className={`text-[12px] font-semibold ${d === null ? "text-[#8a87a6]" : d < 0 ? "text-red-600" : d <= 14 ? "text-pink-700" : "text-[#6b6889]"}`}
                    >
                      {d === null
                        ? "No due date"
                        : d < 0
                          ? `Module overdue ${-d}d`
                          : d === 0
                            ? "Module due today"
                            : `Module due in ${d}d`}
                    </span>
                    <Link
                      href={modHref(p, m)}
                      className="text-[12.5px] font-semibold text-pink-600 hover:underline"
                    >
                      Open ↗
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-green-700">
              Nothing left to write. Every needed document is done. 🎉
            </p>
          )}
        </section>
      )}

      {/* ------------------------------ releases ------------------------------ */}
      {tab === "releases" && inView.length > 0 && (
        <section className={`${card} space-y-2 p-4`}>
          <p className="text-[13px] text-[#6b6889]">
            Modules by due date, so you can see which docs must be in before
            each one ships.
          </p>
          {allMods
            .filter((x) => x.m.due && matches(x.m))
            .sort((a, b) => a.m.due!.localeCompare(b.m.due!))
            .map(({ p, m, c }) => {
              const d = daysTo(m.due!);
              const missing = rowsOf(p, m).flatMap((r) =>
                r.need
                  .filter((k) => docStatus(r.h, k, p) === "missing")
                  .map((k) => ({ r, k })),
              );
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[#f1ebf4] px-3.5 py-2.5"
                >
                  <span
                    className={`flex min-h-[46px] w-[64px] flex-none flex-col items-center justify-center rounded-xl text-center ${d < 0 ? "bg-red-50 text-red-600" : d <= 14 ? "bg-pink-50 text-pink-700" : "bg-slate-50 text-[#4b4769]"}`}
                  >
                    <b className="text-[13px]">{fmtDue(m.due!)}</b>
                    <span className="text-[10.5px]">
                      {d < 0 ? `${-d}d late` : d === 0 ? "today" : `in ${d}d`}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <Link
                      href={modHref(p, m)}
                      className="text-[14px] font-bold text-[#1e1b3a] hover:text-pink-700"
                    >
                      {m.name}
                    </Link>
                    <span className="ml-2 text-[12px] text-[#8a87a6]">
                      {p.name}
                    </span>
                    {missing.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {missing.slice(0, 8).map(({ r, k }) => (
                          <span
                            key={`${r.id}:${k}`}
                            className="rounded-md border border-dashed border-red-300 px-1.5 py-0.5 text-[10.5px] font-bold text-red-600"
                            title={r.name}
                          >
                            ✕ {docInfo(k, p).label}
                            {r.h !== m ? ` · ${r.name}` : ""}
                          </span>
                        ))}
                        {missing.length > 8 && (
                          <span className="text-[11px] text-[#8a87a6]">
                            +{missing.length - 8} more
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                  <Ready c={c} wide />
                </div>
              );
            })}
          {!allMods.some((x) => x.m.due) && (
            <p className="py-6 text-center text-sm text-slate-500">
              No module has a due date yet. Set one in Edit module.
            </p>
          )}
        </section>
      )}

      {tab === "all" && inView.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-[#6b6889]">
          <span>
            <b className="text-violet-700">✓ EPIC ↗</b> done, opens the doc
          </span>
          <span>
            <b className="text-teal-700">✎ ERD</b> being written
          </span>
          <span>
            <b className="text-red-600">✕ UAT</b> missing
          </span>
          <span>
            Only the docs each row needs are shown. Tap a module to open or
            close it.
          </span>
        </div>
      )}
    </div>
  );
}

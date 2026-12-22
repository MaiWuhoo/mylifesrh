"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useData } from "@/components/providers/DataProvider";
import { daysBetween, shortName, today } from "@/lib/format";
import {
  currentVersion,
  projectMilestones,
  shiftDate,
  versionGroups,
  type MilestoneView,
  type VersionGroup,
} from "@/lib/milestones";
import type { MilestoneKind, Project } from "@/lib/types";

const card = "rounded-[18px] border border-[#efe7f1] bg-white";
const PALETTE = [
  "#db2777",
  "#6366f1",
  "#f59e0b",
  "#0d9488",
  "#8b5cf6",
  "#0ea5e9",
  "#84cc16",
  "#ef4444",
];
const KIND_HEX: Record<MilestoneKind, string> = {
  Design: "#0ea5e9",
  Development: "#10b981",
  Testing: "#8b5cf6",
  Enhancement: "#ec4899",
  Release: "#1e1b3a",
};
const ZOOM = [
  ["Month", 5],
  ["10 weeks", 10],
  ["Quarter", 13],
] as const;
const MON = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const dm = (d: string) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`;
const dmy = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
const mondayOf = (d: string) => {
  const dow = (new Date(d + "T00:00:00").getDay() + 6) % 7;
  return shiftDate(d, -dow)!;
};
const isoWeek = (d: string) => {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + 3 - ((x.getDay() + 6) % 7));
  const w1 = new Date(x.getFullYear(), 0, 4);
  return (
    1 +
    Math.round(
      ((x.getTime() - w1.getTime()) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7,
    )
  );
};
const spanOf = (m: MilestoneView) => {
  const a = m.start || m.end;
  const b = m.end || m.start;
  return a && b ? (a <= b ? [a, b] : [b, a]) : null;
};
const pctOf = (m: MilestoneView) =>
  m.status === "Completed"
    ? 100
    : m.total
      ? Math.round((m.done / m.total) * 100)
      : 0;
/** Days late: still open past its end, or finished after it. */
const lateBy = (m: MilestoneView, t0: string) => {
  const end = m.end || m.start;
  if (!end) return 0;
  if (m.status === "Completed")
    return m.doneOn ? Math.max(0, daysBetween(end, m.doneOn.slice(0, 10))) : 0;
  return Math.max(0, daysBetween(end, t0));
};

interface PRow {
  p: Project;
  color: string;
  groups: VersionGroup[];
  current?: VersionGroup;
  /** All versions are finished and there's no next one yet. */
  allDone: boolean;
}

export default function TimelinePage() {
  const { db } = useData();
  const t0 = today();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState(0); // in weeks
  const [only, setOnly] = useState<string[]>([]); // project ids; empty = all
  const [currentOnly, setCurrentOnly] = useState(true);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [addOpen, setAddOpen] = useState(false);

  const weeks = ZOOM[zoom][1];
  const DAYS = weeks * 7;
  const start = shiftDate(mondayOf(t0), -7 * (weeks > 5 ? 3 : 1) + offset * 7)!;
  const end = shiftDate(start, DAYS - 1)!;
  const frac = (d: string) => daysBetween(start, d) / DAYS;
  const inView = (a: string, b: string) => b >= start && a <= end;
  const barPos = (a: string, b: string) => {
    const l = Math.max(0, frac(a));
    const r = Math.min(1, frac(b) + 1 / DAYS);
    return { left: `${l * 100}%`, width: `${Math.max(0.4, (r - l) * 100)}%` };
  };

  const all: PRow[] = db.projects
    .filter((p) => (p.milestones ?? []).length)
    .map((p, k) => {
      const groups = versionGroups(projectMilestones(p, db.tasks));
      const current = currentVersion(groups);
      return {
        p,
        color:
          PALETTE[db.projects.indexOf(p) % PALETTE.length] ??
          PALETTE[k % PALETTE.length],
        groups,
        current,
        allDone: groups.length > 0 && groups.every((g) => g.done),
      };
    });
  const rows = all.filter((r) => !only.length || only.includes(r.p.id));
  const shownMs = (r: PRow) =>
    currentOnly ? (r.current?.items ?? []) : r.groups.flatMap((g) => g.items);
  const msAll = rows.flatMap((r) => shownMs(r).map((m) => ({ m, r })));

  // numbers for the cards
  const running = all.filter((r) => !r.allDone).length;
  const nowMs = msAll.filter(({ m }) => {
    const s = spanOf(m);
    return m.status !== "Completed" && s && s[0] <= t0 && s[1] >= t0;
  });
  const lateMs = msAll.filter(
    ({ m }) => m.status !== "Completed" && lateBy(m, t0) > 0,
  );
  const in8 = shiftDate(t0, 56)!;
  const releases = all
    .flatMap((r) =>
      r.groups.flatMap((g) =>
        g.items
          .filter((m) => m.kind === "Release" && m.status !== "Completed")
          .map((m) => ({ m, r, g })),
      ),
    )
    .filter(({ m }) => {
      const d = m.end || m.start;
      return d && d >= t0 && d <= in8;
    })
    .sort((a, b) =>
      (a.m.end || a.m.start || "").localeCompare(b.m.end || b.m.start || ""),
    );

  // this week (Mon–Sun)
  const wkA = mondayOf(t0);
  const wkB = shiftDate(wkA, 6)!;
  const thisWeek = all
    .flatMap((r) => (r.current?.items ?? []).map((m) => ({ m, r })))
    .filter(({ m }) => {
      const s = spanOf(m);
      return s && m.status !== "Completed" && s[0] <= wkB && s[1] >= wkA;
    })
    .sort((a, b) => (a.m.end || "").localeCompare(b.m.end || ""))
    .slice(0, 6);

  // needs a look: late milestones, interns on 2+ projects at once, releases close together
  const flags: { icon: string; title: string; sub: string; tone: string }[] =
    [];
  for (const { m, r } of all.flatMap((r) =>
    (r.current?.items ?? []).map((m) => ({ m, r })),
  ))
    if (m.status !== "Completed" && lateBy(m, t0) > 0)
      flags.push({
        icon: "!",
        title: `${m.title} is ${lateBy(m, t0)} ${lateBy(m, t0) === 1 ? "day" : "days"} late`,
        sub: `${r.p.name} · ended ${dm(m.end || m.start!)} · ${pctOf(m)}% done`,
        tone: "bg-red-50 text-red-800",
      });
  const busy = new Map<string, Set<string>>();
  for (const r of all)
    for (const m of r.current?.items ?? []) {
      const s = spanOf(m);
      if (!s || m.status === "Completed" || s[0] > wkB || s[1] < wkA) continue;
      for (const t of db.tasks)
        if (t.milestoneId === m.id && t.internId && t.status !== "Complete") {
          const set = busy.get(t.internId) ?? new Set<string>();
          set.add(r.p.name);
          busy.set(t.internId, set);
        }
    }
  for (const [iid, ps] of busy)
    if (ps.size > 1) {
      const i = db.interns.find((x) => x.id === iid);
      if (i)
        flags.push({
          icon: "⇄",
          title: `${shortName(i)} is on ${ps.size} projects this week`,
          sub: `${[...ps].join(" and ")} both have milestones running.`,
          tone: "bg-amber-50 text-amber-900",
        });
    }
  for (let k = 1; k < releases.length; k++) {
    const a = releases[k - 1],
      b = releases[k];
    const gap = daysBetween(a.m.end || a.m.start!, b.m.end || b.m.start!);
    if (gap <= 14 && a.r.p.id !== b.r.p.id) {
      flags.push({
        icon: "◆",
        title: `2 releases within ${gap <= 7 ? "a week" : "2 weeks"}`,
        sub: `${a.r.p.name} ${dm(a.m.end || a.m.start!)}, ${b.r.p.name} ${dm(b.m.end || b.m.start!)}. Plan testing time for both.`,
        tone: "bg-indigo-50 text-indigo-900",
      });
      break;
    }
  }
  for (const r of all)
    if (r.allDone)
      flags.push({
        icon: "⑂",
        title: `${r.p.name} has no next version`,
        sub: `${r.groups.at(-1)?.label ?? "The last version"} is done. Add the next version so its work shows here.`,
        tone: "bg-indigo-50 text-indigo-900",
      });

  const weekCols = Array.from({ length: weeks }, (_, k) =>
    shiftDate(start, k * 7)!,
  );
  const todayIn = t0 >= start && t0 <= end;
  const go = (p: Project, m?: MilestoneView) =>
    `/projects/${p.id}?tab=timeline${m ? `&ms=${encodeURIComponent(m.id)}` : ""}`;

  const msRow = (m: MilestoneView, r: PRow, faded: boolean): ReactNode => {
    const s = spanOf(m);
    const c = KIND_HEX[m.kind] ?? "#db2777";
    const done = m.status === "Completed";
    const late = lateBy(m, t0);
    const rel = m.kind === "Release";
    const pct = pctOf(m);
    const pos = s ? barPos(s[0], s[1]) : null;
    const dayW = s ? daysBetween(s[0], s[1]) + 1 : 0;
    return (
      <div
        key={m.id}
        className={`grid h-[38px] grid-cols-[290px_1fr] border-b border-[#f6f0f7] ${faded ? "opacity-45" : ""}`}
      >
        <Link
          href={go(r.p, m)}
          className={`flex min-w-0 items-center gap-2 pl-[34px] pr-3 text-[13px] hover:bg-pink-50/40 ${done ? "text-slate-400" : ""}`}
        >
          <span
            className="flex-none text-[11px]"
            style={{ color: done ? "#16a34a" : c }}
          >
            {done ? "✓" : "◆"}
          </span>
          <span className="min-w-0 flex-1 truncate">{m.title}</span>
          <span className="flex-none text-[11px] text-slate-500">
            {s
              ? s[0] === s[1]
                ? dm(s[0])
                : `${dm(s[0])} – ${dm(s[1])}`
              : "No date"}
          </span>
        </Link>
        <div className="relative">
          {s &&
            inView(s[0], s[1]) &&
            pos &&
            (rel ? (
              <Link
                href={go(r.p, m)}
                title={`${m.title} · ${dm(s[1])}`}
                className="absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rotate-45 rounded-[4px]"
                style={{
                  left: `calc(${pos.left} - 2px)`,
                  background: done ? "#16a34a" : "#1e1b3a",
                }}
              />
            ) : (
              <Link
                href={go(r.p, m)}
                title={`${m.title} · ${m.status}${m.total ? ` · ${m.done}/${m.total} tasks` : ""}`}
                className="absolute top-1/2 flex h-6 -translate-y-1/2 items-center gap-1 overflow-hidden whitespace-nowrap rounded-[7px] px-1.5 text-[10.5px] font-bold"
                style={{
                  ...pos,
                  ...(done
                    ? { background: "#16a34a", color: "#fff" }
                    : late
                      ? {
                          background: c,
                          color: "#fff",
                          outline: "2px solid #dc2626",
                          outlineOffset: 1,
                        }
                      : m.status === "In Progress" || pct > 0
                        ? {
                            background: `linear-gradient(90deg, ${c} ${pct}%, ${c}66 ${pct}%)`,
                            color: "#fff",
                          }
                        : {
                            background: `${c}22`,
                            color: c,
                            border: `1.5px dashed ${c}`,
                          }),
                }}
              >
                {done
                  ? dayW < 8
                    ? "✓"
                    : "✓ Done"
                  : m.status === "Upcoming" && !pct
                    ? ""
                    : `${pct}%`}
                {late > 0 && (
                  <span className="rounded bg-red-600 px-1 text-white">
                    {done ? `${late}d` : `Late ${late}d`}
                  </span>
                )}
              </Link>
            ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-4 rounded-[20px] border border-[#fbd5e8] bg-[linear-gradient(100deg,#fdf2f8,#fce7f3_60%,#fbcfe8)] px-6 py-5">
        <span className="flex h-[60px] w-[60px] flex-none items-center justify-center rounded-2xl border border-pink-200 bg-white text-pink-600">
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 6h8M7 12h10M5 18h7M3 3v18" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight">Timeline</h1>
          <p className="text-sm text-[#4b4769]">
            Every project&apos;s milestones in one Gantt chart. See what&apos;s
            running, what&apos;s next and where work overlaps.
          </p>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setAddOpen((v) => !v)}
            aria-expanded={addOpen}
            className="min-h-[44px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
          >
            + Add milestone
          </button>
          {addOpen && (
            <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-[#efe7f1] bg-white p-1 shadow-lg">
              <p className="px-3 py-1.5 text-xs text-slate-500">
                Add it to which project?
              </p>
              {db.projects.map((p) => (
                <Link
                  key={p.id}
                  href={go(p)}
                  className="block rounded-lg px-3 py-2 text-sm hover:bg-pink-50"
                >
                  {p.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["▤", running, "Projects running", "bg-pink-100 text-pink-700"],
          [
            "◆",
            msAll.length,
            "Milestones shown",
            "bg-violet-100 text-violet-700",
          ],
          [
            "▸",
            nowMs.length,
            "In progress now",
            "bg-emerald-100 text-emerald-700",
          ],
          ["!", lateMs.length, "Late", "bg-red-100 text-red-700"],
          [
            "⚑",
            releases.length,
            "Releases in 8 weeks",
            "bg-indigo-100 text-indigo-800",
          ],
        ].map(([i, n, l, tone]) => (
          <div
            key={l as string}
            className={`${card} flex items-center gap-3 px-4 py-3.5`}
          >
            <span
              className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl font-bold ${tone}`}
            >
              {i}
            </span>
            <span>
              <b className="block text-[22px] leading-tight">{n}</b>
              <span className="text-[12.5px] text-slate-500">{l}</span>
            </span>
          </div>
        ))}
      </div>

      <section className={`${card} p-5`}>
        <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Zoom"
            className="flex rounded-xl bg-[#f6f2f8] p-[3px]"
          >
            {ZOOM.map(([l], k) => (
              <button
                key={l}
                type="button"
                aria-pressed={zoom === k}
                onClick={() => {
                  setZoom(k);
                  setOffset(0);
                }}
                className={`min-h-[36px] rounded-[10px] px-3.5 text-[13px] font-semibold ${zoom === k ? "bg-white text-pink-700 shadow-sm" : "text-slate-500"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Earlier"
              onClick={() =>
                setOffset((o) => o - Math.max(1, Math.floor(weeks / 2)))
              }
              className="h-9 w-9 rounded-[10px] border border-[#efe7f1] bg-white"
            >
              ‹
            </button>
            <b className="min-w-[160px] text-center text-sm">
              {dm(start)} – {dm(end)} {end.slice(0, 4)}
            </b>
            <button
              type="button"
              aria-label="Later"
              onClick={() =>
                setOffset((o) => o + Math.max(1, Math.floor(weeks / 2)))
              }
              className="h-9 w-9 rounded-[10px] border border-[#efe7f1] bg-white"
            >
              ›
            </button>
            <button
              type="button"
              onClick={() => setOffset(0)}
              className="min-h-[36px] rounded-[10px] border border-pink-300 bg-white px-3 text-[13px] font-semibold text-pink-700"
            >
              Today
            </button>
          </div>
          <span className="flex-1" />
          <div
            role="group"
            aria-label="Projects"
            className="flex flex-wrap gap-1.5"
          >
            <button
              type="button"
              aria-pressed={!only.length}
              onClick={() => setOnly([])}
              className={`min-h-[34px] rounded-full px-3 text-[13px] font-semibold ${!only.length ? "bg-[#1e1b3a] text-white" : "border border-[#efe7f1] bg-white"}`}
            >
              All projects
            </button>
            {all.map((r) => {
              const on = only.includes(r.p.id);
              return (
                <button
                  key={r.p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setOnly((o) =>
                      on ? o.filter((x) => x !== r.p.id) : [...o, r.p.id],
                    )
                  }
                  className={`flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${on ? "bg-[#1e1b3a] text-white" : "border border-[#efe7f1] bg-white"}`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: r.color }}
                  />
                  {r.p.name}
                </button>
              );
            })}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#4b4769]">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={currentOnly}
              onChange={(e) => setCurrentOnly(e.target.checked)}
            />
            <span className="relative inline-block h-5 w-9 rounded-full bg-slate-300 transition peer-checked:bg-pink-600 peer-focus-visible:ring-2 peer-focus-visible:ring-pink-300 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
            Current versions only
          </label>
        </div>

        {rows.length ? (
          <div className="overflow-x-auto rounded-[14px] border border-[#f1eaf3]">
            <div className="min-w-[980px]">
              <div className="grid grid-cols-[290px_1fr] border-b border-[#f1eaf3] bg-[#fbf7fc]">
                <div className="px-3.5 py-2.5 text-xs font-bold text-slate-500">
                  Project / Milestone
                </div>
                <div className="relative h-[38px]">
                  {weekCols.map((w, k) => (
                    <span
                      key={w}
                      className={`absolute inset-y-0 overflow-hidden border-l border-[#f1eaf3] px-1.5 py-1 text-[11px] text-slate-500 ${w === mondayOf(t0) ? "bg-pink-50" : ""}`}
                      style={{
                        left: `${(k / weeks) * 100}%`,
                        width: `${100 / weeks}%`,
                      }}
                    >
                      <b className="block text-[11px] text-[#1e1b3a]">
                        {dm(w)}
                      </b>
                      Week {isoWeek(w)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="relative">
                {rows.map((r) => {
                  const ms = shownMs(r);
                  const spans = ms
                    .map(spanOf)
                    .filter((x): x is string[] => !!x);
                  const ps = spans.length
                    ? spans.map((x) => x[0]).sort()[0]
                    : null;
                  const pe = spans.length
                    ? spans
                        .map((x) => x[1])
                        .sort()
                        .at(-1)!
                    : null;
                  const doneN = ms.filter(
                    (m) => m.status === "Completed",
                  ).length;
                  const isFold = folded[r.p.id];
                  const lastG = r.groups.at(-1);
                  const relOn =
                    lastG?.items.find((m) => m.kind === "Release")?.doneOn ??
                    null;
                  return (
                    <div key={r.p.id}>
                      <div className="grid h-[46px] grid-cols-[290px_1fr] border-b border-[#f6f0f7] bg-[#fdfafd]">
                        <button
                          type="button"
                          aria-expanded={!isFold}
                          onClick={() =>
                            setFolded((f) => ({ ...f, [r.p.id]: !isFold }))
                          }
                          className="flex min-w-0 items-center gap-2 px-3.5 text-left text-sm font-bold"
                        >
                          <span
                            className="h-2.5 w-2.5 flex-none rounded-[3px]"
                            style={{ background: r.color }}
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {isFold ? "▸" : "▾"} {r.p.name}
                          </span>
                          <span className="flex-none text-[11px] font-normal text-slate-500">
                            {currentOnly
                              ? `${r.current?.label ?? ""} · ${doneN}/${ms.length}`
                              : `${r.groups.length} ${r.groups.length === 1 ? "version" : "versions"}`}
                          </span>
                        </button>
                        <div className="relative">
                          {ps && pe && inView(ps, pe) && (
                            <span
                              className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-[7px]"
                              style={{
                                ...barPos(ps, pe),
                                background: `${r.color}33`,
                                border: `1.5px solid ${r.color}`,
                              }}
                            />
                          )}
                        </div>
                      </div>
                      {!isFold &&
                        (currentOnly
                          ? ms.map((m) => msRow(m, r, false))
                          : r.groups.flatMap((g) => {
                              const gs = g.items
                                .map(spanOf)
                                .filter((x): x is string[] => !!x);
                              const ga = gs.length
                                ? gs.map((x) => x[0]).sort()[0]
                                : null;
                              const gb = gs.length
                                ? gs
                                    .map((x) => x[1])
                                    .sort()
                                    .at(-1)!
                                : null;
                              const isCur = g === r.current && !r.allDone;
                              const rel = g.items.find(
                                (m) =>
                                  m.kind === "Release" &&
                                  m.status === "Completed",
                              );
                              return [
                                <div
                                  key={`v-${g.key}`}
                                  className={`grid h-[30px] grid-cols-[290px_1fr] border-b border-[#f6f0f7] ${isCur ? "bg-pink-50/50" : "bg-[#fbfafc]"}`}
                                >
                                  <div className="flex min-w-0 items-center gap-2 pl-[22px] pr-3 text-xs font-bold text-[#4b4769]">
                                    <span className="text-[10px] text-slate-400">
                                      ⑂
                                    </span>
                                    <span className="min-w-0 flex-1 truncate">
                                      {g.label}
                                    </span>
                                    <span
                                      className={`flex-none rounded-md px-1.5 text-[11px] font-bold ${g.done ? "text-green-700" : isCur ? "bg-pink-600 text-white" : "bg-indigo-100 text-indigo-800"}`}
                                    >
                                      {g.done
                                        ? rel?.doneOn
                                          ? `Released ${dm(rel.doneOn.slice(0, 10))}`
                                          : "Done"
                                        : isCur
                                          ? "Current"
                                          : "Next"}
                                    </span>
                                  </div>
                                  <div
                                    className={`relative ${g.done ? "opacity-45" : ""}`}
                                  >
                                    {ga && gb && inView(ga, gb) && (
                                      <span
                                        className="absolute top-1/2 flex h-[18px] -translate-y-1/2 items-center justify-center overflow-hidden whitespace-nowrap text-[10.5px] font-bold"
                                        style={{
                                          ...barPos(ga, gb),
                                          borderLeft: `2px solid ${r.color}`,
                                          borderRight: `2px solid ${r.color}`,
                                          color: r.color,
                                        }}
                                      >
                                        {g.label}
                                      </span>
                                    )}
                                  </div>
                                </div>,
                                ...g.items.map((m) => msRow(m, r, g.done)),
                              ];
                            }))}
                      {!isFold && r.allDone && (
                        <div className="grid h-[38px] grid-cols-[290px_1fr] border-b border-[#f6f0f7]">
                          <div className="flex items-center gap-2 pl-[22px] text-[12.5px] text-slate-500">
                            <span className="text-[11px] text-slate-400">
                              ⑂
                            </span>
                            No next version yet
                          </div>
                          <div className="flex items-center gap-2 px-3 text-[11.5px]">
                            <b className="text-green-700">
                              ✓ {lastG?.label}{" "}
                              {relOn
                                ? `released ${dm(relOn.slice(0, 10))}`
                                : "done"}
                            </b>
                            <Link
                              href={go(r.p)}
                              className="rounded-lg border border-dashed border-pink-500 bg-white px-2.5 py-1 font-semibold text-pink-700 hover:bg-pink-50"
                            >
                              + New version
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {todayIn && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-pink-600"
                      style={{
                        left: `calc(290px + (100% - 290px) * ${frac(t0) + 0.5 / DAYS})`,
                      }}
                    />
                    <span
                      className="pointer-events-none absolute -top-px rounded-[5px] bg-pink-600 px-1.5 text-[10px] font-bold text-white"
                      style={{
                        left: `calc(290px + (100% - 290px) * ${frac(t0) + 0.5 / DAYS} + 4px)`,
                      }}
                    >
                      Today · {dm(t0)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-xl bg-[#faf6fb] px-4 py-6 text-center text-sm text-slate-500">
            No milestones yet. Add milestones on a project&apos;s Timeline tab
            and they show here.
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#4b4769]">
          {(
            [
              ["Design", { background: KIND_HEX.Design }],
              ["Development", { background: KIND_HEX.Development }],
              ["Testing", { background: KIND_HEX.Testing }],
              ["Enhancement", { background: KIND_HEX.Enhancement }],
              ["◆ Release", { background: KIND_HEX.Release }],
              ["Done", { background: "#16a34a" }],
              ["Late", { background: "#fff", outline: "2px solid #dc2626" }],
              [
                "Not started",
                { background: "#f3f4f6", border: "1.5px dashed #9ca3af" },
              ],
            ] as [string, CSSProperties][]
          ).map(([l, st]) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className="h-[9px] w-3.5 rounded-[3px]" style={st} />
              {l}
            </span>
          ))}
          <span className="ml-auto text-slate-400">
            Click a project to fold it. Click a bar to open the milestone.
          </span>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${card} p-5`}>
          <h2 className="text-[17px] font-semibold">This week</h2>
          <p className="mb-3 text-xs text-slate-500">
            {dm(wkA)} – {dm(wkB)}, across all projects
          </p>
          {thisWeek.length ? (
            thisWeek.map(({ m, r }) => {
              const d = m.end || m.start!;
              return (
                <Link
                  key={r.p.id + m.id}
                  href={go(r.p, m)}
                  className="flex items-center gap-3 border-t border-[#f6f0f7] py-2 hover:bg-pink-50/40"
                >
                  <span className="w-11 flex-none rounded-[10px] bg-pink-50 py-1 text-center leading-tight">
                    <b className="block text-base">{+d.slice(8)}</b>
                    <span className="text-[10px] font-bold uppercase text-pink-600">
                      {MON[+d.slice(5, 7) - 1]}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13.5px]">{m.title}</b>
                    <span className="text-xs text-slate-500">
                      {r.p.name} · {m.kind}
                      {m.start && m.end && m.start !== m.end
                        ? ` · ends ${dm(m.end)}`
                        : ""}
                    </span>
                  </span>
                  <span
                    className="h-2.5 w-2.5 flex-none rounded-full"
                    style={{ background: KIND_HEX[m.kind] }}
                  />
                </Link>
              );
            })
          ) : (
            <p className="text-sm text-slate-500">No milestone this week.</p>
          )}
        </section>
        <section className={`${card} p-5`}>
          <h2 className="text-[17px] font-semibold">Needs a look</h2>
          <p className="mb-3 text-xs text-slate-500">
            Late milestones and overlaps
          </p>
          {flags.length ? (
            flags.slice(0, 4).map((f, k) => (
              <div
                key={k}
                className={`mb-2 flex gap-2.5 rounded-xl px-3 py-2.5 ${f.tone}`}
              >
                <span className="flex-none font-bold">{f.icon}</span>
                <span className="text-[13px] leading-snug">
                  <b>{f.title}</b>
                  <br />
                  <span className="text-[#4b4769]">{f.sub}</span>
                </span>
              </div>
            ))
          ) : (
            <p className="rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-800">
              All on track. Nothing late or overlapping.
            </p>
          )}
        </section>
        <section className={`${card} p-5`}>
          <h2 className="text-[17px] font-semibold">Upcoming releases</h2>
          <p className="mb-3 text-xs text-slate-500">
            Release milestones in the next 8 weeks
          </p>
          {releases.length ? (
            releases.slice(0, 5).map(({ m, r, g }) => {
              const d = m.end || m.start!;
              const n = daysBetween(t0, d);
              const risk = g.items.some(
                (x) => x.status !== "Completed" && lateBy(x, t0) > 0,
              );
              const testing = g.items.some(
                (x) => x.kind === "Testing" && x.status === "In Progress",
              );
              const [state, tone] = risk
                ? ["At risk", "bg-red-100 text-red-700"]
                : testing
                  ? ["Testing", "bg-violet-100 text-violet-700"]
                  : ["On track", "bg-green-100 text-green-700"];
              return (
                <Link
                  key={r.p.id + m.id}
                  href={go(r.p, m)}
                  className="flex items-center gap-3 border-t border-[#f6f0f7] py-2.5 hover:bg-pink-50/40"
                >
                  <span className="text-[15px]">◆</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13.5px]">
                      {r.p.name} · {m.title}
                    </b>
                    <span className="text-xs text-slate-500">
                      {dmy(d)} ·{" "}
                      {n === 0
                        ? "today"
                        : n === 1
                          ? "tomorrow"
                          : `in ${n} days`}
                    </span>
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${tone}`}
                  >
                    {state}
                  </span>
                </Link>
              );
            })
          ) : (
            <p className="text-sm text-slate-500">
              No release in the next 8 weeks.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

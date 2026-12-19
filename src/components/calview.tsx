"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { iso, today } from "@/lib/format";

/* ------------------------------ items ------------------------------ */
export type CalKind =
  "task" | "due" | "ms" | "meet" | "other" | "leave" | "intern";
export interface CalItem {
  key: string;
  date: string;
  title: string;
  /** "OCS · Muaz", "CMS GEP · 2:00 PM"… */
  meta: string;
  kind: CalKind;
  done?: boolean;
  time?: string;
  projectId?: string | null;
  /** Who it belongs to (intern id, or "me"). Used by the people filter. */
  person?: string;
  href?: string;
  onClick?: () => void;
}

const K: Record<
  CalKind | "done",
  { dot: string; chip: string; label: string }
> = {
  task: {
    dot: "bg-blue-500",
    chip: "bg-blue-50 text-blue-800",
    label: "Project Task",
  },
  ms: {
    dot: "bg-purple-600",
    chip: "bg-purple-50 text-purple-800",
    label: "Milestone",
  },
  due: {
    dot: "bg-rose-600",
    chip: "bg-rose-50 text-rose-700",
    label: "Deadline",
  },
  meet: {
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-800",
    label: "Meeting",
  },
  other: {
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-800",
    label: "Other event",
  },
  leave: {
    dot: "bg-green-500",
    chip: "bg-green-50 text-green-800",
    label: "Leave / Holiday",
  },
  intern: {
    dot: "bg-teal-500",
    chip: "bg-teal-50 text-teal-800",
    label: "Internship",
  },
  done: {
    dot: "bg-slate-400",
    chip: "bg-slate-100 text-slate-500",
    label: "Completed",
  },
};
const look = (i: CalItem) => K[i.done ? "done" : i.kind];

/* ------------------------------ dates ------------------------------ */
const D = (s: string) => new Date(s + "T00:00:00");
const plus = (s: string, n: number) => {
  const d = D(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
/** Monday of the week that holds `s`. */
const monday = (s: string) => plus(s, -((D(s).getDay() + 6) % 7));
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/* ------------------------------ looks ------------------------------ */
export type CalAccent = "pink" | "teal";
const A = {
  pink: {
    btn: "bg-pink-600 text-white hover:bg-pink-700",
    sel: "ring-pink-500",
    today: "bg-pink-600 text-white",
    soft: "border-pink-300 bg-pink-50 text-pink-700",
    track: "bg-pink-600",
    text: "text-pink-600",
    hover: "hover:bg-pink-50/60",
    day: "bg-pink-50 text-pink-700",
  },
  teal: {
    btn: "bg-teal-600 text-white hover:bg-teal-700",
    sel: "ring-teal-500",
    today: "bg-teal-600 text-white",
    soft: "border-teal-300 bg-teal-50 text-teal-700",
    track: "bg-teal-600",
    text: "text-teal-700",
    hover: "hover:bg-teal-50/60",
    day: "bg-teal-50 text-teal-700",
  },
};
const Svg = ({
  d,
  className = "h-5 w-5",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`flex-none ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
const I = {
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  task: "M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11",
  flag: "M5 21V4h11l-1.5 4L16 12H5",
  plane: "M2 16l20-8-8 14-2-6-6-2zM12 14l4-4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  grid: "M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16",
  week: "M4 6h16v14H4zM4 10h16M9 10v10M14 10v10",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
};

type KpiKey = "" | "meet" | "task" | "ms" | "leave";
const KPI_TEST: Record<Exclude<KpiKey, "">, (i: CalItem) => boolean> = {
  meet: (i) => i.kind === "meet" || i.kind === "other",
  task: (i) => i.kind === "task" || i.kind === "due",
  ms: (i) => i.kind === "ms",
  leave: (i) => i.kind === "leave",
};

/* ------------------------------ the board ------------------------------ */
const Item = ({
  i,
  children,
  className,
}: {
  i: CalItem;
  children: ReactNode;
  className: string;
}) =>
  i.href ? (
    <Link href={i.href} className={className}>
      {children}
    </Link>
  ) : i.onClick ? (
    <button
      type="button"
      onClick={i.onClick}
      className={`${className} text-left`}
    >
      {children}
    </button>
  ) : (
    <div className={className}>{children}</div>
  );

export function CalView({
  accent,
  title,
  sub,
  items,
  projects,
  people,
  onAdd,
  aside,
}: {
  accent: CalAccent;
  title: string;
  sub: string;
  items: CalItem[];
  projects: { id: string; name: string }[];
  /** Leave out to hide the people filter. */
  people?: { id: string; name: string }[];
  /** Mentor: "+ Event" (with the picked day). */
  onAdd?: (date?: string) => void;
  /** Extra box under the daily agenda. */
  aside?: ReactNode;
}) {
  const a = A[accent];
  const t0 = today();
  const [sel, setSel] = useState(t0);
  const [month, setMonth] = useState(t0.slice(0, 7));
  const [view, setView] = useState<"month" | "week" | "agenda">("month");
  const [kpi, setKpi] = useState<KpiKey>("");
  const [showDone, setShowDone] = useState(true);
  const [proj, setProj] = useState("");
  const [who, setWho] = useState("");
  const [q, setQ] = useState("");

  const pick = (d: string) => {
    setSel(d);
    setMonth(d.slice(0, 7));
  };
  const ql = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      items.filter(
        (i) =>
          (showDone || !i.done) &&
          (!kpi || KPI_TEST[kpi](i)) &&
          (!proj || i.projectId === proj) &&
          (!who || i.person === who) &&
          (!ql || `${i.title} ${i.meta}`.toLowerCase().includes(ql)),
      ),
    [items, showDone, kpi, proj, who, ql],
  );
  const byDay = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    const order = (x: CalItem) =>
      x.done
        ? 9
        : { due: 0, task: 1, meet: 2, other: 3, ms: 4, leave: 5, intern: 6 }[
            x.kind
          ];
    for (const i of shown) m.set(i.date, [...(m.get(i.date) ?? []), i]);
    for (const l of m.values())
      l.sort(
        (x, y) =>
          order(x) - order(y) || (x.time || "").localeCompare(y.time || ""),
      );
    return m;
  }, [shown]);

  // KPI cards use all items (not the filters), so the numbers stay put
  const wk0 = monday(t0),
    wk1 = plus(wk0, 6),
    n7 = plus(t0, 7),
    n30 = plus(t0, 30);
  const open = items.filter((i) => !i.done);
  const meets = open.filter(
    (i) => KPI_TEST.meet(i) && i.date >= t0 && i.date <= n7,
  );
  const dueWk = open.filter(
    (i) => KPI_TEST.task(i) && i.date >= wk0 && i.date <= wk1,
  );
  const msWk = items.filter(
    (i) => i.kind === "ms" && i.date >= wk0 && i.date <= wk1,
  );
  const leave = items
    .filter((i) => i.kind === "leave" && i.date >= t0 && i.date <= n30)
    .sort((x, y) => x.date.localeCompare(y.date));
  const fmt = (s: string) =>
    D(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const kpis: [Exclude<KpiKey, "">, string, number, string, string, string][] =
    [
      [
        "meet",
        I.cal,
        meets.length,
        "Upcoming Events",
        "Next 7 days",
        "bg-pink-100 text-pink-600",
      ],
      [
        "task",
        I.task,
        dueWk.length,
        "Tasks Due",
        "This week",
        "bg-violet-100 text-violet-700",
      ],
      [
        "ms",
        I.flag,
        msWk.length,
        "Milestones",
        "This week",
        "bg-purple-100 text-purple-700",
      ],
      [
        "leave",
        I.plane,
        leave.length,
        "Upcoming Leave",
        leave[0] ? `${leave[0].title} · ${fmt(leave[0].date)}` : "Next 30 days",
        "bg-green-100 text-green-700",
      ],
    ];

  // cells
  const first = `${month}-01`;
  const start = monday(first);
  const mEnd = iso(new Date(+month.slice(0, 4), +month.slice(5, 7), 0));
  const end = plus(monday(mEnd), 6);
  const cells: string[] = [];
  if (view === "week")
    for (let k = 0; k < 7; k++) cells.push(plus(monday(sel), k));
  else for (let d = start; d <= end; d = plus(d, 1)) cells.push(d);
  const max = view === "week" ? 10 : 3;

  const heading =
    view === "week"
      ? `Week of ${fmt(monday(sel))} ${monday(sel).slice(0, 4)}`
      : D(first).toLocaleDateString("en-GB", {
          month: "long",
          year: "numeric",
        });
  const step = (n: number) => {
    if (view === "week") pick(plus(sel, 7 * n));
    else {
      const d = new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1);
      setMonth(iso(d).slice(0, 7));
    }
  };

  // agenda: the next 31 days from the picked week
  const agendaDays: string[] = [];
  for (let d = monday(sel), k = 0; k < 31; k++, d = plus(d, 1))
    if (byDay.get(d)?.length) agendaDays.push(d);

  // daily panel (ignores the KPI pick, keeps the other filters)
  const dayAll = items.filter(
    (i) =>
      i.date === sel &&
      (!proj || i.projectId === proj) &&
      (!who || i.person === who) &&
      (!ql || `${i.title} ${i.meta}`.toLowerCase().includes(ql)),
  );
  const groups: [string, CalItem[]][] = (
    [
      [
        "Requires attention",
        dayAll.filter(
          (i) => !i.done && (i.kind === "task" || i.kind === "due"),
        ),
      ],
      [
        "Meetings & events",
        dayAll.filter(
          (i) => !i.done && (i.kind === "meet" || i.kind === "other"),
        ),
      ],
      ["Project milestones", dayAll.filter((i) => i.kind === "ms" && !i.done)],
      ["Completed", showDone ? dayAll.filter((i) => i.done) : []],
      [
        "Leave & internship",
        dayAll.filter(
          (i) => !i.done && (i.kind === "leave" || i.kind === "intern"),
        ),
      ],
    ] as [string, CalItem[]][]
  ).filter(([, l]) => l.length);

  const sel2 =
    "min-h-[40px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            {title}
            <span className={a.text}>_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">{sub}</p>
        </div>
        {onAdd && (
          <button
            type="button"
            onClick={() => onAdd()}
            className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold shadow-sm ${a.btn}`}
          >
            + Event
          </button>
        )}
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([k, icon, n, label, s, cls]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kpi === k}
            onClick={() => setKpi(kpi === k ? "" : k)}
            className={`flex items-center gap-3 rounded-2xl border bg-white p-4 text-left transition ${kpi === k ? `ring-2 ${a.sel} border-transparent` : "border-[#efe9f3] hover:shadow-sm"}`}
          >
            <span
              className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl ${cls}`}
            >
              <Svg d={icon} className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-2xl leading-none">{n}</b>
              <span className="mt-1 block text-sm font-semibold">{label}</span>
              <span className="block truncate text-xs text-slate-500">{s}</span>
            </span>
            <span className="text-slate-400">›</span>
          </button>
        ))}
      </div>
      {kpi && (
        <p className="-mt-1 text-sm text-slate-600">
          Showing only <b>{kpis.find((x) => x[0] === kpi)?.[3]}</b>.{" "}
          <button
            type="button"
            onClick={() => setKpi("")}
            className={`font-semibold underline ${a.text}`}
          >
            Show all
          </button>
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 rounded-2xl border border-[#efe9f3] bg-white p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label={view === "week" ? "Previous week" : "Previous month"}
              onClick={() => step(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e7e1ee] text-lg hover:bg-slate-50"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label={view === "week" ? "Next week" : "Next month"}
              onClick={() => step(1)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e7e1ee] text-lg hover:bg-slate-50"
            >
              ›
            </button>
            <h2 className="mr-auto px-1 text-lg font-semibold">{heading}</h2>
            <button
              type="button"
              onClick={() => pick(t0)}
              className="min-h-[40px] rounded-xl border border-[#e7e1ee] px-3 text-sm font-medium hover:bg-slate-50"
            >
              Today · {fmt(t0)}
            </button>
            <div role="group" aria-label="View" className="flex gap-1">
              {(
                [
                  ["month", "Month", I.grid],
                  ["week", "Week", I.week],
                  ["agenda", "Agenda", I.list],
                ] as const
              ).map(([k, l, d]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={view === k}
                  onClick={() => setView(k)}
                  className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-sm font-medium ${view === k ? a.soft : "border-[#e7e1ee] bg-white hover:bg-slate-50"}`}
                >
                  <Svg d={d} className="h-4 w-4" />
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select
              aria-label="Project"
              value={proj}
              onChange={(e) => setProj(e.target.value)}
              className={sel2}
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {people && (
              <select
                aria-label="Person"
                value={who}
                onChange={(e) => setWho(e.target.value)}
                className={sel2}
              >
                <option value="">All Assignees</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={showDone}
              onClick={() => setShowDone(!showDone)}
              className="flex min-h-[40px] items-center gap-2 rounded-xl px-2 text-sm"
            >
              <span
                className={`relative h-6 w-10 rounded-full transition ${showDone ? a.track : "bg-slate-300"}`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${showDone ? "left-5" : "left-1"}`}
                />
              </span>
              Show completed
            </button>
            <label className="ml-auto flex min-h-[40px] min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[#e7e1ee] px-3 sm:max-w-xs">
              <Svg d={I.search} className="h-4 w-4 text-slate-500" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search events, tasks…"
                aria-label="Search events and tasks"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
          </div>

          {view !== "agenda" ? (
            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-7 pb-1 text-center text-xs font-semibold text-slate-500">
                  {WD.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-[#efe8f2] bg-[#efe8f2]">
                  {cells.map((d) => {
                    const inMonth = view === "week" || d.slice(0, 7) === month;
                    const l = byDay.get(d) ?? [];
                    const wkend = D(d).getDay() % 6 === 0;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => pick(d)}
                        aria-label={`${D(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${l.length} items`}
                        className={`flex flex-col gap-1 p-1.5 text-left align-top ${view === "week" ? "min-h-[320px]" : "min-h-[104px]"} ${inMonth ? (wkend ? "bg-[#fcfbfd]" : "bg-white") : "bg-[#f7f5f9] text-slate-400"} ${d === sel ? `ring-2 ring-inset ${a.sel}` : ""} ${a.hover}`}
                      >
                        <span
                          className={`inline-flex h-6 min-w-6 items-center justify-center self-start rounded-full px-1 text-xs font-medium ${d === t0 ? a.today : ""}`}
                        >
                          {view === "week"
                            ? `${WD[(D(d).getDay() + 6) % 7]} ${+d.slice(8)}`
                            : +d.slice(8)}
                        </span>
                        {l.slice(0, max).map((i) => (
                          <span
                            key={i.key}
                            title={`${i.title} · ${i.meta}`}
                            className={`block w-full rounded-md px-1.5 py-0.5 text-[11px] font-medium ${view === "week" ? "whitespace-normal break-words" : "truncate"} ${look(i).chip} ${i.done ? "line-through" : ""}`}
                          >
                            {i.done ? "✓ " : ""}
                            {i.time && !i.done ? `${i.time} ` : ""}
                            {i.title}
                          </span>
                        ))}
                        {l.length > max && (
                          <span className="px-1 text-[11px] font-medium text-slate-500">
                            +{l.length - max} more
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#f3eff6]">
              {agendaDays.length ? (
                agendaDays.map((d) => (
                  <div key={d} className="flex gap-4 py-3">
                    <button
                      type="button"
                      onClick={() => pick(d)}
                      className={`flex h-14 w-14 flex-none flex-col items-center justify-center rounded-xl leading-tight ${d === t0 ? a.today : d === sel ? a.day : "bg-slate-100"}`}
                    >
                      <b className="text-lg">{+d.slice(8)}</b>
                      <span className="text-[11px]">
                        {WD[(D(d).getDay() + 6) % 7]}
                      </span>
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      {(byDay.get(d) ?? []).map((i) => (
                        <Item
                          key={i.key}
                          i={i}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 ${a.hover}`}
                        >
                          <span
                            className={`h-2.5 w-2.5 flex-none rounded-full ${look(i).dot}`}
                          />
                          <b
                            className={`min-w-0 truncate text-sm font-semibold ${i.done ? "text-slate-500 line-through" : ""}`}
                          >
                            {i.title}
                          </b>
                          <span className="ml-auto hidden truncate text-xs text-slate-500 sm:block">
                            {i.meta}
                          </span>
                        </Item>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">
                  Nothing in the next few weeks.
                </p>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            {(Object.keys(K) as (keyof typeof K)[]).map((k) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${K[k].dot}`} />
                {K[k].label}
              </span>
            ))}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#efe9f3] bg-white p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className={a.text}>
                <Svg d={I.cal} className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block leading-tight">
                  {D(sel).toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </b>
                <span className="text-xs text-slate-500">Daily agenda</span>
              </div>
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => pick(plus(sel, -1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e7e1ee] hover:bg-slate-50"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next day"
                onClick={() => pick(plus(sel, 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e7e1ee] hover:bg-slate-50"
              >
                ›
              </button>
            </div>
            {groups.map(([g, l]) => (
              <div key={g} className="mb-3">
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {g} ({l.length})
                </div>
                <div className="space-y-1">
                  {l.map((i) => (
                    <Item
                      key={i.key}
                      i={i}
                      className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-2 ${a.hover}`}
                    >
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${look(i).dot}`}
                      />
                      <span className="min-w-0 flex-1">
                        <b
                          className={`block text-sm font-semibold ${i.done ? "text-slate-500 line-through" : ""}`}
                        >
                          {i.title}
                        </b>
                        <span className="block text-xs text-slate-500">
                          {i.meta}
                        </span>
                      </span>
                      {!i.done && (i.kind === "task" || i.kind === "due") && (
                        <span
                          className={`flex-none rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${sel < t0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}
                        >
                          {sel < t0 ? "Overdue" : "Pending"}
                        </span>
                      )}
                    </Item>
                  ))}
                </div>
              </div>
            ))}
            {!groups.length && (
              <p className="py-6 text-center text-sm text-slate-500">
                Nothing planned for this day.
              </p>
            )}
            {onAdd && (
              <button
                type="button"
                onClick={() => onAdd(sel)}
                className={`mt-1 w-full min-h-[40px] rounded-xl border border-dashed border-[#e3dbe9] text-sm font-medium ${a.text} hover:bg-slate-50`}
              >
                + Event on this day
              </button>
            )}
          </section>
          {aside}
        </aside>
      </div>
    </div>
  );
}

/** Small "Team availability" / "Coming up" box for under the daily agenda. */
export function CalSideBox({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: {
    key: string;
    initial: string;
    name: string;
    text: string;
    cls: string;
    href?: string;
  }[];
  empty: string;
}) {
  return (
    <section className="rounded-2xl border border-[#efe9f3] bg-white p-4">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        {title}
      </div>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((r) => {
            const inner = (
              <>
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#1e1b3a] text-sm font-bold text-white">
                  {r.initial}
                </span>
                <span className="min-w-0">
                  <b className="block text-sm">{r.name}</b>
                  <span
                    className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${r.cls}`}
                  >
                    {r.text}
                  </span>
                </span>
              </>
            );
            return (
              <li key={r.key}>
                {r.href ? (
                  <Link
                    href={r.href}
                    className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-slate-50"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div className="flex items-center gap-2.5 p-1">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">{empty}</p>
      )}
    </section>
  );
}

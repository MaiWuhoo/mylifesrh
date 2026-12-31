import { pendingExt } from "./extensions";
import { iso, shortName } from "./format";
import type {
  CheckItem,
  DailyStandup,
  Db,
  StandupItem,
  StandupPerson,
  Task,
} from "./types";

/** Filled in from 8:30 AM on working days; the meeting is before 10 AM. */
export const STANDUP_HOUR = 8;
export const STANDUP_MINUTE = 30;

const D = (s: string) => new Date(s + "T00:00:00");
export const isWorkday = (d: string) => {
  const w = D(d).getDay();
  return w !== 0 && w !== 6;
};
/** The working day before `d` (Monday looks back to Friday). */
export function prevWorkday(d: string) {
  const x = D(d);
  do x.setDate(x.getDate() - 1);
  while (x.getDay() === 0 || x.getDay() === 6);
  return iso(x);
}
export const dayLabel = (d: string, withYear = false) =>
  D(d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
const dm = (d: string) =>
  D(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const daysApart = (a: string, b: string) =>
  Math.round((D(b).getTime() - D(a).getTime()) / 864e5);

/** How far back "since the last stand-up" may reach (after leave). */
const MAX_LOOKBACK = 21;

/**
 * First day a stand-up looks back on: the last working day, or, when there
 * was no stand-up on it (leave, a holiday), the day of the last stand-up.
 */
export function defaultPrev(date: string, standups: { date: string }[] = []) {
  const p = prevWorkday(date);
  const last = standups
    .map((x) => x.date)
    .filter((d) => d < p)
    .sort()
    .pop();
  const gap = last ? daysApart(last, p) : 0;
  return last &&
    gap > 0 &&
    gap <= MAX_LOOKBACK &&
    !standups.some((x) => x.date === p)
    ? last
    : p;
}

/** "Yesterday · Wed 30 Dec" or "Since Fri 25 Dec". */
export function sinceLabel(s: { date: string; prev: string }, upper = false) {
  const one = s.prev === prevWorkday(s.date);
  const t = one
    ? `Yesterday · ${dayLabel(s.prev)}`
    : `Since ${dayLabel(s.prev)}`;
  return upper ? t.toUpperCase() : t;
}

export function newStandup(
  date: string,
  standups: { date: string }[] = [],
): Omit<DailyStandup, "id"> {
  return {
    date,
    prev: defaultPrev(date, standups),
    status: "draft",
    marks: {},
    picked: [],
    lines: [],
    notes: "",
    generatedAt: new Date().toISOString(),
    snap: null,
    stats: null,
  };
}

/** First sentence or line of a task description, without markdown. */
function firstLine(s?: string) {
  const t = (s ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`>]/g, "")
    .split("\n")
    .map((x) => x.replace(/^\s*[-•]\s*/, "").trim())
    .find(Boolean);
  if (!t) return "";
  const m = t.match(/^(.+?[.!?])(\s|$)/);
  const one = m ? m[1] : t;
  return one.length > 120 ? one.slice(0, 117) + "…" : one;
}

const envLabel = (t: Task) =>
  t.env === "Live"
    ? `🚀 Live${t.envVersion ? ` ${t.envVersion}` : ""}`
    : t.env === "Staging"
      ? `🧪 Staging${t.envVersion ? ` ${t.envVersion}` : ""}`
      : "✓ Done";

const prog = (c: CheckItem[]) =>
  c.length ? `${c.filter((x) => x.done).length}/${c.length}` : "";

/** Everyone in the stand-up: you first, then interns still on their internship. */
export function standupPeople(db: Db, date: string, mentorName: string) {
  const interns = db.interns
    .filter(
      (i) =>
        (!i.endDate || i.endDate >= date) &&
        (!i.startDate || i.startDate <= date) &&
        db.tasks.some((t) => t.internId === i.id),
    )
    .sort((a, b) => shortName(a).localeCompare(shortName(b)));
  return [
    { who: "me", name: mentorName || "Me", role: "Mentor" },
    ...interns.map((i) => ({
      who: i.id,
      name: shortName(i),
      role: [i.role, db.projects.find((p) => p.id === i.projectId)?.name]
        .filter(Boolean)
        .join(" · "),
    })),
  ];
}

const mine = (t: Task, who: string) =>
  who === "me" ? !t.internId : t.internId === who;

/** Builds every person's yesterday, today and blockers from the tasks. */
export function buildStandup(
  db: Db,
  s: Pick<DailyStandup, "date" | "prev" | "marks" | "picked" | "lines">,
  mentorName: string,
): StandupPerson[] {
  const { date, prev } = s;
  const pname = (id: string | null) =>
    db.projects.find((p) => p.id === id)?.name ?? "—";
  const prevPlan = new Set(
    db.standups
      .find((x) => x.date === prev)
      ?.snap?.flatMap((p) =>
        p.plan.filter((i) => !i.off).map((i) => i.taskId),
      ) ?? [],
  );

  return standupPeople(db, date, mentorName).map((p) => {
    const tasks = db.tasks.filter((t) => mine(t, p.who));

    /* ---------------- yesterday ---------------- */
    // From `prev` up to the day before the meeting: one day normally, more after leave.
    const inWin = (x?: string | null) =>
      !!x && x.slice(0, 10) >= prev && x.slice(0, 10) < date;
    const ydayTasks = tasks.filter((t) => {
      const done = t.completedAt ?? "";
      if (t.status === "Complete" && done && done < prev) return false;
      if (t.status === "Complete" && done > date) return false;
      // finished this morning, before the meeting
      if (t.status === "Complete" && done === date)
        return (t.createdAt ?? "").slice(0, 10) < date;
      if (inWin(done)) return true;
      if (inWin(t.submittedAt)) return true;
      if (inWin(t.returnedAt)) return true;
      if ((t.checklist ?? []).some((c) => inWin(c.doneAt))) return true;
      if (prevPlan.has(t.id)) return true;
      if (t.status === "Complete") return false;
      if ((t.createdAt ?? "").slice(0, 10) >= date) return false;
      return (
        t.status === "In Progress" ||
        t.status === "In Review" ||
        (!!t.dueDate && t.dueDate < date)
      );
    });
    const yday: StandupItem[] = ydayTasks.map((t) => {
      const ck = t.checklist ?? [];
      const doneBy = t.status === "Complete" && (t.completedAt ?? "") < date;
      const early = t.status === "Complete" && t.completedAt === date;
      const review =
        t.status === "In Review" && (t.submittedAt ?? "").slice(0, 10) < date;
      // sent back or reopened since the last stand-up (this morning too)
      const returned =
        !doneBy &&
        !early &&
        !review &&
        !!t.returnedAt &&
        t.returnedAt >= prev &&
        t.returnedAt <= date;
      const overdue = !!t.dueDate && t.dueDate < date;
      const ticked = ck.some((c) => c.done && (!c.doneAt || c.doneAt < date));
      const state = doneBy
        ? t.env === "Live"
          ? "live"
          : t.env === "Staging"
            ? "staging"
            : "done"
        : early
          ? "early"
          : review
            ? "review"
            : returned
              ? "returned"
              : !overdue
                ? "ongoing"
                : ticked || t.status === "In Progress"
                  ? "partial"
                  : "not";
      const lines: StandupItem["lines"] = ck.map((c) => ({
        mark:
          c.done && inWin(c.doneAt)
            ? "new"
            : c.done && (!c.doneAt || c.doneAt < prev)
              ? "done"
              : "todo",
        text: c.t,
      }));
      const note =
        s.marks[t.id]?.why?.trim() ||
        (doneBy || early ? (t.doneNote ?? "").trim() : "");
      if (note) lines.push({ mark: "note", text: note });
      const shownProg = ck.length
        ? `${ck.filter((c) => c.done && (!c.doneAt || c.doneAt < date)).length}/${ck.length}`
        : "";
      const sent = (t.sentBack ?? 0) > 1 ? ` (${t.sentBack}×)` : "";
      return {
        taskId: t.id,
        title: t.title,
        project: pname(t.projectId),
        desc: firstLine(t.notes),
        state,
        stateLabel:
          state === "early"
            ? "✓ Done this morning"
            : state === "review"
              ? "✓ Sent for review"
              : state === "returned"
                ? `↩ Sent back for changes${sent}`
                : state === "ongoing"
                  ? `↻ Ongoing${t.dueDate ? ` · due ${dm(t.dueDate)}` : ""}`
                  : state === "partial"
                    ? "↻ In progress · overdue"
                    : state === "not"
                      ? "✕ Not done"
                      : envLabel(t),
        prog: shownProg,
        lines,
        due: t.dueDate ? dm(t.dueDate) : "",
        late: overdue && !doneBy && !early,
      };
    });
    const isDone = (i: StandupItem) =>
      ["done", "early", "live", "staging", "review"].includes(i.state);
    // ongoing work that isn't due yet doesn't count as "not done"
    const counted = (i: StandupItem) => i.state !== "ongoing";

    /* ---------------- today ---------------- */
    const picked = new Set(s.picked);
    const planTasks = tasks.filter(
      (t) =>
        t.status !== "Complete" &&
        (picked.has(t.id) ||
          (t.status !== "On Hold" &&
            t.status !== "In Review" &&
            (t.status === "In Progress" ||
              (!!t.dueDate && t.dueDate <= date) ||
              (p.who === "me" && !!t.pinned)))),
    );
    const plan: StandupItem[] = planTasks.map((t) => {
      const ck = t.checklist ?? [];
      const left = ck.filter((c) => !c.done);
      const late = !!t.dueDate && t.dueDate < date;
      return {
        taskId: t.id,
        title: t.title,
        project: pname(t.projectId),
        desc: firstLine(t.notes),
        state: "plan",
        stateLabel: "",
        prog: prog(ck),
        lines: [
          ...ck
            .filter((c) => c.done)
            .slice(-2)
            .map((c) => ({ mark: "done" as const, text: c.t })),
          ...left.slice(0, 2).map((c, i) => ({
            mark: "todo" as const,
            text: `${i ? "Then" : "Next"}: ${c.t}`,
          })),
        ],
        due: !t.dueDate
          ? ""
          : t.dueDate === date
            ? "Today"
            : late
              ? `${dm(t.dueDate)} · ${daysApart(t.dueDate, date)} ${daysApart(t.dueDate, date) === 1 ? "day" : "days"} late`
              : dm(t.dueDate),
        late,
        off: !!s.marks[t.id]?.off,
        rework:
          !!t.returnedAt && t.returnedAt >= prev && t.status !== "In Review",
      };
    });
    for (const l of s.lines.filter((l) => l.who === p.who && l.kind === "plan"))
      plan.push({
        title: l.text,
        project: "—",
        desc: "",
        state: "plan",
        stateLabel: "",
        prog: "",
        lines: [],
        due: "",
        late: false,
      });

    /* ---------------- blockers ---------------- */
    const blocks: StandupPerson["blocks"] = [];
    for (const t of tasks.filter((t) => t.status !== "Complete")) {
      const w = t.waitingOn
        ? db.tasks.find((x) => x.id === t.waitingOn && x.status !== "Complete")
        : undefined;
      const e = pendingExt(t);
      if (t.status === "On Hold" || w)
        blocks.push({
          text: t.title,
          action: w ? `Waiting on: ${w.title}` : "On hold",
          project: pname(t.projectId),
        });
      if (e)
        blocks.push({
          text: t.title,
          action: `Extension asked to ${dm(e.to)}${e.reason ? ` · ${e.reason}` : ""}`,
          project: pname(t.projectId),
        });
    }
    for (const l of s.lines.filter(
      (l) => l.who === p.who && l.kind === "block",
    ))
      blocks.push({ text: l.text, action: "Needs help", project: "—" });

    return {
      ...p,
      yday,
      plan,
      blocks,
      done: yday.filter(isDone).length,
      total: yday.filter(counted).length,
    };
  });
}

export function standupStats(people: StandupPerson[]) {
  return {
    done: people.reduce((n, p) => n + p.done, 0),
    total: people.reduce((n, p) => n + p.total, 0),
    planned: people.reduce(
      (n, p) => n + p.plan.filter((i) => !i.off).length,
      0,
    ),
    blockers: people.reduce((n, p) => n + p.blocks.length, 0),
    overdue: people.reduce(
      (n, p) => n + p.plan.filter((i) => !i.off && i.late).length,
      0,
    ),
  };
}

const MARK: Record<string, string> = {
  done: "✓",
  new: "✓",
  todo: "○",
  note: "“",
};

/** The report as Markdown, same layout as the weekly report. */
export function standupMarkdown(
  s: Pick<DailyStandup, "date" | "prev" | "notes">,
  people: StandupPerson[],
  preparedBy: string,
) {
  const st = standupStats(people);
  const cell = (v: string) => v.replace(/\|/g, "/").replace(/\n/g, " ");
  const det = (i: StandupItem) =>
    [
      i.prog,
      ...i.lines.map(
        (l) =>
          `${MARK[l.mark]} ${l.text}${l.mark === "new" ? " (yesterday)" : ""}`,
      ),
    ]
      .filter(Boolean)
      .join("<br>");
  const out: string[] = [
    `# Daily Stand-up · ${dayLabel(s.date, true)}`,
    "",
    `**Prepared By:** ${preparedBy}  `,
    `**Team:** ${people.map((p) => p.name).join(", ")}  `,
    `**Done ${s.prev === prevWorkday(s.date) ? `yesterday (${dayLabel(s.prev)})` : `since ${dayLabel(s.prev)}`}:** ${st.done} / ${st.total} · **Planned today:** ${st.planned} · **Overdue:** ${st.overdue} · **Blockers:** ${st.blockers}`,
    "",
    "## 1. YESTERDAY'S PROGRESS",
    "",
    "| No. | Person | Project | Task | Status | Progress & details |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  let n = 0;
  for (const p of people)
    for (const i of p.yday)
      out.push(
        `| ${++n} | ${cell(p.name)} | ${cell(i.project)} | ${cell(i.title)}${i.desc ? `<br>_${cell(i.desc)}_` : ""} | ${cell(i.stateLabel)} | ${cell(det(i)) || "—"} |`,
      );
  if (!n) out.push("| — | — | — | Nothing yesterday | — | — |");
  out.push(
    "",
    "## 2. TODAY'S PLAN",
    "",
    "| No. | Person | Project | Task | Due | Progress & what's next |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  n = 0;
  for (const p of people)
    for (const i of p.plan.filter((x) => !x.off))
      out.push(
        `| ${++n} | ${cell(p.name)} | ${cell(i.project)} | ${cell(i.title)}${i.rework ? " ↩ _rework_" : ""}${i.desc ? `<br>_${cell(i.desc)}_` : ""} | ${cell(i.due) || "—"} | ${cell(det(i)) || "—"} |`,
      );
  if (!n) out.push("| — | — | — | Nothing planned | — | — |");
  out.push(
    "",
    "## 3. BLOCKERS / NEED HELP",
    "",
    "| No. | Person | Project | Issue | Action / Help needed |",
    "| --- | --- | --- | --- | --- |",
  );
  n = 0;
  for (const p of people)
    for (const b of p.blocks)
      out.push(
        `| ${++n} | ${cell(p.name)} | ${cell(b.project)} | ${cell(b.text)} | ${cell(b.action)} |`,
      );
  if (!n) out.push("| — | — | — | None | — |");
  out.push("", `**Notes from the meeting:** ${s.notes.trim() || "—"}`);
  return out.join("\n");
}

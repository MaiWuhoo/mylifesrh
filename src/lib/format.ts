import type { Task } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const uid = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const plural = (n: number, w: string) =>
  Math.abs(n) === 1 ? w : w + "s";
export const pad2 = pad;

export const fmt = (d?: string | null) =>
  d
    ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export const fmtShort = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
export const daysBetween = (a: string, b: string) =>
  Math.round(
    (new Date(b + "T00:00:00").getTime() -
      new Date(a + "T00:00:00").getTime()) /
      864e5,
  );
export const daysLeft = (d?: string | null) =>
  d ? daysBetween(today(), d) : null;
export const ago = (d?: string) => {
  if (!d) return "";
  const n = daysBetween(d, today());
  return n <= 0
    ? "today"
    : n === 1
      ? "yesterday"
      : `${n} ${plural(n, "day")} ago`;
};

export const isActive = (t: Task) =>
  t.status === "Active" || t.status === "In Progress";
/** Waiting for your review counts as handed in, so it is not overdue. */
export const overdue = (t: Task) =>
  t.status !== "Complete" &&
  t.status !== "Backlog" &&
  t.status !== "In Review" &&
  !!t.dueDate &&
  t.dueDate < today();
/** The day the work was handed in: the review submission, else the day it was completed. */
export const deliveredOn = (t: Task) => {
  const v = t.submittedAt || t.completedAt || "";
  // submittedAt is a UTC timestamp: use the local day it was sent
  return v.length > 10 ? iso(new Date(v)) : v;
};
/** null when there is no due date or it is not finished. */
export const onTime = (t: Task) =>
  t.status !== "Complete" || !t.dueDate ? null : deliveredOn(t) <= t.dueDate;
/** "Management › Zone" for a task's sub-module. */
export function subLabel(
  projects: {
    id: string;
    modules: { name: string; subs: { id: string; name: string }[] }[];
  }[],
  t: Pick<Task, "projectId" | "subId">,
) {
  if (!t.subId) return "";
  for (const p of projects) {
    if (t.projectId && p.id !== t.projectId) continue;
    for (const m of p.modules) {
      const s = m.subs.find((x) => x.id === t.subId);
      if (s) return s.name ? `${m.name} › ${s.name}` : m.name;
    }
  }
  return "";
}

const prioRank = { High: 0, Medium: 1, Low: 2 } as const;
export const sortTasks = (a: Task, b: Task) => {
  const x = a.dueDate || "9999",
    y = b.dueDate || "9999";
  return x !== y
    ? x < y
      ? -1
      : 1
    : prioRank[a.priority] - prioRank[b.priority];
};

export const dueLabel = (t: Task) => {
  const l = daysLeft(t.dueDate);
  if (l === null || t.status === "Complete") return "";
  return l < 0
    ? `${-l} ${plural(-l, "day")} overdue`
    : l === 0
      ? "due today"
      : `${l} ${plural(l, "day")} left`;
};

export const safeUrl = (u?: string) =>
  /^https?:\/\//i.test(u || "") ? (u as string) : "";
export const stripProto = (u: string) =>
  u.replace(/^https?:\/\//i, "").replace(/\/$/, "");

/** Fill start/complete dates automatically when status changes. */
export function withStatusDates<
  T extends Pick<Task, "status" | "startedAt" | "completedAt"> & {
    submittedAt?: string | null;
    returnedAt?: string | null;
  },
>(t: T): T {
  const n = { ...t };
  // back to work after review or done: sent back or reopened
  if (
    n.status !== "In Review" &&
    n.status !== "Complete" &&
    (n.submittedAt || n.completedAt)
  )
    n.returnedAt = today();
  if (n.status === "In Review")
    n.submittedAt = n.submittedAt || new Date().toISOString();
  else if (n.status !== "Complete") n.submittedAt = null;
  if ((n.status === "In Progress" || n.status === "In Review") && !n.startedAt)
    n.startedAt = today();
  if (n.status === "Complete") n.completedAt = n.completedAt || today();
  else n.completedAt = null;
  return n;
}

export const guessLinkType = (u: string) =>
  /openproject/i.test(u)
    ? "OpenProject"
    : /docmost/i.test(u)
      ? "Docmost"
      : /discord/i.test(u)
        ? "Discord"
        : /github|gitlab|bitbucket/i.test(u)
          ? "GitHub / PR"
          : /figma/i.test(u)
            ? "Figma"
            : "Other";

const NAME_PREFIXES = new Set([
  "MUHAMMAD",
  "MUHAMAD",
  "MOHAMMAD",
  "MOHAMAD",
  "MOHAMMED",
  "MOHD",
  "MOHD.",
  "MUHD",
  "MUHD.",
  "MD",
  "MD.",
  "NUR",
  "NURUL",
  "NOOR",
  "NOR",
  "SITI",
  "WAN",
  "NIK",
  "TENGKU",
  "TUNKU",
  "RAJA",
  "SYED",
  "SHARIFAH",
  "AHMAD",
  "ABDUL",
  "ABD",
  "ABD.",
  "AB",
  "AB.",
]);
const NAME_STOPS = new Set([
  "BIN",
  "BINTI",
  "BT",
  "BT.",
  "BINTE",
  "B.",
  "A/L",
  "A/P",
  "S/O",
  "D/O",
  "@",
]);
/** "MUHAMMAD AIMAN HAKIMI BIN AHMAD" → "Aiman"; uses the intern's own short name when set. */
export function shortName(i: { name: string; nickname?: string }) {
  if (i.nickname?.trim()) return i.nickname.trim();
  const words = i.name.trim().split(/\s+/).filter(Boolean);
  const stop = words.findIndex((w) => NAME_STOPS.has(w.toUpperCase()));
  const own = stop > 0 ? words.slice(0, stop) : words;
  const pick =
    own.find((w) => !NAME_PREFIXES.has(w.toUpperCase())) ??
    own[own.length - 1] ??
    "";
  return pick ? pick[0].toUpperCase() + pick.slice(1).toLowerCase() : "";
}

/* ---------------------------- intern projects ---------------------------- */
type InternProjects = {
  projectId: string | null;
  moreProjects?: { projectId: string; role: string }[];
  role?: string;
};
/** Main project first, then the others. */
export const projectIdsOf = (i: InternProjects) => [
  ...new Set([
    ...(i.projectId ? [i.projectId] : []),
    ...(i.moreProjects ?? []).map((m) => m.projectId).filter(Boolean),
  ]),
];
export const onProject = (i: InternProjects, pid: string) =>
  projectIdsOf(i).includes(pid);
/** Role on a project ("Backend", "Frontend"…). The main project uses the intern's role. */
export const roleOn = (i: InternProjects, pid: string) =>
  pid === i.projectId
    ? (i.role ?? "")
    : (i.moreProjects?.find((m) => m.projectId === pid)?.role ?? "");

/** Oldest first: by when it was created, then its date, then title (P1 before P2). */
export const byCreated = (
  a: { createdAt?: string; date: string; title: string },
  b: { createdAt?: string; date: string; title: string },
) =>
  (a.createdAt || a.date).localeCompare(b.createdAt || b.date) ||
  a.title.localeCompare(b.title, undefined, { numeric: true });

/** Tick or untick a checklist item, keeping the day it was ticked. */
export const tickItem = <T extends { done: boolean; doneAt?: string | null }>(
  c: T,
  done: boolean,
): T => ({
  ...c,
  done,
  doneAt: done ? (c.done && c.doneAt ? c.doneAt : today()) : null,
});

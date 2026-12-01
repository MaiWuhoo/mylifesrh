import type { Task } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const plural = (n: number, w: string) => (Math.abs(n) === 1 ? w : w + "s");
export const pad2 = pad;

export const fmt = (d?: string | null) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
export const fmtShort = (d: string) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 864e5);
export const daysLeft = (d?: string | null) => (d ? daysBetween(today(), d) : null);
export const ago = (d?: string) => {
  if (!d) return "";
  const n = daysBetween(d, today());
  return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} ${plural(n, "day")} ago`;
};

export const isActive = (t: Task) => t.status === "Active" || t.status === "In Progress";
export const overdue = (t: Task) => t.status !== "Complete" && t.status !== "Backlog" && !!t.dueDate && t.dueDate < today();

const prioRank = { High: 0, Medium: 1, Low: 2 } as const;
export const sortTasks = (a: Task, b: Task) => {
  const x = a.dueDate || "9999",
    y = b.dueDate || "9999";
  return x !== y ? (x < y ? -1 : 1) : prioRank[a.priority] - prioRank[b.priority];
};

export const dueLabel = (t: Task) => {
  const l = daysLeft(t.dueDate);
  if (l === null || t.status === "Complete") return "";
  return l < 0 ? `${-l} ${plural(-l, "day")} overdue` : l === 0 ? "due today" : `${l} ${plural(l, "day")} left`;
};

export const safeUrl = (u?: string) => (/^https?:\/\//i.test(u || "") ? (u as string) : "");
export const stripProto = (u: string) => u.replace(/^https?:\/\//i, "").replace(/\/$/, "");

/** Fill start/complete dates automatically when status changes. */
export function withStatusDates<T extends Pick<Task, "status" | "startedAt" | "completedAt">>(t: T): T {
  const n = { ...t };
  if (n.status === "In Progress" && !n.startedAt) n.startedAt = today();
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

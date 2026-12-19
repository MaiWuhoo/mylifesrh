import { pendingExt } from "./extensions";
import { daysBetween } from "./format";
import type { Task } from "./types";

export type ReminderKind = "due" | "over";

/** Overdue reminders: the day after the due date, then every 3 days. */
export const OVERDUE_EVERY = 3;

/**
 * Which email (if any) an intern's task gets today.
 * - "due": it's due today.
 * - "over": 1 day late, then 4, 7, 10… days late.
 * Nothing once it's sent for review or complete, while it's in Backlog or On Hold,
 * or while an extension request is waiting for you.
 */
export function reminderFor(t: Task, today: string): ReminderKind | null {
  if (!t.internId || !t.dueDate) return null;
  if (["Complete", "In Review", "Backlog", "On Hold"].includes(t.status))
    return null;
  if (pendingExt(t)) return null;
  const late = daysBetween(t.dueDate, today);
  if (late === 0) return "due";
  if (late >= 1 && (late - 1) % OVERDUE_EVERY === 0) return "over";
  return null;
}

/** Stamp saved on the task so the same email isn't sent twice in a day. */
export const reminderStamp = (kind: ReminderKind, today: string) =>
  `${today}:${kind}`;

import type { Task, TaskExtension } from "./types";

export const EXT_REASONS = [
  "Blocked by another task",
  "Scope bigger than expected",
  "Sick / leave",
  "Need more time to learn",
  "Other",
] as const;

/** The request still waiting for you, if any. */
export const pendingExt = (t: Task): TaskExtension | undefined =>
  (t.extensions ?? []).find((e) => e.status === "pending");

/** The latest request (any status). */
export const lastExt = (t: Task): TaskExtension | undefined =>
  (t.extensions ?? []).at(-1);

/** Days between two dates (b - a). */
export const daysBetweenDates = (a: string, b: string) =>
  Math.round(
    (new Date(b + "T00:00:00").getTime() -
      new Date(a + "T00:00:00").getTime()) /
      86400000,
  );

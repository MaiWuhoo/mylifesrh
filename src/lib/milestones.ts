import { today } from "./format";
import type { Milestone, MilestoneKind, Project, Task } from "./types";

export type MilestoneStatus = "Upcoming" | "In Progress" | "Completed";

/** A milestone with everything worked out from its tasks. Safe to copy to the intern portal. */
export interface MilestoneView {
  id: string;
  title: string;
  kind: MilestoneKind;
  start: string | null;
  end: string | null;
  notes: string;
  status: MilestoneStatus;
  overdue: boolean;
  done: number;
  total: number;
  /** Date it was completed (last task done, or set by hand). */
  doneOn: string | null;
  /** Set by hand rather than worked out from tasks. */
  manual: boolean;
  /** Version it belongs to ("" for none). */
  version: string;
}

export const KIND_STYLE: Record<
  MilestoneKind,
  { dot: string; bar: string; text: string; chip: string }
> = {
  Design: {
    dot: "bg-blue-600",
    bar: "border-t-blue-600",
    text: "text-blue-700",
    chip: "bg-blue-50 text-blue-800",
  },
  Development: {
    dot: "bg-sky-500",
    bar: "border-t-sky-500",
    text: "text-sky-700",
    chip: "bg-sky-50 text-sky-800",
  },
  Testing: {
    dot: "bg-violet-600",
    bar: "border-t-violet-600",
    text: "text-violet-700",
    chip: "bg-violet-50 text-violet-800",
  },
  Enhancement: {
    dot: "bg-rose-600",
    bar: "border-t-rose-600",
    text: "text-rose-700",
    chip: "bg-rose-50 text-rose-800",
  },
  Release: {
    dot: "bg-[#1e1b3a]",
    bar: "border-t-[#1e1b3a]",
    text: "text-[#1e1b3a]",
    chip: "bg-slate-100 text-slate-800",
  },
};

export const STATUS_STYLE: Record<MilestoneStatus, string> = {
  Upcoming: "bg-amber-50 text-amber-800",
  "In Progress": "bg-blue-50 text-blue-800",
  Completed: "bg-green-50 text-green-800",
};

const STARTED = new Set(["In Progress", "In Review", "Complete"]);

/** Works out status and progress of one milestone from the tasks linked to it. */
export function milestoneView(
  m: Milestone,
  tasks: Pick<Task, "milestoneId" | "status" | "completedAt">[],
): MilestoneView {
  const t0 = today();
  const ts = tasks.filter((t) => t.milestoneId === m.id);
  const done = ts.filter((t) => t.status === "Complete");
  const allDone = ts.length > 0 && done.length === ts.length;
  const manual = !!m.doneOn;
  const completed = manual || allDone;
  const status: MilestoneStatus = completed
    ? "Completed"
    : ts.some((t) => STARTED.has(t.status)) || (!!m.start && m.start <= t0)
      ? "In Progress"
      : "Upcoming";
  const lastDone =
    done
      .map((t) => t.completedAt ?? "")
      .sort()
      .pop() || null;
  return {
    id: m.id,
    title: m.title,
    kind: m.kind,
    start: m.start,
    end: m.end,
    notes: m.notes ?? "",
    status,
    overdue: !completed && !!m.end && m.end < t0,
    done: done.length,
    total: ts.length,
    doneOn: manual ? m.doneOn! : allDone ? lastDone : null,
    manual,
    version: (m.version ?? "").trim(),
  };
}

const byDate = (a: Milestone, b: Milestone) =>
  (a.end || a.start || "9999").localeCompare(b.end || b.start || "9999") ||
  (a.start || "").localeCompare(b.start || "");

/** All milestones of a project, in date order, with status worked out. */
export function projectMilestones(
  p: Pick<Project, "id" | "milestones">,
  tasks: Pick<Task, "projectId" | "milestoneId" | "status" | "completedAt">[],
): MilestoneView[] {
  const ts = tasks.filter((t) => t.projectId === p.id);
  return [...(p.milestones ?? [])]
    .sort(byDate)
    .map((m) => milestoneView(m, ts));
}

/** Share of milestones completed, 0–100. */
export const milestonePct = (ms: MilestoneView[]) =>
  ms.length
    ? Math.round(
        (ms.filter((m) => m.status === "Completed").length / ms.length) * 100,
      )
    : 0;

/** The next milestone not yet completed, falling back to the project's own "next milestone" text. */
export function nextMilestone(
  p: Pick<Project, "id" | "milestones" | "nextMilestone" | "milestoneDate">,
  tasks: Pick<Task, "projectId" | "milestoneId" | "status" | "completedAt">[],
): { title: string; date: string | null } | null {
  const ms = projectMilestones(p, tasks);
  if (ms.length) {
    const n = ms.find((m) => m.status !== "Completed");
    return n ? { title: n.title, date: n.end || n.start } : null;
  }
  return p.nextMilestone
    ? { title: p.nextMilestone, date: p.milestoneDate }
    : null;
}

export interface VersionGroup {
  /** The version text, or "" for milestones with no version. */
  key: string;
  label: string;
  items: MilestoneView[];
  done: boolean;
  /** Its Release milestone is completed. */
  released: boolean;
}

const natural = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
const firstDate = (ms: MilestoneView[]) =>
  ms
    .map((m) => m.start || m.end || "")
    .filter(Boolean)
    .sort()[0] ?? "9999";

/** Milestones grouped by version, oldest first (by earliest date, then version number). */
export function versionGroups(ms: MilestoneView[]): VersionGroup[] {
  const keys = [...new Set(ms.map((m) => m.version))];
  return keys
    .map((key) => {
      const items = ms.filter((m) => m.version === key);
      return {
        key,
        label: key ? `Ver ${key}` : "No version",
        items,
        done: items.length > 0 && items.every((m) => m.status === "Completed"),
        released: items.some(
          (m) => m.kind === "Release" && m.status === "Completed",
        ),
      };
    })
    .sort(
      (a, b) =>
        firstDate(a.items).localeCompare(firstDate(b.items)) ||
        natural(a.key, b.key),
    );
}

/** The version being worked on: the first one not finished, else the latest. */
export function currentVersion(gs: VersionGroup[]): VersionGroup | undefined {
  return gs.find((g) => !g.done) ?? gs[gs.length - 1];
}

/** Moves a date by a number of days. */
export function shiftDate(d: string | null, days: number): string | null {
  if (!d) return d;
  const [y, m, dd] = d.split("-").map(Number);
  const x = new Date(y, m - 1, dd + days);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
export const daysFrom = (a: string, b: string) => {
  const [y1, m1, d1] = a.split("-").map(Number),
    [y2, m2, d2] = b.split("-").map(Number);
  return Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5,
  );
};

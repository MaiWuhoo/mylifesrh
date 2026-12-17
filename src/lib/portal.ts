/**
 * OrvexaPath Intern Portal: what an intern can see, built from the mentor's data.
 *
 * Firestore layout (see firestore.rules):
 *   portalAccess/{email}            who may sign in, which mentor + intern, until when
 *   users/{mentorUid}/portals/{id}  a filtered copy of project info for that intern (written by the mentor's app)
 *   users/{mentorUid}/tasks/{id}    tasks; interns read their own and change only a few fields
 */
import { daysBetween, projectIdsOf, roleOn, shortName, today } from "./format";
import {
  currentVersion,
  projectMilestones,
  versionGroups,
  type MilestoneView,
} from "./milestones";
import type { Db, Intern, PortalPerms, Task, TaskStatus } from "./types";

export const DEFAULT_PERMS: PortalPerms = {
  status: true,
  submit: true,
  comment: true,
  ownTasks: false,
  seeTeam: true,
};

/** Onboarding docs marked done, by you (intern.checklist) or by the intern in the portal. */
export function onbDoneSet(
  db: Pick<Db, "portalProgress">,
  i: Pick<Intern, "id" | "checklist">,
) {
  const p = db.portalProgress.find((x) => x.id === i.id)?.onboarding ?? {};
  return new Set([
    ...Object.keys(i.checklist ?? {}).filter((k) => i.checklist[k]),
    ...Object.keys(p).filter((k) => p[k]),
  ]);
}

export interface PortalProject {
  id: string;
  name: string;
  phase: string;
  versionLive: string;
  versionStaging: string;
  /** This intern's role on the project. */
  role: string;
  /** Whole-project task counts (Complete ÷ not Backlog = progress). */
  counts: { done: number; prog: number; todo: number };
  links: {
    id: string;
    group: string;
    name: string;
    url: string;
    notes: string;
  }[];
  modules: {
    id: string;
    name: string;
    done: number;
    total: number;
    subs: {
      id: string;
      name: string;
      epic: string;
      frontend: string;
      backend: string;
    }[];
  }[];
  /** Project timeline, worked out from the tasks (read only for the intern). */
  milestones?: MilestoneView[];
}
export interface PortalEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  type: string;
  projectId: string | null;
  notes: string;
  /** "all" or this intern only */
  forMe: boolean;
}
export interface PortalLink {
  id: string;
  category: string;
  name: string;
  url: string;
  notes: string;
  projectId: string | null;
}
export interface PortalNote {
  id: string;
  title: string;
  folder: string;
  category: string;
  date: string;
  /** When the note was created, for oldest-first order. */
  createdAt?: string;
  tags: string;
  content: string;
  links: string;
  images: { url: string; width?: number; height?: number }[];
}
export interface PortalView {
  v: 1;
  internId: string;
  name: string;
  short: string;
  role: string;
  university: string;
  course: string;
  startDate: string;
  endDate: string;
  mentorName: string;
  note: string;
  noteAt: string | null;
  perms: PortalPerms;
  projects: PortalProject[];
  team: {
    id: string;
    name: string;
    role: string;
    projectIds: string[];
    roles: Record<string, string>;
  }[];
  onboarding: {
    id: string;
    title: string;
    stage: string;
    type: string;
    url: string;
    description: string;
    done: boolean;
  }[];
  events: PortalEvent[];
  links: PortalLink[];
  learningFolders: string[];
  /** note id → content hash, for syncing the learning notes */
  noteHashes?: Record<string, string>;
}

/** Learning notes in the folders shared with this intern. */
export function sharedNotes(db: Db, i: Intern): PortalNote[] {
  const folders = new Set(i.portal?.learningFolders ?? []);
  return db.learnings
    .filter((n) => n.stage && folders.has(n.stage))
    .map((n) => ({
      id: n.id,
      title: n.title,
      folder: n.stage ?? "",
      category: n.category,
      date: n.date,
      createdAt: n.createdAt ?? "",
      tags: n.tags ?? "",
      content: n.content ?? "",
      links: n.links ?? "",
      images: (n.images ?? []).map((m) => ({
        url: m.url,
        width: m.width,
        height: m.height,
      })),
    }));
}

export function buildPortal(db: Db, i: Intern, mentorName: string): PortalView {
  const pa = i.portal;
  const hidden = new Set(pa?.hiddenLinks ?? []);
  const pids = projectIdsOf(i);
  const done = onbDoneSet(db, i);
  const from = addDaysFrom(today(), -60),
    to = addDaysFrom(today(), 180);
  return {
    v: 1,
    internId: i.id,
    name: i.name,
    short: shortName(i),
    role: i.role ?? "",
    university: i.university ?? "",
    course: i.course ?? "",
    startDate: i.startDate,
    endDate: i.endDate,
    mentorName,
    note: i.portalNote ?? "",
    noteAt: i.portalNoteAt ?? null,
    perms: { ...DEFAULT_PERMS, ...pa?.perms },
    projects: pids
      .map((pid) => db.projects.find((p) => p.id === pid))
      .filter((p) => !!p)
      .map((p) => {
        const ts = db.tasks.filter(
          (t) => t.projectId === p.id && t.status !== "Backlog",
        );
        return {
          id: p.id,
          name: p.name,
          phase: p.phase,
          versionLive: p.versionLive,
          versionStaging: p.versionStaging,
          role: roleOn(i, p.id),
          counts: {
            done: ts.filter((t) => t.status === "Complete").length,
            prog: ts.filter(
              (t) => t.status === "In Progress" || t.status === "In Review",
            ).length,
            todo: ts.filter(
              (t) => t.status === "Active" || t.status === "On Hold",
            ).length,
          },
          // credentials are never copied; hidden links are left out
          links: p.links
            .filter((l) => l.url && !hidden.has(l.id))
            .map((l) => ({
              id: l.id,
              group: l.group,
              name: l.name,
              url: l.url,
              notes: l.notes ?? "",
            })),
          milestones:
            currentVersion(versionGroups(projectMilestones(p, db.tasks)))
              ?.items ?? [],
          modules: p.modules.map((m) => {
            const ids = new Set(m.subs.map((x) => x.id));
            const mt = ts.filter((t) => t.subId && ids.has(t.subId));
            return {
              id: m.id,
              name: m.name,
              done: mt.filter((t) => t.status === "Complete").length,
              total: mt.length,
              subs: m.subs.map((x) => ({
                id: x.id,
                name: x.name,
                epic: x.epic ?? "",
                frontend: x.frontend ?? "",
                backend: x.backend ?? "",
              })),
            };
          }),
        };
      }),
    team: db.interns
      .filter(
        (x) =>
          x.id !== i.id &&
          x.status === "Active" &&
          projectIdsOf(x).some((p) => pids.includes(p)),
      )
      .map((x) => {
        const shared = projectIdsOf(x).filter((p) => pids.includes(p));
        return {
          id: x.id,
          name: shortName(x),
          role: x.role ?? "",
          projectIds: shared,
          roles: Object.fromEntries(shared.map((p) => [p, roleOn(x, p)])),
        };
      }),
    onboarding:
      pa && pa.showOnboarding === false
        ? []
        : db.onboarding
            .filter((d) => d.required)
            .map((d) => ({
              id: d.id,
              title: d.title,
              stage: d.stage,
              type: d.type ?? "",
              url: d.url ?? "",
              description: d.description ?? "",
              done: done.has(d.id),
            })),
    events: db.events
      .filter(
        (e) =>
          (e.audience === "all" || e.audience === i.id) &&
          e.date >= from &&
          e.date <= to,
      )
      .map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date,
        time: e.time ?? "",
        type: e.type,
        projectId: e.projectId,
        notes: e.notes ?? "",
        forMe: e.audience === i.id,
      }))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    links: db.links
      .filter(
        (l) => l.forInterns && (!l.projectId || pids.includes(l.projectId)),
      )
      .map((l) => ({
        id: l.id,
        category: l.category,
        name: l.name,
        url: l.url,
        notes: l.notes ?? "",
        projectId: l.projectId,
      })),
    learningFolders: (pa?.learningFolders ?? [])
      .filter((f) => db.learningFolders.some((x) => x.name === f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  };
}

/** What goes into portalAccess/{email}. `endsAt` is the first moment after the last day. */
export function accessDoc(i: Intern, mentorUid: string, mentorEmail = "") {
  return {
    mentorUid,
    mentorEmail,
    notifyMentor: i.portal?.emailMe !== false,
    internId: i.id,
    name: shortName(i),
    status:
      i.portal?.status === "active" && i.status === "Active"
        ? "active"
        : "revoked",
    endDate: i.endDate,
    projectIds: projectIdsOf(i),
    perms: { ...DEFAULT_PERMS, ...i.portal?.perms },
  };
}

/** Status moves an intern may make. Complete and send-back are yours only. */
export function internCanMove(
  perms: PortalPerms,
  from: TaskStatus,
  to: TaskStatus,
) {
  if (from === to) return true;
  if ((from === "Backlog" || from === "Active") && to === "In Progress")
    return perms.status;
  if (from === "In Progress" && to === "Active") return perms.status;
  if (from === "In Progress" && to === "In Review") return perms.submit;
  return false;
}

/** Portal columns. */
export const PORTAL_COLS = [
  ["todo", "To do"],
  ["doing", "In progress"],
  ["review", "In review"],
  ["done", "Done"],
] as const;
export type PortalCol = (typeof PORTAL_COLS)[number][0];
export const colOf = (t: Task): PortalCol =>
  t.status === "Complete"
    ? "done"
    : t.status === "In Review"
      ? "review"
      : t.status === "In Progress" || t.status === "On Hold"
        ? "doing"
        : "todo";

export function countdown(v: Pick<PortalView, "startDate" | "endDate">) {
  const t = today();
  const total = Math.max(1, daysBetween(v.startDate, v.endDate));
  const left = Math.max(0, daysBetween(t, v.endDate));
  const gone = Math.min(total, Math.max(0, daysBetween(v.startDate, t)));
  // working days left (Mon–Fri)
  let work = 0;
  for (let k = 1; k <= left && k < 800; k++) {
    const d = new Date(addDaysFrom(t, k) + "T00:00:00").getDay();
    if (d !== 0 && d !== 6) work++;
  }
  return {
    left,
    weeks: Math.floor(left / 7),
    days: left % 7,
    work,
    week: Math.min(Math.ceil(total / 7), Math.floor(gone / 7) + 1),
    weeksTotal: Math.ceil(total / 7),
    pct: Math.round((gone / total) * 100),
  };
}
export function addDaysFrom(d: string, n: number) {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

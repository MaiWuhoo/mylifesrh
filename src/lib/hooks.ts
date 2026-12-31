"use client";

import { getFirebase, isFirebaseConfigured } from "./firebase";
import { APPS_SCRIPT } from "./hooksScript";
import { projectMilestones } from "./milestones";
import type {
  HookEvent,
  Milestone,
  Project,
  Task,
  TimelineHook,
} from "./types";

export const HOOK_EVENTS: [HookEvent, string][] = [
  ["milestone.created", "Milestone added"],
  ["milestone.updated", "Edited (dates, status)"],
  ["milestone.deleted", "Deleted"],
  ["version.renamed", "Version renamed"],
];

/** A random secret for ?key=… (letters and numbers, safe in a URL). */
export function newHookKey() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(
    a,
    (b) => "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 55],
  ).join("");
}

/** Your milestone kinds → Design Vault categories. */
export const CATEGORY: Record<string, string> = {
  Design: "UI/UX Design",
  Development: "Integration",
  Testing: "Testing",
  Enhancement: "Enhancement",
  Release: "Release",
};

/** Which of your milestones go to the other side. */
export function sentMilestones(h: Partial<TimelineHook>, p: Project) {
  const skip = new Set(h.sendExisting ? [] : (h.skipIds ?? []));
  return (p.milestones ?? []).filter((m) => !skip.has(m.id) || h.links?.[m.id]);
}

/**
 * What the other system receives: the project's milestones that are sent, with
 * Design Vault's names (category, status, completedAt) and where each one goes.
 */
export function timelinePayload(
  p: Project,
  tasks: Task[],
  event: string,
  h: Partial<TimelineHook> = {},
) {
  const send = new Set(sentMilestones(h, p).map((m) => m.id));
  const ms = projectMilestones(p, tasks).filter((m) => send.has(m.id));
  const ptasks = tasks.filter((t) => t.projectId === p.id);
  const status = (m: (typeof ms)[number]) => {
    if (m.status === "Completed") return "Completed";
    const open = ptasks.filter(
      (t) => t.milestoneId === m.id && t.status !== "Complete",
    );
    if (open.length && open.every((t) => t.status === "On Hold"))
      return "On Hold";
    if (m.overdue) return "Delayed";
    return m.status; // Upcoming · In Progress
  };
  return {
    action: "sync",
    event,
    projectId: p.id,
    project: p.name,
    theirProject: (h.theirProject || p.name).trim(),
    updatedAt: new Date().toISOString(),
    milestones: ms.map((m) => ({
      id: m.id,
      title: m.title,
      kind: m.kind,
      category: CATEGORY[m.kind] ?? m.kind,
      version: m.version,
      start: m.start,
      due: m.end,
      status: status(m),
      completedAt: m.doneOn ? `${m.doneOn} 00:00:00` : "",
      notes: m.notes,
      /** their plan to put it in, if you picked one for this version */
      planId: h.planFor?.[m.version] ?? "",
      /** their milestone to update instead of adding one */
      linkTo: h.links?.[m.id] ?? "",
    })),
  };
}

/** Their plans and milestones for one project (to pick from in ⚙ Integrations). */
export interface TheirPlan {
  id: string;
  name: string;
  version: string;
  milestones: {
    id: string;
    name: string;
    category: string;
    status: string;
    mine: boolean;
  }[];
}

/** Same timeline = same signature; any change that the other side would see changes it. */
export function timelineSig(
  p: Project,
  tasks: Task[],
  h?: Partial<TimelineHook>,
) {
  const pl = timelinePayload(p, tasks, "", h);
  return JSON.stringify([pl.theirProject, pl.milestones]);
}

/** Which kind of change it was, from the milestone lists before and after. */
export function changeKind(before: Milestone[], after: Milestone[]): HookEvent {
  const b = new Map(before.map((m) => [m.id, m]));
  const a = new Map(after.map((m) => [m.id, m]));
  if (after.some((m) => !b.has(m.id))) return "milestone.created";
  if (before.some((m) => !a.has(m.id))) return "milestone.deleted";
  if (after.some((m) => (b.get(m.id)?.version ?? "") !== (m.version ?? "")))
    return "version.renamed";
  return "milestone.updated";
}

export type HookResult = {
  ok: boolean;
  status: number;
  msg: string;
  demo?: boolean;
  /** Their script's answer, e.g. { plans: [...] }. */
  data?: Record<string, unknown>;
};

/** Sends through our server (no secrets in the browser's network calls to Google). Never throws. */
export async function sendHook(
  h: Pick<TimelineHook, "url" | "key">,
  payload: unknown,
): Promise<HookResult> {
  const u = isFirebaseConfigured ? getFirebase().auth.currentUser : null;
  const t = u ? await u.getIdToken().catch(() => null) : null;
  if (!t)
    return {
      ok: true,
      status: 0,
      msg: "Demo mode: nothing was sent",
      demo: true,
    };
  try {
    const r = await fetch("/api/hooks/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: h.url, key: h.key, payload }),
    });
    const j = (await r.json().catch(() => ({}))) as Partial<HookResult> & {
      error?: string;
    };
    return {
      ok: r.ok && !!j.ok,
      status: j.status ?? r.status,
      msg: j.msg || j.error || `Failed (${r.status})`,
      data: j.data,
    };
  } catch {
    return { ok: false, status: 0, msg: "No connection" };
  }
}

/** Asks their script for the plans of a project. */
export async function fetchPlans(
  h: Pick<TimelineHook, "url" | "key">,
  theirProject: string,
): Promise<{ plans: TheirPlan[]; projects: string[] } | { error: string }> {
  const r = await sendHook(h, { action: "plans", theirProject });
  if (r.demo) return { error: "Demo mode: can't reach their sheet" };
  if (!r.ok) return { error: r.msg };
  return {
    plans: (r.data?.plans as TheirPlan[]) ?? [],
    projects: (r.data?.projects as string[]) ?? [],
  };
}

/** The Apps Script file for the other side, with this hook's key filled in. */
export function appsScriptFile(key: string) {
  return APPS_SCRIPT.replace("__KEY__", JSON.stringify(key).slice(1, -1));
}

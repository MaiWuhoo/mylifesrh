"use client";

import { getFirebase, isFirebaseConfigured } from "./firebase";
import { today } from "./format";
import type { Db, OpExample, OpItem, OpSync, Project, Task } from "./types";

/** Shorter than this (after trimming) counts as "no description", e.g. "TBD". */
export const MIN_DESC = 30;
export const descMissing = (i: Pick<OpItem, "descLen">) => i.descLen < MIN_DESC;
export const opUrl = (base: string, id: number) =>
  `${base.replace(/\/+$/, "")}/work_packages/${id}`;

/** The one OpenProject doc, if set up. */
export const opOf = (db: Pick<Db, "opsync">) => (db.opsync ?? [])[0];

/** Work packages you still need to describe (open ones only). */
/** Hidden here, by itself or with its whole OP project. */
export const isHidden = (op: OpSync, i: OpItem) =>
  !!op.hidden?.includes(i.id) || !!op.hiddenProjects?.includes(i.project);
export const needDesc = (op?: OpSync) =>
  (op?.items ?? []).filter(
    (i) => !i.closed && descMissing(i) && !isHidden(op!, i),
  );

/**
 * Best guess of your project for an OP project name: the one whose name words
 * appear in it ("OCS" in "GEP Online Claim System (OCS)").
 */
export function guessProject(opName: string, projects: Project[]) {
  const t = opName.toLowerCase();
  let best: { id: string; score: number } | null = null;
  for (const p of projects) {
    const words = p.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 2);
    const score = words.filter((w) => new RegExp(`\\b${w}\\b`).test(t)).length;
    if (score && (!best || score > best.score)) best = { id: p.id, score };
  }
  return best?.id ?? "";
}

type SyncAnswer =
  | {
      ok: true;
      me: string;
      items: OpItem[];
      done: { id: number; at: string }[];
      examples?: OpExample[];
    }
  | { ok: false; error: string; demo?: boolean };

/** Asks our server to read your work packages from OP. Never throws. */
export async function fetchOp(url: string, token: string): Promise<SyncAnswer> {
  const u = isFirebaseConfigured ? getFirebase().auth.currentUser : null;
  const t = u ? await u.getIdToken().catch(() => null) : null;
  if (!t)
    return {
      ok: false,
      error: "Demo mode: can't reach OpenProject",
      demo: true,
    };
  try {
    const r = await fetch("/api/op/sync", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url, token }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok)
      return { ok: false, error: j.error || `Failed (${r.status})` };
    return {
      ok: true,
      me: j.me ?? "",
      items: j.items ?? [],
      done: j.done ?? [],
      examples: j.examples ?? [],
    };
  } catch {
    return { ok: false, error: "No connection" };
  }
}

type Store = {
  add: (c: "tasks", d: Omit<Task, "id">) => Promise<string>;
  del: (c: "tasks", id: string) => Promise<void>;
  patch: {
    (c: "tasks", id: string, d: Partial<Task>): Promise<void>;
    (c: "opsync", id: string, d: Partial<OpSync>): Promise<void>;
  };
};

/**
 * Pulls from OP and brings your app in step: saves the list, makes a task for
 * each new work package (if switched on and its project is matched), and
 * completes the task of one that was closed in OP. Returns a short summary.
 */
export async function runOpSync(db: Db, op: OpSync, s: Store) {
  const r = await fetchOp(op.url, op.token);
  const now = new Date().toISOString();
  if (!r.ok) {
    if (!r.demo) await s.patch("opsync", op.id, { lastError: r.error });
    return { ok: false, msg: r.error };
  }
  return applyOp(db, op, r, s, now);
}

/** Brings tasks in step with what OP answered, and saves the list. */
export async function applyOp(
  db: Db,
  op: OpSync,
  r: Extract<SyncAnswer, { ok: true }>,
  s: Store,
  now = new Date().toISOString(),
) {
  let made = 0;
  let closed = 0;
  let removed = 0;
  let dated = 0;
  const byOp = new Map(db.tasks.filter((t) => t.opId).map((t) => [t.opId!, t]));
  // finished in OP (any age): its task is Complete on the day it finished in OP
  const finished = new Map(r.done.map((d) => [d.id, d.at]));
  for (const i of r.items)
    if (i.closed && !finished.has(i.id)) finished.set(i.id, i.updatedAt);
  for (const [id, at] of finished) {
    const t = byOp.get(id);
    if (!t || t.status === "Complete") continue;
    const created = (t as { createdAt?: string }).createdAt ?? "";
    const untouched =
      (t.status === "Active" || t.status === "Backlog") && !t.startedAt;
    if (untouched && at && created && Date.parse(created) >= Date.parse(at)) {
      // made from a work package that was already finished: it shouldn't exist
      await s.del("tasks", t.id);
      removed++;
      continue;
    }
    // dated when it finished in OP, so old work doesn't show as "done today"
    const day = at ? at.slice(0, 10) : today();
    await s.patch("tasks", t.id, {
      status: "Complete",
      startedAt: t.startedAt ?? day,
      completedAt: day,
      submittedAt: t.submittedAt ?? null,
    });
    closed++;
  }
  for (const i of r.items) {
    const t = byOp.get(i.id);
    // the date you set in OP becomes the task's due date, unless you changed it here
    if (
      t &&
      t.status !== "Complete" &&
      (i.due ?? null) !== (t.opDue ?? null) &&
      (!t.dueDate || t.dueDate === (t.opDue ?? null))
    ) {
      await s.patch("tasks", t.id, {
        dueDate: i.due ?? t.dueDate ?? null,
        opDue: i.due ?? null,
      });
      if (i.due && i.due !== t.dueDate) dated++;
    } else if (t && t.opDue === undefined && i.due && t.dueDate === i.due)
      // made before we kept track: it still has OP's date, so OP may update it
      await s.patch("tasks", t.id, { opDue: i.due });
    if (
      !t &&
      !i.closed &&
      !finished.has(i.id) &&
      !isHidden(op, i) &&
      !op.noTask?.includes(i.id) &&
      op.autoTasks
    ) {
      const projectId = op.projectMap[i.project];
      if (!projectId) continue;
      await s.add("tasks", {
        title: i.subject,
        projectId,
        internId: null,
        status: "Active",
        priority: "Medium",
        dueDate: i.due ?? null,
        startedAt: null,
        completedAt: null,
        links: [{ type: "OpenProject", url: opUrl(op.url, i.id) }],
        notes: "",
        opId: i.id,
        opDue: i.due ?? null,
      } as Omit<Task, "id">);
      made++;
    }
  }
  await s.patch("opsync", op.id, {
    items: r.items,
    me: r.me,
    // keep the old examples if this answer came from an older server
    ...(r.examples ? { examples: r.examples } : {}),
    prevSync: op.lastSync ?? null,
    lastSync: now,
    lastError: null,
  });
  const miss = r.items.filter((i) => !i.closed && descMissing(i)).length;
  return {
    ok: true,
    items: r.items,
    msg: [
      `${r.items.filter((i) => !i.closed).length} open`,
      miss ? `${miss} without description` : "all described ✓",
      made ? `${made} new task${made > 1 ? "s" : ""}` : "",
      closed ? `${closed} finished in OP → Complete` : "",
      dated ? `${dated} due date${dated > 1 ? "s" : ""} from OP` : "",
      removed
        ? `${removed} task${removed > 1 ? "s" : ""} of already-finished work removed`
        : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

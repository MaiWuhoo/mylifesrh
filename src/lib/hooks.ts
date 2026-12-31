"use client";

import { getFirebase, isFirebaseConfigured } from "./firebase";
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

/** What the other system receives: the whole timeline of one project. */
export function timelinePayload(p: Project, tasks: Task[], event: string) {
  const ms = projectMilestones(p, tasks);
  return {
    event,
    projectId: p.id,
    project: p.name,
    versionLive: p.versionLive || "",
    versionStaging: p.versionStaging || "",
    updatedAt: new Date().toISOString(),
    milestones: ms.map((m) => ({
      id: m.id,
      title: m.title,
      kind: m.kind,
      version: m.version,
      start: m.start,
      due: m.end,
      status: m.status,
      overdue: m.overdue,
      doneOn: m.doneOn,
      tasksDone: m.done,
      tasksTotal: m.total,
      notes: m.notes,
    })),
  };
}

/** Same timeline = same signature; any change that the other side would see changes it. */
export function timelineSig(p: Project, tasks: Task[]) {
  const pl = timelinePayload(p, tasks, "");
  return JSON.stringify([
    pl.project,
    pl.versionLive,
    pl.versionStaging,
    pl.milestones,
  ]);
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
    };
  } catch {
    return { ok: false, status: 0, msg: "No connection" };
  }
}

/** The Apps Script file for the other side, with this hook's key filled in. */
export function appsScriptFile(key: string) {
  return `/**
 * Receives timeline updates from OrvexaPath and keeps them in a "Timeline" sheet.
 *
 * Add this as a NEW file (e.g. "orvexa.gs") in the same Apps Script project as your
 * web app. It only adds doPost, so your existing doGet (your app's page) keeps working.
 * If the project already has a doPost, merge this into it instead of adding a second one.
 *
 * Then: Deploy > Manage deployments > Edit > Version: New version > Deploy.
 * (Not deployed yet? Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone.)
 *
 * Every update sends the WHOLE timeline of one project, so this replaces that
 * project's rows. New milestones appear, deleted ones disappear.
 */
const ORVEXA_SECRET = ${JSON.stringify(key)};
const ORVEXA_SHEET = "Timeline";
const ORVEXA_HEADER = ["projectId", "project", "milestoneId", "title", "version", "start", "due", "status", "event", "updatedAt"];

function doPost(e) {
  // Apps Script can't read request headers, so the key comes in the URL (?key=...).
  if (!e || !e.parameter || e.parameter.key !== ORVEXA_SECRET) return orvexaOut_({ ok: false, error: "wrong key" });
  let body;
  try {
    body = JSON.parse((e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return orvexaOut_({ ok: false, error: "not JSON" });
  }
  if (!body.projectId || !Array.isArray(body.milestones)) return orvexaOut_({ ok: false, error: "missing projectId or milestones" });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(ORVEXA_SHEET) || ss.insertSheet(ORVEXA_SHEET);
    const old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ORVEXA_HEADER.length).getValues() : [];
    const others = old.filter((r) => r[0] !== body.projectId);
    const mine = body.milestones.map((m) => [
      body.projectId, body.project || "", m.id || "", m.title || "", m.version || "",
      m.start || "", m.due || "", m.status || "", body.event || "", body.updatedAt || new Date().toISOString(),
    ]);
    const rows = [ORVEXA_HEADER].concat(others, mine);
    sh.clearContents();
    sh.getRange(1, 1, rows.length, ORVEXA_HEADER.length).setValues(rows);
    return orvexaOut_({ ok: true, project: body.project, milestones: mine.length });
  } finally {
    lock.releaseLock();
  }
}

function orvexaOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
`;
}

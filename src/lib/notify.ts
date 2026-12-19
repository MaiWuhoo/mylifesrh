"use client";

import { getFirebase, isFirebaseConfigured } from "./firebase";

export interface NotifyPayload {
  kind: "assigned" | "review" | "note" | "link" | "test";
  to?: string;
  taskId?: string;
  internName?: string;
  mentorName?: string;
  title?: string;
  project?: string;
  module?: string;
  due?: string | null;
  priority?: string;
  description?: string;
  checklist?: string[];
  result?: "complete" | "sent_back";
  quality?: string | null;
  comment?: string;
  note?: string;
}
export type NotifyResult =
  | { ok: true }
  | { ok: false; reason: "demo" | "not-set-up" | "error"; message: string };

async function token() {
  if (!isFirebaseConfigured) return null;
  const u = getFirebase().auth.currentUser;
  return u ? u.getIdToken() : null;
}

/** Sends one email through /api/notify (mentor only). Never throws. */
export async function sendNotify(p: NotifyPayload): Promise<NotifyResult> {
  const t = await token().catch(() => null);
  if (!t)
    return {
      ok: false,
      reason: "demo",
      message: "Demo mode: no email was sent.",
    };
  try {
    const r = await fetch("/api/notify", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(p),
    });
    if (r.ok) return { ok: true };
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    return {
      ok: false,
      reason: r.status === 501 ? "not-set-up" : "error",
      message: j.error || `Email failed (${r.status})`,
    };
  } catch {
    return {
      ok: false,
      reason: "error",
      message: "Couldn't reach the server to send the email.",
    };
  }
}

/** Intern portal: tell the server a task was just submitted, so it can email the mentor. Silent on failure. */
export async function notifySubmitted(taskId: string) {
  const t = await token().catch(() => null);
  if (!t) return;
  fetch("/api/notify", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ kind: "submitted", taskId }),
  }).catch(() => {});
}

/** Is email set up on the server? null = unknown (demo / not signed in). */
export async function emailStatus(): Promise<{
  configured: boolean;
  from: string | null;
} | null> {
  const t = await token().catch(() => null);
  if (!t) return null;
  try {
    const r = await fetch("/api/notify", {
      headers: { Authorization: `Bearer ${t}` },
    });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export function mentorDisplayName(fallback = "") {
  try {
    return localStorage.getItem("OrvexaPath-mentor-name") || fallback;
  } catch {
    return fallback;
  }
}

/** The address an intern gets emails at: their portal Google account, else their profile email. */
export const internEmail = (i: {
  email?: string;
  portal?: { email?: string };
}) => (i.portal?.email || i.email || "").trim();

/** One-line toast text for a result. */
export function notifyMessage(r: NotifyResult, name: string) {
  if (r.ok) return `Email sent to ${name}`;
  if (r.reason === "not-set-up")
    return "Saved. Email is not set up yet (see Portal access).";
  return r.reason === "demo"
    ? "Saved. Demo mode: no email sent."
    : `Saved, but the email failed: ${r.message}`;
}

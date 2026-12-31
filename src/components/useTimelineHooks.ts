"use client";

import { useEffect, useRef } from "react";
import {
  changeKind,
  sendHook,
  timelinePayload,
  timelineSig,
} from "@/lib/hooks";
import type { HookLog, Milestone, TimelineHook } from "@/lib/types";
import { useData } from "./providers/DataProvider";

/** Keeps the newest 20 sends on the hook, newest first. */
export const withLog = (h: TimelineHook, l: HookLog) =>
  [l, ...(h.log ?? [])].slice(0, 20);

/**
 * Watches every project with a timeline webhook switched on, and sends its whole
 * timeline whenever it changes (added, edited, deleted, renamed, or a milestone's
 * status moves because its tasks were done). Runs in the mentor app only.
 */
export function useTimelineHooks() {
  const { db, ready, patch } = useData();
  const seen = useRef(new Map<string, { sig: string; ms: Milestone[] }>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (!ready) return;
    const hooks = (db.hooks ?? []).filter((h) => h.on && h.url);
    for (const p of db.projects) {
      const mine = hooks.filter((h) => h.projectId === p.id);
      const sig = mine.length ? timelineSig(p, db.tasks, mine[0]) : "";
      const before = seen.current.get(p.id);
      seen.current.set(p.id, { sig, ms: p.milestones ?? [] });
      // first look after loading, or nothing changed: just remember it
      if (!before || before.sig === sig || !mine.length) continue;
      const event = changeKind(before.ms, p.milestones ?? []);
      const due = mine.filter((h) => (h.events ?? []).includes(event));
      if (!due.length) continue;
      // wait for quick edits to settle, then send once
      clearTimeout(timers.current.get(p.id));
      timers.current.set(
        p.id,
        setTimeout(async () => {
          for (const h of due) {
            const payload = timelinePayload(p, db.tasks, event, h);
            const r = await sendHook(h, payload);
            if (r.demo) continue;
            await patch("hooks", h.id, {
              log: withLog(h, {
                at: new Date().toISOString(),
                event,
                ok: r.ok,
                status: r.status,
                msg: r.msg,
                count: payload.milestones.length,
              }),
            }).catch(() => {});
          }
        }, 2500),
      );
    }
  }, [db.projects, db.tasks, db.hooks, ready, patch]);

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((x) => clearTimeout(x));
  }, []);
}

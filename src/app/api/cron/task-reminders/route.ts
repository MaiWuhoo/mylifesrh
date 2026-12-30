// Dates follow Malaysia time, whatever the server's clock zone is.
process.env.TZ = process.env.REPORT_TZ || "Asia/Kuala_Lumpur";

import {
  adminEnv,
  adminProblems,
  listDocs,
  listUserIds,
  patchDoc,
} from "@/lib/server/adminFirestore";
import {
  mailEnv,
  reminderMail,
  sendMail,
  type ReminderTask,
} from "@/lib/server/mail";
import { daysBetween, shortName, subLabel, today } from "@/lib/format";
import { reminderFor, reminderStamp, type ReminderKind } from "@/lib/reminders";
import type { Intern, MentorProfile, Project, Task } from "@/lib/types";

export const maxDuration = 60;

/**
 * Every morning (Malaysia time): emails each intern about their tasks that are due today
 * (8:00 AM, ?kind=due) and tasks that are overdue (9:00 AM, ?kind=over): the day after the
 * due date, then every 3 days. With no kind, it sends both.
 * One email per intern for each kind. Called by Vercel Cron (see vercel.json).
 * Needs CRON_SECRET, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY and the SMTP settings.
 * Test by hand: GET /api/cron/task-reminders?date=YYYY-MM-DD&dry=1 with the header
 * "Authorization: Bearer <CRON_SECRET>". dry=1 lists who would get an email without sending.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Not allowed" }, { status: 401 });
  if (!adminEnv()) {
    const problems = adminProblems();
    console.error(
      `[task-reminders] service account not usable:`,
      problems.join("; "),
    );
    return Response.json(
      { error: "Service account is not set up.", problems },
      { status: 501 },
    );
  }
  const url = new URL(req.url);
  const dry = url.searchParams.get("dry") === "1";
  if (!dry && !mailEnv()) {
    console.error("[task-reminders] SMTP_USER or SMTP_PASS is empty");
    return Response.json(
      { error: "Email is not set up (SMTP_USER and SMTP_PASS)." },
      { status: 501 },
    );
  }
  // ?kind=due or ?kind=over sends only that email (each has its own time in vercel.json)
  const only = url.searchParams.get("kind");
  const asked = url.searchParams.get("date");
  const t0 = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today();
  const origin = process.env.APP_URL?.replace(/\/$/, "") || url.origin;
  const results: Record<string, string[]> = {};

  for (const uid of await listUserIds()) {
    const log: string[] = (results[uid] = []);
    try {
      const tasks = await listDocs<Task>(`users/${uid}/tasks`);
      const todo = tasks
        .map((t) => ({ t, kind: reminderFor(t, t0) }))
        .filter(
          (x): x is { t: Task; kind: ReminderKind } =>
            !!x.kind &&
            (only !== "due" && only !== "over" ? true : x.kind === only) &&
            x.t.remindedOn !== reminderStamp(x.kind, t0),
        );
      if (!todo.length) {
        log.push("nothing due");
        continue;
      }
      const [interns, projects, profile] = await Promise.all([
        listDocs<Intern>(`users/${uid}/interns`),
        listDocs<Project>(`users/${uid}/projects`),
        listDocs<MentorProfile>(`users/${uid}/profile`),
      ]);
      const mentor = profile[0]?.name || "your mentor";
      const replyTo = profile[0]?.email || undefined;

      // one email per intern and kind
      const groups = new Map<
        string,
        { i: Intern; kind: ReminderKind; ts: Task[] }
      >();
      for (const { t, kind } of todo) {
        const i = interns.find((x) => x.id === t.internId);
        if (!i || i.status !== "Active" || !i.email) continue;
        const key = `${i.id}:${kind}`;
        const g = groups.get(key) ?? { i, kind, ts: [] };
        g.ts.push(t);
        groups.set(key, g);
      }
      for (const { i, kind, ts } of groups.values()) {
        // the most overdue first; then by priority
        const rank = { High: 0, Medium: 1, Low: 2 } as Record<string, number>;
        ts.sort(
          (a, b) =>
            (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
            (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3),
        );
        const items: ReminderTask[] = ts.map((t) => {
          const ck = t.checklist ?? [];
          const last = (t.comments ?? [])
            .filter((c) => c.by === "mentor")
            .at(-1);
          return {
            title: t.title,
            project: projects.find((p) => p.id === t.projectId)?.name ?? "",
            module: subLabel(projects, t),
            due: t.dueDate!,
            priority: t.priority,
            status: t.status,
            left: ck.filter((c) => !c.done).map((c) => c.t),
            checklist: ck.length
              ? `${ck.filter((c) => c.done).length}/${ck.length}`
              : "",
            lastComment: last?.t.slice(0, 500) ?? "",
            late: Math.max(0, daysBetween(t.dueDate!, t0)),
            link: `${origin}/portal/tasks?task=${encodeURIComponent(t.id)}`,
          };
        });
        const who = `${shortName(i)} <${i.email}>`;
        if (dry) {
          log.push(`would email ${who}: ${kind} × ${ts.length}`);
          continue;
        }
        const m = reminderMail({
          kind,
          name: shortName(i),
          mentor,
          tasks: items,
        });
        try {
          await sendMail(i.email, m.subject, m.html, m.text, replyTo);
          log.push(`emailed ${who}: ${kind} × ${ts.length}`);
        } catch (e) {
          log.push(
            `email to ${who} failed: ${e instanceof Error ? e.message : String(e)}`,
          );
          continue;
        }
        // mark them so a second run today doesn't send again
        for (const t of ts)
          await patchDoc(`users/${uid}/tasks/${t.id}`, {
            remindedOn: reminderStamp(kind, t0),
          }).catch(() => {});
      }
      if (!log.length) log.push("no intern with an email");
    } catch (e) {
      log.push(`error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  // shows in Vercel → Logs, so you can see who got an email
  console.log(
    `[task-reminders] ${t0} kind=${only ?? "all"}${dry ? " (dry run)" : ""}`,
    JSON.stringify(results),
  );
  return Response.json({
    ok: true,
    date: t0,
    kind: only ?? "all",
    dry,
    results,
  });
}

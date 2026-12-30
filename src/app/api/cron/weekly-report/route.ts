// Dates in the report follow Malaysia time, whatever the server's clock zone is.
process.env.TZ = process.env.REPORT_TZ || "Asia/Kuala_Lumpur";

import {
  adminEnv,
  adminProblems,
  addDoc,
  listDocs,
  listUserIds,
} from "@/lib/server/adminFirestore";
import { mailEnv, reportMail, sendMail } from "@/lib/server/mail";
import {
  mondayOnOrBefore,
  newReport,
  rangeLabel,
  realRows,
} from "@/lib/report";
import { today } from "@/lib/format";
import { COLLECTIONS, type Db, type WeeklyReport } from "@/lib/types";

export const maxDuration = 60;

/**
 * Monday 8:30 AM (Malaysia): fills in the weekly report for each account and emails it to you.
 * Called by Vercel Cron (see vercel.json). Needs CRON_SECRET, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.
 * Test by hand: GET /api/cron/weekly-report?meeting=YYYY-MM-DD with the header
 * "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Not allowed" }, { status: 401 });
  if (!adminEnv()) {
    const problems = adminProblems();
    console.error(
      `[weekly-report] service account not usable:`,
      problems.join("; "),
    );
    return Response.json(
      { error: "Service account is not set up.", problems },
      { status: 501 },
    );
  }

  const url = new URL(req.url);
  const asked = url.searchParams.get("meeting");
  const t0 = today();
  const meeting =
    asked && /^\d{4}-\d{2}-\d{2}$/.test(asked)
      ? mondayOnOrBefore(asked)
      : new Date().getDay() === 1
        ? t0
        : null;
  if (!meeting) {
    console.log(`[weekly-report] ${t0}: not Monday, nothing sent`);
    return Response.json({ ok: true, skipped: "Not Monday", today: t0 });
  }

  const origin = process.env.APP_URL?.replace(/\/$/, "") || url.origin;
  const allowed = (process.env.NEXT_PUBLIC_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const results: Record<string, string> = {};
  const recent = new Date(Date.now() - 45 * 86400000).toISOString();

  for (const uid of await listUserIds()) {
    try {
      const db = Object.fromEntries(
        await Promise.all(
          COLLECTIONS.map(async (c) => [
            c,
            await listDocs(`users/${uid}/${c}`),
          ]),
        ),
      ) as unknown as Db;
      if (!db.tasks.length && !db.projects.length) {
        results[uid] = "no data";
        continue;
      }
      // an old account whose data moved elsewhere: nothing changed for weeks
      if (!db.tasks.some((t) => (t.updatedAt ?? t.createdAt ?? "") >= recent)) {
        results[uid] = "inactive";
        continue;
      }
      if (db.reports.some((r) => r.meeting === meeting)) {
        results[uid] = "already there";
        continue;
      }
      const stamp = new Date().toISOString();
      const data = newReport(db, meeting, true);
      const id = await addDoc(`users/${uid}/reports`, {
        ...data,
        createdAt: stamp,
        updatedAt: stamp,
      });
      results[uid] = `report ${id}`;

      const to = db.profile[0]?.email || allowed[0];
      if (to && mailEnv()) {
        const r = { ...data, id } as WeeklyReport;
        const m = reportMail({
          week: r.week,
          range: rangeLabel(r),
          meeting,
          done: realRows(r, "s12"),
          planned: realRows(r, "s21"),
          blockers: realRows(r, "s51"),
          priorities: realRows(r, "s31"),
          link: `${origin}/reports/${id}`,
        });
        await sendMail(to, m.subject, m.html, m.text);
        results[uid] += ` · emailed ${to}`;
      }
    } catch (e) {
      results[uid] = `error: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  console.log(`[weekly-report] meeting ${meeting}`, JSON.stringify(results));
  return Response.json({ ok: true, meeting, results });
}

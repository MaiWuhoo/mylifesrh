"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { STATUS } from "@/components/report";
import { today } from "@/lib/format";
import {
  dm,
  mondayOnOrAfter,
  newReport,
  periodOf,
  rangeLabel,
  realRows,
  REPORT_HOUR,
  REPORT_MINUTE,
} from "@/lib/report";

const card = "rounded-2xl border border-[#efe9f3] bg-white";
const when = (at?: string) =>
  at
    ? new Date(at).toLocaleString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export default function ReportsPage() {
  const { db, add } = useData();
  const { toast } = useUi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [hideBanner, setHideBanner] = useState(false);
  const list = [...db.reports].sort((a, b) =>
    b.meeting.localeCompare(a.meeting),
  );
  const toReview = list.filter((r) => r.status === "draft");
  const presented = list.filter((r) => r.status === "presented").length;
  // the meeting you can prepare for: today if it's Monday, else the coming Monday
  const next = mondayOnOrAfter(today());
  const hasNext = list.some((r) => r.meeting === next);
  const time = `${REPORT_HOUR}:${String(REPORT_MINUTE).padStart(2, "0")} AM`;

  // past Mondays (last 12 weeks) that have no report yet, newest first
  const past = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(next + "T00:00:00");
    d.setDate(d.getDate() - 7 * (k + 1));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }).filter((m) => !list.some((r) => r.meeting === m));
  const [pastPick, setPastPick] = useState("");

  const make = async (meeting = next) => {
    setBusy(true);
    try {
      const id = await add("reports", newReport(db, meeting, false));
      toast("Report filled in from your tasks");
      router.push(`/reports/${id}`);
    } catch (e) {
      toast(
        `Couldn't save the report: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setBusy(false);
    }
  };
  const latestDraft = toReview[0];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold text-[#1e1b3a] sm:text-3xl">
            Weekly reports<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            A new one is filled in every Monday at {time} for the week before.
          </p>
        </div>
        {past.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="past-week">
              Report for a past week
            </label>
            <select
              id="past-week"
              value={pastPick}
              onChange={(e) => setPastPick(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm"
            >
              <option value="">Past week…</option>
              {past.map((m) => {
                const p = periodOf(m);
                return (
                  <option key={m} value={m}>
                    Week {p.week} · Mon {dm(m)} meeting (
                    {rangeLabel({ from: p.from, to: p.to })})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              disabled={busy || !pastPick}
              onClick={() => make(pastPick)}
              className="min-h-[44px] rounded-xl border border-pink-300 bg-white px-4 text-sm font-semibold text-pink-700 hover:bg-pink-50 disabled:opacity-50"
            >
              Fill in
            </button>
          </div>
        )}
        {!hasNext && (
          <button
            type="button"
            disabled={busy}
            onClick={() => make()}
            className="min-h-[44px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
          >
            + Fill in report for Mon {dm(next)}
          </button>
        )}
      </header>

      {latestDraft && !hideBanner && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#1e1b3a] px-5 py-4 text-white">
          <div className="min-w-0 flex-1">
            <b className="block">
              Your Week {latestDraft.week} report is ready. Please review.
            </b>
            <span className="text-[13px] text-[#d6d2ec]">
              Filled in from your tasks{" "}
              {latestDraft.auto
                ? `at ${time}, Mon ${dm(latestDraft.meeting)}`
                : when(latestDraft.generatedAt)}
              . Check it before your meeting, then mark it checked.
            </span>
          </div>
          <Link
            href={`/reports/${latestDraft.id}`}
            className="min-h-[40px] rounded-xl bg-pink-600 px-4 py-2.5 text-sm font-semibold hover:bg-pink-700"
          >
            Review now
          </Link>
          <button
            type="button"
            onClick={() => setHideBanner(true)}
            className="min-h-[40px] rounded-xl px-3 text-sm font-medium text-[#d6d2ec] hover:bg-white/10"
          >
            Later
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            [list.length, "Reports", "bg-pink-100 text-pink-700"],
            [toReview.length, "To review", "bg-amber-100 text-amber-800"],
            [presented, "Presented", "bg-green-100 text-green-700"],
          ] as const
        ).map(([n, l, cls]) => (
          <div key={l} className={`${card} flex items-center gap-3 p-4`}>
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold ${cls}`}
            >
              {n}
            </span>
            <span className="text-sm font-semibold text-[#4b4769]">{l}</span>
          </div>
        ))}
      </div>

      <section className={`${card} overflow-x-auto p-4`}>
        {list.length ? (
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-[#f3eff6] text-left text-xs text-slate-500">
                {[
                  "Week",
                  "Period",
                  "Meeting",
                  "Done",
                  "Planned",
                  "Blockers",
                  "Status",
                  "Last updated",
                  "",
                ].map((h) => (
                  <th key={h} className="px-2 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f3eff6]">
              {list.map((r) => {
                const [label, cls] = STATUS[r.status];
                return (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-2 py-3 font-semibold">
                      <Link
                        href={`/reports/${r.id}`}
                        className="hover:underline"
                      >
                        Week {r.week}
                      </Link>
                    </td>
                    <td className="px-2 py-3">{rangeLabel(r)}</td>
                    <td className="px-2 py-3">Mon {dm(r.meeting)}</td>
                    <td className="px-2 py-3">{realRows(r, "s12")}</td>
                    <td className="px-2 py-3">{realRows(r, "s21")}</td>
                    <td className="px-2 py-3">{realRows(r, "s51")}</td>
                    <td className="px-2 py-3">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}
                      >
                        {label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-3 text-slate-500">
                      {when(r.updatedAt || r.generatedAt)}
                    </td>
                    <td className="px-2 py-3 text-right">
                      <Link
                        href={`/reports/${r.id}`}
                        className={`inline-flex min-h-[36px] items-center rounded-lg px-3 text-[13px] font-semibold ${r.status === "draft" ? "bg-pink-600 text-white hover:bg-pink-700" : "border border-[#e8e2ef] hover:bg-slate-50"}`}
                      >
                        {r.status === "draft" ? "Review" : "Open"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="py-8 text-center text-sm text-slate-500">
            No reports yet. The first one is filled in on Monday at {time}, or
            click the button above to fill one in now.
          </p>
        )}
      </section>
      <p className="text-xs text-slate-500">
        Open action items in a report&apos;s Meeting Summary carry over to the
        next week automatically.
      </p>
    </div>
  );
}

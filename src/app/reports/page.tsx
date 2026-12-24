"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { STATUS } from "@/components/report";
import { shortName, today } from "@/lib/format";
import { mentorDisplayName } from "@/lib/notify";
import {
  buildStandup,
  dayLabel,
  isWorkday,
  newStandup,
  STANDUP_HOUR,
  STANDUP_MINUTE,
  standupStats,
} from "@/lib/standup";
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
  const [openDaily, setOpenDaily] = useState(true);
  const [openWeekly, setOpenWeekly] = useState(true);
  const [allDaily, setAllDaily] = useState(false);
  const t0 = today();
  const now = new Date();
  const ready =
    now.getHours() * 60 + now.getMinutes() >=
    STANDUP_HOUR * 60 + STANDUP_MINUTE;
  const fullName = db.profile[0]?.name || mentorDisplayName("Me");
  const me = shortName({ name: fullName }) || fullName;
  const todayS = db.standups.find((x) => x.date === t0);
  const showToday = isWorkday(t0) && todayS?.status !== "presented" && ready;
  const daily = [
    ...(isWorkday(t0) && !todayS ? [{ ...newStandup(t0), id: "" }] : []),
    ...[...db.standups].sort((a, b) => b.date.localeCompare(a.date)),
  ];
  const dailyShown = allDaily ? daily : daily.slice(0, 5);
  const statsOf = (x: (typeof daily)[number]) =>
    x.status === "presented" && x.stats
      ? x.stats
      : standupStats(buildStandup(db, x, me));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold text-[#1e1b3a] sm:text-3xl">
            Reports<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Daily stand-ups and weekly reports, filled in from your tasks.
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

      {showToday && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#1e1b3a] px-5 py-4 text-white">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-600"
            aria-hidden="true"
          >
            ☀
          </span>
          <div className="min-w-0 flex-1">
            <b className="block">
              Today&apos;s stand-up is ready · meeting before 10 AM
            </b>
            <span className="text-[13px] text-[#d6d2ec]">
              Filled in from your tasks and your interns&apos;. Check it, then
              copy it into the meeting.
            </span>
          </div>
          <Link
            href={`/reports/daily/${t0}`}
            className="min-h-[40px] rounded-xl bg-pink-600 px-4 py-2.5 text-sm font-semibold hover:bg-pink-700"
          >
            Check now
          </Link>
        </div>
      )}

      <section className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <button
            type="button"
            aria-expanded={openDaily}
            onClick={() => setOpenDaily(!openDaily)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <span className="w-3 text-xs text-slate-500">
              {openDaily ? "▾" : "▸"}
            </span>
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-50"
              aria-hidden="true"
            >
              ☀
            </span>
            <span className="min-w-0">
              <b className="block text-base">Daily stand-ups</b>
              <span className="text-xs text-slate-500">
                Software meeting before 10 AM · ready every working day from{" "}
                {STANDUP_HOUR}:{String(STANDUP_MINUTE).padStart(2, "0")} AM
              </span>
            </span>
          </button>
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-700">
            {db.standups.filter((x) => x.status === "presented").length}{" "}
            presented
          </span>
        </div>
        {openDaily && (
          <div className="overflow-x-auto">
            {daily.length ? (
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="bg-[#fdf2f8] text-left text-xs text-[#4b4769]">
                    {[
                      "Date",
                      "Done yesterday",
                      "Planned",
                      "Blockers",
                      "Status",
                      "Last updated",
                      "",
                    ].map((h) => (
                      <th key={h} className="px-3 py-2.5 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f3eff6]">
                  {dailyShown.map((x) => {
                    const st = statsOf(x);
                    const isToday = x.date === t0;
                    const draft = x.status !== "presented";
                    return (
                      <tr
                        key={x.date}
                        className={
                          isToday && draft
                            ? "bg-amber-50/60"
                            : "hover:bg-slate-50/60"
                        }
                      >
                        <td className="px-3 py-3 font-semibold">
                          <Link
                            href={`/reports/daily/${x.date}`}
                            className="hover:underline"
                          >
                            {dayLabel(x.date)}
                          </Link>
                          {isToday && (
                            <span className="ml-1.5 text-xs font-normal text-slate-500">
                              today
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-semibold text-green-700">
                          {st.done} / {st.total}
                        </td>
                        <td className="px-3 py-3 font-semibold text-blue-700">
                          {st.planned}
                        </td>
                        <td
                          className={`px-3 py-3 font-semibold ${st.blockers ? "text-red-600" : "text-slate-400"}`}
                        >
                          {st.blockers}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${draft ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-800"}`}
                          >
                            {draft
                              ? isToday
                                ? "To check"
                                : "Not presented"
                              : "Presented"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                          {x.id
                            ? when(x.updatedAt || x.generatedAt)
                            : "Fills in when you open it"}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <Link
                            href={`/reports/daily/${x.date}`}
                            className={`inline-flex min-h-[36px] items-center rounded-lg px-3 text-[13px] font-semibold ${isToday && draft ? "bg-pink-600 text-white hover:bg-pink-700" : "border border-[#e8e2ef] hover:bg-slate-50"}`}
                          >
                            {isToday && draft ? "Check" : "Open"}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="px-4 py-6 text-center text-sm text-slate-500">
                The first stand-up is ready on the next working day from{" "}
                {STANDUP_HOUR}:{String(STANDUP_MINUTE).padStart(2, "0")} AM.
              </p>
            )}
            {daily.length > 5 && (
              <button
                type="button"
                onClick={() => setAllDaily(!allDaily)}
                className="w-full border-t border-[#f3eff6] px-4 py-2.5 text-left text-[13px] font-semibold text-pink-700 hover:bg-pink-50/50"
              >
                {allDaily
                  ? "Show the latest 5"
                  : `Show older stand-ups (${daily.length - 5})`}
              </button>
            )}
          </div>
        )}
      </section>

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

      <section className={`${card} overflow-hidden`}>
        <button
          type="button"
          aria-expanded={openWeekly}
          onClick={() => setOpenWeekly(!openWeekly)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
        >
          <span className="w-3 text-xs text-slate-500">
            {openWeekly ? "▾" : "▸"}
          </span>
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50"
            aria-hidden="true"
          >
            ▤
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-base">Weekly reports</b>
            <span className="text-xs text-slate-500">
              A new one is filled in every Monday at {time} for the week before
            </span>
          </span>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
            {toReview.length} to review
          </span>
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-700">
            {presented} presented
          </span>
        </button>
      </section>
      {openWeekly && (
        <>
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
                <span className="text-sm font-semibold text-[#4b4769]">
                  {l}
                </span>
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
                No reports yet. The first one is filled in on Monday at {time},
                or click the button above to fill one in now.
              </p>
            )}
          </section>
          <p className="text-xs text-slate-500">
            Open action items in a report&apos;s Meeting Summary carry over to
            the next week automatically.
          </p>
        </>
      )}
    </div>
  );
}

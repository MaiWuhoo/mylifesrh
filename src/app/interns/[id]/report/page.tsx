"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import {
  internStats,
  onbProgress,
  periodInfo,
  WeekBars,
  weeklyDone,
} from "@/components/interns";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { Card, Empty, inputCls, PageHead, Seg } from "@/components/ui";
import { downloadText, toCsv } from "@/lib/csv";
import {
  fmt,
  onTime,
  shortName,
  subLabel,
  today,
  projectIdsOf,
} from "@/lib/format";
import { onbDoneSet } from "@/lib/portal";
import { ONB_STAGES } from "@/lib/types";

const PARTS = [
  ["kpi", "Task summary and on-time rate"],
  ["chart", "Tasks per week and review quality"],
  ["list", "List of completed tasks"],
  ["onb", "Onboarding progress"],
  ["comment", "Mentor comments"],
] as const;
type Part = (typeof PARTS)[number][0];
const MENTOR_KEY = "OrvexaPath-mentor-name";

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db } = useData();
  const { user } = useAuth();
  const [period, setPeriod] = useState<"all" | "month" | "custom">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [inc, setInc] = useState<Record<Part, boolean>>({
    kpi: true,
    chart: true,
    list: true,
    onb: true,
    comment: true,
  });
  const [mentor, setMentor] = useState(() => {
    try {
      return localStorage.getItem(MENTOR_KEY) || user?.name || "";
    } catch {
      return user?.name || "";
    }
  });

  const i = db.interns.find((x) => x.id === id);
  if (!i)
    return (
      <Card>
        <Empty>
          Intern not found.{" "}
          <Link href="/interns" className="underline">
            Back
          </Link>
        </Empty>
      </Card>
    );
  const name = shortName(i);
  const project = {
    name: projectIdsOf(i)
      .map((pid) => db.projects.find((p) => p.id === pid)?.name)
      .filter(Boolean)
      .join(", "),
  };
  const end = i.endDate < today() ? i.endDate : today();
  const pFrom =
    period === "all"
      ? i.startDate
      : period === "month"
        ? today().slice(0, 8) + "01"
        : from || i.startDate;
  const pTo = period === "custom" && to ? to : end;
  const st = internStats(db, i, pFrom, addDaysTo(pTo, 1));
  const all = internStats(db, i);
  const o = onbProgress(db, i);
  const weeks = weeklyDone(all.all, pFrom, pTo, 26);
  const qTotal = st.quality.reduce((n, [, c]) => n + c, 0);
  const done = st.done
    .slice()
    .sort((a, b) => (a.completedAt || "").localeCompare(b.completedAt || ""));
  const reqDocs = db.onboarding.filter((d) => d.required);
  const doneSet = onbDoneSet(db, i);
  const stagesDone = ONB_STAGES.filter((s) => {
    const ds = reqDocs.filter((d) => d.stage === s);
    return ds.length && ds.every((d) => doneSet.has(d.id));
  });
  const openDocs = reqDocs.filter((d) => !doneSet.has(d.id));

  const saveMentor = (v: string) => {
    setMentor(v);
    try {
      localStorage.setItem(MENTOR_KEY, v);
    } catch {}
  };
  const print = () => {
    const old = document.title;
    document.title = `Performance summary - ${i.name}`;
    window.print();
    setTimeout(() => {
      document.title = old;
    }, 500);
  };
  const csv = () => {
    const rows = [
      [
        "Task",
        "Project",
        "Module",
        "Status",
        "Assigned",
        "Due",
        "Handed in",
        "Completed",
        "On time",
        "Quality",
        "Sent back",
      ],
    ];
    for (const t of all.all) {
      const ot = onTime(t);
      rows.push([
        t.title,
        db.projects.find((p) => p.id === t.projectId)?.name ?? "",
        subLabel(db.projects, t),
        t.status,
        (t.createdAt || "").slice(0, 10),
        t.dueDate ?? "",
        (t.submittedAt || "").slice(0, 10),
        t.completedAt ?? "",
        ot === null ? "" : ot ? "Yes" : "No",
        t.quality ?? "",
        String(t.sentBack ?? 0),
      ]);
    }
    downloadText(`Tasks - ${i.name}.csv`, toCsv(rows));
  };

  const box = "rounded-xl border border-[#ece6f0] p-3";
  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <PageHead
          title="Performance summary"
          crumb={
            <>
              <Link href="/interns" className="hover:underline">
                Interns
              </Link>{" "}
              <span className="text-[#c4bfe3]">/</span>{" "}
              <Link href={`/interns/${i.id}`} className="hover:underline">
                {name}
              </Link>{" "}
              <span className="text-[#c4bfe3]">/</span>{" "}
              <b className="text-[#1e1b3a]">Summary</b>
            </>
          }
          sub="A one-page report for HR or the university, built from tasks, reviews and onboarding."
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[340px_minmax(0,1fr)] print:block">
        <aside className="min-w-0 space-y-4 rounded-2xl border border-[#f1e4ef] bg-white p-5 print:hidden xl:sticky xl:top-6">
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-[#4b4769]">
              Intern
            </span>
            <select
              className={inputCls}
              value={i.id}
              onChange={(e) => router.push(`/interns/${e.target.value}/report`)}
            >
              {db.interns.map((x) => (
                <option key={x.id} value={x.id}>
                  {shortName(x)}
                  {x.status !== "Active" ? " (completed)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="mb-1.5 block text-[13px] text-[#4b4769]">
              Period
            </span>
            <div className="overflow-x-auto">
              <Seg
                label="Period"
                value={period}
                onChange={setPeriod}
                options={
                  [
                    ["all", "Whole internship"],
                    ["month", "This month"],
                    ["custom", "Custom"],
                  ] as const
                }
              />
            </div>
            {period === "custom" && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  aria-label="From"
                  className={inputCls}
                  value={from || i.startDate}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <input
                  type="date"
                  aria-label="To"
                  className={inputCls}
                  value={to || end}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            )}
          </div>
          <fieldset>
            <legend className="mb-1.5 text-[13px] text-[#4b4769]">
              Include
            </legend>
            {PARTS.map(([k, l]) => (
              <label
                key={k}
                className="flex min-h-[36px] items-center gap-2.5 text-sm"
              >
                <input
                  type="checkbox"
                  checked={inc[k]}
                  onChange={(e) =>
                    setInc((s) => ({ ...s, [k]: e.target.checked }))
                  }
                  className="h-4 w-4 accent-pink-600"
                />
                {l}
              </label>
            ))}
          </fieldset>
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-[#4b4769]">
              Mentor name (printed on the report)
            </span>
            <input
              className={inputCls}
              value={mentor}
              onChange={(e) => saveMentor(e.target.value)}
              placeholder="Your name"
            />
          </label>
          {inc.comment && !i.mentorComment && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              No mentor comment yet. Add one in the intern&apos;s{" "}
              <Link href={`/interns/${i.id}`} className="underline">
                Performance tab
              </Link>
              .
            </p>
          )}
          <button
            onClick={print}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-pink-600 text-sm font-semibold text-white hover:bg-pink-700"
          >
            ↓ Download PDF
          </button>
          <button
            onClick={csv}
            className="min-h-[42px] w-full rounded-xl border border-[#ece6f0] bg-white text-sm font-medium hover:bg-pink-50"
          >
            Download Excel (task list, .csv)
          </button>
          <p className="text-xs text-slate-500">
            In the print window, choose <b>Save as PDF</b> as the destination.
          </p>
        </aside>

        <article
          aria-label="Report preview"
          className="mx-auto w-full min-w-0 max-w-[820px] rounded-2xl border border-[#ece6f0] bg-white p-6 text-[#1e1b3a] shadow-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        >
          <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#1e1b3a] pb-5">
            <div>
              <span className="text-[11px] font-bold tracking-[0.14em] text-pink-600">
                INTERN PERFORMANCE SUMMARY
              </span>
              <h2 className="mt-1 text-2xl font-bold">{i.name}</h2>
              <span className="text-sm text-slate-600">
                {[
                  i.role && `${i.role} Intern`,
                  [i.university, i.course].filter(Boolean).join(", "),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[13px]">
              <dt className="text-slate-500">Period</dt>
              <dd className="font-medium">
                {fmt(pFrom)} – {fmt(pTo)}
              </dd>
              <dt className="text-slate-500">Internship</dt>
              <dd className="font-medium">
                {fmt(i.startDate)} – {fmt(i.endDate)}
              </dd>
              <dt className="text-slate-500">Project</dt>
              <dd className="font-medium">{project.name || "—"}</dd>
              <dt className="text-slate-500">Mentor</dt>
              <dd className="font-medium">{mentor || "—"}</dd>
              <dt className="text-slate-500">Generated</dt>
              <dd className="font-medium">{fmt(today())}</dd>
            </dl>
          </header>

          {inc.kpi && (
            <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 print:grid-cols-4">
              {[
                [
                  "Tasks completed",
                  String(st.done.length),
                  `of ${all.all.length} assigned`,
                ],
                [
                  "On time",
                  st.onTimePct === null ? "—" : `${st.onTimePct}%`,
                  st.timedN ? `${st.onTimeN} of ${st.timedN}` : "no due dates",
                ],
                [
                  "Avg. time to finish",
                  st.avgDays === null ? "—" : `${st.avgDays} days`,
                  "start → hand-in",
                ],
                [
                  "Sent back",
                  String(st.done.reduce((n, t) => n + (t.sentBack ?? 0), 0)),
                  "times",
                ],
              ].map(([l, v, s]) => (
                <div key={l} className={box}>
                  <span className="block text-xs text-slate-500">{l}</span>
                  <b className="block text-2xl font-bold">{v}</b>
                  <span className="text-[11px] text-slate-500">{s}</span>
                </div>
              ))}
            </section>
          )}

          {inc.chart && (
            <section className="mt-6 grid gap-5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] print:grid-cols-[3fr_2fr]">
              <div className="min-w-0">
                <h3 className="mb-2 text-sm font-semibold">
                  Tasks completed per week
                </h3>
                <WeekBars weeks={weeks} height="h-32" />
              </div>
              <div className="min-w-0">
                <h3 className="mb-2 text-sm font-semibold">Review quality</h3>
                <ul className="space-y-2.5">
                  {[...st.quality].reverse().map(([q, n]) => (
                    <li
                      key={q}
                      className="grid grid-cols-[80px_minmax(0,1fr)_20px] items-center gap-2 text-[13px]"
                    >
                      <span>{q}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-[#f1eef6]">
                        <span
                          className={`block h-full rounded-full ${q === "Excellent" ? "bg-green-600" : q === "Good" ? "bg-violet-700" : "bg-amber-500"}`}
                          style={{
                            width: qTotal ? `${(n / qTotal) * 100}%` : 0,
                          }}
                        />
                      </span>
                      <b className="text-right">{n}</b>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-slate-500">
                  From the mentor&apos;s rating when marking each task complete.
                </p>
              </div>
            </section>
          )}

          {inc.list && (
            <section className="mt-6 break-inside-avoid-page">
              <h3 className="mb-2 text-sm font-semibold">Completed tasks</h3>
              {done.length ? (
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full min-w-[520px] text-[13px] print:min-w-0">
                    <thead>
                      <tr className="border-b border-[#ece6f0] text-left text-xs text-slate-500">
                        <th className="py-1.5 pr-2 font-medium">Task</th>
                        <th className="py-1.5 pr-2 font-medium">Module</th>
                        <th className="py-1.5 pr-2 font-medium">Done</th>
                        <th className="py-1.5 pr-2 font-medium">On time</th>
                        <th className="py-1.5 font-medium">Quality</th>
                      </tr>
                    </thead>
                    <tbody>
                      {done.map((t) => {
                        const ot = onTime(t);
                        return (
                          <tr
                            key={t.id}
                            className="border-b border-[#f4eef3] align-top"
                          >
                            <td className="py-1.5 pr-2">{t.title}</td>
                            <td className="py-1.5 pr-2 text-slate-600">
                              {subLabel(db.projects, t) ||
                                db.projects.find((p) => p.id === t.projectId)
                                  ?.name ||
                                "—"}
                            </td>
                            <td className="whitespace-nowrap py-1.5 pr-2">
                              {fmt(t.completedAt)}
                            </td>
                            <td className="py-1.5 pr-2">
                              {ot === null ? "—" : ot ? "Yes" : "Late"}
                            </td>
                            <td className="py-1.5">{t.quality ?? "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-[13px] text-slate-500">
                  No tasks completed in this period.
                </p>
              )}
            </section>
          )}

          {(inc.onb || inc.comment) && (
            <section className="mt-6 grid gap-5 sm:grid-cols-2 print:grid-cols-2">
              {inc.onb && (
                <div className={box}>
                  <h3 className="mb-1 text-sm font-semibold">Onboarding</h3>
                  <p className="text-[13px] leading-relaxed text-slate-700">
                    {o.done} of {o.total} required items done ({o.pct}%).
                    {stagesDone.length > 0 && (
                      <> Complete: {stagesDone.join(", ")}.</>
                    )}
                    {openDocs.length > 0 && (
                      <>
                        {" "}
                        Still open:{" "}
                        {openDocs
                          .slice(0, 3)
                          .map((d) => d.title)
                          .join("; ")}
                        {openDocs.length > 3
                          ? ` and ${openDocs.length - 3} more`
                          : ""}
                        .
                      </>
                    )}
                  </p>
                </div>
              )}
              {inc.comment && (
                <div className={box}>
                  <h3 className="mb-1 text-sm font-semibold">
                    Mentor comments
                  </h3>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-700">
                    {i.mentorComment || "—"}
                  </p>
                </div>
              )}
            </section>
          )}

          <footer className="mt-12 grid grid-cols-2 gap-10 text-xs text-slate-500">
            <div className="border-t border-slate-400 pt-1.5">
              Mentor signature &amp; date
            </div>
            <div className="border-t border-slate-400 pt-1.5">
              HR acknowledgement &amp; date
            </div>
          </footer>
          <p className="mt-6 text-center text-[10px] text-slate-400 print:mt-4">
            Generated with OrvexaPath ·{" "}
            {i.status === "Active"
              ? `${periodInfo(i).left} days of internship left`
              : "Internship completed"}
          </p>
        </article>
      </div>
    </div>
  );
}

function addDaysTo(d: string, n: number) {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

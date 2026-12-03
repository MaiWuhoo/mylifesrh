"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  Avatar,
  internStats,
  InternTabs,
  onbProgress,
  periodInfo,
  useInternForm,
} from "@/components/interns";

import { useData } from "@/components/providers/DataProvider";
import { Btn, Card, Empty, PageHead } from "@/components/ui";
import { ago, fmt, overdue, shortName } from "@/lib/format";
import { PortalChip } from "@/components/portalAccess";

const IC = {
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  flag: "M5 21V4h11l-2 4 2 4H5",
  down: "M12 4v11M7 10l5 5 5-5M5 20h14",
};
const Svg = ({
  d,
  className = "h-[22px] w-[22px]",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} flex-none`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

export default function InternsPage() {
  const { db } = useData();
  const openIntern = useInternForm();
  const list = [...db.interns].sort((a, b) =>
    a.status === b.status
      ? a.endDate.localeCompare(b.endDate)
      : a.status === "Active"
        ? -1
        : 1,
  );
  const active = list.filter((i) => i.status === "Active");
  const queue = db.tasks
    .filter((t) => t.status === "In Review" && t.internId)
    .sort((a, b) => (a.submittedAt || "").localeCompare(b.submittedAt || ""));
  const odN = db.tasks.filter((t) => t.internId && overdue(t)).length;
  const ending = active.filter((i) => {
    const l = periodInfo(i).left;
    return l >= 0 && l <= 30;
  });

  const tiles: [string, number, string, string, string, string?][] = [
    [
      "Active interns",
      active.length,
      IC.users,
      "border-[#e7e1fb] bg-[#f5f3ff]",
      "text-violet-700",
    ],
    [
      "Waiting for your review",
      queue.length,
      IC.eye,
      "border-[#fbcfe8] bg-[#fdf2f8]",
      "text-pink-600",
      queue[0] ? `/interns/review/${queue[0].id}` : undefined,
    ],
    [
      "Overdue intern tasks",
      odN,
      IC.alert,
      "border-[#fbd9e1] bg-[#fff1f4]",
      "text-red-600",
      "/tasks",
    ],
    [
      "Ending in 30 days",
      ending.length,
      IC.flag,
      "border-[#fdebc8] bg-[#fff8ec]",
      "text-amber-600",
    ],
  ];

  return (
    <div className="space-y-5">
      <PageHead
        title="Interns"
        sub="Assign work, review submissions and send summaries to HR"
        below={<InternTabs active="list" />}
      >
        <Btn onClick={() => openIntern()}>+ Add intern</Btn>
      </PageHead>

      <section
        aria-label="Overview"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {tiles.map(([label, n, icon, tone, fg, href]) => {
          const inner: ReactNode = (
            <>
              <span
                className={`flex h-12 w-12 flex-none items-center justify-center rounded-full bg-white ${fg}`}
              >
                <Svg d={icon} />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] leading-tight text-slate-700">
                  {label}
                </span>
                <b className={`text-[28px] font-bold leading-tight ${fg}`}>
                  {n}
                </b>
              </span>
            </>
          );
          const cls = `flex items-center gap-3.5 rounded-2xl border px-4 py-4 ${tone}`;
          return href ? (
            <Link
              key={label}
              href={href}
              className={`${cls} transition hover:-translate-y-0.5`}
            >
              {inner}
            </Link>
          ) : (
            <div key={label} className={cls}>
              {inner}
            </div>
          );
        })}
      </section>

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="min-w-0 px-0 pb-2 pt-5">
          <div className="mb-3 flex flex-wrap items-center gap-2.5 px-5">
            <span className="text-pink-500">
              <Svg d={IC.users} />
            </span>
            <h2 className="text-lg font-semibold">All interns</h2>
            <span className="ml-auto text-xs text-slate-500">
              Click a name to open their page
            </span>
          </div>
          {list.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="bg-[#faf8fc] text-left text-xs text-slate-500">
                    <th className="px-5 py-2.5 font-medium">Intern</th>
                    <th className="px-2 py-2.5 font-medium">Project · role</th>
                    <th className="px-2 py-2.5 text-center font-medium">
                      Open
                    </th>
                    <th className="px-2 py-2.5 text-center font-medium">
                      To review
                    </th>
                    <th className="px-2 py-2.5 text-center font-medium">
                      Done
                    </th>
                    <th className="px-2 py-2.5 font-medium">On time</th>
                    <th className="px-2 py-2.5 font-medium">Onboarding</th>
                    <th className="px-2 py-2.5 font-medium">Ends</th>
                    <th className="px-5 py-2.5 font-medium">Portal</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((i) => {
                    const st = internStats(db, i),
                      o = onbProgress(db, i),
                      pi = periodInfo(i);
                    const p = db.projects.find((x) => x.id === i.projectId);
                    const done = i.status !== "Active";
                    return (
                      <tr
                        key={i.id}
                        className={`border-t border-[#f4eef3] ${done ? "opacity-60" : ""}`}
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/interns/${i.id}`}
                            className="flex items-center gap-3 hover:underline"
                          >
                            <Avatar i={i} />
                            <span className="min-w-0">
                              <b className="block font-semibold">
                                {shortName(i)}
                              </b>
                              <span
                                className="block max-w-[220px] truncate text-xs text-slate-500"
                                title={i.name}
                              >
                                {i.university}
                                {i.course ? ` · ${i.course}` : ""}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td className="px-2 py-3">
                          <span className="block whitespace-nowrap font-medium">
                            {p?.name ?? "—"}
                          </span>
                          <span className="text-xs text-slate-500">
                            {i.role || "—"}
                          </span>
                        </td>
                        <td className="px-2 py-3 text-center tabular-nums">
                          {st.open}
                        </td>
                        <td className="px-2 py-3 text-center">
                          {st.review.length ? (
                            <Link
                              href={`/interns/review/${st.review[0].id}`}
                              className="rounded-full bg-pink-100 px-2.5 py-0.5 text-xs font-semibold text-pink-700 hover:bg-pink-200"
                            >
                              {st.review.length}
                            </Link>
                          ) : (
                            <span className="text-slate-300">0</span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-center tabular-nums">
                          {st.done.length}
                        </td>
                        <td className="px-2 py-3">
                          {st.onTimePct === null ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-[#ede9f2]">
                                <span
                                  className={`block h-full rounded-full ${st.onTimePct >= 85 ? "bg-green-600" : "bg-amber-500"}`}
                                  style={{ width: `${st.onTimePct}%` }}
                                />
                              </span>
                              <span className="text-xs tabular-nums">
                                {st.onTimePct}%
                              </span>
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${o.pct === 100 ? "bg-green-100 text-green-800" : "bg-violet-100 text-violet-800"}`}
                          >
                            {o.pct}%
                          </span>
                        </td>
                        <td className="px-2 py-3">
                          <span className="block whitespace-nowrap text-[13px]">
                            {fmt(i.endDate)}
                          </span>
                          {done ? (
                            <span className="text-xs text-slate-500">
                              Completed
                            </span>
                          ) : (
                            <span
                              className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${pi.left <= 30 ? "bg-red-100 text-red-800" : pi.left <= 60 ? "bg-amber-100 text-amber-800" : "bg-[#f1eef6] text-[#4b4769]"}`}
                            >
                              {pi.left < 0
                                ? "Ended"
                                : pi.left <= 60
                                  ? `${pi.left} days left`
                                  : `in ${Math.round(pi.left / 7)} weeks`}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <Link
                            href={`/interns/${i.id}?tab=access`}
                            className="hover:opacity-80"
                          >
                            <PortalChip i={i} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No interns yet.</Empty>
          )}
        </Card>

        <aside className="grid min-w-0 content-start gap-4 lg:grid-cols-2 2xl:grid-cols-1">
          <Card className="p-5">
            <div className="mb-2 flex items-center gap-2.5">
              <span className="text-pink-500">
                <Svg d={IC.eye} />
              </span>
              <h2 className="text-lg font-semibold">Waiting for your review</h2>
              <span className="ml-auto rounded-full bg-pink-100 px-2.5 text-xs font-semibold text-pink-700">
                {queue.length}
              </span>
            </div>
            {queue.length ? (
              <ul>
                {queue.map((t) => {
                  const it = db.interns.find((x) => x.id === t.internId);
                  return (
                    <li
                      key={t.id}
                      className="flex min-h-[60px] items-center gap-3 border-t border-[#f4eef3] first:border-t-0"
                    >
                      {it && <Avatar i={it} size={36} />}
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-sm font-medium">
                          {t.title}
                        </b>
                        <span className="text-xs text-slate-500">
                          {it ? shortName(it) : ""} · submitted{" "}
                          {ago(t.submittedAt?.slice(0, 10))}
                        </span>
                      </span>
                      <Link
                        href={`/interns/review/${t.id}`}
                        className="rounded-lg bg-pink-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-600"
                      >
                        Review
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-3 text-sm text-slate-500">
                Nothing to review. When an intern finishes a task, move it to{" "}
                <b>In Review</b> and it shows up here.
              </p>
            )}
          </Card>
          {ending.map((i) => (
            <div
              key={i.id}
              className="rounded-2xl border border-[#fdebc8] bg-[#fff8ec] p-5"
            >
              <b className="block text-[15px]">
                {shortName(i)} finishes in {periodInfo(i).left} days
              </b>
              <span className="mt-1 block text-sm text-[#4b4769]">
                Download the summary for HR and the university before{" "}
                {fmt(i.endDate)}.
              </span>
              <Link
                href={`/interns/${i.id}/report`}
                className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1e1b3a] px-3.5 text-sm font-medium text-white"
              >
                <Svg d={IC.down} className="h-4 w-4" />
                Download summary
              </Link>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}

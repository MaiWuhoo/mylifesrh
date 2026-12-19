"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Avatar,
  InternTabs,
  internStats,
  onbProgress,
  periodInfo,
  useInternForm,
} from "@/components/interns";
import { PortalChip } from "@/components/portalAccess";
import { useData } from "@/components/providers/DataProvider";
import { fmt, overdue, projectIdsOf, roleOn, shortName } from "@/lib/format";

const Svg = ({
  d,
  className = "h-5 w-5",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`flex-none ${className}`}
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
const IC = {
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  flag: "M5 21V4h11l-2 4 2 4H5",
  cap: "M12 4 2 9l10 5 10-5zM6 11v5c3 2 9 2 12 0v-5",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
};
type F = "all" | "active" | "ending" | "done";

export default function InternsPage() {
  const { db } = useData();
  const openIntern = useInternForm();
  const [f, setF] = useState<F>("all");
  const [q, setQ] = useState("");
  const [proj, setProj] = useState("");
  const [view, setView] = useState<"list" | "grid">("list");
  const all = [...db.interns].sort((a, b) =>
    a.status === b.status
      ? a.endDate.localeCompare(b.endDate)
      : a.status === "Active"
        ? -1
        : 1,
  );
  const active = all.filter((i) => i.status === "Active");
  const isEnding = (i: (typeof all)[number]) => {
    const l = periodInfo(i).left;
    return i.status === "Active" && l >= 0 && l <= 30;
  };
  const queue = db.tasks
    .filter((t) => t.status === "In Review" && t.internId)
    .sort((a, b) => (a.submittedAt || "").localeCompare(b.submittedAt || ""));
  const odN = db.tasks.filter((t) => t.internId && overdue(t)).length;
  const ql = q.trim().toLowerCase();
  const list = all.filter(
    (i) =>
      (f === "all" ||
        (f === "active"
          ? i.status === "Active"
          : f === "done"
            ? i.status !== "Active"
            : isEnding(i))) &&
      (!proj || projectIdsOf(i).includes(proj)) &&
      (!ql ||
        `${i.name} ${i.nickname ?? ""} ${i.university} ${i.course} ${i.role ?? ""}`
          .toLowerCase()
          .includes(ql)),
  );
  const kpis: [string, number, string, string, string, string?][] = [
    [
      "Active Interns",
      active.length,
      IC.users,
      "bg-violet-100 text-violet-700",
      `${all.length} in total`,
    ],
    [
      "Waiting for Review",
      queue.length,
      IC.eye,
      "bg-pink-100 text-pink-700",
      queue[0] ? "Open the oldest" : "Nothing to review",
      queue[0] ? `/interns/review/${queue[0].id}` : undefined,
    ],
    [
      "Overdue Tasks",
      odN,
      IC.alert,
      "bg-rose-100 text-rose-700",
      odN ? "Across your interns" : "All on time",
      odN ? "/tasks" : undefined,
    ],
    [
      "Ending in 30 Days",
      all.filter(isEnding).length,
      IC.flag,
      "bg-amber-100 text-amber-700",
      "Plan the handover",
    ],
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-pink-100 text-pink-600">
          <Svg d={IC.users} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            Interns<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Manage your interns and their internship journey.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openIntern()}
          className="min-h-[44px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
        >
          + Add intern
        </button>
      </header>
      <InternTabs active="list" />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([l, n, d, cls, sub, href]) => {
          const inner = (
            <>
              <span
                className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl ${cls}`}
              >
                <Svg d={d} className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-2xl leading-none">{n}</b>
                <span className="block text-sm font-semibold">{l}</span>
                <span className="block truncate text-xs text-slate-500">
                  {sub}
                </span>
              </span>
              {href && <span className="text-slate-400">›</span>}
            </>
          );
          const c =
            "flex items-center gap-3 rounded-2xl border border-[#efe9f3] bg-white p-4";
          return href ? (
            <Link key={l} href={href} className={`${c} hover:shadow-sm`}>
              {inner}
            </Link>
          ) : (
            <div key={l} className={c}>
              {inner}
            </div>
          );
        })}
      </div>

      <section className="rounded-2xl border border-[#efe9f3] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold">
            <span className="text-pink-600">
              <Svg d={IC.users} />
            </span>
            Intern Directory
          </h2>
          <label className="flex min-h-[40px] min-w-[200px] items-center gap-2 rounded-xl border border-[#e7e1ee] px-3">
            <Svg d={IC.search} className="h-4 w-4 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search interns…"
              aria-label="Search interns"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <select
            aria-label="Project"
            value={proj}
            onChange={(e) => setProj(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm"
          >
            <option value="">All projects</option>
            {db.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              ["all", `All (${all.length})`],
              ["active", `Active (${active.length})`],
              ["ending", `Ending soon (${all.filter(isEnding).length})`],
              ["done", `Completed (${all.length - active.length})`],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={f === k}
              onClick={() => setF(k)}
              className={`min-h-[36px] rounded-full px-3.5 text-[13px] ${f === k ? "bg-pink-600 font-semibold text-white" : "border border-[#e7e1ee] bg-white hover:bg-pink-50"}`}
            >
              {l}
            </button>
          ))}
          <span className="flex-1" />
          <div
            role="group"
            aria-label="Layout"
            className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
          >
            {(
              [
                ["list", "List view", IC.list],
                ["grid", "Grid view", IC.grid],
              ] as const
            ).map(([k, l, d]) => (
              <button
                key={k}
                type="button"
                aria-label={l}
                aria-pressed={view === k}
                onClick={() => setView(k)}
                className={`flex h-9 w-10 items-center justify-center rounded-[9px] ${view === k ? "bg-pink-50 text-pink-700" : "text-slate-500"}`}
              >
                <Svg d={d} className="h-[18px] w-[18px]" />
              </button>
            ))}
          </div>
        </div>

        {view === "list" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className="bg-[#fdf2f8] text-left text-xs font-semibold text-[#4b4769]">
                  <th className="px-4 py-3">Intern</th>
                  <th className="px-3 py-3">University</th>
                  <th className="px-3 py-3">Project / Role</th>
                  <th className="px-3 py-3">Internship Period</th>
                  <th className="px-3 py-3">Remaining</th>
                  <th className="px-3 py-3">Progress</th>
                  <th className="px-3 py-3">Portal</th>
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody>
                {list.map((i) => {
                  const pi = periodInfo(i);
                  const st = internStats(db, i);
                  const o = onbProgress(db, i);
                  const pids = projectIdsOf(i);
                  const done = i.status !== "Active";
                  return (
                    <tr
                      key={i.id}
                      className={`border-t border-[#f3eff6] ${done ? "opacity-60" : ""}`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/interns/${i.id}`}
                          className="flex items-center gap-3 hover:underline"
                        >
                          <Avatar i={i} />
                          <span>
                            <b className="block">{shortName(i)}</b>
                            <span className="text-xs text-slate-500">
                              {i.role ? `${i.role} Intern` : "Intern"}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="max-w-[200px] px-3 py-3">
                        <span className="block truncate">
                          🎓 {i.university || "—"}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {i.course}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {pids.length ? (
                          pids.map((pid) => (
                            <span key={pid} className="block">
                              <b className="text-[13px]">
                                {db.projects.find((p) => p.id === pid)?.name}
                              </b>{" "}
                              <span className="text-xs text-slate-500">
                                {roleOn(i, pid)}
                              </span>
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className="block">
                          {fmt(i.startDate)} – {fmt(i.endDate)}
                        </span>
                        {!done && (
                          <span className="text-xs text-slate-500">
                            Week {pi.week}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${done ? "bg-slate-100 text-slate-600" : pi.left <= 30 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}
                        >
                          {done
                            ? "Completed"
                            : pi.left >= 0
                              ? `${pi.left} days`
                              : "Ended"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <span className="block">
                          {st.done.length}/{st.all.length} tasks
                          {st.review.length ? (
                            <b className="ml-1 text-pink-700">
                              · {st.review.length} to review
                            </b>
                          ) : null}
                        </span>
                        <span className="text-slate-500">
                          Onboarding {o.done}/{o.total}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <PortalChip i={i} />
                      </td>
                      <td className="px-2 py-3">
                        <Link
                          href={`/interns/${i.id}`}
                          aria-label={`Open ${shortName(i)}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-lg text-slate-400 hover:bg-slate-100"
                        >
                          ›
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
            {list.map((i) => {
              const pi = periodInfo(i);
              const pids = projectIdsOf(i);
              return (
                <Link
                  key={i.id}
                  href={`/interns/${i.id}`}
                  className={`flex flex-col gap-3 rounded-2xl border border-[#efe9f3] p-4 hover:shadow-md hover:shadow-pink-100 ${i.status !== "Active" ? "opacity-60" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <Avatar i={i} size={48} />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate">{shortName(i)}</b>
                      <span className="block truncate text-xs text-slate-500">
                        {[i.role, i.university].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                    <PortalChip i={i} />
                  </div>
                  <span className="text-[13px]">
                    {pids
                      .map((pid) => db.projects.find((p) => p.id === pid)?.name)
                      .join(", ") || "No project"}{" "}
                    <span className="text-slate-500">{i.role}</span>
                  </span>
                  <div>
                    <div className="flex justify-between text-xs">
                      <span>Week {pi.week}</span>
                      <b>
                        {i.status === "Active"
                          ? pi.left >= 0
                            ? `${pi.left} days left`
                            : "Ended"
                          : "Completed"}
                      </b>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div
                        className="h-1.5 rounded-full bg-pink-500"
                        style={{ width: `${pi.pct}%` }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
        {!list.length && (
          <p className="p-6 text-center text-sm text-slate-500">
            {all.length
              ? "No interns match."
              : "No interns yet. Add your first one."}
          </p>
        )}
      </section>
    </div>
  );
}

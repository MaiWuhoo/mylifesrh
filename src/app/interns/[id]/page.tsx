"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Avatar,
  internStats,
  onbProgress,
  periodInfo,
  useInternForm,
  WeekBars,
  weeklyDone,
} from "@/components/interns";
import { PortalAccessTab, PortalChip } from "@/components/portalAccess";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { TaskRow, useTaskActions } from "@/components/tasks";
import { Badge, Bar, Btn, Card, Empty, inputCls, Seg } from "@/components/ui";
import {
  addDays,
  fmt,
  onTime,
  shortName,
  sortTasks,
  subLabel,
  today,
  projectIdsOf,
} from "@/lib/format";
import { C } from "@/lib/styles";
import { docFor, onbDoneSet } from "@/lib/portal";
import { ONB_STAGES, type Task } from "@/lib/types";

const TABS = [
  ["overview", "Overview"],
  ["tasks", "Tasks"],
  ["onboarding", "Onboarding"],
  ["performance", "Performance"],
  ["access", "Portal access"],
] as const;
type Tab = (typeof TABS)[number][0];
const QCLS: Record<string, string> = {
  Excellent: "bg-green-100 text-green-800",
  Good: "bg-violet-100 text-violet-800",
  "Needs work": "bg-amber-100 text-amber-800",
};

function Kpi({
  label,
  value,
  sub,
  tone = "",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#f1e4ef] bg-white p-4">
      <span className="block text-[13px] text-slate-600">{label}</span>
      <b className={`block text-[28px] font-bold leading-tight ${tone}`}>
        {value}
      </b>
      {sub && <span className="text-xs text-slate-500">{sub}</span>}
    </div>
  );
}

export default function InternPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db, patch, del } = useData();
  const { closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const openIntern = useInternForm();
  const q = useSearchParams().get("tab");
  const [tab, setTab] = useState<Tab>(
    TABS.some(([k]) => k === q) ? (q as Tab) : "overview",
  );
  const [period, setPeriod] = useState<"all" | "month" | "30">("all");
  const [comment, setComment] = useState<string | null>(null);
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
  const o = onbProgress(db, i),
    pi = periodInfo(i);
  const st = internStats(db, i);
  const ts = [...st.all].sort(sortTasks);
  const projNames = projectIdsOf(i)
    .map((pid) => db.projects.find((p) => p.id === pid)?.name)
    .filter(Boolean)
    .join(" + ");
  const assign = () => router.push(`/interns/${i.id}/assign`);

  const doneSet = onbDoneSet(db, i);
  const prog = db.portalProgress.find((x) => x.id === i.id);
  const toggle = (docId: string, on: boolean) => {
    const c = { ...i.checklist };
    if (on) c[docId] = true;
    else delete c[docId];
    patch("interns", i.id, { checklist: c });
    // unticking also clears the intern's own tick from the portal
    if (!on && prog?.onboarding?.[docId]) {
      const o = { ...prog.onboarding };
      delete o[docId];
      patch("portalProgress", prog.id, { onboarding: o });
    }
  };
  const remove = async () => {
    if (
      !(await confirm(
        <>
          Delete <b>{i.name}</b>? Their tasks are kept but unassigned.
        </>,
      ))
    )
      return;
    for (const t of db.tasks.filter((x) => x.internId === i.id))
      await patch("tasks", t.id, { internId: null });
    await del("interns", i.id);
    closeModal();
    toast("Deleted");
    router.push("/interns");
  };

  const cols: [string, Task[], string][] = [
    [
      "To do",
      ts.filter((t) => t.status === "Backlog" || t.status === "Active"),
      "bg-blue-500",
    ],
    [
      "In progress",
      ts.filter((t) => t.status === "In Progress" || t.status === "On Hold"),
      "bg-violet-700",
    ],
    ["In review", ts.filter((t) => t.status === "In Review"), "bg-pink-500"],
    [
      "Done",
      st.done
        .slice()
        .sort((a, b) =>
          (b.completedAt || "").localeCompare(a.completedAt || ""),
        ),
      "bg-green-600",
    ],
  ];

  // performance period
  const pFrom =
    period === "all"
      ? i.startDate
      : period === "month"
        ? today().slice(0, 8) + "01"
        : addDays(-30);
  const pTo = addDays(1);
  const ps = internStats(db, i, pFrom, pTo);
  const weeks = weeklyDone(st.all, pFrom, today(), 26);
  const qTotal = ps.quality.reduce((n, [, c]) => n + c, 0);
  const cm = comment ?? i.mentorComment ?? "";

  const nextDue = ts
    .filter((t) => t.status !== "Complete" && t.dueDate)
    .sort((x, y) => x.dueDate!.localeCompare(y.dueDate!))
    .slice(0, 4);
  const current = ts
    .filter(
      (t) =>
        t.status === "In Progress" ||
        t.status === "Active" ||
        t.status === "In Review" ||
        t.status === "On Hold",
    )
    .slice(0, 4);
  const acts: { at: string; t: string; sub: string; c: string }[] = [];
  for (const t of st.all) {
    if (t.completedAt)
      acts.push({
        at: t.completedAt,
        t: `Completed: ${t.title}`,
        sub: t.quality ? `Rated ${t.quality}` : "",
        c: "bg-green-500",
      });
    if (t.submittedAt)
      acts.push({
        at: t.submittedAt,
        t: `Submitted for review: ${t.title}`,
        sub: "",
        c: "bg-pink-500",
      });
    if (t.createdAt)
      acts.push({
        at: t.createdAt,
        t: `New task: ${t.title}`,
        sub: t.dueDate ? `Due ${fmt(t.dueDate)}` : "",
        c: "bg-violet-500",
      });
  }
  acts.sort((x, y) => y.at.localeCompare(x.at));
  const distParts: [string, number, string][] = [
    ["Done", st.done.length, "#16a34a"],
    [
      "In progress",
      ts.filter(
        (t) =>
          t.status === "In Progress" ||
          t.status === "In Review" ||
          t.status === "On Hold",
      ).length,
      "#7c3aed",
    ],
    [
      "To do",
      ts.filter((t) => t.status === "Backlog" || t.status === "Active").length,
      "#a5a0c8",
    ],
  ];
  const distTotal = distParts.reduce((n, x) => n + x[1], 0);
  const donePct = distTotal
    ? Math.round((st.done.length / distTotal) * 100)
    : 0;
  const weeksTotal = Math.max(
    1,
    Math.ceil(
      Math.max(
        1,
        (new Date(i.endDate).getTime() - new Date(i.startDate).getTime()) /
          864e5,
      ) / 7,
    ),
  );
  const saveComment = async () => {
    await patch("interns", i.id, { mentorComment: cm.trim() });
    setComment(null);
    toast("Note saved");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <nav className="mr-auto text-sm text-slate-600">
          <Link href="/interns" className="hover:underline">
            Interns
          </Link>{" "}
          <span className="text-[#c4bfe3]">/</span>{" "}
          <b className="text-[#1e1b3a]">{name}</b>
        </nav>
        <Link
          href={`/interns/${i.id}/report`}
          className="flex min-h-[40px] items-center rounded-xl border border-[#e7e1ee] bg-white px-3.5 text-sm font-medium hover:bg-pink-50"
        >
          ⇩ Download summary
        </Link>
        <button
          type="button"
          onClick={() => openIntern(i, remove)}
          className="min-h-[40px] rounded-xl border border-pink-300 bg-white px-3.5 text-sm font-semibold text-pink-700 hover:bg-pink-50"
        >
          Edit profile
        </button>
        <button
          type="button"
          onClick={assign}
          className="min-h-[40px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
        >
          + Assign task
        </button>
      </div>
      <section className="flex flex-wrap items-center gap-5 rounded-[20px] bg-gradient-to-r from-[#fde7f1] via-[#fdf2f8] to-[#f9d2e6] px-5 py-5 sm:px-7">
        <Avatar i={i} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight sm:text-3xl">
            {name}
            <span className="text-pink-600">_</span>
          </h1>
          <p className="text-[15px]">
            {[i.role && `${i.role} Intern`, projNames]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-sm text-slate-600">
            🎓 {[i.university, i.course].filter(Boolean).join(" · ") || "—"}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => setTab("access")}
              className="hover:opacity-80"
            >
              <PortalChip i={i} />
            </button>
            {i.status !== "Active" && (
              <Badge className={C.istat[i.status]}>{i.status}</Badge>
            )}
          </div>
        </div>
        <div className="min-w-[240px] rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-pink-100 text-xl text-pink-600">
              📅
            </span>
            <div>
              <b className="block text-2xl leading-none">
                {i.status === "Active" ? Math.max(0, pi.left) : 0}
              </b>
              <span className="text-xs text-slate-500">
                {i.status === "Active"
                  ? `Days remaining · until ${fmt(i.endDate)}`
                  : "Internship finished"}
              </span>
            </div>
          </div>
          <div className="mt-3 flex justify-between text-xs">
            <b>
              Week {Math.min(pi.week, weeksTotal)} of {weeksTotal}
            </b>
            <b>{pi.pct}%</b>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full bg-pink-500"
              style={{ width: `${pi.pct}%` }}
            />
          </div>
          <span className="mt-1 block text-[11px] text-slate-500">
            {fmt(i.startDate)} – {fmt(i.endDate)}
          </span>
        </div>
      </section>
      <div
        role="tablist"
        aria-label="Intern sections"
        className="flex gap-1 overflow-x-auto rounded-2xl border border-[#efe9f3] bg-white px-2"
      >
        {TABS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px min-h-[48px] whitespace-nowrap border-b-2 px-3.5 text-sm font-semibold ${tab === k ? "border-pink-600 text-pink-700" : "border-transparent text-slate-600 hover:text-[#1e1b3a]"}`}
          >
            {l}
            {k === "tasks" && st.review.length > 0 && (
              <span className="ml-1.5 rounded-full bg-pink-600 px-1.5 text-[10px] font-bold text-white">
                {st.review.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Open tasks"
              value={st.open}
              sub={`${ts.filter((t) => t.status === "In Progress").length} in progress`}
            />
            <Kpi
              label="Waiting for review"
              value={st.review.length}
              tone={st.review.length ? "text-pink-600" : ""}
              sub={
                st.review[0] ? (
                  <Link
                    href={`/interns/review/${st.review[0].id}`}
                    className="font-medium text-pink-700 hover:underline"
                  >
                    Review now →
                  </Link>
                ) : (
                  "Nothing to review"
                )
              }
            />
            <Kpi
              label="Completed"
              value={st.done.length}
              sub={`of ${st.all.length} assigned`}
              tone="text-green-700"
            />
            <Kpi
              label="On time"
              value={st.onTimePct === null ? "—" : `${st.onTimePct}%`}
              sub={
                st.timedN
                  ? `${st.onTimeN} of ${st.timedN} with a due date`
                  : "No due dates yet"
              }
              tone="text-violet-800"
            />
          </section>
          <div className="grid items-start gap-4 xl:grid-cols-3">
            <Card className="p-5">
              <h2 className="mb-3 text-lg font-semibold">
                👤 Intern Information
              </h2>
              <dl className="space-y-2 text-sm">
                {(
                  [
                    ["Full name", i.name],
                    ["Email", i.portal?.email || i.email || "—"],
                    ["Phone", prog?.profile?.phone || "—"],
                    ["Location", prog?.profile?.location || "—"],
                    ["University", i.university || "—"],
                    ["Programme", i.course || "—"],
                    ["Project", projNames || "—"],
                    ["Internship", `${fmt(i.startDate)} – ${fmt(i.endDate)}`],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="flex gap-3">
                    <dt className="w-24 flex-none text-slate-500">{k}</dt>
                    <dd className="min-w-0 flex-1 break-words font-medium">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              {i.notes && (
                <p className="mt-3 rounded-xl bg-[#f7f4fa] px-3 py-2.5 text-sm text-slate-700">
                  {i.notes}
                </p>
              )}
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 text-lg font-semibold">Task Distribution</h2>
              <div className="flex flex-wrap items-center gap-5">
                <div className="relative h-32 w-32">
                  <svg
                    viewBox="0 0 36 36"
                    className="h-32 w-32 -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="18"
                      cy="18"
                      r="15.9"
                      fill="none"
                      stroke="#f1eef5"
                      strokeWidth="3.6"
                    />
                    {(() => {
                      let acc = 0;
                      return distTotal
                        ? distParts.map(([l, n, c]) => {
                            const len = (n / distTotal) * 100;
                            const el = (
                              <circle
                                key={l}
                                cx="18"
                                cy="18"
                                r="15.9"
                                fill="none"
                                stroke={c}
                                strokeWidth="3.6"
                                strokeDasharray={`${len} ${100 - len}`}
                                strokeDashoffset={-acc}
                              />
                            );
                            acc += len;
                            return el;
                          })
                        : null;
                    })()}
                  </svg>
                  <span className="absolute inset-0 flex flex-col items-center justify-center">
                    <b className="text-xl">{donePct}%</b>
                    <span className="text-[10px] text-slate-500">
                      Completed
                    </span>
                  </span>
                </div>
                <ul className="space-y-1.5 text-sm">
                  {distParts.map(([l, n, c]) => (
                    <li key={l} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: c }}
                      />
                      {l} · <b>{n}</b> (
                      {distTotal ? Math.round((n / distTotal) * 100) : 0}%)
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>Onboarding</span>
                  <span>
                    {o.done}/{o.total}
                  </span>
                </div>
                <Bar pct={o.pct} cls="bg-violet-600" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex items-center">
                <h2 className="flex-1 text-lg font-semibold">
                  Current Assignments
                </h2>
                <button
                  type="button"
                  onClick={assign}
                  className="text-sm font-semibold text-pink-600 hover:underline"
                >
                  + Assign task
                </button>
              </div>
              {current.length ? (
                <ul className="space-y-2">
                  {current.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() =>
                          t.status === "In Review"
                            ? router.push(`/interns/review/${t.id}`)
                            : openTask(t)
                        }
                        className="flex w-full items-center gap-3 rounded-xl border border-[#f3eff6] px-3 py-2 text-left hover:bg-slate-50"
                      >
                        <span className="min-w-0 flex-1">
                          <b className="block truncate text-sm">{t.title}</b>
                          <span className="text-xs text-slate-500">
                            {db.projects.find((p) => p.id === t.projectId)
                              ?.name ?? "No project"}
                            {t.dueDate ? ` · Due ${fmt(t.dueDate)}` : ""}
                          </span>
                        </span>
                        <Badge className={C.status[t.status]}>{t.status}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">
                  Nothing assigned right now.
                </p>
              )}
            </Card>
            <Card className="p-5">
              <div className="mb-3 flex items-center">
                <h2 className="flex-1 text-lg font-semibold">
                  Upcoming Deadlines
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("tasks")}
                  className="text-sm font-semibold text-pink-600 hover:underline"
                >
                  View all →
                </button>
              </div>
              {nextDue.length ? (
                <ul className="space-y-2">
                  {nextDue.map((t) => (
                    <li key={t.id} className="flex items-center gap-2 text-sm">
                      <span
                        className={`h-2 w-2 flex-none rounded-full ${t.dueDate! < today() ? "bg-red-500" : "bg-pink-500"}`}
                      />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      <span
                        className={`whitespace-nowrap text-xs ${t.dueDate! < today() ? "font-semibold text-red-600" : "text-slate-500"}`}
                      >
                        {fmt(t.dueDate)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Nothing due.</p>
              )}
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 text-lg font-semibold">Recent Activities</h2>
              {acts.length ? (
                <ul className="space-y-2">
                  {acts.slice(0, 5).map((a, k) => (
                    <li key={k} className="flex items-start gap-2.5 text-sm">
                      <span
                        className={`mt-1.5 h-2 w-2 flex-none rounded-full ${a.c}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{a.t}</span>
                        {a.sub && (
                          <span className="text-xs text-slate-500">
                            {a.sub}
                          </span>
                        )}
                      </span>
                      <span className="whitespace-nowrap text-xs text-slate-500">
                        {fmt(a.at.slice(0, 10))}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No activity yet.</p>
              )}
            </Card>
            <Card className="p-5">
              <div className="mb-2 flex items-center">
                <h2 className="flex-1 text-lg font-semibold">Mentor Notes</h2>
                {comment === null && (
                  <button
                    type="button"
                    onClick={() => setComment(i.mentorComment ?? "")}
                    className="text-sm font-semibold text-pink-600 hover:underline"
                  >
                    ✎ Edit note
                  </button>
                )}
              </div>
              {comment !== null ? (
                <>
                  <textarea
                    rows={5}
                    className={inputCls}
                    value={cm}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="How is this intern doing? Goes into the HR summary."
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <Btn variant="ghost" onClick={() => setComment(null)}>
                      Cancel
                    </Btn>
                    <Btn onClick={saveComment}>Save note</Btn>
                  </div>
                </>
              ) : (
                <p className="whitespace-pre-line rounded-xl bg-[#fbf6fa] p-3 text-sm leading-relaxed text-slate-700">
                  {i.mentorComment ||
                    "No note yet. It also goes into the HR summary."}
                </p>
              )}
            </Card>
          </div>
        </>
      )}

      {tab === "tasks" && (
        <Card className="p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{name}&apos;s Tasks</h2>
              <p className="text-[13px] text-slate-500">
                Manage assigned tasks, track progress and review submissions.
              </p>
            </div>
            <button
              type="button"
              onClick={assign}
              className="min-h-[40px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
            >
              + Assign task
            </button>
          </div>
          <div className="-mx-1 overflow-x-auto px-1">
            <div className="grid min-w-[860px] grid-cols-4 gap-3">
              {cols.map(([label, items, dot]) => (
                <div
                  key={label}
                  className={`flex min-h-[320px] flex-col gap-2 rounded-2xl border-[1.5px] p-3 ${label === "In review" ? "border-pink-200 bg-[#fdf2f8]" : label === "Done" ? "border-green-200 bg-[#effaf3]" : "border-[#ece6f2] bg-[#f7f4fa]"}`}
                >
                  <div className="flex items-center gap-2 border-b border-[#e9e2f0] px-1 pb-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                    <b className="text-sm font-semibold">{label}</b>
                    <span className="ml-auto rounded-full bg-white px-2 text-xs text-[#4b4769]">
                      {items.length}
                    </span>
                  </div>
                  {items.slice(0, label === "Done" ? 6 : 50).map((t) => {
                    const ck = t.checklist ?? [];
                    const pc = ck.length
                      ? Math.round(
                          (ck.filter((c) => c.done).length / ck.length) * 100,
                        )
                      : t.status === "Complete"
                        ? 100
                        : 0;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          t.status === "In Review"
                            ? router.push(`/interns/review/${t.id}`)
                            : openTask(t)
                        }
                        className="flex flex-col gap-1.5 rounded-xl border border-[#ece6f0] bg-white px-3 py-2.5 text-left hover:border-pink-300"
                      >
                        <span
                          className={`text-sm font-semibold leading-snug ${t.status === "Complete" ? "text-slate-500" : ""}`}
                        >
                          {t.title}
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {t.projectId && (
                            <span className="rounded bg-pink-50 px-1.5 py-0.5 font-bold text-pink-700">
                              {
                                db.projects.find((p) => p.id === t.projectId)
                                  ?.name
                              }
                            </span>
                          )}
                          {t.status === "Complete" && t.quality ? (
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${QCLS[t.quality]}`}
                            >
                              {t.quality}
                            </span>
                          ) : (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5">
                              {t.priority}
                            </span>
                          )}
                          {t.status === "On Hold" && (
                            <span className="font-semibold text-amber-700">
                              On hold
                            </span>
                          )}
                        </span>
                        {ck.length > 0 && (
                          <span className="flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="h-1.5 flex-1 rounded-full bg-slate-100">
                              <span
                                className="block h-1.5 rounded-full bg-pink-500"
                                style={{ width: `${pc}%` }}
                              />
                            </span>
                            ☑ {ck.filter((c) => c.done).length}/{ck.length}
                          </span>
                        )}
                        <span className="flex items-center text-[11px] text-slate-500">
                          {t.status === "Complete"
                            ? `Done ${fmt(t.completedAt)}`
                            : t.dueDate
                              ? `Due ${fmt(t.dueDate)}`
                              : "No due date"}
                          {t.status === "In Review" && (
                            <span className="ml-auto font-bold text-pink-700">
                              Review →
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                  {!items.length && (
                    <p className="rounded-xl border border-dashed border-[#e3dcea] px-3 py-6 text-center text-xs text-slate-400">
                      {label === "In review"
                        ? "Tasks submitted for review show here."
                        : "Nothing here."}
                    </p>
                  )}
                  {label === "Done" && items.length > 6 && (
                    <span className="text-center text-xs text-slate-500">
                      + {items.length - 6} more completed
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
          <details className="mt-4 rounded-xl border border-[#efe9f3]">
            <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium text-slate-700">
              All tasks as a list ({ts.length})
            </summary>
            <ul className="divide-y divide-[#f4eef3] border-t border-[#f4eef3]">
              {[...ts.filter((t) => t.status !== "Complete"), ...st.done].map(
                (t) => (
                  <TaskRow key={t.id} task={t} />
                ),
              )}
            </ul>
          </details>
        </Card>
      )}

      {tab === "onboarding" && (
        <Card className="pt-1">
          <div className="flex items-center justify-between pt-3">
            <p className="text-sm text-slate-600">
              {o.done} of {o.total} required documents done
            </p>
            <Link
              href="/interns/onboarding"
              className="text-sm text-slate-500 hover:text-slate-900"
            >
              Manage documents →
            </Link>
          </div>
          {o.total ? (
            ONB_STAGES.map((stg) => {
              const docs = db.onboarding.filter(
                (d) => d.stage === stg && d.required && docFor(d, i),
              );
              if (!docs.length) return null;
              return (
                <div key={stg}>
                  <p className="mb-1 mt-3 text-xs font-semibold text-slate-500">
                    {stg}
                  </p>
                  <ul>
                    {docs.map((d) => {
                      const on = doneSet.has(d.id);
                      const byIntern =
                        !i.checklist?.[d.id] && !!prog?.onboarding?.[d.id];
                      return (
                        <li key={d.id}>
                          <label className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-pink-50/60">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={(e) => toggle(d.id, e.target.checked)}
                              className="h-4 w-4 accent-pink-600"
                            />
                            <span
                              className={`text-sm ${on ? "text-slate-400 line-through" : ""}`}
                            >
                              {d.title}
                            </span>
                            {byIntern && (
                              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                                Ticked by {name}
                              </span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })
          ) : (
            <Empty>No required documents yet.</Empty>
          )}
        </Card>
      )}

      {tab === "access" && <PortalAccessTab i={i} />}

      {tab === "performance" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Seg
              label="Period"
              value={period}
              onChange={setPeriod}
              options={
                [
                  ["all", "Whole internship"],
                  ["month", "This month"],
                  ["30", "Last 30 days"],
                ] as const
              }
              accent
            />
            <Link
              href={`/interns/${i.id}/report`}
              className="ml-auto flex min-h-[40px] items-center rounded-xl bg-[#1e1b3a] px-4 text-sm font-medium text-white"
            >
              ↓ Summary for HR (PDF)
            </Link>
          </div>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Tasks completed"
              value={ps.done.length}
              sub={`${st.all.length} assigned in total`}
              tone="text-green-700"
            />
            <Kpi
              label="On time"
              value={ps.onTimePct === null ? "—" : `${ps.onTimePct}%`}
              sub={ps.timedN ? `${ps.onTimeN} of ${ps.timedN}` : "No due dates"}
              tone="text-violet-800"
            />
            <Kpi
              label="Avg. time to finish"
              value={ps.avgDays === null ? "—" : ps.avgDays}
              sub="days, start → hand-in"
              tone="text-amber-700"
            />
            <Kpi
              label="Sent back"
              value={ps.done.reduce((n, t) => n + (t.sentBack ?? 0), 0)}
              sub="times, on completed tasks"
              tone="text-rose-700"
            />
          </section>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="min-w-0 p-5">
              <h2 className="mb-3 text-lg font-semibold">
                Tasks completed per week
              </h2>
              <WeekBars weeks={weeks} height="h-48" />
            </Card>
            <Card className="min-w-0 p-5">
              <h2 className="mb-3 text-lg font-semibold">Review quality</h2>
              {qTotal ? (
                <ul className="space-y-3">
                  {[...ps.quality].reverse().map(([q, n]) => (
                    <li
                      key={q}
                      className="grid grid-cols-[90px_minmax(0,1fr)_24px] items-center gap-3 text-sm"
                    >
                      <span>{q}</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-[#f4f2f8]">
                        <span
                          className={`block h-full rounded-full ${q === "Excellent" ? "bg-green-600" : q === "Good" ? "bg-violet-700" : "bg-amber-500"}`}
                          style={{ width: `${(n / qTotal) * 100}%` }}
                        />
                      </span>
                      <b className="text-right">{n}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">
                  No ratings yet. You rate a task when you mark it complete on
                  the review page.
                </p>
              )}
            </Card>
          </div>
          <Card className="min-w-0 px-0 pb-2 pt-5">
            <h2 className="mb-3 px-5 text-lg font-semibold">Completed tasks</h2>
            {ps.done.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="bg-[#faf8fc] text-left text-xs text-slate-500">
                      <th className="px-5 py-2.5 font-medium">Task</th>
                      <th className="px-2 py-2.5 font-medium">Module</th>
                      <th className="px-2 py-2.5 font-medium">Done</th>
                      <th className="px-2 py-2.5 font-medium">On time</th>
                      <th className="px-5 py-2.5 font-medium">Quality</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ps.done
                      .slice()
                      .sort((a, b) =>
                        (a.completedAt || "").localeCompare(
                          b.completedAt || "",
                        ),
                      )
                      .map((t) => {
                        const ot = onTime(t);
                        return (
                          <tr key={t.id} className="border-t border-[#f4eef3]">
                            <td className="px-5 py-2.5">
                              <button
                                onClick={() => openTask(t)}
                                className="text-left hover:underline"
                              >
                                {t.title}
                              </button>
                            </td>
                            <td className="px-2 py-2.5 text-slate-600">
                              {subLabel(db.projects, t) ||
                                db.projects.find((p) => p.id === t.projectId)
                                  ?.name ||
                                "—"}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              {fmt(t.completedAt)}
                            </td>
                            <td className="px-2 py-2.5">
                              {ot === null ? (
                                <span className="text-slate-300">—</span>
                              ) : ot ? (
                                <span className="text-green-700">Yes</span>
                              ) : (
                                <span className="font-medium text-red-600">
                                  Late
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-2.5">
                              {t.quality ? (
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${QCLS[t.quality]}`}
                                >
                                  {t.quality}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No completed tasks in this period.</Empty>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Mentor comments</h2>
            <p className="mb-2 text-xs text-slate-500">
              Goes into the HR summary.
            </p>
            <textarea
              rows={4}
              className={inputCls}
              value={cm}
              onChange={(e) => setComment(e.target.value)}
              placeholder={`e.g. Quick learner who asks good questions. Next focus: writing tests.`}
            />
            <div className="mt-2 flex justify-end">
              <Btn
                disabled={
                  comment === null || comment === (i.mentorComment ?? "")
                }
                onClick={async () => {
                  await patch("interns", i.id, { mentorComment: cm.trim() });
                  setComment(null);
                  toast("Comment saved");
                }}
              >
                Save comment
              </Btn>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

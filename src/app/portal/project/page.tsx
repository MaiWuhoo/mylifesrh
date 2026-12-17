"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { MilestoneTimeline } from "@/components/milestoneTimeline";
import { pcard, PHead, PI, PSvg } from "@/components/portal/layout";
import { usePortal } from "@/components/portal/PortalProvider";
import { daysLeft, safeUrl, today } from "@/lib/format";
import { addDaysFrom } from "@/lib/portal";

const GROUP_CHIP: Record<string, string> = {
  Documentation: "bg-pink-100 text-pink-800",
  Code: "bg-slate-200 text-slate-800",
  Environment: "bg-violet-100 text-violet-800",
  Design: "bg-orange-100 text-orange-800",
  Communication: "bg-indigo-100 text-indigo-800",
  Other: "bg-[#f1eef6] text-[#4b4769]",
};
const PHASE: Record<string, string> = {
  Live: "bg-green-500 text-white",
  Development: "bg-sky-500 text-white",
  "Testing/UAT": "bg-amber-400 text-[#1e1b3a]",
  Maintenance: "bg-teal-500 text-white",
  Planning: "bg-white/20 text-white",
  "On Hold": "bg-white/20 text-white",
};

export default function PortalProject() {
  const { view, tasks, href } = usePortal();
  const qs = useSearchParams();
  const [pick, setPick] = useState(qs.get("p") ?? "");
  const [ms, setMs] = useState<string | null>(null);
  if (!view) return null;
  if (!view.projects.length)
    return (
      <div className={`${pcard} mx-auto mt-10 max-w-md text-center`}>
        <h1 className="text-xl font-semibold">No project yet</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your mentor hasn&apos;t put you on a project. Ask {view.mentorName}{" "}
          which one you&apos;ll join.
        </p>
      </div>
    );

  const P = view.projects.find((p) => p.id === pick) ?? view.projects[0];
  const mine = tasks.filter((t) => t.projectId === P.id);
  const myOpen = mine.filter((t) => t.status !== "Complete");
  const total = P.counts.done + P.counts.prog + P.counts.todo;
  const pct = total ? Math.round((P.counts.done / total) * 100) : 0;
  const quick = P.links
    .filter(
      (l) =>
        l.group === "Environment" ||
        l.group === "Code" ||
        /swagger|api doc/i.test(l.name),
    )
    .slice(0, 3);
  const team = view.team.filter((m) => m.projectIds.includes(P.id));
  const groups = [...new Set(P.links.map((l) => l.group || "Other"))];
  const t0 = today(),
    until = addDaysFrom(t0, 21);
  const upcoming = [
    ...myOpen
      .filter((t) => t.dueDate && t.dueDate >= t0 && t.dueDate <= until)
      .map((t) => ({
        id: t.id,
        date: t.dueDate!,
        t: t.title,
        sub: "Your task due",
        kind: "due",
      })),
    ...view.events
      .filter(
        (e) =>
          e.date >= t0 &&
          e.date <= until &&
          (!e.projectId || e.projectId === P.id),
      )
      .map((e) => ({
        id: e.id,
        date: e.date,
        t: e.title,
        sub: [e.type, e.time].filter(Boolean).join(" · "),
        kind: "ev",
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  return (
    <div className="space-y-5">
      {view.projects.length > 1 && (
        <section
          aria-label="Your projects"
          className="flex flex-wrap items-center gap-3"
        >
          <span className="text-sm font-medium text-[#4b4769]">
            Your projects
          </span>
          {view.projects.map((p) => {
            const on = p.id === P.id;
            const open = tasks.filter(
              (t) => t.projectId === p.id && t.status !== "Complete",
            ).length;
            return (
              <button
                key={p.id}
                aria-pressed={on}
                onClick={() => setPick(p.id)}
                className={`flex flex-col items-start rounded-xl border px-4 py-2 text-left ${on ? "border-teal-600 bg-white ring-2 ring-teal-100" : "border-[#e3efec] bg-white/70 hover:bg-white"}`}
              >
                <b className="text-sm">{p.name}</b>
                <span className="text-xs text-slate-500">
                  {p.role || "Intern"} · {open} open
                </span>
              </button>
            );
          })}
        </section>
      )}

      <section className="relative overflow-hidden rounded-[20px] bg-[#1e1b3a] p-6 text-white sm:p-8">
        <svg
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3 opacity-80"
          aria-hidden="true"
        >
          <circle cx="520" cy="40" r="140" fill="#7c3aed" fillOpacity=".35" />
          <circle cx="600" cy="170" r="110" fill="#14b8a6" fillOpacity=".25" />
          <path
            d="M0 170 C120 120 220 190 330 150 S520 60 600 70"
            fill="none"
            stroke="#2dd4bf"
            strokeOpacity=".7"
            strokeWidth="2"
          />
        </svg>
        <div className="relative flex flex-wrap items-start gap-4">
          <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-teal-500">
            <PSvg d={PI.code} className="h-7 w-7 text-white" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold">{P.name}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PHASE[P.phase] ?? "bg-white/20 text-white"}`}
              >
                {P.phase}
              </span>
            </span>
            <p className="mt-1 text-[15px] text-[#d4d0ee]">
              Your role:{" "}
              <b className="text-white">{P.role || view.role || "Intern"}</b>
            </p>
          </div>
          {quick.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {quick.map((l) => (
                <a
                  key={l.id}
                  href={safeUrl(l.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-medium text-[#1e1b3a] hover:bg-teal-50"
                >
                  <PSvg d={PI.ext} className="h-4 w-4 text-teal-700" />
                  {l.name}
                </a>
              ))}
            </div>
          )}
        </div>
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Live", P.versionLive || "—", "version"],
            ["Staging", P.versionStaging || "—", "version"],
            [
              "Your open tasks",
              String(myOpen.length),
              `${mine.length - myOpen.length} done`,
            ],
            ["Team", String(team.length + 2), "you, mentor, interns"],
          ].map(([k, v, s]) => (
            <div
              key={k}
              className="rounded-2xl bg-white px-4 py-3 text-[#1e1b3a]"
            >
              <span className="block text-xs text-slate-500">{k}</span>
              <b className="block truncate font-mono text-lg" title={v}>
                {v}
              </b>
              <span className="text-[11px] text-slate-500">{s}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section className={`${pcard} flex flex-wrap items-center gap-6`}>
            <div className="min-w-[240px] flex-1">
              <PHead
                icon={PI.chart}
                title="Project progress"
                sub="Complete ÷ all tasks except Backlog, whole team"
                right={
                  <span className="text-sm">
                    Overall <b className="text-lg">{pct}%</b>
                  </span>
                }
              />
              <div className="flex h-2.5 overflow-hidden rounded-full bg-[#eef2f1]">
                <span
                  className="bg-violet-700"
                  style={{
                    width: `${total ? (P.counts.done / total) * 100 : 0}%`,
                  }}
                />
                <span
                  className="bg-violet-300"
                  style={{
                    width: `${total ? (P.counts.prog / total) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="mt-2 flex flex-wrap gap-4 text-sm">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-700" />
                  Completed <b>{P.counts.done}</b>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-300" />
                  In progress <b>{P.counts.prog}</b>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#dfe7e5]" />
                  To do <b>{P.counts.todo}</b>
                </span>
              </p>
            </div>
          </section>

          {(P.milestones?.length ?? 0) > 0 &&
            (() => {
              const list = P.milestones!;
              const sel = list.find((m) => m.id === ms);
              const doneN = list.filter((m) => m.status === "Completed").length;
              const mineIn = sel
                ? mine.filter((t) => t.milestoneId === sel.id)
                : [];
              return (
                <section className={pcard}>
                  <PHead
                    icon={PI.cal}
                    title="Project timeline"
                    sub={`${list[0].version ? `Ver ${list[0].version} · ` : ""}Where the project is heading. Tap a milestone to see your tasks in it.`}
                    right={
                      <span className="text-sm">
                        <b className="text-lg">{doneN}</b> of {list.length} done
                      </span>
                    }
                  />
                  <MilestoneTimeline
                    items={list}
                    accent="teal"
                    selected={ms}
                    onSelect={(id) => setMs((x) => (x === id ? null : id))}
                  />
                  {sel && (
                    <div className="mt-3 rounded-xl bg-[#f6f9f8] p-3">
                      <p className="text-sm font-semibold">{sel.title}</p>
                      {sel.notes && (
                        <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">
                          {sel.notes}
                        </p>
                      )}
                      {mineIn.length ? (
                        <ul className="mt-2 space-y-1">
                          {mineIn.map((t) => (
                            <li key={t.id}>
                              <Link
                                href={href("/portal/tasks")}
                                className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm hover:bg-teal-50"
                              >
                                <span className="min-w-0 truncate">
                                  {t.title}
                                </span>
                                <span className="flex-none text-xs text-slate-500">
                                  {t.status}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-sm text-slate-500">
                          None of your tasks are in this milestone.
                        </p>
                      )}
                    </div>
                  )}
                </section>
              );
            })()}

          <section className={pcard}>
            <PHead
              icon={PI.link}
              title="Project links"
              sub={
                P.links.length
                  ? "Docs, code and environments for this project"
                  : undefined
              }
            />
            {P.links.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {groups.map((g) => (
                  <div
                    key={g}
                    className="min-w-0 rounded-2xl border border-[#e3efec] p-3"
                  >
                    <span
                      className={`mb-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${GROUP_CHIP[g] ?? GROUP_CHIP.Other}`}
                    >
                      {g}
                    </span>
                    <ul className="space-y-1">
                      {P.links
                        .filter((l) => (l.group || "Other") === g)
                        .map((l) => (
                          <li key={l.id}>
                            <a
                              href={safeUrl(l.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 rounded-xl bg-[#f6f9f8] px-3 py-2 hover:bg-teal-50"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">
                                  {l.name}
                                </span>
                                {l.notes && (
                                  <span className="block truncate text-xs text-slate-500">
                                    {l.notes}
                                  </span>
                                )}
                              </span>
                              <PSvg
                                d={PI.ext}
                                className="h-4 w-4 text-teal-700"
                              />
                            </a>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No links shared yet.</p>
            )}
          </section>

          <section className={`${pcard} px-0 pb-2`}>
            <div className="px-5">
              <PHead
                icon={PI.layers}
                title="Modules"
                right={
                  <span className="hidden text-xs text-slate-500 sm:inline">
                    Epic · UI (frontend) · API (backend)
                  </span>
                }
              />
            </div>
            {P.modules.length ? (
              <ul className="divide-y divide-[#eef2f1]">
                {P.modules.map((m) => {
                  const mp = m.total ? Math.round((m.done / m.total) * 100) : 0;
                  return (
                    <li key={m.id} className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <b className="min-w-0 flex-1 text-[15px]">{m.name}</b>
                        {m.total > 0 ? (
                          <span className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-[#eef2f1]">
                              <span
                                className={`block h-full rounded-full ${mp === 100 ? "bg-green-600" : "bg-violet-700"}`}
                                style={{ width: `${mp}%` }}
                              />
                            </span>
                            <b className="text-[#1e1b3a]">{mp}%</b> · {m.done}/
                            {m.total} tasks
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            No tasks linked
                          </span>
                        )}
                      </div>
                      <ul className="mt-2 space-y-1.5">
                        {m.subs.map((s) => (
                          <li
                            key={s.id}
                            className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f6f9f8] px-3 py-2"
                          >
                            <span className="min-w-0 flex-1 text-sm">
                              {s.name || m.name}
                            </span>
                            {(
                              [
                                ["Epic", s.epic],
                                ["UI", s.frontend],
                                ["API", s.backend],
                              ] as const
                            ).map(([k, u]) =>
                              safeUrl(u) ? (
                                <a
                                  key={k}
                                  href={safeUrl(u)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-[#cfe8e2] hover:bg-teal-50"
                                >
                                  {k} ↗
                                </a>
                              ) : (
                                <span
                                  key={k}
                                  title="Not added yet"
                                  className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-300 ring-1 ring-[#eef2f1]"
                                >
                                  {k}
                                </span>
                              ),
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 pb-3 text-sm text-slate-500">
                No modules yet.
              </p>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <section className={pcard}>
            <PHead icon={PI.users} title="Team" />
            <ul className="space-y-3">
              <li className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1e1b3a] text-sm font-bold text-white">
                  {view.mentorName.charAt(0).toUpperCase()}
                </span>
                <span>
                  <b className="block text-sm">{view.mentorName}</b>
                  <span className="text-xs text-slate-500">Mentor</span>
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-600 text-sm font-bold text-white">
                  {view.short.charAt(0).toUpperCase()}
                </span>
                <span>
                  <b className="block text-sm">
                    {view.short}{" "}
                    <span className="font-normal text-slate-500">(you)</span>
                  </b>
                  <span className="text-xs text-slate-500">
                    {P.role || view.role || "Intern"}
                  </span>
                </span>
              </li>
              {team.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">
                    {m.name.charAt(0).toUpperCase()}
                  </span>
                  <span>
                    <b className="block text-sm">{m.name}</b>
                    <span className="text-xs text-slate-500">
                      {m.roles[P.id] || m.role || "Intern"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className={pcard}>
            <PHead
              icon={PI.cal}
              title="Upcoming"
              sub="Next 3 weeks"
              right={
                <Link
                  href={href("/portal/calendar")}
                  className="text-sm font-medium text-teal-700 hover:underline"
                >
                  Calendar →
                </Link>
              }
            />
            {upcoming.length ? (
              <ul className="divide-y divide-[#eef2f1]">
                {upcoming.map((u) => {
                  const d = new Date(u.date + "T00:00:00");
                  const l = daysLeft(u.date)!;
                  return (
                    <li
                      key={u.kind + u.id}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <span
                        className={`w-11 flex-none rounded-lg py-1 text-center leading-tight ${u.kind === "due" ? "bg-teal-50 text-teal-800" : "bg-violet-50 text-violet-800"}`}
                      >
                        <b className="block text-lg">{d.getDate()}</b>
                        <span className="text-[10px] uppercase">
                          {d.toLocaleDateString("en-GB", { month: "short" })}
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {u.t}
                        </span>
                        <span className="text-xs text-slate-500">
                          {u.sub}
                          {l <= 1 ? ` · ${l === 0 ? "today" : "tomorrow"}` : ""}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">
                Nothing in the next 3 weeks.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CurrentTimeline } from "@/components/milestones";
import {
  //DeploymentTab,
  OverviewTab,
  ProjectHero,
  TeamTab,
} from "@/components/projectTabs";
import { DocsTab, ModulesTab, TasksTab } from "@/components/projectWork";
import { pcard } from "@/components/portal/layout";
import { usePortal } from "@/components/portal/PortalProvider";
import { DataCtx, type DataState } from "@/components/providers/DataProvider";
import { RoCtx } from "@/components/providers/ReadOnly";
import {
  COLLECTIONS,
  type CalEvent,
  type Db,
  type Intern,
  type MentorProfile,
} from "@/lib/types";

const TABS: [string, string][] = [
  ["overview", "Overview"],
  ["modules", "Modules"],
  ["tasks", "Tasks"],
  ["docs", "Documentation"],
  // ["deploy", "Deployment"],
  ["team", "Team"],
];
const readOnly = async () => {
  throw new Error("Read only");
};

/** The intern's project page: the same screens as yours, read only and in teal. */
export default function PortalProject() {
  const { view } = usePortal();
  const qs = useSearchParams();
  const [pick, setPick] = useState(qs.get("p") ?? "");
  const [tab, setTab] = useState("overview");
  useEffect(() => {
    const t = qs.get("tab");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (t && TABS.some(([k]) => k === t)) setTab(t);
  }, [qs]);
  const goTab = (t: string) => {
    setTab(t);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("tab", t);
      window.history.replaceState(null, "", u.toString());
    } catch {}
  };

  const P = view?.projects.find((p) => p.id === pick) ?? view?.projects[0];
  const state = useMemo<DataState | null>(() => {
    if (!view || !P?.full) return null;
    const f = P.full;
    const db = Object.fromEntries(
      COLLECTIONS.map((c) => [c, []]),
    ) as unknown as Db;
    db.projects = [f.project];
    db.tasks = f.tasks;
    db.interns = f.people.map(
      (x) =>
        ({
          ...x,
          university: "",
          course: "",
          email: "",
          notes: "",
          checklist: {},
        }) as Intern,
    );
    db.events = view.events.map(
      (e) =>
        ({
          id: e.id,
          title: e.title,
          date: e.date,
          time: e.time,
          type: e.type,
          projectId: e.projectId,
          notes: e.notes,
        }) as CalEvent,
    );
    db.profile = [
      {
        id: "mentor",
        name: view.mentorName,
        title: view.mentor?.title ?? "",
        email: view.mentor?.email ?? "",
        phone: view.mentor?.phone ?? "",
      } as MentorProfile,
    ];
    return {
      db,
      ready: true,
      error: null,
      store: null as unknown as DataState["store"],
      demo: false,
      add: readOnly,
      patch: readOnly,
      del: readOnly,
      resetDemo: async () => {},
    };
  }, [view, P]);

  if (!view) return null;
  if (!P)
    return (
      <div className={`${pcard} mx-auto mt-10 max-w-md text-center`}>
        <h1 className="text-xl font-semibold">No project yet</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your mentor hasn&apos;t put you on a project. Ask {view.mentorName}{" "}
          which one you&apos;ll join.
        </p>
      </div>
    );
  if (!state)
    return (
      <div className={`${pcard} mx-auto mt-10 max-w-md text-center`}>
        <h1 className="text-xl font-semibold">{P.name}</h1>
        <p className="mt-2 text-sm text-slate-600">
          The project page is being updated. It shows up the next time{" "}
          {view.mentorName} opens OrvexaPath.
        </p>
      </div>
    );

  const p = state.db.projects[0];
  const save = async () => {};
  return (
    <RoCtx.Provider value={{ on: true, me: view.internId, base: "/portal" }}>
      <DataCtx.Provider value={state}>
        <div className="theme-teal space-y-4">
          {view.projects.length > 1 && (
            <div
              role="group"
              aria-label="Your projects"
              className="flex flex-wrap gap-2"
            >
              {view.projects.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={x.id === P.id}
                  onClick={() => setPick(x.id)}
                  className={`min-h-[38px] rounded-full px-4 text-sm font-semibold ${x.id === P.id ? "bg-teal-600 text-white" : "border border-[#e3efec] bg-white text-[#1e1b3a]"}`}
                >
                  {x.name}
                </button>
              ))}
            </div>
          )}
          <ProjectHero
            p={p}
            members={state.db.interns.length + 1}
            roleLabel={P.role}
          />
          <div
            role="tablist"
            aria-label="Project"
            className="flex gap-1 overflow-x-auto rounded-2xl border border-[#e3efec] bg-white px-2"
          >
            {TABS.map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => goTab(k)}
                className={`-mb-px flex min-h-[48px] items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 text-sm font-semibold ${tab === k ? "border-teal-600 text-teal-700" : "border-transparent text-slate-600 hover:text-[#1e1b3a]"}`}
              >
                {l}
                {k === "team" && (
                  <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">
                    {state.db.interns.length + 1}
                  </span>
                )}
              </button>
            ))}
          </div>
          {tab === "overview" && (
            <OverviewTab
              p={p}
              goTab={goTab}
              timeline={
                <CurrentTimeline
                  items={P.milestones ?? []}
                  onOpen={() => goTab("tasks")}
                />
              }
            />
          )}
          {tab === "modules" && <ModulesTab p={p} save={save} />}
          {tab === "tasks" && <TasksTab p={p} />}
          {tab === "docs" && <DocsTab p={p} save={save} />}
          {/* {tab === "deploy" && <DeploymentTab p={p} save={save} />} */}
          {tab === "team" && <TeamTab p={p} save={save} />}
        </div>
      </DataCtx.Provider>
    </RoCtx.Provider>
  );
}

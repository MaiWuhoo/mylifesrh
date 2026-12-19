"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { fmt, isActive } from "@/lib/format";
import { nextMilestone } from "@/lib/milestones";
import { C } from "@/lib/styles";
import { PHASES, ROLES, type Project } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { FormActions } from "./tasks";
import { Badge, Field, inputCls } from "./ui";

export const sortProjects = (ps: Project[]) =>
  [...ps].sort((a, b) =>
    a.role === b.role
      ? a.name.localeCompare(b.name)
      : a.role === "PIC"
        ? -1
        : 1,
  );

export function ProjectCard({ project: p }: { project: Project }) {
  const { db } = useData();
  const ts = db.tasks.filter((t) => t.projectId === p.id);
  const open = ts.filter(isActive).length;
  const hold = ts.filter((t) => t.status === "On Hold").length;
  const nm = nextMilestone(p, db.tasks);
  return (
    <Link
      href={`/projects/${p.id}`}
      className="group flex flex-col gap-3 rounded-xl border border-pink-100 bg-white p-4 shadow-sm transition hover:border-pink-300 hover:shadow-md hover:shadow-pink-100"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold group-hover:underline">{p.name}</span>
        <Badge className={C.phase[p.phase]}>{p.phase}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={C.role[p.role]}>{p.role}</Badge>
        <span className="text-xs text-slate-500">
          {open} active task{open === 1 ? "" : "s"}
          {hold ? ` · ${hold} on hold` : ""}
        </span>
      </div>
      {nm && (
        <p className="text-sm">
          <span className="text-slate-500">Next: </span>
          {nm.title}
          {nm.date && <span className="text-slate-500"> · {fmt(nm.date)}</span>}
        </p>
      )}
      {p.blocker && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          ⚠ {p.blocker}
        </p>
      )}
      <p className="mt-auto border-t border-slate-100 pt-2 text-xs text-slate-500">
        {p.modules.length} module{p.modules.length === 1 ? "" : "s"} · View
        details →
      </p>
    </Link>
  );
}

type ProjectFields = Pick<
  Project,
  | "name"
  | "fullName"
  | "role"
  | "phase"
  | "versionLive"
  | "versionStaging"
  | "nextMilestone"
  | "milestoneDate"
  | "blocker"
>;

export function useProjectForm() {
  const { add, patch } = useData();
  const { openModal, closeModal, toast } = useUi();
  return (p?: Project, onDelete?: () => void) =>
    openModal(
      <ProjectForm
        p={p}
        onCancel={closeModal}
        onDelete={onDelete}
        onSave={async (d) => {
          if (p) await patch("projects", p.id, d);
          else
            await add("projects", { ...d, links: [], modules: [], creds: [] });
          closeModal();
          toast(p ? "Saved" : "Project added");
        }}
      />,
      { title: p ? "Edit project" : "New project" },
    );
}

function ProjectForm({
  p,
  onSave,
  onCancel,
  onDelete,
}: {
  p?: Project;
  onSave: (d: ProjectFields) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState<ProjectFields>({
    name: p?.name ?? "",
    fullName: p?.fullName ?? "",
    role: p?.role ?? "PIC",
    phase: p?.phase ?? "Planning",
    versionLive: p?.versionLive ?? "",
    versionStaging: p?.versionStaging ?? "",
    nextMilestone: p?.nextMilestone ?? "",
    milestoneDate: p?.milestoneDate ?? "",
    blocker: p?.blocker ?? "",
  });
  const set = <K extends keyof ProjectFields>(k: K, v: ProjectFields[K]) =>
    setF((s) => ({ ...s, [k]: v }));
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave({
        ...f,
        name: f.name.trim(),
        milestoneDate: f.milestoneDate || null,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Project name">
        <input
          className={inputCls}
          required
          autoFocus
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>
      <Field label="Full name (optional)">
        <input
          className={inputCls}
          placeholder="e.g. Operations Control System"
          value={f.fullName ?? ""}
          onChange={(e) => set("fullName", e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Role">
          <select
            className={inputCls}
            value={f.role}
            onChange={(e) => set("role", e.target.value as Project["role"])}
          >
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select
            className={inputCls}
            value={f.phase}
            onChange={(e) => set("phase", e.target.value as Project["phase"])}
          >
            {PHASES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Version Live">
          <input
            className={inputCls}
            placeholder="e.g. v3.2.0"
            value={f.versionLive}
            onChange={(e) => set("versionLive", e.target.value)}
          />
        </Field>
        <Field label="Version Staging">
          <input
            className={inputCls}
            placeholder="e.g. v5.4.32"
            value={f.versionStaging}
            onChange={(e) => set("versionStaging", e.target.value)}
          />
        </Field>
        <Field
          label={
            <>
              Next milestone{" "}
              <span className="font-normal text-slate-400">
                (used only when the project has no timeline)
              </span>
            </>
          }
        >
          <input
            className={inputCls}
            value={f.nextMilestone}
            onChange={(e) => set("nextMilestone", e.target.value)}
          />
        </Field>
        <Field label="Milestone date">
          <input
            type="date"
            className={inputCls}
            value={f.milestoneDate ?? ""}
            onChange={(e) => set("milestoneDate", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Blocker / issue">
        <textarea
          rows={2}
          className={inputCls}
          value={f.blocker}
          onChange={(e) => set("blocker", e.target.value)}
        />
      </Field>
      <p className="text-xs text-slate-400">
        Project links, credentials and modules are managed on the project page.
      </p>
      <FormActions busy={busy} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function useVersionForm() {
  const { patch } = useData();
  const { openModal, closeModal, toast } = useUi();
  return (p: Project) =>
    openModal(
      <VersionForm
        p={p}
        onCancel={closeModal}
        onSave={async (d) => {
          await patch("projects", p.id, d);
          closeModal();
          toast("Version updated");
        }}
      />,
      { title: "Update version" },
    );
}
function VersionForm({
  p,
  onSave,
  onCancel,
}: {
  p: Project;
  onSave: (d: Pick<Project, "versionLive" | "versionStaging">) => Promise<void>;
  onCancel: () => void;
}) {
  const [live, setLive] = useState(p.versionLive);
  const [stg, setStg] = useState(p.versionStaging);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave({ versionLive: live.trim(), versionStaging: stg.trim() });
      }}
      className="space-y-3"
    >
      <p className="text-sm text-slate-600">{p.name}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Live">
          <input
            autoFocus
            className={`${inputCls} font-mono`}
            placeholder="e.g. v3.2.0"
            value={live}
            onChange={(e) => setLive(e.target.value)}
          />
        </Field>
        <Field label="Staging">
          <input
            className={`${inputCls} font-mono`}
            placeholder="e.g. v5.4.32"
            value={stg}
            onChange={(e) => setStg(e.target.value)}
          />
        </Field>
      </div>
      <FormActions onCancel={onCancel} />
    </form>
  );
}

export const VerChip = ({ v }: { v: string }) =>
  v ? (
    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
      {v}
    </code>
  ) : (
    <span className="text-xs text-slate-300">—</span>
  );

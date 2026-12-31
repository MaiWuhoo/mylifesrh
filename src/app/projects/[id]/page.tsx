"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { MilestoneSection } from "@/components/milestones";
import {
  //DeploymentTab,
  OverviewTab,
  ProjectHero,
  TeamTab,
} from "@/components/projectTabs";
import { DocsTab, ModulesTab, TasksTab } from "@/components/projectWork";
import { useProjectForm, useVersionForm } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { useVault } from "@/components/providers/VaultProvider";
import { SecretCell, VaultBar } from "@/components/secrets";

import {
  Badge,
  Btn,
  Card,
  Empty,
  Field,
  inputCls,
  UrlText,
} from "@/components/ui";
import { uid, onProject } from "@/lib/format";
import { C } from "@/lib/styles";
import { ENVS, type Credential, type Project } from "@/lib/types";
import { FormActions } from "@/components/tasks";

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (t) setTab(t);
  }, []);
  const goTab = (t: string) => {
    setTab(t);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("tab", t);
      window.history.replaceState(null, "", u.toString());
    } catch {}
  };
  const { db, patch, del } = useData();
  const { closeModal, toast, confirm } = useUi();
  const openProject = useProjectForm();
  const openVersion = useVersionForm();
  const p = db.projects.find((x) => x.id === id);

  if (!p)
    return (
      <Card>
        <Empty>
          Project not found.{" "}
          <Link href="/projects" className="underline">
            Back
          </Link>
        </Empty>
      </Card>
    );

  const save = (d: Partial<Project>) => patch("projects", p.id, d);
  const its = db.interns.filter(
    (i) => onProject(i, p.id) && i.status === "Active",
  );
  const clients = db.clients.filter((c) => c.projectId === p.id);

  const deleteProject = async () => {
    if (
      !(await confirm(
        <>
          Delete <b>{p.name}</b>? Linked tasks, events, interns and clients are
          kept but unlinked.
        </>,
      ))
    )
      return;
    for (const t of db.tasks.filter((x) => x.projectId === p.id))
      await patch("tasks", t.id, { projectId: null });
    for (const e of db.events.filter((x) => x.projectId === p.id))
      await patch("events", e.id, { projectId: null });
    for (const i of db.interns.filter((x) => onProject(x, p.id)))
      await patch("interns", i.id, {
        projectId: i.projectId === p.id ? null : i.projectId,
        moreProjects: (i.moreProjects ?? []).filter(
          (m) => m.projectId !== p.id,
        ),
      });
    for (const c of db.clients.filter((x) => x.projectId === p.id))
      await patch("clients", c.id, { projectId: null });
    for (const k of db.links.filter((x) => x.projectId === p.id))
      await patch("links", k.id, { projectId: null });
    await del("projects", p.id);
    closeModal();
    toast("Project deleted");
    router.push("/projects");
  };

  const TABS: [string, string][] = [
    ["overview", "Overview"],
    ["modules", "Modules"],
    ["tasks", "Tasks"],
    ["timeline", "Timeline"],
    ["docs", "Documentation"],
    // ["deploy", "Deployment"],
    ["team", "Team"],
    ["creds", "Credentials"],
  ];
  return (
    <div className="space-y-4">
      <nav className="text-sm text-slate-600">
        <Link href="/projects" className="hover:underline">
          Projects
        </Link>{" "}
        <span className="text-[#c4bfe3]">/</span>{" "}
        <b className="text-[#1e1b3a]">{p.name}</b>
      </nav>
      <ProjectHero
        p={p}
        members={its.length + 1}
        onEdit={() => openProject(p, deleteProject)}
        onVersion={() => openVersion(p)}
      />
      <div
        role="tablist"
        aria-label="Project"
        className="flex gap-1 overflow-x-auto rounded-2xl border border-[#efe9f3] bg-white px-2"
      >
        {TABS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => goTab(k)}
            className={`-mb-px flex min-h-[48px] items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 text-sm font-semibold ${tab === k ? "border-pink-600 text-pink-700" : "border-transparent text-slate-600 hover:text-[#1e1b3a]"}`}
          >
            {l}
            {k === "creds" && (
              <span className="rounded bg-violet-100 px-1.5 text-[10px] font-bold text-violet-700">
                Restricted
              </span>
            )}
            {k === "team" && (
              <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">
                {its.length + 1}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "overview" && <OverviewTab p={p} goTab={goTab} />}
      {tab === "timeline" && <MilestoneSection p={p} />}
      {/* {tab === "deploy" && <DeploymentTab p={p} save={save} />} */}
      {tab === "team" && <TeamTab p={p} save={save} />}

      {tab === "docs" && (
        <DocsTab p={p} save={save} onCreds={() => goTab("creds")} />
      )}
      {tab === "modules" && <ModulesTab p={p} save={save} />}
      {tab === "tasks" && <TasksTab p={p} />}
      {tab === "creds" && <CredSection p={p} save={save} />}

      {tab === "deploy" && clients.length > 0 && (
        <Link
          href={`/clients?project=${p.id}`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-100 bg-white p-4 shadow-sm hover:border-pink-300"
        >
          <div>
            <p className="font-semibold">Client / Deployment</p>
            <p className="text-sm text-slate-500">
              {clients.length} clients ·{" "}
              {clients.reduce((n, c) => n + c.zones.length, 0)} zones ·{" "}
              {clients.filter((c) => c.deployStatus === "DEPLOYED").length}{" "}
              deployed
            </p>
          </div>
          <span className="text-sm font-medium text-slate-700">
            Open Client Data →
          </span>
        </Link>
      )}
    </div>
  );
}

/* ------------------------------ credentials ------------------------------ */
function CredSection({
  p,
  save,
}: {
  p: Project;
  save: (d: Partial<Project>) => Promise<void>;
}) {
  const v = useVault();
  const { openModal, closeModal, toast, confirm } = useUi();
  const cs = [...p.creds].sort(
    (a, b) =>
      ENVS.indexOf(a.env as (typeof ENVS)[number]) -
      ENVS.indexOf(b.env as (typeof ENVS)[number]),
  );
  const setCred = (id: string, d: Partial<Credential>) =>
    save({ creds: p.creds.map((c) => (c.id === id ? { ...c, ...d } : c)) });

  const openCred = async (c?: Credential) => {
    if (!(await v.ensureUnlocked())) return;
    openModal(
      <CredForm
        cred={c}
        onCancel={closeModal}
        onDelete={
          c
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete the <b>{c.role}</b> credential?
                    </>,
                  )
                ) {
                  await save({ creds: p.creds.filter((x) => x.id !== c.id) });
                  closeModal();
                }
              }
            : undefined
        }
        onSave={async (d, pw) => {
          const secrets = { ...(c?.secrets ?? {}) };
          if (pw) secrets.password = await v.enc(pw);
          if (c) await setCred(c.id, { ...d, secrets });
          else
            await save({ creds: [...p.creds, { id: uid(), ...d, secrets }] });
          if (c) v.forget(`${c.id}:password`);
          closeModal();
          toast(c ? "Saved" : "Credential added");
        }}
      />,
      { title: c ? "Edit credential" : "New credential" },
    );
  };
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      toast("Username copied");
    } catch {
      toast("Browser blocked copy");
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Login Credentials</h2>
          <p className="text-xs text-slate-500">
            Login accounts for project environments. Passwords are encrypted
            with the same vault as Client Data.
          </p>
        </div>
        <Btn variant="outline" onClick={() => openCred()}>
          + Credential
        </Btn>
      </div>
      {cs.length > 0 && <VaultBar />}
      <Card className="overflow-hidden p-0">
        {cs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="bg-pink-50 text-left text-xs font-semibold text-slate-700">
                  <th className="px-3 py-2">Environment</th>
                  <th className="px-3 py-2">URL</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Username</th>
                  <th className="px-3 py-2">Password</th>
                  <th className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {cs.map((c) => (
                  <tr
                    key={c.id}
                    className="border-t border-slate-200 align-top"
                  >
                    <td className="px-3 py-2">
                      <Badge
                        className={
                          C.env[c.env] || "bg-slate-100 text-slate-700"
                        }
                      >
                        {c.env}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <UrlText href={c.url} />
                    </td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => openCred(c)}
                        className="text-left font-medium hover:underline"
                      >
                        {c.role}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <span className="font-mono text-xs">
                          {c.username || "—"}
                        </span>
                        {c.username && (
                          <button
                            onClick={() => copy(c.username)}
                            className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                          >
                            Copy
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <SecretCell
                        owner={c.id}
                        field="password"
                        label="Password"
                        value={c.secrets?.password}
                        onSave={(e) =>
                          setCred(c.id, {
                            secrets: { ...c.secrets, password: e },
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">
                      {c.notes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            No credentials yet. Click &quot;+ Credential&quot; to add one.
          </Empty>
        )}
      </Card>
      {p.creds.some((c) => c.env === "Production") && (
        <p className="text-xs text-amber-700">
          This includes Production credentials. Make sure your company policy
          allows storing them here.
        </p>
      )}
    </section>
  );
}

/* --------------------------------- forms --------------------------------- */
function CredForm({
  cred,
  onSave,
  onCancel,
  onDelete,
}: {
  cred?: Credential;
  onSave: (d: Omit<Credential, "id" | "secrets">, pw: string) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    env: cred?.env ?? "Staging",
    role: cred?.role ?? "",
    url: cred?.url ?? "",
    username: cred?.username ?? "",
    notes: cred?.notes ?? "",
  });
  const [pw, setPw] = useState("");
  const [vis, setVis] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(
        {
          env: f.env,
          role: f.role.trim(),
          url: f.url.trim(),
          username: f.username.trim(),
          notes: f.notes.trim(),
        },
        pw,
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Environment">
          <select
            className={inputCls}
            value={f.env}
            onChange={(e) => set("env", e.target.value)}
          >
            {ENVS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <Field label="Role">
          <input
            autoFocus
            required
            className={inputCls}
            placeholder="e.g. HR Admin"
            value={f.role}
            onChange={(e) => set("role", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Login URL">
        <input
          type="url"
          className={inputCls}
          placeholder="https://"
          value={f.url}
          onChange={(e) => set("url", e.target.value)}
        />
      </Field>
      <Field label="Username / email">
        <input
          autoComplete="off"
          className={inputCls}
          value={f.username}
          onChange={(e) => set("username", e.target.value)}
        />
      </Field>
      <Field label="Password">
        <input
          type={vis ? "text" : "password"}
          autoComplete="new-password"
          className={`${inputCls} font-mono`}
          placeholder={
            cred?.secrets?.password
              ? "•••••••• saved, leave blank to keep"
              : "Enter password"
          }
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
      </Field>
      <label className="flex items-center gap-2 text-xs text-slate-500">
        <input
          type="checkbox"
          checked={vis}
          onChange={(e) => setVis(e.target.checked)}
          className="h-3.5 w-3.5 accent-pink-600"
        />{" "}
        Show while typing
      </label>
      <Field label="Notes">
        <input
          className={inputCls}
          placeholder="e.g. Tenant Alpha, reset every Monday"
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <FormActions busy={busy} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

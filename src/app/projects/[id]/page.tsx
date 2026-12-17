"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { MilestoneSection } from "@/components/milestones";
import { useProjectForm, useVersionForm } from "@/components/projects";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { useVault } from "@/components/providers/VaultProvider";
import { SecretCell, VaultBar } from "@/components/secrets";
import { FormActions, TaskRow, useTaskActions } from "@/components/tasks";
import {
  Badge,
  Btn,
  Card,
  Empty,
  Field,
  inputCls,
  LK,
  PageHead,
  SecHead,
  UrlText,
} from "@/components/ui";
import {
  daysLeft,
  fmt,
  isActive,
  overdue,
  plural,
  shortName,
  sortTasks,
  uid,
  onProject,
  roleOn,
} from "@/lib/format";
import { nextMilestone } from "@/lib/milestones";
import { C } from "@/lib/styles";
import {
  ENVS,
  PLINK_GROUPS,
  type Credential,
  type Module,
  type Project,
  type ProjectLink,
  type SubModule,
} from "@/lib/types";

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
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
  const ts = db.tasks.filter((t) => t.projectId === p.id).sort(sortTasks);
  const active = ts.filter(isActive);
  const its = db.interns.filter(
    (i) => onProject(i, p.id) && i.status === "Active",
  );
  const clients = db.clients.filter((c) => c.projectId === p.id);
  const subCount = p.modules.reduce((n, m) => n + m.subs.length, 0);
  const nm = nextMilestone(p, db.tasks);
  const l = daysLeft(nm?.date);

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

  const modal = (title: string, node: ReactNode) => openModal(node, { title });

  /* ------------------------------ links ------------------------------ */
  const groups = [...new Set(p.links.map((x) => x.group))];
  const openLink = (link?: ProjectLink, group?: string) =>
    modal(
      link ? "Edit project link" : "New project link",
      <PLinkForm
        link={link}
        group={group}
        groups={[...new Set([...PLINK_GROUPS, ...groups])]}
        onCancel={closeModal}
        onDelete={
          link
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete <b>{link.name}</b>?
                    </>,
                  )
                ) {
                  await save({
                    links: p.links.filter((x) => x.id !== link.id),
                  });
                  closeModal();
                }
              }
            : undefined
        }
        onSave={async (d) => {
          await save({
            links: link
              ? p.links.map((x) => (x.id === link.id ? { ...x, ...d } : x))
              : [...p.links, { id: uid(), ...d }],
          });
          closeModal();
          toast("Saved");
        }}
      />,
    );
  const openGroup = (g: string) =>
    modal(
      "Edit link category",
      <NameForm
        label="Category name"
        value={g}
        hint="Renaming updates every link in this category."
        onCancel={closeModal}
        onDelete={async () => {
          if (
            await confirm(
              <>
                Delete category <b>{g}</b> and all its links?
              </>,
            )
          ) {
            await save({ links: p.links.filter((x) => x.group !== g) });
            closeModal();
          }
        }}
        onSave={async (name) => {
          await save({
            links: p.links.map((x) =>
              x.group === g ? { ...x, group: name } : x,
            ),
          });
          closeModal();
        }}
      />,
    );

  /* ------------------------------ modules ------------------------------ */
  const openModule = (m?: Module) =>
    modal(
      m ? "Edit module" : "New module",
      <NameForm
        label="Module name"
        value={m?.name ?? ""}
        placeholder="e.g. Payroll"
        onCancel={closeModal}
        onDelete={
          m
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete module <b>{m.name}</b> and all its sub-modules?
                    </>,
                  )
                ) {
                  await save({
                    modules: p.modules.filter((x) => x.id !== m.id),
                  });
                  closeModal();
                }
              }
            : undefined
        }
        onSave={async (name) => {
          await save({
            modules: m
              ? p.modules.map((x) => (x.id === m.id ? { ...x, name } : x))
              : [...p.modules, { id: uid(), name, subs: [] }],
          });
          closeModal();
        }}
      />,
    );
  const openSub = (m: Module, s?: SubModule) =>
    modal(
      s ? "Edit sub-module" : "New sub-module",
      <SubForm
        module={m.name}
        sub={s}
        onCancel={closeModal}
        onDelete={
          s
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete <b>{s.name || "this sub-module"}</b>?
                    </>,
                  )
                ) {
                  await save({
                    modules: p.modules.map((x) =>
                      x.id === m.id
                        ? { ...x, subs: x.subs.filter((y) => y.id !== s.id) }
                        : x,
                    ),
                  });
                  closeModal();
                }
              }
            : undefined
        }
        onSave={async (d) => {
          await save({
            modules: p.modules.map((x) =>
              x.id === m.id
                ? {
                    ...x,
                    subs: s
                      ? x.subs.map((y) => (y.id === s.id ? { ...y, ...d } : y))
                      : [...x.subs, { id: uid(), ...d }],
                  }
                : x,
            ),
          });
          closeModal();
        }}
      />,
    );

  return (
    <div className="space-y-6">
      <PageHead
        title={p.name}
        crumb={
          <>
            <Link href="/projects" className="hover:underline">
              Projects
            </Link>{" "}
            <span className="text-[#c4bfe3]">/</span>{" "}
            <b className="text-[#1e1b3a]">{p.name}</b>
          </>
        }
        below={
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Badge className={C.role[p.role]}>{p.role}</Badge>
            <Badge className={C.phase[p.phase]}>{p.phase}</Badge>
            <button
              onClick={() => openVersion(p)}
              title="Update version"
              className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 hover:bg-pink-50"
            >
              <span className="text-slate-500">Live</span>
              <code className="font-mono font-semibold text-slate-800">
                {p.versionLive || "—"}
              </code>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500">Staging</span>
              <code className="font-mono font-semibold text-slate-800">
                {p.versionStaging || "—"}
              </code>
            </button>
            {its.map((i) => (
              <Link
                key={i.id}
                href={`/interns/${i.id}`}
                className="inline-flex rounded-full bg-teal-50 px-3 py-1 font-medium text-teal-800 ring-1 ring-teal-200 hover:underline"
                title={i.name}
              >
                Intern: {shortName(i)}
                {roleOn(i, p.id) ? ` · ${roleOn(i, p.id)}` : ""}
              </Link>
            ))}
          </div>
        }
      >
        <Btn variant="outline" onClick={() => openProject(p, deleteProject)}>
          Edit project
        </Btn>
      </PageHead>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-slate-500">Next milestone</p>
          <p className="mt-1 font-semibold">
            {nm?.title || (p.milestones?.length ? "All milestones done" : "—")}
          </p>
          <p
            className={`text-sm ${l !== null && l < 0 ? "text-red-600" : "text-slate-500"}`}
          >
            {nm?.date
              ? `${fmt(nm.date)}${l !== null && l >= 0 ? ` · ${l} ${plural(l, "day")} left` : ""}`
              : ""}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Active Task</p>
          <p className="mt-1 text-3xl font-bold">
            {active.length}
            <span className="text-base font-medium text-slate-400">
              {" "}
              / {ts.length} tasks
            </span>
          </p>
          <p
            className={`text-sm ${ts.filter(overdue).length ? "text-red-600" : "text-slate-500"}`}
          >
            {ts.filter(overdue).length} overdue ·{" "}
            {ts.filter((t) => t.status === "On Hold").length} on hold
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Modules</p>
          <p className="mt-1 text-3xl font-bold">
            {p.modules.length}
            <span className="text-base font-medium text-slate-400">
              {" "}
              modules
            </span>
          </p>
          <p className="text-sm text-slate-500">{subCount} sub-modules</p>
        </Card>
      </div>
      {p.blocker && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          ⚠ <b>Blocker:</b> {p.blocker}
        </p>
      )}

      <MilestoneSection p={p} />

      {/* Project links */}
      <section>
        <SecHead
          icon="links"
          title="Project Links"
          right={
            <Btn variant="outline" onClick={() => openLink()}>
              + Link
            </Btn>
          }
        />
        <Card className="overflow-hidden p-0">
          {groups.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="bg-pink-50 text-xs font-semibold text-slate-700">
                    <th className="w-[26%] border-r border-slate-200 px-3 py-2 text-left">
                      Category
                    </th>
                    <th className="px-3 py-2 text-left">Name</th>
                    <th className="w-[12%] px-3 py-2 text-center">Link</th>
                    <th className="px-3 py-2 text-left">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.flatMap((g) => {
                    const ls = p.links.filter((x) => x.group === g);
                    return ls.map((x, i) => (
                      <tr
                        key={x.id}
                        className="border-t border-slate-200 align-top"
                      >
                        {i === 0 && (
                          <td
                            rowSpan={ls.length}
                            className="border-r border-slate-200 bg-slate-50/60 px-3 py-2"
                          >
                            <div className="flex flex-col gap-1">
                              <button
                                onClick={() => openGroup(g)}
                                className="text-left font-medium hover:underline"
                              >
                                {g}
                              </button>
                              <button
                                onClick={() => openLink(undefined, g)}
                                className="self-start text-xs text-slate-500 hover:text-slate-900"
                              >
                                + link
                              </button>
                            </div>
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <button
                            onClick={() => openLink(x)}
                            className="text-left hover:underline"
                          >
                            {x.name}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <LK href={x.url} />
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {x.notes}
                        </td>
                      </tr>
                    ));
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No links yet. Click &quot;+ Link&quot; to start.</Empty>
          )}
        </Card>
        <p className="mt-2 text-xs text-slate-400">
          Click a category or link name to edit. New categories can be typed
          straight into the link form.
        </p>
      </section>

      <CredSection p={p} save={save} />

      {clients.length > 0 && (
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

      {/* Modules */}
      <section>
        <SecHead
          icon="projects"
          title="Modules"
          right={
            <Btn variant="outline" onClick={() => openModule()}>
              + Module
            </Btn>
          }
        />
        <Card className="overflow-hidden p-0">
          {p.modules.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-sm">
                <thead>
                  <tr className="bg-pink-50 text-center text-xs font-semibold text-slate-700">
                    <th className="w-[26%] border-r border-slate-200 px-3 py-2 text-left">
                      Module
                    </th>
                    <th className="px-3 py-2 text-left">Sub-module</th>
                    <th className="w-[12%] px-3 py-2">Epic</th>
                    <th className="w-[12%] px-3 py-2">Frontend</th>
                    <th className="w-[12%] px-3 py-2">Backend</th>
                  </tr>
                </thead>
                <tbody>
                  {p.modules.flatMap((m) => {
                    const subs: (SubModule | null)[] = m.subs.length
                      ? m.subs
                      : [null];
                    return subs.map((s, i) => (
                      <tr
                        key={m.id + (s?.id ?? "x")}
                        className="border-t border-slate-200 align-top"
                      >
                        {i === 0 && (
                          <td
                            rowSpan={subs.length}
                            className="border-r border-slate-200 bg-slate-50/60 px-3 py-2"
                          >
                            <div className="flex flex-col gap-1">
                              <button
                                onClick={() => openModule(m)}
                                className="text-left font-medium hover:underline"
                              >
                                {m.name}
                              </button>
                              <button
                                onClick={() => openSub(m)}
                                className="self-start text-xs text-slate-500 hover:text-slate-900"
                              >
                                + sub-module
                              </button>
                            </div>
                          </td>
                        )}
                        {s ? (
                          <>
                            <td className="px-3 py-2">
                              <button
                                onClick={() => openSub(m, s)}
                                className="text-left hover:underline"
                              >
                                {s.name || (
                                  <span className="text-slate-400">
                                    (no name)
                                  </span>
                                )}
                              </button>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <LK href={s.epic} />
                            </td>
                            <td className="px-3 py-2 text-center">
                              <LK href={s.frontend} />
                            </td>
                            <td className="px-3 py-2 text-center">
                              <LK href={s.backend} />
                            </td>
                          </>
                        ) : (
                          <td
                            colSpan={4}
                            className="px-3 py-2 text-xs text-slate-400"
                          >
                            No sub-modules yet
                          </td>
                        )}
                      </tr>
                    ));
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No modules yet. Click &quot;+ Module&quot; to start.</Empty>
          )}
        </Card>
        <p className="mt-2 text-xs text-slate-400">
          Click a module or sub-module name to edit or add links.
        </p>
      </section>

      <section>
        <SecHead
          icon="tasks"
          title="Project Tasks"
          right={
            <Btn
              variant="outline"
              onClick={() => openTask(undefined, { projectId: p.id })}
            >
              + Task
            </Btn>
          }
        />
        <Card className="py-1">
          {ts.length ? (
            <ul className="divide-y divide-slate-100">
              {ts.map((t) => (
                <TaskRow key={t.id} task={t} showProject={false} />
              ))}
            </ul>
          ) : (
            <Empty>No tasks for this project.</Empty>
          )}
        </Card>
      </section>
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
function NameForm({
  label,
  value,
  placeholder,
  hint,
  onSave,
  onCancel,
  onDelete,
}: {
  label: string;
  value: string;
  placeholder?: string;
  hint?: string;
  onSave: (v: string) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState(value);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (v.trim()) await onSave(v.trim());
      }}
      className="space-y-3"
    >
      <Field label={label}>
        <input
          autoFocus
          required
          className={inputCls}
          placeholder={placeholder}
          value={v}
          onChange={(e) => setV(e.target.value)}
        />
      </Field>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function PLinkForm({
  link,
  group,
  groups,
  onSave,
  onCancel,
  onDelete,
}: {
  link?: ProjectLink;
  group?: string;
  groups: string[];
  onSave: (d: Omit<ProjectLink, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    group: link?.group ?? group ?? "Documentation",
    name: link?.name ?? "",
    url: link?.url ?? "",
    notes: link?.notes ?? "",
  });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave({
          group: f.group.trim(),
          name: f.name.trim(),
          url: f.url.trim(),
          notes: f.notes.trim(),
        });
      }}
      className="space-y-3"
    >
      <Field label="Category">
        <input
          list="plink-groups"
          required
          className={inputCls}
          value={f.group}
          onChange={(e) => set("group", e.target.value)}
        />
        <datalist id="plink-groups">
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </Field>
      <Field label="Name">
        <input
          autoFocus
          required
          className={inputCls}
          placeholder="e.g. Backend Overview"
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>
      <Field label="Link">
        <input
          type="url"
          className={inputCls}
          placeholder="https://"
          value={f.url}
          onChange={(e) => set("url", e.target.value)}
        />
      </Field>
      <Field label="Notes">
        <input
          className={inputCls}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function SubForm({
  module,
  sub,
  onSave,
  onCancel,
  onDelete,
}: {
  module: string;
  sub?: SubModule;
  onSave: (d: Omit<SubModule, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    name: sub?.name ?? "",
    epic: sub?.epic ?? "",
    frontend: sub?.frontend ?? "",
    backend: sub?.backend ?? "",
  });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const u = (k: "epic" | "frontend" | "backend", l: string) => (
    <Field label={l}>
      <input
        type="url"
        className={inputCls}
        placeholder="https://"
        value={f[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave({
          name: f.name.trim(),
          epic: f.epic.trim(),
          frontend: f.frontend.trim(),
          backend: f.backend.trim(),
        });
      }}
      className="space-y-3"
    >
      <Field
        label={
          <>
            Sub-module{" "}
            <span className="font-normal text-slate-400">
              (module: {module})
            </span>
          </>
        }
      >
        <input
          autoFocus
          className={inputCls}
          placeholder="e.g. Payroll Run"
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>
      {u("epic", "Epic")}
      {u("frontend", "Frontend")}
      {u("backend", "Backend")}
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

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

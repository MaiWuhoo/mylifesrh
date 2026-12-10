"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  emailStatus,
  internEmail,
  mentorDisplayName,
  notifyMessage,
  sendNotify,
} from "@/lib/notify";
import { useAuth } from "./providers/AuthProvider";
import { fmt, projectIdsOf, shortName, today } from "@/lib/format";
import type { Intern, PortalAccess, PortalPerms } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { Card, inputCls } from "./ui";

export const DEFAULT_PERMS: PortalPerms = {
  status: true,
  submit: true,
  comment: true,
  ownTasks: false,
  seeTeam: true,
};
export function portalOf(i: Intern, folders: string[] = []): PortalAccess {
  return {
    status: "off",
    email: i.email || "",
    since: null,
    revokedAt: null,
    hiddenLinks: [],
    learningFolders: folders,
    showOnboarding: true,
    ...i.portal,
    perms: { ...DEFAULT_PERMS, ...i.portal?.perms },
  };
}
const STATUS = {
  off: ["Not invited", "bg-[#f1eef6] text-[#4b4769]", "bg-slate-400"],
  active: ["Active", "bg-green-100 text-green-800", "bg-green-600"],
  revoked: ["Revoked", "bg-red-100 text-red-800", "bg-red-500"],
} as const;
export function PortalChip({ i }: { i: Intern }) {
  const [l, cls, dot] = STATUS[i.portal?.status ?? "off"];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      Portal: {l}
    </span>
  );
}

const ICON = {
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
  shield: "M9 12l2 2 4-4M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
  tasks: "M4 4h16v16H4zM8 12l3 3 5-6",
};
function Head({
  icon,
  title,
  sub,
  right,
}: {
  icon: string;
  title: string;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start gap-2.5">
      <span className="mt-0.5 text-pink-500">
        <svg
          viewBox="0 0 24 24"
          className="h-[22px] w-[22px]"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={icon} />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-lg font-semibold leading-tight">{title}</b>
        {sub && <span className="text-xs text-slate-500">{sub}</span>}
      </span>
      {right}
    </div>
  );
}
function Toggle({
  on,
  onChange,
  label,
  disabled,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-[42px] flex-none rounded-full transition disabled:opacity-40 ${on ? "bg-pink-500" : "bg-[#d6d1e6]"}`}
    >
      <span
        className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${on ? "left-[21px]" : "left-[3px]"}`}
      />
    </button>
  );
}

function NoteCard({ i }: { i: Intern }) {
  const { patch } = useData();
  const { toast } = useUi();
  const { user } = useAuth();
  const [v, setV] = useState<string | null>(null);
  const [mail, setMail] = useState(false);
  const to = internEmail(i);
  const val = v ?? i.portalNote ?? "";
  const name = shortName(i);
  return (
    <Card className="p-5">
      <Head
        icon={ICON.mail}
        title={`Note to ${name}`}
        sub="Shown on their portal home as “Note from your mentor”. Leave empty to hide it."
      />
      <textarea
        rows={3}
        className={inputCls}
        value={val}
        onChange={(e) => setV(e.target.value)}
        placeholder="e.g. Good job on the Books API. Next week we start pagination."
      />
      <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
        {i.portalNoteAt && (
          <span className="mr-auto text-xs text-slate-400">
            Last updated {fmt(i.portalNoteAt.slice(0, 10))}
          </span>
        )}
        {to && (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mail}
              onChange={(e) => setMail(e.target.checked)}
              className="h-4 w-4 accent-pink-600"
            />
            Also email {name}
          </label>
        )}
        <button
          disabled={
            v === null || v === (i.portalNote ?? "") || (mail && !val.trim())
          }
          onClick={async () => {
            await patch("interns", i.id, {
              portalNote: val.trim(),
              portalNoteAt: new Date().toISOString(),
            });
            setV(null);
            if (mail && to && val.trim()) {
              const r = await sendNotify({
                kind: "note",
                to,
                internName: name,
                mentorName: mentorDisplayName(user?.name),
                note: val.trim(),
              });
              toast(
                r.ok
                  ? `Note saved and emailed to ${name}`
                  : notifyMessage(r, name),
              );
            } else toast("Note saved");
          }}
          className="min-h-[40px] rounded-xl bg-[#1e1b3a] px-4 text-sm font-medium text-white disabled:opacity-40"
        >
          {mail ? "Save & email" : "Save note"}
        </button>
      </div>
    </Card>
  );
}

/** Is email set up, and a test button. */
function EmailCard({ i }: { i: Intern }) {
  const { mode, user } = useAuth();
  const { toast } = useUi();
  const { db, patch } = useData();
  const emailMe = i.portal?.emailMe !== false;
  const [st, setSt] = useState<
    { configured: boolean; from: string | null } | null | "loading"
  >("loading");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    emailStatus().then((s) => {
      if (live) setSt(s);
    });
    return () => {
      live = false;
    };
  }, []);
  const to = internEmail(i);
  const name = shortName(i);
  const test = async () => {
    setBusy(true);
    const r = await sendNotify({
      kind: "test",
      mentorName: mentorDisplayName(user?.name),
    });
    setBusy(false);
    toast(r.ok ? `Test email sent to ${user?.email}` : r.message);
  };
  return (
    <Card className="p-5">
      <Head
        icon={ICON.mail}
        title="Email notifications"
        sub={`Emails go to ${to || "(no email yet)"} when you assign a task, review it, or send a note with "Also email".`}
      />
      {mode === "demo" ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Demo mode: emails are not sent. They work after you sign in with
          Google on your real OrvexaPath.
        </p>
      ) : st === "loading" ? (
        <p className="text-sm text-slate-400">Checking…</p>
      ) : st?.configured ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
            Set up
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-slate-600">
            Sent from {st.from}
          </span>
          <button
            disabled={busy}
            onClick={test}
            className="min-h-[40px] rounded-xl border border-[#ece6f0] bg-white px-4 text-sm font-medium hover:bg-pink-50 disabled:opacity-50"
          >
            {busy ? "Sending…" : "Send a test to me"}
          </button>
        </div>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Email is not set up yet. Add <b>SMTP_USER</b> and <b>SMTP_PASS</b> in
          Vercel (steps in <b>EMAIL-SETUP.md</b>), then redeploy.
        </p>
      )}
      {!to && (
        <p className="mt-2 text-xs text-slate-500">
          Add {name}&apos;s Google email in Sign-in above (or Edit profile) so
          they can get emails.
        </p>
      )}
      <label className="mt-4 flex cursor-pointer items-center gap-3 border-t border-[#f4eef3] pt-4">
        <span className="min-w-0 flex-1">
          <span className="block text-sm">
            Email me when {name} submits a task for review
          </span>
          <span className="text-xs text-slate-500">
            Goes to{" "}
            {user?.role === "mentor" && mode !== "demo"
              ? user.email
              : "your email"}
            , with their notes, links and a Review now button
          </span>
        </span>
        <Toggle
          on={emailMe}
          onChange={(v) =>
            patch("interns", i.id, {
              portal: {
                ...portalOf(
                  i,
                  db.learningFolders.map((f) => f.name),
                ),
                emailMe: v,
              },
            })
          }
          label={`Email me when ${name} submits`}
        />
      </label>
    </Card>
  );
}

export function PortalAccessTab({ i }: { i: Intern }) {
  const { db, patch } = useData();
  const { toast, confirm } = useUi();
  const allFolders = db.learningFolders
    .map((f) => f.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const pa = portalOf(i, allFolders);
  const [email, setEmail] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const name = shortName(i);
  const projects = projectIdsOf(i)
    .map((pid) => db.projects.find((p) => p.id === pid))
    .filter((p) => !!p);
  const off = pa.status !== "active";
  const save = (d: Partial<PortalAccess>) =>
    patch("interns", i.id, { portal: { ...pa, ...d } });
  const em = email ?? pa.email;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.trim());

  const grant = async () => {
    if (!emailOk) return;
    await save({
      status: "active",
      email: em.trim().toLowerCase(),
      since: today(),
      revokedAt: null,
    });
    setEmail(null);
    toast(`Portal access given to ${name}`);
  };
  const revoke = async () => {
    if (
      !(await confirm(
        <>
          Remove <b>{name}</b>&apos;s portal access now? Their task history
          stays with you.
        </>,
      ))
    )
      return;
    await save({ status: "revoked", revokedAt: today() });
    toast("Access revoked");
  };
  const link =
    typeof window !== "undefined"
      ? `${window.location.origin}/portal`
      : "/portal";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const [sl, scls] = STATUS[pa.status];
  const links = projects.flatMap((p) =>
    p.links.filter((l) => l.url).map((l) => ({ ...l, project: p.name })),
  );
  const sharedEvents = db.events.filter(
    (e) => (e.audience === "all" || e.audience === i.id) && e.date >= today(),
  ).length;
  const sharedLinks = db.links.filter((l) => l.forInterns).length;
  const perms: [keyof PortalPerms, string, string][] = [
    ["status", "Change status of their tasks", "To do → In progress"],
    [
      "submit",
      "Submit tasks for review",
      "Moves the task to In Review for you",
    ],
    [
      "comment",
      "Comment and add links on their tasks",
      "e.g. a Docmost page or a PR",
    ],
    ["ownTasks", "Create their own tasks", "Off: only you assign work"],
    ["seeTeam", "See team-mates' tasks on the same project", "Read only"],
  ];

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-4">
        <Card className="p-5">
          <Head
            icon={ICON.mail}
            title="Sign-in"
            sub={`${name} signs in with this Google account`}
            right={
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${scls}`}
              >
                {sl}
              </span>
            }
          />
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[220px] flex-1">
              <span className="mb-1 block text-[13px] text-[#4b4769]">
                Google email
              </span>
              <input
                type="email"
                className={inputCls}
                value={em}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
              />
            </label>
            {pa.status === "active" ? (
              <>
                {email !== null && email.trim().toLowerCase() !== pa.email && (
                  <button
                    disabled={!emailOk}
                    onClick={grant}
                    className="min-h-[42px] rounded-xl bg-[#1e1b3a] px-4 text-sm font-medium text-white disabled:opacity-40"
                  >
                    Save email
                  </button>
                )}
                <button
                  onClick={copy}
                  className="min-h-[42px] rounded-xl border border-[#ece6f0] bg-white px-4 text-sm font-medium hover:bg-pink-50"
                >
                  {copied ? "Copied ✓" : "Copy portal link"}
                </button>
              </>
            ) : (
              <button
                disabled={!emailOk}
                onClick={grant}
                className="min-h-[42px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-40"
              >
                {pa.status === "revoked"
                  ? "Give access again"
                  : "Give portal access"}
              </button>
            )}
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {pa.status === "active" ? (
              <>Active since {fmt(pa.since)}. </>
            ) : pa.status === "revoked" ? (
              <>Revoked on {fmt(pa.revokedAt)}. </>
            ) : null}
            Access ends automatically on <b>{fmt(i.endDate)}</b> (internship end
            date).
          </p>
          <p className="mt-2 text-xs text-slate-500">
            They open the same OrvexaPath address and press{" "}
            <b>Sign in with Google</b>. Changes here reach their portal a few
            seconds after you make them, while OrvexaPath is open.
          </p>
          <a
            href={`/portal?as=${i.id}`}
            className="mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Preview {name}&apos;s portal →
          </a>
        </Card>

        <NoteCard i={i} />
        <EmailCard i={i} />

        <Card className={`p-5 ${off ? "opacity-70" : ""}`}>
          <Head
            icon={ICON.layers}
            title={`What ${name} can see`}
            sub="Untick anything to hide it from their portal"
          />
          <div className="divide-y divide-[#f4eef3]">
            <div className="pb-4">
              <b className="block text-[15px] font-semibold">
                {projects.length > 1 ? "Projects" : "Project"}:{" "}
                {projects.map((p) => p.name).join(" + ") || "none yet"}
              </b>
              <span className="text-xs text-slate-500">
                {projects.length
                  ? "Name, phase, versions, progress and modules"
                  : "Set a project in Edit profile"}
              </span>
            </div>
            <div className="py-4">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px] font-semibold">
                    Project links
                  </b>
                  <span className="text-xs text-slate-500">
                    {links.length
                      ? `${links.filter((l) => !pa.hiddenLinks.includes(l.id)).length} of ${links.length} links shared`
                      : "This project has no links yet"}
                  </span>
                </span>
              </div>
              {links.length > 0 && (
                <ul className="mt-2 space-y-0.5 pl-1">
                  {links.map((l) => {
                    const shown = !pa.hiddenLinks.includes(l.id);
                    const prod = /prod|live/i.test(`${l.name} ${l.group}`);
                    return (
                      <li key={l.id}>
                        <label className="flex min-h-[38px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-pink-50/60">
                          <input
                            type="checkbox"
                            checked={shown}
                            onChange={(e) =>
                              save({
                                hiddenLinks: e.target.checked
                                  ? pa.hiddenLinks.filter((x) => x !== l.id)
                                  : [...pa.hiddenLinks, l.id],
                              })
                            }
                            className="h-4 w-4 accent-pink-600"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">
                            {l.name}
                            {projects.length > 1 && (
                              <span className="text-xs text-slate-400">
                                {" "}
                                · {l.project}
                              </span>
                            )}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${prod ? "bg-red-100 text-red-800" : "bg-[#f1eef6] text-[#4b4769]"}`}
                          >
                            {prod ? "Live" : l.group}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-2 text-xs text-slate-500">
                Credentials are never shown in the portal. Paste the link to the
                credentials page instead, as a project link.
              </p>
            </div>
            <div className="py-4">
              <b className="block text-[15px] font-semibold">
                Calendar and general links
              </b>
              <span className="block text-xs text-slate-500">
                {sharedEvents} upcoming{" "}
                {sharedEvents === 1 ? "event is" : "events are"} shown to them
                (set <b>Show in the intern portal</b> on an event).{" "}
                {sharedLinks} general{" "}
                {sharedLinks === 1 ? "link is" : "links are"} shared (tick{" "}
                <b>Share with interns</b> on the Links page).
              </span>
            </div>
            <div className="py-4">
              <b className="block text-[15px] font-semibold">
                Tasks assigned to {name}
              </b>
              <span className="text-xs text-slate-500">
                Always shown: only their own tasks
                {pa.perms.seeTeam
                  ? ", plus team-mates' tasks on the same project (read only)"
                  : ""}
                .
              </span>
            </div>
            <label className="flex cursor-pointer items-center gap-3 py-4">
              <span className="min-w-0 flex-1">
                <b className="block text-[15px] font-semibold">
                  Onboarding checklist and docs
                </b>
                <span className="text-xs text-slate-500">
                  Their checklist and the onboarding documents
                </span>
              </span>
              <Toggle
                on={pa.showOnboarding}
                onChange={(v) => save({ showOnboarding: v })}
                label="Show onboarding"
              />
            </label>
            <div className="pt-4">
              <b className="block text-[15px] font-semibold">Learning notes</b>
              <span className="text-xs text-slate-500">
                Pick folders to share (
                {
                  pa.learningFolders.filter((f) => allFolders.includes(f))
                    .length
                }{" "}
                of {allFolders.length})
              </span>
              {allFolders.length ? (
                <ul className="mt-2 grid gap-0.5 pl-1 sm:grid-cols-2">
                  {allFolders.map((f) => (
                    <li key={f}>
                      <label className="flex min-h-[38px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-pink-50/60">
                        <input
                          type="checkbox"
                          checked={pa.learningFolders.includes(f)}
                          onChange={(e) =>
                            save({
                              learningFolders: e.target.checked
                                ? [...pa.learningFolders, f]
                                : pa.learningFolders.filter((x) => x !== f),
                            })
                          }
                          className="h-4 w-4 accent-pink-600"
                        />
                        <span className="text-sm">{f}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-400">
                  No learning folders yet.
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card className={`p-5 ${off ? "opacity-70" : ""}`}>
          <Head icon={ICON.shield} title={`What ${name} can do`} />
          <ul className="space-y-1">
            {perms.map(([k, t, sub]) => (
              <li key={k}>
                <label className="flex min-h-[48px] cursor-pointer items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{t}</span>
                    <span className="text-xs text-slate-500">{sub}</span>
                  </span>
                  <Toggle
                    on={pa.perms[k]}
                    onChange={(v) => save({ perms: { ...pa.perms, [k]: v } })}
                    label={t}
                  />
                </label>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <Head
            icon={ICON.tasks}
            title="Assigning a task"
            sub="How it reaches them"
          />
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
            <li>
              Press <b>+ Assign task</b> and set a due date.
            </li>
            <li>
              It appears in their <b>My Tasks</b> with its links.
            </li>
            <li>
              They press <b>Start task</b>, then <b>Submit for review</b>.
            </li>
            <li>
              You <b>Mark complete</b> or <b>Send back</b> with a comment.
            </li>
          </ol>
        </Card>
        {pa.status === "active" && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
            <b className="block text-[15px] text-red-900">Remove access now</b>
            <span className="mt-1 block text-sm text-red-800">
              They are signed out at once. Their task history stays with you.
            </span>
            <button
              onClick={revoke}
              className="mt-3 min-h-[40px] rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700"
            >
              Revoke access
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

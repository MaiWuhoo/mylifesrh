"use client";

import { useState } from "react";
import {
  appsScriptFile,
  fetchPlans,
  HOOK_EVENTS,
  newHookKey,
  sendHook,
  timelinePayload,
  type TheirPlan,
} from "@/lib/hooks";
import { projectMilestones, versionGroups } from "@/lib/milestones";
import type { HookEvent, Project, TimelineHook } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { withLog } from "./useTimelineHooks";

const inp =
  "mt-1 block min-h-[42px] w-full rounded-[10px] border border-[#e3dceb] bg-white px-3 text-sm focus:border-pink-400 focus:outline-none";
const btn =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] border border-[#e3dceb] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-50";

/** "OCS" → "GEP Online Claim System (OCS)" style names are theirs; start from yours. */
const guessProject = (name: string) => name;

const when = (iso: string) => {
  const d = new Date(iso);
  const t = d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return d.toDateString() === new Date().toDateString()
    ? t
    : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${t}`;
};
const EVENT_NAME: Record<string, string> = {
  "milestone.created": "Milestone added",
  "milestone.updated": "Timeline edited",
  "milestone.deleted": "Milestone deleted",
  "version.renamed": "Version renamed",
  test: "Test (Send now)",
};

function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** The project's timeline webhook: URL, key, what triggers it, test and log. */
export function IntegrationsForm({
  p,
  onClose,
}: {
  p: Project;
  onClose: () => void;
}) {
  const { db, add, patch, del: removeDoc } = useData();
  const { toast, confirm } = useUi();
  const h = (db.hooks ?? []).find((x) => x.projectId === p.id);
  // A new project starts with the same URL and key as your other projects,
  // so the designer keeps one script and one key for all of them.
  const other = (db.hooks ?? [])
    .filter((x) => x.projectId !== p.id && x.url)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0];
  const [f, setF] = useState({
    on: h?.on ?? true,
    name: h?.name ?? other?.name ?? "Designer · Apps Script",
    url: h?.url ?? other?.url ?? "",
    key: h?.key ?? other?.key ?? newHookKey(),
    events: h?.events ?? HOOK_EVENTS.map(([k]) => k),
    theirProject: h?.theirProject ?? guessProject(p.name),
    planFor: h?.planFor ?? ({} as Record<string, string>),
    links: h?.links ?? ({} as Record<string, string>),
    sendExisting: h?.sendExisting ?? false,
  });
  // milestones that exist now are "theirs already": not sent unless linked
  const skipIds = h?.skipIds ?? (p.milestones ?? []).map((m) => m.id);
  const [plans, setPlans] = useState<TheirPlan[] | null>(null);
  const [projects, setProjects] = useState<string[]>([]);
  const [loadMsg, setLoadMsg] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const urlOk = /^https:\/\/\S+$/.test(f.url.trim());
  const isScript = /script\.google\.com\/macros\/s\/.+\/exec/.test(f.url);

  const persist = async (): Promise<TimelineHook | null> => {
    if (!urlOk) {
      toast("Paste the web app URL first (https://…/exec)");
      return null;
    }
    const d = { ...f, url: f.url.trim(), name: f.name.trim() || "Webhook" };
    if (h) {
      await patch("hooks", h.id, d);
      return { ...h, ...d };
    }
    const data: Omit<TimelineHook, "id"> = {
      projectId: p.id,
      ...d,
      skipIds,
      log: [],
      createdAt: new Date().toISOString(),
    };
    const id = await add("hooks", data);
    return { id, ...data };
  };
  const load = async () => {
    if (!urlOk) return toast("Paste the web app URL first");
    setLoadMsg("Loading…");
    const r = await fetchPlans(f, f.theirProject);
    if ("error" in r) {
      setLoadMsg(r.error);
      return;
    }
    setPlans(r.plans);
    setProjects(r.projects);
    setLoadMsg(
      r.plans.length
        ? `${r.plans.length} plans found`
        : `No plans for "${f.theirProject}". Pick the exact project name.`,
    );
  };
  const save = async () => {
    setBusy("save");
    try {
      if (await persist()) {
        toast("Saved");
        onClose();
      }
    } finally {
      setBusy("");
    }
  };
  const test = async () => {
    setBusy("test");
    try {
      const saved = await persist();
      if (!saved) return;
      const payload = timelinePayload(p, db.tasks, "test", saved);
      const r = await sendHook(saved, payload);
      if (r.demo) return toast(r.msg);
      await patch("hooks", saved.id, {
        log: withLog(saved, {
          at: new Date().toISOString(),
          event: "test",
          ok: r.ok,
          status: r.status,
          msg: r.msg,
          count: payload.milestones.length,
        }),
      });
      toast(r.ok ? "Sent ✓" : `Not delivered: ${r.msg}`);
    } finally {
      setBusy("");
    }
  };
  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(f.key);
      toast("Key copied");
    } catch {
      toast("Couldn't copy");
    }
  };
  const newKey = async () => {
    if (
      h &&
      !(await confirm(
        <>
          Make a new key? The old one stops working, so the designer must put
          the new key in their script (or use the new Apps Script file).
        </>,
      ))
    )
      return;
    setF({ ...f, key: newHookKey() });
  };
  const del = async () => {
    if (!h) return onClose();
    if (!(await confirm(<>Remove this integration? Nothing more is sent.</>)))
      return;
    await removeDoc("hooks", h.id);
    toast("Removed");
    onClose();
  };
  const log = h?.log ?? [];
  const groups = versionGroups(projectMilestones(p, db.tasks));
  const mine = projectMilestones(p, db.tasks);
  const sameKeyAs = (db.hooks ?? []).filter(
    (x) => x.projectId !== p.id && x.key === f.key,
  ).length;

  return (
    <div className="space-y-4">
      {!h && other && (
        <p className="rounded-xl bg-green-50 px-3 py-2 text-[12.5px] text-green-800">
          Filled in from your other project, so the designer&apos;s script
          already works for this one too. Just Save.
        </p>
      )}
      <div className="flex items-center gap-3 rounded-[14px] border border-[#efe7f1] p-3">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-green-50 text-lg text-green-700">
          ⇄
        </span>
        <div className="min-w-0 flex-1">
          <b className="text-sm">Timeline webhook</b>
          <p className="text-xs text-slate-500">
            Sends this project&apos;s whole timeline to another system (e.g.
            Google Apps Script) every time it changes.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={f.on}
          aria-label="Timeline webhook on"
          onClick={() => setF({ ...f, on: !f.on })}
          className="flex min-h-[40px] items-center gap-2 px-1 text-xs font-semibold"
        >
          <span className={f.on ? "text-green-700" : "text-slate-400"}>
            {f.on ? "On" : "Off"}
          </span>
          <span
            className={`relative inline-block h-[22px] w-[38px] rounded-full transition ${f.on ? "bg-pink-600" : "bg-slate-200"}`}
          >
            <span
              className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-all ${f.on ? "left-[19px]" : "left-[3px]"}`}
            />
          </span>
        </button>
      </div>

      <label className="block text-xs font-semibold text-[#4b4769]">
        Name
        <input
          className={inp}
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
          placeholder="e.g. Designer (Hafiz) · Apps Script"
        />
      </label>
      <label className="block text-xs font-semibold text-[#4b4769]">
        Web app URL{" "}
        <span className="font-normal text-slate-400">· ends in /exec</span>
        <input
          className={inp + " font-mono text-[13px]"}
          value={f.url}
          onChange={(e) => setF({ ...f, url: e.target.value })}
          placeholder="https://script.google.com/macros/s/…/exec"
          inputMode="url"
        />
        {f.url && !urlOk && (
          <span className="mt-1 block font-normal text-red-600">
            It must start with https://
          </span>
        )}
        {urlOk && !isScript && (
          <span className="mt-1 block font-normal text-slate-500">
            Not an Apps Script URL. That&apos;s fine if their system takes a
            JSON POST.
          </span>
        )}
      </label>
      <div className="text-xs font-semibold text-[#4b4769]">
        Secret key{" "}
        <span className="font-normal text-slate-400">
          · the same key goes in the designer&apos;s script
        </span>
        {sameKeyAs > 0 && (
          <span className="mt-0.5 block font-normal text-slate-500">
            Same key as {sameKeyAs} other{" "}
            {sameKeyAs === 1 ? "project" : "projects"}. ↻ New key changes it
            here only.
          </span>
        )}
        <div className="mt-1 flex flex-wrap gap-2">
          <input
            readOnly
            aria-label="Secret key"
            type={show ? "text" : "password"}
            value={f.key}
            className={
              inp + " !mt-0 min-w-[200px] flex-1 font-mono text-[13px]"
            }
          />
          <button
            type="button"
            className={btn}
            onClick={() => setShow(!show)}
            aria-label={show ? "Hide key" : "Show key"}
          >
            {show ? "🙈" : "👁"}
          </button>
          <button type="button" className={btn} onClick={copyKey}>
            ⧉ Copy
          </button>
          <button type="button" className={btn} onClick={newKey}>
            ↻ New key
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-[14px] border border-[#efe7f1] p-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-[220px] flex-1 text-xs font-semibold text-[#4b4769]">
            Project name in their system
            <input
              className={inp}
              list="their-projects"
              value={f.theirProject}
              onChange={(e) => setF({ ...f, theirProject: e.target.value })}
              placeholder="e.g. GEP Online Claim System (OCS)"
            />
            <datalist id="their-projects">
              {projects.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </label>
          <button type="button" className={btn} onClick={load}>
            ↻ Load their plans
          </button>
        </div>
        {loadMsg && <p className="text-xs text-slate-500">{loadMsg}</p>}

        <div>
          <b className="text-xs text-[#4b4769]">Where your new milestones go</b>
          <p className="text-[11.5px] text-slate-500">
            Auto: the plan with the same version, or a new plan for it.
          </p>
          <div className="mt-1 space-y-1.5">
            {groups.map((g) => (
              <div
                key={g.key || "none"}
                className="flex items-center gap-2 text-[13px]"
              >
                <span className="w-[110px] flex-none font-semibold">
                  {g.label}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  →
                </span>
                <select
                  aria-label={`Plan for ${g.label}`}
                  className={inp + " !mt-0 !min-h-[36px] !w-auto flex-1"}
                  value={f.planFor[g.key] ?? ""}
                  onChange={(e) => {
                    const planFor = { ...f.planFor };
                    if (e.target.value) planFor[g.key] = e.target.value;
                    else delete planFor[g.key];
                    setF({ ...f, planFor });
                  }}
                >
                  <option value="">Auto (same version, or new plan)</option>
                  {(plans ?? []).map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                      {pl.version ? ` · ${pl.version}` : ""}
                    </option>
                  ))}
                  {f.planFor[g.key] &&
                    !(plans ?? []).some((pl) => pl.id === f.planFor[g.key]) && (
                      <option value={f.planFor[g.key]}>(picked before)</option>
                    )}
                </select>
              </div>
            ))}
            {!groups.length && (
              <p className="text-xs text-slate-400">No milestones yet.</p>
            )}
          </div>
        </div>

        <details className="group">
          <summary className="flex min-h-[36px] cursor-pointer items-center gap-1 text-xs font-semibold text-[#4b4769]">
            <span className="transition group-open:rotate-90">▸</span>
            Update their existing milestones
            {Object.keys(f.links).length > 0 && (
              <span className="ml-1 rounded-full bg-pink-50 px-2 text-pink-700">
                {Object.keys(f.links).length} linked
              </span>
            )}
          </summary>
          <p className="mb-1.5 text-[11.5px] text-slate-500">
            Link one of your milestones to one they already have. Its status,
            dates and done date then follow yours. Their name and notes stay.
            {!plans && " Load their plans first."}
          </p>
          <div className="max-h-[260px] space-y-1.5 overflow-auto pr-1">
            {mine.map((m) => (
              <div key={m.id} className="flex items-center gap-2 text-[12.5px]">
                <span className="min-w-0 flex-1 truncate" title={m.title}>
                  {m.title}
                  {m.version ? (
                    <span className="text-slate-400"> · v{m.version}</span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  →
                </span>
                <select
                  aria-label={`Link ${m.title}`}
                  className={
                    inp +
                    " !mt-0 !min-h-[34px] !w-[52%] flex-none text-[12.5px]"
                  }
                  value={f.links[m.id] ?? ""}
                  onChange={(e) => {
                    const links = { ...f.links };
                    if (e.target.value) links[m.id] = e.target.value;
                    else delete links[m.id];
                    setF({ ...f, links });
                  }}
                >
                  <option value="">
                    {skipIds.includes(m.id) && !f.sendExisting
                      ? "Not linked (not sent)"
                      : "Not linked (added as new)"}
                  </option>
                  {(plans ?? []).map((pl) => (
                    <optgroup key={pl.id} label={pl.name}>
                      {pl.milestones
                        .filter((x) => !x.mine)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name} · {x.category} · {x.status}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                  {f.links[m.id] &&
                    !(plans ?? []).some((pl) =>
                      pl.milestones.some((x) => x.id === f.links[m.id]),
                    ) && <option value={f.links[m.id]}>(linked before)</option>}
                </select>
              </div>
            ))}
          </div>
          <label className="mt-2 flex min-h-[36px] items-center gap-2 text-[12.5px]">
            <input
              type="checkbox"
              checked={f.sendExisting}
              onChange={(e) => setF({ ...f, sendExisting: e.target.checked })}
              className="h-4 w-4 accent-pink-600"
            />
            Also send the milestones you had before switching this on (unlinked
            ones are added as new)
          </label>
        </details>
      </div>

      <fieldset>
        <legend className="text-xs font-semibold text-[#4b4769]">
          Send when
        </legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {HOOK_EVENTS.map(([k, l]) => {
            const on = f.events.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setF({
                    ...f,
                    events: on
                      ? f.events.filter((x) => x !== k)
                      : ([...f.events, k] as HookEvent[]),
                  })
                }
                className={`min-h-[36px] rounded-[10px] border px-3 text-[12.5px] font-semibold ${on ? "border-pink-300 bg-pink-50 text-pink-700" : "border-[#e3dceb] bg-white text-slate-500"}`}
              >
                {on ? "✓ " : ""}
                {l}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11.5px] text-slate-500">
          Each send carries the whole timeline, so nothing is missed if one
          fails. A milestone finishing because its tasks are done counts as
          Edited.
        </p>
      </fieldset>

      {log.length > 0 && (
        <div className="rounded-[14px] border border-[#efe7f1]">
          <div className="flex items-center px-3 py-2">
            <b className="flex-1 text-[13px]">Send log</b>
            <span className="text-[11px] text-slate-400">last 20</span>
          </div>
          <ul className="max-h-[220px] divide-y divide-[#f4eef6] overflow-auto border-t border-[#f4eef6]">
            {log.map((l, i) => (
              <li
                key={l.at + i}
                className="grid grid-cols-[24px_86px_1fr] items-start gap-2 px-3 py-2 text-[12px]"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full font-bold ${l.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}
                >
                  {l.ok ? "✓" : "✕"}
                </span>
                <span className="pt-0.5 text-slate-500">{when(l.at)}</span>
                <span className="pt-0.5">
                  {EVENT_NAME[l.event] ?? l.event}
                  <span
                    className={`block ${l.ok ? "text-green-700" : "text-red-600"}`}
                  >
                    {l.msg}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          className={btn}
          onClick={() => download("orvexa.gs", appsScriptFile(f.key))}
          title="Apps Script file with this key filled in, for the designer"
        >
          ⇩ Apps Script code
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={test}>
          {busy === "test" ? "Sending…" : "▶ Send now"}
        </button>
        {h && (
          <button type="button" className={btn + " text-red-600"} onClick={del}>
            Remove
          </button>
        )}
        <span className="flex-1" />
        <button type="button" className={btn} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={save}
          className="min-h-[40px] rounded-[10px] bg-pink-600 px-5 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-60"
        >
          {busy === "save" ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

/** "⇄ Synced to Designer · ✓ 11:30" next to the timeline, plus the ⚙ button. */
export function TimelineSync({ p }: { p: Project }) {
  const { db } = useData();
  const { openModal, closeModal } = useUi();
  const h = (db.hooks ?? []).find((x) => x.projectId === p.id);
  const last = h?.log?.[0];
  const open = () =>
    openModal(<IntegrationsForm p={p} onClose={closeModal} />, {
      title: `⚙ Integrations · ${p.name}`,
      wide: true,
    });
  if (!h)
    return (
      <button
        type="button"
        onClick={open}
        className="min-h-[38px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        ⚙ Integrations
      </button>
    );
  return (
    <button
      type="button"
      onClick={open}
      title="Timeline webhook: tap for settings and the send log"
      className={`min-h-[38px] rounded-xl border px-3 text-sm font-semibold ${!h.on ? "border-[#e7e1ee] bg-white text-slate-500" : last && !last.ok ? "border-red-200 bg-red-50 text-red-700" : "border-green-200 bg-green-50 text-green-700"}`}
    >
      ⇄{" "}
      {h.on
        ? `Synced to ${h.name.split(/[·(]/)[0].trim() || "webhook"}`
        : "Sync off"}
      {h.on &&
        (last
          ? ` · ${last.ok ? "✓" : "✕"} ${when(last.at)}`
          : " · not sent yet")}
    </button>
  );
}

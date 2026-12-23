"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import {
  DOC_INFO,
  DOC_KEYS,
  docLink,
  docStatus,
  docUrl,
  pctOf,
  projectWithDoc,
  type DocCount,
  type DocEdit,
  type DocHolder,
  type DocStatus,
} from "@/lib/docs";
import type { DocKey, Project } from "@/lib/types";
import { useUi } from "./providers/UiProvider";
import { useTaskActions } from "./tasks";

/* -------------------------------- chip look -------------------------------- */
const MARK: Record<DocStatus, string> = {
  done: "✓",
  review: "↻",
  draft: "✎",
  missing: "✕",
  na: "—",
};
const STATUS_NAME: Record<DocStatus, string> = {
  done: "Done",
  review: "In review",
  draft: "Draft",
  missing: "Missing",
  na: "Not needed",
};

/** Colour comes from the doc type; the state shows in the fill and border. */
export function chipStyle(k: DocKey, s: DocStatus): CSSProperties {
  const { c, bg, line } = DOC_INFO[k];
  switch (s) {
    case "done":
      return { background: bg, color: c, border: `1.5px solid ${bg}` };
    case "review":
      return {
        background: `repeating-linear-gradient(135deg, #fff 0 6px, ${bg} 6px 12px)`,
        color: c,
        border: `1.5px solid ${line}`,
      };
    case "draft":
      return { background: "#fff", color: c, border: `1.5px dotted ${line}` };
    case "missing":
      return {
        background: "#fff",
        color: "#dc2626",
        border: "1.5px dashed #fca5a5",
      };
    default:
      return {
        background: "#f8fafc",
        color: "#cbd5e1",
        border: "1.5px solid #f8fafc",
      };
  }
}

const Ext = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.5 w-3.5 flex-none opacity-80"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
const Pen = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-3.5 w-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
  </svg>
);

/**
 * One document box. Done with a link opens the link; any other state opens the
 * editor. A done box gets a small pen to edit it.
 */
export function DocChip({
  h,
  k,
  where,
  onEdit,
  wide,
}: {
  h: DocHolder;
  k: DocKey;
  /** For screen readers: "Dashboard" or "Dashboard › Touring Summary". */
  where: string;
  onEdit?: () => void;
  wide?: boolean;
}) {
  const s = docStatus(h, k);
  const link = docLink(h, k);
  const label = DOC_INFO[k].label;
  const base = `inline-flex min-h-[34px] items-center justify-center gap-1 rounded-[9px] text-[12px] font-bold ${wide ? "w-[96px]" : "px-2.5"}`;
  const name = `${label} for ${where}: ${STATUS_NAME[s]}`;
  const text = (
    <>
      <span aria-hidden="true">{MARK[s]}</span>
      {label}
    </>
  );
  if (s === "done" && link) {
    return (
      <span
        className={`${base} overflow-hidden !gap-0 !px-0`}
        style={chipStyle(k, s)}
      >
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${name}. Opens the link in a new tab`}
          className={`flex min-h-[31px] flex-1 items-center justify-center gap-1 hover:brightness-95 ${onEdit ? "pl-2.5 pr-1" : "px-2.5"}`}
        >
          {text}
          <Ext />
        </a>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${label} for ${where}`}
            className="flex min-h-[31px] w-7 items-center justify-center opacity-60 hover:bg-white/60 hover:opacity-100"
          >
            <Pen />
          </button>
        )}
      </span>
    );
  }
  if (!onEdit)
    return (
      <span
        className={base}
        style={chipStyle(k, s)}
        aria-label={name}
        title={STATUS_NAME[s]}
      >
        {text}
      </span>
    );
  return (
    <button
      type="button"
      onClick={onEdit}
      className={`${base} hover:shadow-sm`}
      style={chipStyle(k, s)}
      aria-label={`${name}. Edit`}
    >
      {text}
    </button>
  );
}

/* ---------------------------------- ring ---------------------------------- */
export function Ring({ pct, size = 44 }: { pct: number; size?: number }) {
  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className="flex-none -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        stroke="#f3e8f0"
        strokeWidth="4"
      />
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        stroke="#db2777"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * 94.2} 94.2`}
      />
    </svg>
  );
}

export const barColour = (pct: number) =>
  pct === 100 ? "#16a34a" : pct >= 50 ? "#f59e0b" : "#dc2626";

/** "15 of 18 docs ready · 2 missing" with a small bar. */
export function ReadyLine({ c }: { c: DocCount }) {
  const p = pctOf(c);
  const left = c.need - c.done;
  return (
    <span className="flex flex-wrap items-center gap-2 text-[13px] text-[#4b4769]">
      <span className="h-1.5 w-[90px] rounded-full bg-[#eef0f6]">
        <span
          className="block h-1.5 rounded-full"
          style={{ width: `${p}%`, background: barColour(p) }}
        />
      </span>
      <b>
        {c.done} of {c.need} docs ready
      </b>
      {c.missing ? (
        <span className="font-semibold text-red-600">
          · {c.missing} missing
        </span>
      ) : left ? (
        <span className="font-semibold text-amber-700">
          · {left} in progress
        </span>
      ) : (
        <span className="font-semibold text-green-600">· all done</span>
      )}
    </span>
  );
}

/** Done / draft / missing counts, as small tiles. */
export function CountChips({ c }: { c: DocCount }) {
  const items: [number, string, string][] = [
    [c.done, "Done", "bg-slate-100 text-[#1e1b3a]"],
    [c.draft + c.review, "Draft / review", "bg-slate-100 text-[#1e1b3a]"],
    [c.missing, "Missing", "bg-red-100 text-red-600"],
    [c.na, "Not needed", "bg-slate-50 text-slate-400"],
  ];
  return (
    <>
      {items.map(([n, l, cls]) => (
        <span key={l} className="flex items-center gap-1.5 text-[13px]">
          <span
            className={`inline-flex min-h-[24px] min-w-[30px] items-center justify-center rounded-md px-1.5 text-xs font-bold ${cls}`}
          >
            {n}
          </span>
          {l}
        </span>
      ))}
    </>
  );
}

/** Explains the colours and states. */
export function DocLegend({ keys }: { keys: DocKey[] }) {
  const ex: DocKey = keys.includes("frontend")
    ? "frontend"
    : (keys[0] ?? "epic");
  const states: [DocStatus, string][] = [
    ["done", "Done: filled in, opens the link"],
    ["review", "Review: striped"],
    ["draft", "Draft: dotted outline"],
    ["missing", "Missing: always red"],
    ["na", "Not needed"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-[#4b4769]">
      <span className="flex flex-wrap items-center gap-1.5 font-semibold">
        Colour = doc type
        {keys.map((k) => (
          <span
            key={k}
            className="inline-flex min-h-[22px] items-center rounded-md px-2 text-[11px] font-bold"
            style={{ background: DOC_INFO[k].bg, color: DOC_INFO[k].c }}
          >
            {DOC_INFO[k].label}
          </span>
        ))}
      </span>
      <span className="hidden h-5 w-px bg-[#e5e0ea] sm:block" />
      {states.map(([s, l]) => (
        <span key={s} className="flex items-center gap-1.5">
          <span
            className="inline-flex min-h-[22px] min-w-[52px] items-center justify-center gap-0.5 rounded-md text-[11px] font-bold"
            style={chipStyle(ex, s)}
          >
            {MARK[s]} {DOC_INFO[ex].label}
          </span>
          {l}
        </span>
      ))}
    </div>
  );
}

/* --------------------------------- editor --------------------------------- */
const inp =
  "mt-1 w-full min-h-[42px] rounded-[10px] border border-[#e3dceb] bg-white px-3 text-base focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";

export const docTitle = (k: DocKey, where: string) =>
  `${DOC_INFO[k].long} · ${where.split(" › ").pop()}`;

/** The small popup to set a document's status, link, owner and note. */
export function DocEditor({
  h,
  k,
  where,
  people,
  onSave,
  onTask,
  onCancel,
}: {
  h: DocHolder;
  k: DocKey;
  where: string;
  people: { id: string; name: string }[];
  onSave: (e: DocEdit) => Promise<void>;
  onTask?: (e: DocEdit) => void;
  onCancel: () => void;
}) {
  const meta = h.docs?.[k];
  const [f, setF] = useState<DocEdit>({
    url: docUrl(h, k),
    status: docStatus(h, k),
    owner: meta?.owner ?? "",
    due: meta?.due ?? "",
    note: meta?.note ?? "",
  });
  const [busy, setBusy] = useState(false);
  const info = DOC_INFO[k];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(f);
    } finally {
      setBusy(false);
    }
  };
  const ago = meta?.updatedAt
    ? new Date(meta.updatedAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 flex-none items-center justify-center rounded-[11px] text-[13px] font-bold"
          style={{ background: info.bg, color: info.c }}
        >
          {info.label}
        </span>
        <span className="min-w-0 text-sm text-[#6b6889]">{where}</span>
      </div>
      <fieldset>
        <legend className="text-xs font-semibold text-[#4b4769]">Status</legend>
        <div className="mt-1 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {(["missing", "draft", "review", "done", "na"] as DocStatus[]).map(
            (s) => (
              <button
                key={s}
                type="button"
                aria-pressed={f.status === s}
                onClick={() => setF({ ...f, status: s })}
                className="min-h-[38px] rounded-[9px] text-[11.5px] font-bold"
                style={{
                  ...chipStyle(k, s),
                  ...(f.status === s
                    ? {
                        outline: `2.5px solid ${s === "missing" ? "#dc2626" : "#db2777"}`,
                        outlineOffset: 1,
                      }
                    : {}),
                }}
              >
                {MARK[s]}{" "}
                {s === "na"
                  ? "N/A"
                  : STATUS_NAME[s].replace("In review", "Review")}
              </button>
            ),
          )}
        </div>
      </fieldset>
      <label className="block text-xs font-semibold text-[#4b4769]">
        Link
        <input
          type="text"
          inputMode="url"
          className={inp}
          value={f.url}
          placeholder="Paste Google Docs / Figma / Notion link…"
          onChange={(e) => {
            const url = e.target.value;
            // Pasting a link into a missing doc marks it done.
            setF({
              ...f,
              url,
              status: f.status === "missing" && url.trim() ? "done" : f.status,
            });
          }}
        />
      </label>
      {f.status === "missing" && f.url.trim() && (
        <p className="text-xs text-amber-700">
          Saving as Missing removes this link.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs font-semibold text-[#4b4769]">
          Owner
          <select
            className={inp}
            value={f.owner}
            onChange={(e) => setF({ ...f, owner: e.target.value })}
          >
            <option value="">Nobody</option>
            {people.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-[#4b4769]">
          Due
          <input
            type="date"
            className={inp}
            value={f.due}
            onChange={(e) => setF({ ...f, due: e.target.value })}
          />
        </label>
      </div>
      <label className="block text-xs font-semibold text-[#4b4769]">
        Note
        <input
          className={inp}
          value={f.note}
          placeholder="e.g. Add role table before review"
          onChange={(e) => setF({ ...f, note: e.target.value })}
        />
      </label>
      {ago && <p className="text-[11px] text-[#8a87a6]">Updated {ago}</p>}
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[42px] rounded-[10px] border border-[#e7e1ee] px-4 text-sm font-semibold"
        >
          Cancel
        </button>
        <span className="flex-1" />
        {onTask && (
          <button
            type="button"
            onClick={() => onTask(f)}
            className="min-h-[42px] rounded-[10px] border border-[#e7e1ee] px-3 text-sm"
          >
            + Task for this doc
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] rounded-[10px] bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

/** Picks which documents a project tracks. */
export function DocTypesForm({
  value,
  onSave,
  onCancel,
}: {
  value: DocKey[];
  onSave: (keys: DocKey[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [on, setOn] = useState<DocKey[]>(value);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!on.length) return;
        setBusy(true);
        try {
          await onSave(DOC_KEYS.filter((k) => on.includes(k)));
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3"
    >
      <p className="-mt-1 text-sm text-slate-500">
        Turn off a document this project doesn&apos;t use. Links already saved
        are kept.
      </p>
      <div className="space-y-1.5">
        {DOC_KEYS.map((k) => {
          const i = DOC_INFO[k];
          const checked = on.includes(k);
          return (
            <label
              key={k}
              className="flex min-h-[46px] cursor-pointer items-center gap-3 rounded-xl border border-[#efe7f1] px-3"
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-pink-600"
                checked={checked}
                onChange={() =>
                  setOn(checked ? on.filter((x) => x !== k) : [...on, k])
                }
              />
              <span
                className="inline-flex min-h-[26px] min-w-[46px] items-center justify-center rounded-md text-xs font-bold"
                style={{ background: i.bg, color: i.c }}
              >
                {i.label}
              </span>
              <span className="text-sm">
                {i.long} <span className="text-slate-400">· {i.sub}</span>
              </span>
            </label>
          );
        })}
      </div>
      {!on.length && <p className="text-xs text-red-600">Keep at least one.</p>}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[42px] rounded-[10px] border border-[#e7e1ee] px-4 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !on.length}
          className="min-h-[42px] rounded-[10px] bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          Save
        </button>
      </div>
    </form>
  );
}

/** Opens the doc editor for one box on a project and saves it. */
export function useDocEditor(
  save: (p: Project, d: Partial<Project>) => Promise<void>,
  peopleOf: (p: Project) => { id: string; name: string }[],
) {
  const { openModal, closeModal, toast } = useUi();
  const { openTask } = useTaskActions();
  return (p: Project, modId: string, subId: string | null, k: DocKey) => {
    const m = p.modules.find((x) => x.id === modId);
    const sub = subId ? m?.subs.find((x) => x.id === subId) : null;
    if (!m || (subId && !sub)) return;
    const h = sub ?? m;
    const where = sub
      ? `${p.name} › ${m.name} › ${sub.name}`
      : `${p.name} › ${m.name}`;
    openModal(
      <DocEditor
        h={h}
        k={k}
        where={where}
        people={peopleOf(p)}
        onCancel={closeModal}
        onSave={async (e) => {
          await save(p, { modules: projectWithDoc(p, modId, subId, k, e) });
          closeModal();
          toast("Saved");
        }}
        onTask={(e) => {
          closeModal();
          openTask(undefined, {
            title: `${DOC_INFO[k].long}: ${sub?.name ?? m.name}`,
            projectId: p.id,
            subId: sub?.id ?? m.subs[0]?.id ?? null,
            internId: e.owner && e.owner !== "me" ? e.owner : null,
            dueDate: e.due || null,
          });
        }}
      />,
      { title: docTitle(k, where) },
    );
  };
}

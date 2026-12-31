"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  allTypesOf,
  checkProgress,
  checksOf,
  customInfo,
  DOC_COLOURS,
  docInfo,
  docLink,
  docStatus,
  docTypesOf,
  docUrl,
  moduleNeeds,
  pctOf,
  projectWithDoc,
  type DocCount,
  type DocEdit,
  type DocHolder,
  type DocInfo,
  type DocStatus,
} from "@/lib/docs";
import { uid } from "@/lib/format";
import type { CustomDocType, DocCheckItem, DocKey, Project } from "@/lib/types";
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
export function chipStyle(t: DocInfo, s: DocStatus): CSSProperties {
  const { c, bg, line } = t;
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
  t,
  where,
  onEdit,
  wide,
  p,
}: {
  h: DocHolder;
  t: DocInfo;
  /** For screen readers: "Dashboard" or "Dashboard › Touring Summary". */
  where: string;
  onEdit?: () => void;
  wide?: boolean;
  /** The project, for doc types with a checklist. */
  p?: Pick<Project, "docChecks">;
}) {
  const k = t.key;
  if (checksOf(p, k).length)
    return (
      <CheckChip h={h} t={t} where={where} onEdit={onEdit} wide={wide} p={p!} />
    );
  const s = docStatus(h, k);
  const link = docLink(h, k);
  const label = t.label;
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
        style={chipStyle(t, s)}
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
        style={chipStyle(t, s)}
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
      style={chipStyle(t, s)}
      aria-label={`${name}. Edit`}
    >
      {text}
    </button>
  );
}

/**
 * A doc type with a checklist: "🗎 BE 2/2 ▾". Opens a small panel with each item
 * ticked or not and the document link. On the Modules tab it also has ✎ Edit.
 */
function CheckChip({
  h,
  t,
  where,
  onEdit,
  wide,
  p,
}: {
  h: DocHolder;
  t: DocInfo;
  where: string;
  onEdit?: () => void;
  wide?: boolean;
  p: Pick<Project, "docChecks">;
}) {
  const k = t.key;
  const [open, setOpen] = useState(false);
  // fixed position, so tables and cards that clip overflow don't cut it off
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const box = useRef<HTMLSpanElement>(null);
  const toggle = () => {
    const r = box.current?.getBoundingClientRect();
    if (r)
      setPos({
        top: r.bottom + 6,
        left: Math.max(8, Math.min(r.left, window.innerWidth - 348)),
      });
    setOpen(!open);
  };
  const s = docStatus(h, k, p);
  const cp = checkProgress(h, k, p);
  const items = checksOf(p, k);
  const ticked = new Set(h.docs?.[k]?.checks ?? []);
  const link = docLink(h, k);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // a scroll right as it opens (e.g. the tap scrolled the chip into view) doesn't count
    const opened = Date.now();
    const shut = () => Date.now() - opened > 300 && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [open]);
  const all = cp.done === cp.total;
  return (
    <span ref={box} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${t.label} for ${where}: ${cp.done} of ${cp.total} done. Show checklist`}
        onClick={toggle}
        className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-[9px] text-[12px] font-bold hover:shadow-sm ${wide ? "w-[96px]" : "px-2.5"}`}
        style={chipStyle(t, s)}
      >
        <DocIcon />
        {t.label} {cp.done}/{cp.total}
        <span aria-hidden="true" className="text-[10px] opacity-70">
          ▾
        </span>
      </button>
      {open && (
        <span
          role="dialog"
          aria-label={`${t.long} checklist`}
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-50 block w-[min(340px,92vw)] rounded-2xl border border-pink-200 bg-white p-3 text-left shadow-[0_12px_32px_rgba(30,27,58,0.16)]"
        >
          <span className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <span aria-hidden="true" style={{ color: t.c }}>
              &lt;/&gt;
            </span>
            <b className="flex-1 text-[13.5px] text-[#1e1b3a]">{t.long}</b>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${all ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}
            >
              {cp.done}/{cp.total} {all ? "Ready" : "done"}
            </span>
          </span>
          <span className="block max-h-[260px] overflow-auto py-1">
            {items.map((it) => {
              const on = ticked.has(it.id);
              return (
                <span key={it.id} className="flex items-start gap-2.5 py-1.5">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full text-[12px] font-bold ${on ? "bg-green-600 text-white" : "border-2 border-slate-300 text-transparent"}`}
                  >
                    ✓
                  </span>
                  <span className="min-w-0">
                    <b className="block text-[13px] text-[#1e1b3a]">
                      {it.label}
                      <span className="sr-only">
                        {on ? " (done)" : " (not yet)"}
                      </span>
                    </b>
                    {it.hint && (
                      <span className="block text-[12px] leading-snug text-slate-500">
                        {it.hint}
                      </span>
                    )}
                  </span>
                </span>
              );
            })}
          </span>
          <span className="flex gap-2 border-t border-slate-100 pt-2">
            {link ? (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-pink-300 text-[13px] font-semibold text-pink-600 hover:bg-pink-50"
              >
                <Ext /> Open Documentation ↗
              </a>
            ) : (
              <span className="flex min-h-[40px] flex-1 items-center justify-center text-[12px] text-slate-400">
                No link yet
              </span>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onEdit();
                }}
                className="flex min-h-[40px] items-center gap-1 rounded-xl border border-[#e7e1ee] px-3 text-[13px] font-semibold hover:bg-slate-50"
              >
                <Pen /> Edit
              </button>
            )}
          </span>
        </span>
      )}
    </span>
  );
}

const DocIcon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    className="h-3.5 w-3.5"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M6 3h9l4 4v14H6zM9 12h6M9 16h6" />
  </svg>
);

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
export function DocLegend({ types }: { types: DocInfo[] }) {
  const ex: DocInfo =
    types.find((t) => t.key === "frontend") ?? types[0] ?? docInfo("epic");
  const states: [DocStatus, string][] = [
    ["done", "Done: filled in, opens the link"],
    ["review", "Review: striped"],
    ["draft", "Draft: dotted outline"],
    ["missing", "Missing: always red"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-[#4b4769]">
      <span className="flex flex-wrap items-center gap-1.5 font-semibold">
        Colour = doc type
        {types.map((t) => (
          <span
            key={t.key}
            className="inline-flex min-h-[22px] items-center rounded-md px-2 text-[11px] font-bold"
            style={{ background: t.bg, color: t.c }}
            title={t.long}
          >
            {t.label}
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
            {MARK[s]} {ex.label}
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

export const docTitle = (t: DocInfo, where: string) =>
  `${t.long} · ${where.split(" › ").pop()}`;

/** The small popup to set a document's status, link, owner and note. */
export function DocEditor({
  h,
  t,
  where,
  onSave,
  onTask,
  onCancel,
  items = [],
}: {
  h: DocHolder;
  t: DocInfo;
  where: string;
  /** The doc type's checklist on this project, if it has one. */
  items?: DocCheckItem[];
  onSave: (e: DocEdit) => Promise<void>;
  onTask?: (e: DocEdit) => void;
  onCancel: () => void;
}) {
  const k = t.key;
  const meta = h.docs?.[k];
  const [f, setF] = useState<DocEdit>({
    url: docUrl(h, k),
    status: docStatus(h, k) === "na" ? "missing" : docStatus(h, k),
    owner: meta?.owner ?? "",
    due: meta?.due ?? "",
    note: meta?.note ?? "",
    checks: (meta?.checks ?? []).filter((c) => items.some((i) => i.id === c)),
  });
  const [busy, setBusy] = useState(false);
  const info = t;
  const hasList = items.length > 0;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      // with a checklist the ticks decide; just keep the link
      await onSave(
        hasList ? { ...f, status: f.url.trim() ? "done" : "draft" } : f,
      );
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
      {hasList && (
        <fieldset>
          <legend className="text-xs font-semibold text-[#4b4769]">
            Checklist · {f.checks?.length ?? 0}/{items.length}{" "}
            <span className="font-normal text-slate-400">
              · done when every item is ticked
            </span>
          </legend>
          <div className="mt-1 space-y-1.5">
            {items.map((it) => {
              const on = !!f.checks?.includes(it.id);
              return (
                <label
                  key={it.id}
                  className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 ${on ? "border-green-200 bg-green-50/60" : "border-[#efe7f1]"}`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setF({
                        ...f,
                        checks: on
                          ? (f.checks ?? []).filter((x) => x !== it.id)
                          : [...(f.checks ?? []), it.id],
                      })
                    }
                    className="mt-0.5 h-[18px] w-[18px] accent-green-600"
                  />
                  <span className="min-w-0">
                    <b className="block text-[13.5px]">{it.label}</b>
                    {it.hint && (
                      <span className="block text-xs text-slate-500">
                        {it.hint}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <fieldset hidden={hasList}>
        <legend className="text-xs font-semibold text-[#4b4769]">Status</legend>
        <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(["missing", "draft", "review", "done"] as DocStatus[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={f.status === s}
              onClick={() => setF({ ...f, status: s })}
              className="min-h-[38px] rounded-[9px] text-[11.5px] font-bold"
              style={{
                ...chipStyle(t, s),
                ...(f.status === s
                  ? {
                      outline: `2.5px solid ${s === "missing" ? "#dc2626" : "#db2777"}`,
                      outlineOffset: 1,
                    }
                  : {}),
              }}
            >
              {MARK[s]} {STATUS_NAME[s].replace("In review", "Review")}
            </button>
          ))}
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
      {!hasList && f.status === "missing" && f.url.trim() && (
        <p className="text-xs text-amber-700">
          Saving as Missing removes this link.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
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

/* ------------------------------- doc types ------------------------------- */
const btn =
  "min-h-[42px] rounded-[10px] border border-[#e7e1ee] px-4 text-sm font-semibold";
const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-[#1e1b3a] disabled:opacity-30";

/** Short label from a name: "Sequence diagram" → "SEQ", "UAT sign-off" → "UAT". */
export function shortLabel(name: string) {
  const w = name
    .trim()
    .split(/[\s\-_/]+/)
    .filter(Boolean);
  if (!w.length) return "";
  const caps = w[0].match(/^[A-Z0-9]{2,6}$/);
  if (caps) return caps[0];
  return (w.length > 1 ? w.map((x) => x[0]).join("") : w[0].slice(0, 4))
    .slice(0, 5)
    .toUpperCase();
}

/** Name, label and colour of a doc type you add or edit. */
function TypeFields({
  value,
  onChange,
}: {
  value: { long: string; label: string; color: string };
  onChange: (v: { long: string; label: string; color: string }) => void;
}) {
  const [touched, setTouched] = useState(!!value.label);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1.6fr_0.8fr] gap-2">
        <input
          aria-label="Doc type name"
          className={inp + " !mt-0"}
          value={value.long}
          placeholder="e.g. Sequence diagram"
          onChange={(e) =>
            onChange({
              ...value,
              long: e.target.value,
              label: touched ? value.label : shortLabel(e.target.value),
            })
          }
        />
        <input
          aria-label="Short label"
          className={inp + " !mt-0 uppercase"}
          value={value.label}
          maxLength={6}
          placeholder="SEQ"
          onChange={(e) => {
            setTouched(true);
            onChange({ ...value, label: e.target.value.toUpperCase() });
          }}
        />
      </div>
      <div
        role="radiogroup"
        aria-label="Colour"
        className="flex flex-wrap items-center gap-1.5"
      >
        <span className="mr-1 text-xs text-[#4b4769]">Colour</span>
        {DOC_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value.color === c}
            aria-label={c}
            onClick={() => onChange({ ...value, color: c })}
            className="h-7 w-7 rounded-full"
            style={{
              background: c,
              boxShadow:
                value.color === c ? "0 0 0 2px #fff, 0 0 0 4px #1e1b3a" : "",
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Which documents a project tracks, in column order. Ready-made types can be
 * turned off; your own can be added, renamed, recoloured and removed.
 */
export function DocTypesForm({
  p,
  onSave,
  onCancel,
}: {
  p: Project;
  onSave: (
    d: Pick<Project, "docTypes" | "customDocs" | "docChecks">,
  ) => Promise<void>;
  onCancel: () => void;
}) {
  const { confirm } = useUi();
  const [custom, setCustom] = useState<CustomDocType[]>(p.customDocs ?? []);
  const active = docTypesOf(p);
  // Turned-on types first (in their order), then the rest.
  const [order, setOrder] = useState<DocKey[]>(() => [
    ...active,
    ...allTypesOf(p).filter((k) => !active.includes(k)),
  ]);
  const [on, setOn] = useState<DocKey[]>(active);
  const [editing, setEditing] = useState<string | null>(null);
  const [checks, setChecks] = useState<Partial<Record<DocKey, DocCheckItem[]>>>(
    p.docChecks ?? {},
  );
  const [listOpen, setListOpen] = useState<string | null>(null);
  const setItems = (k: DocKey, list: DocCheckItem[]) =>
    setChecks({ ...checks, [k]: list });
  const [draft, setDraft] = useState({ long: "", label: "", color: "#c2410c" });
  const [busy, setBusy] = useState(false);
  const holder = { customDocs: custom };
  const used = (k: DocKey) =>
    p.modules.filter((m) => moduleNeeds([k], m).length).length;
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const o = [...order];
    [o[i], o[j]] = [o[j], o[i]];
    setOrder(o);
  };
  const add = () => {
    if (!draft.long.trim()) return;
    const t: CustomDocType = {
      key: "c_" + uid().slice(0, 8),
      long: draft.long.trim(),
      label: (draft.label.trim() || shortLabel(draft.long)).slice(0, 6),
      color: draft.color,
    };
    setCustom([...custom, t]);
    setOrder([...order, t.key]);
    setOn([...on, t.key]);
    setDraft({ long: "", label: "", color: draft.color });
  };
  const remove = async (t: CustomDocType) => {
    if (
      !(await confirm(
        <>
          Remove doc type <b>{t.long}</b>? It disappears from every module.
          Links already saved are kept, so adding it back brings them back.
        </>,
      ))
    )
      return;
    setCustom(custom.filter((x) => x.key !== t.key));
    setOrder(order.filter((k) => k !== t.key));
    setOn(on.filter((k) => k !== t.key));
  };
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!on.length) return;
        setBusy(true);
        try {
          // drop empty items and empty lists
          const docChecks: Partial<Record<DocKey, DocCheckItem[]>> = {};
          for (const [k, list] of Object.entries(checks)) {
            const clean = (list ?? [])
              .map((i) => ({
                id: i.id,
                label: i.label.trim(),
                ...(i.hint?.trim() ? { hint: i.hint.trim() } : {}),
              }))
              .filter((i) => i.label);
            if (clean.length && order.includes(k)) docChecks[k] = clean;
          }
          await onSave({
            docTypes: order.filter((k) => on.includes(k)),
            customDocs: custom,
            docChecks,
          });
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3"
    >
      <p className="-mt-1 text-sm text-slate-500">
        The documents this project tracks. Pick per module which ones it needs
        in Edit module. Use the arrows to change the column order.
      </p>
      <ul className="space-y-1.5">
        {order.map((k, i) => {
          const t = docInfo(k, holder);
          const c = custom.find((x) => x.key === k);
          const checked = on.includes(k);
          const n = used(k);
          return (
            <li
              key={k}
              className="rounded-xl border border-[#efe7f1] px-2 py-1.5"
            >
              <div
                className={`flex min-h-[40px] items-center gap-2 ${checked ? "" : "opacity-55"}`}
              >
                <span className="flex flex-col">
                  <button
                    type="button"
                    className={iconBtn + " !h-5"}
                    aria-label={`Move ${t.long} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    ▴
                  </button>
                  <button
                    type="button"
                    className={iconBtn + " !h-5"}
                    aria-label={`Move ${t.long} down`}
                    disabled={i === order.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    ▾
                  </button>
                </span>
                <span
                  className="inline-flex min-h-[26px] min-w-[52px] items-center justify-center rounded-md px-1.5 text-xs font-bold"
                  style={{ background: t.bg, color: t.c }}
                >
                  {t.label}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="text-[13.5px]">{t.long}</b>{" "}
                  <span
                    className={`text-[11px] font-bold ${c ? "text-pink-600" : "text-slate-400"}`}
                  >
                    {c ? "Custom" : "Ready-made"}
                  </span>
                  <span className="block text-[11.5px] text-[#8a87a6]">
                    {checked
                      ? `In ${n} ${n === 1 ? "module" : "modules"}`
                      : "Off for this project"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setListOpen(listOpen === k ? null : k)}
                  aria-expanded={listOpen === k}
                  aria-label={`Checklist for ${t.long}`}
                  title="Checklist: things this doc must cover"
                  className={`flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-1.5 text-[12px] font-semibold hover:bg-slate-100 ${(checks[k]?.length ?? 0) ? "text-green-700" : "text-slate-400"}`}
                >
                  ☑
                  {(checks[k]?.length ?? 0) > 0 && (
                    <span>{checks[k]!.length}</span>
                  )}
                </button>
                {c && (
                  <>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Edit ${t.long}`}
                      onClick={() => setEditing(editing === k ? null : k)}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className={iconBtn + " hover:!text-red-600"}
                      aria-label={`Remove ${t.long}`}
                      onClick={() => remove(c)}
                    >
                      ✕
                    </button>
                  </>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={`Track ${t.long}`}
                  onClick={() =>
                    setOn(checked ? on.filter((x) => x !== k) : [...on, k])
                  }
                  className="flex min-h-[40px] items-center px-1"
                >
                  <span
                    className={`relative inline-block h-5 w-9 rounded-full transition ${checked ? "bg-pink-600" : "bg-slate-200"}`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`}
                    />
                  </span>
                </button>
              </div>
              {c && editing === k && (
                <div className="mt-1.5 border-t border-slate-100 pt-2">
                  <TypeFields
                    value={c}
                    onChange={(v) =>
                      setCustom(
                        custom.map((x) => (x.key === k ? { ...x, ...v } : x)),
                      )
                    }
                  />
                </div>
              )}
              {listOpen === k && (
                <div className="mt-1.5 space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[11.5px] text-slate-500">
                    Checklist for {t.long}: tick these on each module. The doc
                    counts as done when all are ticked. You can still add a
                    link.
                  </p>
                  {(checks[k] ?? []).map((it, n) => (
                    <div key={it.id} className="flex items-start gap-1.5">
                      <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[0.9fr_1.4fr]">
                        <input
                          aria-label={`Item ${n + 1} name`}
                          className={inp + " !mt-0 !min-h-[36px]"}
                          value={it.label}
                          placeholder="e.g. BE Flow"
                          onChange={(e) =>
                            setItems(
                              k,
                              (checks[k] ?? []).map((x) =>
                                x.id === it.id
                                  ? { ...x, label: e.target.value }
                                  : x,
                              ),
                            )
                          }
                        />
                        <input
                          aria-label={`Item ${n + 1} description`}
                          className={inp + " !mt-0 !min-h-[36px]"}
                          value={it.hint ?? ""}
                          placeholder="e.g. Process flow, function flow and data flow"
                          onChange={(e) =>
                            setItems(
                              k,
                              (checks[k] ?? []).map((x) =>
                                x.id === it.id
                                  ? { ...x, hint: e.target.value }
                                  : x,
                              ),
                            )
                          }
                        />
                      </div>
                      <button
                        type="button"
                        className={iconBtn + " hover:!text-red-600"}
                        aria-label={`Remove item ${n + 1}`}
                        onClick={() =>
                          setItems(
                            k,
                            (checks[k] ?? []).filter((x) => x.id !== it.id),
                          )
                        }
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setItems(k, [
                        ...(checks[k] ?? []),
                        { id: "i_" + uid().slice(0, 8), label: "", hint: "" },
                      ])
                    }
                    className="min-h-[34px] rounded-lg px-2 text-[12.5px] font-semibold text-pink-700 hover:bg-pink-50"
                  >
                    + Add item
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="space-y-2 rounded-[14px] border-[1.5px] border-dashed border-pink-300 bg-[#fffafd] p-3">
        <b className="text-[13px]">+ New doc type</b>
        <TypeFields key={custom.length} value={draft} onChange={setDraft} />
        <div className="flex items-center gap-2">
          {draft.long.trim() && (
            <span className="text-xs text-[#6b6889]">
              Preview{" "}
              <span
                className="ml-1 inline-flex min-h-[24px] items-center rounded-md px-2 text-[11px] font-bold"
                style={{
                  background: customInfo({ key: "x", ...draft }).bg,
                  color: draft.color,
                }}
              >
                {draft.label || shortLabel(draft.long)}
              </span>
            </span>
          )}
          <span className="flex-1" />
          <button
            type="button"
            onClick={add}
            disabled={!draft.long.trim()}
            className="min-h-[38px] rounded-[10px] bg-pink-600 px-4 text-[13px] font-semibold text-white disabled:opacity-50"
          >
            Add
          </button>
        </div>
      </div>
      {!on.length && <p className="text-xs text-red-600">Keep at least one.</p>}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
        <button type="button" onClick={onCancel} className={btn}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !on.length}
          className="min-h-[42px] rounded-[10px] bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

/* ---------------------------------- needs --------------------------------- */
/** Tap-to-toggle chips: which doc types a module or sub-module needs. */
export function NeedsChips({
  types,
  value,
  base,
  onChange,
  label,
}: {
  types: DocInfo[];
  value: DocKey[];
  /** For a sub-module: what its module needs, to mark what changed. */
  base?: DocKey[];
  onChange: (v: DocKey[]) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {types.map((t) => {
        const on = value.includes(t.key);
        const added = base && on && !base.includes(t.key);
        const removed = base && !on && base.includes(t.key);
        return (
          <button
            key={t.key}
            type="button"
            aria-pressed={on}
            title={t.long}
            onClick={() =>
              onChange(
                on
                  ? value.filter((x) => x !== t.key)
                  : types
                      .map((x) => x.key)
                      .filter((k) => k === t.key || value.includes(k)),
              )
            }
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-[9px] px-2.5 text-[12px] font-bold ${removed ? "line-through" : ""}`}
            style={
              on
                ? {
                    background: t.bg,
                    color: t.c,
                    border: `1.5px solid ${added ? t.c : t.line}`,
                    boxShadow: added ? `0 0 0 1px ${t.c}` : undefined,
                  }
                : {
                    background: "#fff",
                    color: removed ? "#b6b2c6" : "#8a87a6",
                    border: "1.5px dashed #d6cfe0",
                  }
            }
          >
            <span aria-hidden="true">{on ? (added ? "+" : "✓") : "+"}</span>
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Opens the doc editor for one box on a project and saves it. */
export function useDocEditor(
  save: (p: Project, d: Partial<Project>) => Promise<void>,
) {
  const { openModal, closeModal, toast } = useUi();
  const { openTask } = useTaskActions();
  return (p: Project, modId: string, subId: string | null, k: DocKey) => {
    const m = p.modules.find((x) => x.id === modId);
    const sub = subId ? m?.subs.find((x) => x.id === subId) : null;
    if (!m || (subId && !sub)) return;
    const h = sub ?? m;
    const t = docInfo(k, p);
    const where = sub
      ? `${p.name} › ${m.name} › ${sub.name}`
      : `${p.name} › ${m.name}`;
    openModal(
      <DocEditor
        h={h}
        t={t}
        where={where}
        items={checksOf(p, k)}
        onCancel={closeModal}
        onSave={async (e) => {
          await save(p, { modules: projectWithDoc(p, modId, subId, k, e) });
          closeModal();
          toast("Saved");
        }}
        onTask={(e) => {
          closeModal();
          openTask(undefined, {
            title: `${t.long}: ${sub?.name ?? m.name}`,
            projectId: p.id,
            subId: sub?.id ?? m.subs[0]?.id ?? null,
            dueDate: e.due || null,
          });
        }}
      />,
      { title: docTitle(t, where) },
    );
  };
}

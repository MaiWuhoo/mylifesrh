"use client";

/* eslint-disable @next/next/no-img-element -- images come from Cloudinary (already optimised) or data URLs in demo mode */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { byCreated, fmt, safeUrl } from "@/lib/format";
import { imgUrl } from "@/lib/images";
import { renderMarkdown } from "@/lib/markdown";

/** What both the mentor page and the intern portal need from a note. */
export interface LNote {
  id: string;
  title: string;
  folder: string;
  category: string;
  date: string;
  createdAt?: string;
  updatedAt?: string;
  tags: string;
  content: string;
  links: string;
  images: { url: string; width?: number; height?: number; publicId?: string }[];
  kind?: "write" | "a4" | "link";
  url?: string;
  summary?: string;
  pinned?: boolean;
  pdf?: { url: string; name: string; size: number } | null;
  draft?: boolean;
  hidden?: boolean;
}

export type Accent = "pink" | "teal";
export const ACC = {
  pink: {
    hex: "#e0217a",
    soft: "#fdf2f8",
    text: "text-pink-600",
    btn: "bg-pink-600 hover:bg-pink-700",
    softBg: "bg-pink-50",
    ring: "ring-pink-200",
    border: "border-[#f1e4ee]",
    page: "bg-[#faf6fb]",
    head: "bg-[linear-gradient(100deg,#fdf2f8,#fbeaf3)]",
  },
  teal: {
    hex: "#0d9488",
    soft: "#ccfbf1",
    text: "text-teal-700",
    btn: "bg-teal-600 hover:bg-teal-700",
    softBg: "bg-teal-50",
    ring: "ring-teal-200",
    border: "border-[#e3efec]",
    page: "bg-[#f4faf9]",
    head: "bg-[linear-gradient(100deg,#e6f7f4,#d5f3ee_70%,#bfeee6)]",
  },
} as const;

export const NO_FOLDER = "No folder";
export const card = (a: Accent) =>
  `rounded-2xl border ${ACC[a].border} bg-white p-5 shadow-[0_1px_2px_rgba(27,24,56,0.04)]`;

/* ---------- small helpers ---------- */

export const tagsOf = (n: Pick<LNote, "tags" | "category">) => {
  const t = (n.tags ?? "")
    .split(",")
    .map((x) => x.trim().replace(/^#/, ""))
    .filter(Boolean);
  return t.length ? t : n.category ? [n.category] : [];
};

export const kindOf = (n: LNote): "write" | "a4" | "link" =>
  n.kind ??
  (n.pdf || (n.images.length > 0 && !n.content.trim()) ? "a4" : "write");

export const KIND_LABEL = { write: "Write", a4: "A4", link: "Link" } as const;
const KIND_ICON = { write: "</>", a4: "PDF", link: "↗" } as const;

/** "S2 - API" sorts before "S10 - Ops". */
export const byName = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** Newest change first. */
export const byUpdated = (a: LNote, b: LNote) =>
  (b.updatedAt || b.createdAt || b.date).localeCompare(
    a.updatedAt || a.createdAt || a.date,
  );

export const updatedOn = (n: LNote) =>
  fmt((n.updatedAt || n.createdAt || n.date).slice(0, 10));

export const hostOf = (u: string) => {
  try {
    const x = new URL(u);
    return x.hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

export const sizeOf = (b: number) =>
  b >= 1_000_000
    ? `${(b / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1000))} KB`;

/** Notes in a folder in reading order (the first one written comes first). */
export const inFolder = (notes: LNote[], folder: string) =>
  notes
    .filter((n) => n.folder.toLowerCase() === folder.toLowerCase())
    .sort(byCreated);

/** Tags used by these notes, most used first. */
export function tagCounts(notes: LNote[]) {
  const m = new Map<string, number>();
  for (const n of notes)
    for (const t of tagsOf(n)) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || byName(a[0], b[0]));
}

export function noteLinks(n: LNote) {
  return (n.links ?? "")
    .split("\n")
    .map((u) => u.trim())
    .filter(safeUrl);
}

/** Every outside link across these notes, once each: link notes first. */
export function usefulLinks(notes: LNote[]) {
  const seen = new Set<string>();
  const out: { url: string; title: string; noteId?: string }[] = [];
  for (const n of notes)
    if (kindOf(n) === "link" && n.url && safeUrl(n.url) && !seen.has(n.url)) {
      seen.add(n.url);
      out.push({ url: n.url, title: n.title, noteId: n.id });
    }
  for (const n of notes)
    for (const u of noteLinks(n))
      if (!seen.has(u)) {
        seen.add(u);
        out.push({ url: u, title: hostOf(u) });
      }
  return out;
}

/* ---------- tags ---------- */

const TAGC: Record<string, [string, string]> = {
  api: ["#e0e7ff", "#3730a3"],
  "api design": ["#fce7f3", "#9d174d"],
  design: ["#dcfce7", "#166534"],
  backend: ["#fce7f3", "#be185d"],
  database: ["#f3e8ff", "#6b21a8"],
  auth: ["#dbeafe", "#1e40af"],
  debug: ["#ecfccb", "#3f6212"],
  testing: ["#ffe4e6", "#be123c"],
  architecture: ["#ede9fe", "#5b21b6"],
  performance: ["#ffedd5", "#c2410c"],
};
const PAL: [string, string][] = [
  ["#e0e7ff", "#3730a3"],
  ["#dcfce7", "#166534"],
  ["#f3e8ff", "#6b21a8"],
  ["#dbeafe", "#1e40af"],
  ["#ffedd5", "#c2410c"],
  ["#ffe4e6", "#be123c"],
  ["#ecfccb", "#3f6212"],
  ["#f3f1f6", "#1b1838"],
];
export function tagColor(t: string) {
  const k = t.toLowerCase();
  if (TAGC[k]) return TAGC[k];
  let h = 0;
  for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PAL[h % PAL.length];
}
export function Tag({
  t,
  count,
  onClick,
}: {
  t: string;
  count?: number;
  onClick?: () => void;
}) {
  const [bg, fg] = tagColor(t);
  const label = count === undefined ? t : `${t} (${count})`;
  const cls =
    "inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold";
  return onClick ? (
    <button
      onClick={onClick}
      className={`${cls} hover:opacity-80`}
      style={{ background: bg, color: fg }}
    >
      {label}
    </button>
  ) : (
    <span className={cls} style={{ background: bg, color: fg }}>
      {label}
    </span>
  );
}

export function KindBadge({ n, a }: { n: LNote; a: Accent }) {
  const k = kindOf(n);
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-[11px] font-bold"
      style={{
        background: k === "a4" ? "#f3e8ff" : ACC[a].soft,
        color: k === "a4" ? "#7c3aed" : ACC[a].hex,
      }}
    >
      {k === "a4" && !n.pdf ? "IMG" : KIND_ICON[k]}
    </span>
  );
}

/* ---------- boxes ---------- */

export function Box({
  a,
  icon,
  title,
  sub,
  right,
  children,
  className = "",
}: {
  a: Accent;
  icon?: string;
  title: string;
  sub?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${card(a)} min-w-0 ${className}`}>
      <div className="mb-3 flex items-start gap-2">
        {icon && (
          <span aria-hidden="true" className={`mt-0.5 ${ACC[a].text}`}>
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold text-[#1b1838]">{title}</h2>
          {sub && <p className="text-xs text-slate-500">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function TextBtn({
  a,
  onClick,
  children,
}: {
  a: Accent;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap text-xs font-semibold ${ACC[a].text} hover:underline`}
    >
      {children}
    </button>
  );
}

/** Underlined tabs as in the mockup. */
export function LTabs<T extends string>({
  a,
  tabs,
  value,
  onChange,
}: {
  a: Accent;
  tabs: [T, string, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex gap-1 overflow-x-auto border-b border-[#eee8f2]"
    >
      {tabs.map(([k, icon, label]) => (
        <button
          key={k}
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={`flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-t-xl px-4 text-sm ${value === k ? "font-bold" : "font-semibold text-[#1b1838] hover:bg-slate-50"}`}
          style={
            value === k
              ? {
                  background: ACC[a].soft,
                  color: ACC[a].hex,
                  boxShadow: `inset 0 -3px 0 ${ACC[a].hex}`,
                }
              : undefined
          }
        >
          <span aria-hidden="true">{icon}</span>
          {label}
        </button>
      ))}
    </div>
  );
}

export function TagPills({
  a,
  tags,
  value,
  onChange,
}: {
  a: Accent;
  tags: string[];
  value: string;
  onChange: (t: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {["All", ...tags].map((t) => (
        <button
          key={t}
          onClick={() => onChange(t)}
          aria-pressed={value === t}
          className={`min-h-[32px] rounded-full px-3 text-xs font-semibold ${value === t ? "text-white" : "border border-[#e8e4ef] bg-white text-[#1b1838] hover:bg-slate-50"}`}
          style={value === t ? { background: ACC[a].hex } : undefined}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

/* ---------- note table ---------- */

export function NoteTable({
  a,
  notes,
  onOpen,
  onTag,
  menu,
  extra,
  empty = "No notes yet.",
}: {
  a: Accent;
  notes: LNote[];
  onOpen: (id: string) => void;
  onTag?: (t: string) => void;
  menu?: (n: LNote) => ReactNode;
  /** A small mark after the title, e.g. "Read". */
  extra?: (n: LNote) => ReactNode;
  empty?: string;
}) {
  if (!notes.length)
    return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-[#eee8f2] text-left text-xs font-semibold text-slate-500">
            <th className="py-2 pr-3 font-semibold">Note Title</th>
            <th className="py-2 pr-3 font-semibold">Folder</th>
            <th className="py-2 pr-3 font-semibold">Tags</th>
            <th className="py-2 pr-3 font-semibold">Updated</th>
            {menu && (
              <th className="w-10 py-2">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f3eff6]">
          {notes.map((n) => (
            <tr key={n.id} className="hover:bg-slate-50/60">
              <td className="py-2.5 pr-3">
                <button
                  onClick={() => onOpen(n.id)}
                  className="flex min-w-0 items-center gap-2.5 text-left"
                >
                  <KindBadge n={n} a={a} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-[#1b1838] hover:underline">
                      {n.title}
                    </span>
                    {(n.draft || n.hidden || extra) && (
                      <span className="mt-0.5 flex gap-1.5 text-[11px]">
                        {n.draft && (
                          <span className="rounded bg-amber-100 px-1.5 font-semibold text-amber-800">
                            Draft
                          </span>
                        )}
                        {n.hidden && (
                          <span className="rounded bg-slate-100 px-1.5 font-semibold text-slate-600">
                            Only you
                          </span>
                        )}
                        {extra?.(n)}
                      </span>
                    )}
                  </span>
                </button>
              </td>
              <td className="max-w-[220px] truncate py-2.5 pr-3 text-slate-600">
                <span aria-hidden="true" className="mr-1 text-slate-400">
                  ▭
                </span>
                {n.folder || NO_FOLDER}
              </td>
              <td className="py-2.5 pr-3">
                <span className="flex flex-wrap gap-1">
                  {tagsOf(n)
                    .slice(0, 3)
                    .map((t) => (
                      <Tag
                        key={t}
                        t={t}
                        onClick={onTag ? () => onTag(t) : undefined}
                      />
                    ))}
                </span>
              </td>
              <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">
                {updatedOn(n)}
              </td>
              {menu && <td className="py-2.5">{menu(n)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** ⋯ menu. Items close it when clicked. The list is placed on screen
 * (position fixed), so a scrolling table or a rounded box never cuts it off. */
export function RowMenu({
  label,
  items,
}: {
  label: string;
  items: [string, () => void, boolean?][];
}) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  return (
    <details
      className="relative"
      onToggle={(e) => {
        const d = e.currentTarget;
        if (!d.open) return setPos(null);
        const r = d.querySelector("summary")!.getBoundingClientRect();
        const h = items.length * 40 + 10;
        const below = window.innerHeight - r.bottom > h + 8;
        setPos({
          top: below ? r.bottom + 4 : Math.max(8, r.top - h - 4),
          right: Math.max(8, window.innerWidth - r.right),
        });
      }}
    >
      <summary
        aria-label={label}
        className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 [&::-webkit-details-marker]:hidden"
      >
        ⋯
      </summary>
      {pos && (
        <>
          {/* click anywhere else to close */}
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={(e) =>
              e.currentTarget.closest("details")?.removeAttribute("open")
            }
            className="fixed inset-0 z-40 cursor-default"
          />
          <div
            className="fixed z-50 w-44 rounded-xl border border-[#eee8f2] bg-white p-1 shadow-lg"
            style={{ top: pos.top, right: pos.right }}
          >
            {items.map(([t, fn, danger]) => (
              <button
                key={t}
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest("details")?.removeAttribute("open");
                  fn();
                }}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 ${danger ? "text-rose-600" : "text-[#1b1838]"}`}
              >
                {t}
              </button>
            ))}
          </div>
        </>
      )}
    </details>
  );
}

/* ---------- featured / folders ---------- */

export function FeaturedCards({
  a,
  notes,
  onOpen,
}: {
  a: Accent;
  notes: LNote[];
  onOpen: (id: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {notes.map((n) => (
        <button
          key={n.id}
          onClick={() => onOpen(n.id)}
          className={`flex min-w-0 flex-col gap-2 rounded-xl border ${ACC[a].border} bg-white p-3.5 text-left hover:shadow-md`}
        >
          <span className="flex items-start gap-2.5">
            <KindBadge n={n} a={a} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-[#1b1838]">
                {n.title}
              </span>
              <span className="line-clamp-2 text-xs text-slate-500">
                {n.summary || n.folder || NO_FOLDER}
              </span>
            </span>
            <span aria-label="Pinned">📌</span>
          </span>
          <span className="flex flex-wrap gap-1">
            {tagsOf(n)
              .slice(0, 2)
              .map((t) => (
                <Tag key={t} t={t} />
              ))}
          </span>
        </button>
      ))}
    </div>
  );
}

export function FolderCards({
  a,
  folders,
  counts,
  onOpen,
  menu,
}: {
  a: Accent;
  folders: string[];
  counts: (f: string) => number;
  onOpen: (f: string) => void;
  menu?: (f: string) => ReactNode;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {folders.map((f) => {
        const n = counts(f);
        return (
          <div
            key={f}
            className={`flex items-center gap-2 rounded-xl border ${ACC[a].border} bg-white p-3`}
          >
            <button
              onClick={() => onOpen(f)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 flex-none items-center justify-center rounded-lg"
                style={{ background: ACC[a].soft, color: ACC[a].hex }}
              >
                ▭
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#1b1838]">
                  {f}
                </span>
                <span className="text-xs text-slate-500">
                  {n} {n === 1 ? "note" : "notes"}
                </span>
              </span>
            </button>
            {menu?.(f)}
          </div>
        );
      })}
    </div>
  );
}

/** Folders tab: folder list on the left, its notes in reading order on the right. */
export function FolderBrowser({
  a,
  folders,
  notes,
  current,
  onPick,
  onOpen,
  head,
  extra,
  empty,
  leftHead,
}: {
  a: Accent;
  folders: string[];
  notes: LNote[];
  current: string;
  onPick: (f: string) => void;
  onOpen: (id: string) => void;
  head?: ReactNode;
  extra?: (n: LNote) => ReactNode;
  empty: string;
  leftHead?: ReactNode;
}) {
  const list = inFolder(notes, current);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className={`${card(a)} p-3`}>
        <div className="mb-2 flex items-center justify-between px-2">
          <h2 className="text-sm font-bold text-[#1b1838]">Learning Folders</h2>
          {leftHead}
        </div>
        <ul className="space-y-1">
          {folders.map((f) => {
            const on = f === current;
            return (
              <li key={f}>
                <button
                  onClick={() => onPick(f)}
                  aria-pressed={on}
                  className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-2.5 text-left text-sm hover:bg-slate-50"
                  style={on ? { background: ACC[a].soft } : undefined}
                >
                  <span
                    aria-hidden="true"
                    style={{ color: ACC[a].hex }}
                    className="flex-none"
                  >
                    ▭
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate ${on ? "font-bold" : "font-medium"} text-[#1b1838]`}
                  >
                    {f}
                  </span>
                  <span className="flex-none rounded-full bg-white px-2 text-xs text-slate-500 ring-1 ring-[#eee8f2]">
                    {inFolder(notes, f).length}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      <section className={card(a)}>
        <div className="mb-4 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-[#1b1838]">
              {current || NO_FOLDER}
            </h2>
            <p className="text-xs text-slate-500">
              {list.length} {list.length === 1 ? "note" : "notes"} · oldest
              first, so read them in order
            </p>
          </div>
          {head}
        </div>
        {list.length ? (
          <ol className="space-y-2">
            {list.map((n, i) => (
              <li key={n.id}>
                <button
                  onClick={() => onOpen(n.id)}
                  className={`flex w-full items-start gap-3 rounded-xl border ${ACC[a].border} p-3 text-left hover:shadow-sm`}
                >
                  <span
                    className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-bold"
                    style={{ background: ACC[a].soft, color: ACC[a].hex }}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <b className="text-sm text-[#1b1838]">{n.title}</b>
                      <span className="text-[11px] text-slate-400">
                        {KIND_LABEL[kindOf(n)]}
                      </span>
                      {n.draft && (
                        <span className="rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">
                          Draft
                        </span>
                      )}
                      {extra?.(n)}
                    </span>
                    {n.summary && (
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {n.summary}
                      </span>
                    )}
                    <span className="mt-1.5 flex flex-wrap items-center gap-1">
                      {tagsOf(n)
                        .slice(0, 3)
                        .map((t) => (
                          <Tag key={t} t={t} />
                        ))}
                      <span className="ml-auto text-xs text-slate-400">
                        {updatedOn(n)}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-500">
            {empty}
          </p>
        )}
      </section>
    </div>
  );
}

/* ---------- resources ---------- */

export interface Res {
  title: string;
  url: string;
  sub?: string;
  short?: string;
  cls?: string;
  onOpen?: () => void;
}

export function ResList({ a, items }: { a: Accent; items: Res[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((r) => {
        const inner = (
          <>
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg text-[11px] font-bold ${r.cls ?? ""}`}
              style={
                r.cls
                  ? undefined
                  : { background: ACC[a].soft, color: ACC[a].hex }
              }
            >
              {r.short ?? "↗"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-[#1b1838]">
                {r.title}
              </span>
              <span className="block truncate text-xs text-slate-500">
                {r.sub ?? hostOf(r.url)}
              </span>
            </span>
            <span aria-hidden="true" className="text-slate-400">
              ↗
            </span>
          </>
        );
        const cls =
          "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-slate-50";
        return (
          <li key={r.url + r.title}>
            {r.onOpen ? (
              <button onClick={r.onOpen} className={cls}>
                {inner}
              </button>
            ) : (
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cls}
              >
                {inner}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- note detail ---------- */

function useBlobUrl(url: string) {
  const [src, setSrc] = useState(url);
  useEffect(() => {
    if (!url.startsWith("data:")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSrc(url);
      return;
    }
    // browsers do not show a PDF from a data: URL in a frame, so turn it into a blob
    let made = "";
    fetch(url)
      .then((r) => r.blob())
      .then((b) => {
        made = URL.createObjectURL(b);
        setSrc(made);
      })
      .catch(() => setSrc(url));
    return () => {
      if (made) URL.revokeObjectURL(made);
    };
  }, [url]);
  return src;
}

function PdfView({ pdf }: { pdf: NonNullable<LNote["pdf"]> }) {
  const src = useBlobUrl(pdf.url);
  return (
    <div className="overflow-hidden rounded-xl border border-[#eee8f2]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#eee8f2] bg-slate-50 px-3 py-2 text-sm">
        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-bold text-rose-700">
          PDF
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold">
          {pdf.name}
        </span>
        <span className="text-xs text-slate-500">
          A4{pdf.size ? ` · ${sizeOf(pdf.size)}` : ""}
        </span>
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg px-2 py-1 text-xs font-semibold hover:bg-white"
        >
          Open full screen ↗
        </a>
      </div>
      {/* one page fills the width at A4 size; scroll inside for the rest */}
      <iframe
        title={pdf.name}
        src={`${src}#navpanes=0&view=FitH`}
        className="block w-full bg-slate-100"
        style={{ aspectRatio: "210 / 297" }}
      />
      <p className="border-t border-[#eee8f2] px-3 py-2 text-xs text-slate-500">
        Each page shows at full A4 size. Scroll inside to read the next pages.
      </p>
    </div>
  );
}

const ZOOM_MIN = 50;
const ZOOM_MAX = 400;
const clampZoom = (z: number) =>
  Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)));

/** Typing somewhere, or a popup is open: leave the keys alone. */
const keysBusy = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    !!t?.closest("input, textarea, select, [contenteditable=true]") ||
    !!document.querySelector("[role=dialog]")
  );
};

/**
 * Uploaded pages, one at a time: ‹ › and page numbers to flip, zoom in and
 * out (buttons, Ctrl + scroll, pinch, double-click, + − 0 keys), drag to move
 * around when zoomed, and full screen.
 */
function ImagePages({ images }: { images: LNote["images"] }) {
  const many = images.length > 1;
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [full, setFull] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [ratio, setRatio] = useState<Record<number, number>>({});
  const wrap = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(
    null,
  );
  const pinch = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ d: number; z: number } | null>(null);
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const i = Math.min(at, images.length - 1);
  const im = images[i];
  const r =
    ratio[i] ?? (im.width && im.height ? im.width / im.height : 210 / 297);
  // "Fit" = the whole page shows inside the box; zoom is a % of that.
  const pad = 32;
  const fitW = Math.max(
    120,
    Math.min(box.w - pad, (box.h - pad) * r) || box.w - pad,
  );
  const w = (fitW * zoom) / 100;
  const zoomed = w > box.w - pad + 1 || w / r > box.h - pad + 1;

  const go = (n: number) => {
    setAt(Math.max(0, Math.min(images.length - 1, n)));
    const v = view.current;
    if (v) {
      v.scrollTop = 0;
      v.scrollLeft = Math.max(0, (v.scrollWidth - v.clientWidth) / 2);
    }
  };
  /** Zooms around a point of the box (default: its middle). */
  const zoomTo = (z: number, px?: number, py?: number) => {
    const v = view.current;
    const next = clampZoom(z);
    const old = zoomRef.current;
    if (!v || next === old) return setZoom(next);
    const cx = px ?? v.clientWidth / 2;
    const cy = py ?? v.clientHeight / 2;
    const fx = (v.scrollLeft + cx) / v.scrollWidth;
    const fy = (v.scrollTop + cy) / v.scrollHeight;
    zoomRef.current = next;
    setZoom(next);
    requestAnimationFrame(() => {
      v.scrollLeft = fx * v.scrollWidth - cx;
      v.scrollTop = fy * v.scrollHeight - cy;
    });
  };
  const step = (dir: 1 | -1) =>
    zoomTo(zoomRef.current * (dir > 0 ? 1.25 : 0.8));

  // Size of the viewing box.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const ro = new ResizeObserver(() =>
      setBox({ w: v.clientWidth, h: v.clientHeight }),
    );
    ro.observe(v);
    return () => ro.disconnect();
  }, []);
  // Full screen on and off (Esc included).
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  // Ctrl + scroll (and trackpad pinch) zooms; plain scroll still scrolls.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = v.getBoundingClientRect();
      zoomTo(
        zoomRef.current * Math.exp(-e.deltaY / 300),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    };
    v.addEventListener("wheel", wheel, { passive: false });
    return () => v.removeEventListener("wheel", wheel);
  });
  // ← → flip, + − zoom, 0 fit.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (keysBusy(e)) return;
      if (e.key === "ArrowRight" && many) go(i + 1);
      else if (e.key === "ArrowLeft" && many) go(i - 1);
      else if (e.key === "+" || e.key === "=") step(1);
      else if (e.key === "-" || e.key === "_") step(-1);
      else if (e.key === "0") setZoom(100);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrap.current?.requestFullscreen?.().catch(() => {});
  };

  const b =
    "flex h-9 min-w-9 items-center justify-center rounded-lg border border-[#e7e1ee] bg-white px-2.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40";
  const nav =
    "absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-xl shadow-[0_2px_10px_rgba(30,27,58,0.18)] hover:bg-pink-50 disabled:pointer-events-none disabled:opacity-0";

  return (
    <div
      ref={wrap}
      className={`flex flex-col overflow-hidden border border-[#eee8f2] bg-white ${full ? "h-screen" : "rounded-xl"}`}
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#eee8f2] px-3 py-2">
        <span className="mr-auto text-[13px] font-semibold text-[#1b1838]">
          🖼 {images.length} {images.length === 1 ? "page" : "pages"}
        </span>
        <button
          type="button"
          className={b}
          aria-label="Zoom out"
          disabled={zoom <= ZOOM_MIN}
          onClick={() => step(-1)}
        >
          −
        </button>
        <button
          type="button"
          className={`${b} min-w-[64px]`}
          aria-label={`Zoom ${zoom}%. Back to 100%`}
          title="Back to 100%"
          onClick={() => setZoom(100)}
        >
          {zoom}%
        </button>
        <button
          type="button"
          className={b}
          aria-label="Zoom in"
          disabled={zoom >= ZOOM_MAX}
          onClick={() => step(1)}
        >
          +
        </button>
        <button
          type="button"
          className={b}
          onClick={() => setZoom(100)}
          title="Show the whole page"
        >
          Fit
        </button>
        <span className="mx-1 h-5 w-px bg-[#e7e1ee]" />
        <button type="button" className={b} onClick={toggleFull}>
          {full ? "✕ Exit full screen" : "⇱ Full screen"}
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {many && (
          <>
            <button
              type="button"
              className={`${nav} left-3`}
              aria-label="Previous page"
              disabled={i === 0}
              onClick={() => go(i - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              className={`${nav} right-3`}
              aria-label="Next page"
              disabled={i === images.length - 1}
              onClick={() => go(i + 1)}
            >
              ›
            </button>
          </>
        )}
        <div
          ref={view}
          className={`overflow-auto bg-slate-100 ${full ? "h-full" : "h-[min(78vh,880px)] min-h-[360px]"} ${zoomed ? "cursor-grab active:cursor-grabbing" : ""}`}
          style={{ touchAction: zoomed ? "none" : "pan-y" }}
          onDoubleClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (zoom > 100) setZoom(100);
            else zoomTo(200, e.clientX - rect.left, e.clientY - rect.top);
          }}
          onPointerDown={(e) => {
            pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinch.current.size === 2) {
              const [p, q] = [...pinch.current.values()];
              pinchStart.current = {
                d: Math.hypot(p.x - q.x, p.y - q.y),
                z: zoomRef.current,
              };
              drag.current = null;
              return;
            }
            if (!zoomed || e.button !== 0) return;
            const v = e.currentTarget;
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              l: v.scrollLeft,
              t: v.scrollTop,
            };
            v.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (pinch.current.has(e.pointerId))
              pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinchStart.current && pinch.current.size === 2) {
              const [p, q] = [...pinch.current.values()];
              const d = Math.hypot(p.x - q.x, p.y - q.y);
              const rect = e.currentTarget.getBoundingClientRect();
              zoomTo(
                (pinchStart.current.z * d) / (pinchStart.current.d || 1),
                (p.x + q.x) / 2 - rect.left,
                (p.y + q.y) / 2 - rect.top,
              );
              return;
            }
            const d = drag.current;
            if (!d) return;
            e.currentTarget.scrollLeft = d.l - (e.clientX - d.x);
            e.currentTarget.scrollTop = d.t - (e.clientY - d.y);
          }}
          onPointerUp={(e) => {
            pinch.current.delete(e.pointerId);
            if (pinch.current.size < 2) pinchStart.current = null;
            drag.current = null;
          }}
          onPointerCancel={(e) => {
            pinch.current.delete(e.pointerId);
            pinchStart.current = null;
            drag.current = null;
          }}
        >
          <div
            className="flex min-h-full min-w-full items-center justify-center p-4"
            style={{ width: zoomed ? w + pad : undefined }}
          >
            <img
              key={im.url + i}
              src={imgUrl({ publicId: "", ...im })}
              alt={many ? `Page ${i + 1} of ${images.length}` : "Picture"}
              draggable={false}
              onLoad={(e) => {
                const t = e.currentTarget;
                if (t.naturalWidth && t.naturalHeight && !ratio[i])
                  setRatio((o) => ({
                    ...o,
                    [i]: t.naturalWidth / t.naturalHeight,
                  }));
              }}
              className="block h-auto max-w-none select-none rounded-md bg-white shadow-[0_2px_10px_rgba(30,27,58,0.12)]"
              style={{ width: box.w ? w : "100%", aspectRatio: `${r}` }}
            />
          </div>
        </div>
        {zoomed && (
          <span className="pointer-events-none absolute bottom-3 right-4 rounded-full bg-[#1b1838]/85 px-3 py-1.5 text-xs text-white">
            ✋ Drag to move around
          </span>
        )}
        {/* the next page loads early so flipping is instant */}
        {images[i + 1] && (
          <link
            rel="prefetch"
            as="image"
            href={imgUrl({ publicId: "", ...images[i + 1] })}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[#eee8f2] px-3 py-2">
        <b className="min-w-[48px] text-[13px] text-[#1b1838]">
          {i + 1} / {images.length}
        </b>
        {many && (
          <div
            className="flex flex-1 flex-wrap justify-center gap-1.5"
            role="group"
            aria-label="Pages"
          >
            {images.map((_, k) => (
              <button
                key={k}
                type="button"
                aria-label={`Page ${k + 1}`}
                aria-current={k === i ? "page" : undefined}
                onClick={() => go(k)}
                className={`h-8 min-w-8 rounded-lg px-1.5 text-xs font-bold ${k === i ? "bg-pink-600 text-white" : "border border-[#e7e1ee] bg-white text-[#4b4769] hover:bg-pink-50"}`}
              >
                {k + 1}
              </button>
            ))}
          </div>
        )}
        <a
          href={im.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${b} ml-auto`}
        >
          ⇱ Full size ↗
        </a>
      </div>
    </div>
  );
}

/** Markdown with numbered heading ids, and the headings for "On this page". */
function withToc(md: string) {
  let k = 0;
  const toc: string[] = [];
  const html = renderMarkdown(md).replace(
    /<h3>([\s\S]*?)<\/h3>/g,
    (_, inner: string) => {
      toc.push(inner.replace(/<[^>]+>/g, ""));
      return `<h3 id="sec-${k++}" class="scroll-mt-20">${inner}</h3>`;
    },
  );
  return { html, toc };
}

export function NoteDetail({
  a,
  n,
  notes,
  author,
  backHref,
  hrefOf,
  actions,
  footer,
}: {
  a: Accent;
  n: LNote;
  /** Notes the reader can see, for the folder list, related notes and Prev/Next. */
  notes: LNote[];
  author: string;
  backHref: string;
  hrefOf: (id: string) => string;
  actions?: ReactNode;
  footer?: ReactNode;
}) {
  const k = kindOf(n);
  const { html, toc } = useMemo(() => withToc(n.content ?? ""), [n.content]);
  const folderList = inFolder(notes, n.folder);
  const at = folderList.findIndex((x) => x.id === n.id);
  const prev = at > 0 ? folderList[at - 1] : null;
  const next =
    at >= 0 && at < folderList.length - 1 ? folderList[at + 1] : null;
  const tags = tagsOf(n);
  const related = notes
    .filter((x) => x.id !== n.id)
    .map((x) => ({ x, s: tagsOf(x).filter((t) => tags.includes(t)).length }))
    .filter((r) => r.s > 0)
    .sort((p, q) => q.s - p.s || byUpdated(p.x, q.x))
    .slice(0, 4)
    .map((r) => r.x);
  const links = noteLinks(n);
  const side =
    toc.length > 0 ||
    (!!n.folder && folderList.length > 0) ||
    related.length > 0 ||
    links.length > 0;
  const words = (n.content ?? "").split(/\s+/).filter(Boolean).length;
  // With several pages, the summary sits right above them as a TL;DR.
  const tldr = !!n.summary?.trim() && n.images.length > 1;
  const readMin = Math.max(1, Math.round(n.images.length * 1.2 + words / 200));
  const folderShort = (n.folder || NO_FOLDER).split(/\s[-–]\s/)[0];
  const meta: [string, string][] = [
    [
      "Folder",
      at >= 0 && n.folder
        ? `${folderShort} · Part ${at + 1} of ${folderList.length}`
        : n.folder || NO_FOLDER,
    ],
    ["By", author],
    [k === "a4" ? "Uploaded" : "Updated", updatedOn(n)],
    k === "a4"
      ? [
          "Type",
          n.pdf
            ? "A4 PDF"
            : `A4 · ${n.images.length} ${n.images.length === 1 ? "page" : "pages"}`,
        ]
      : k === "link"
        ? ["Type", "Link"]
        : ["Read", `${Math.max(1, Math.round(words / 200))} min`],
  ];

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
        <Link
          href={backHref}
          className={`font-semibold ${ACC[a].text} hover:underline`}
        >
          ← Learning Library
        </Link>
        <span>/</span>
        <span className="max-w-[260px] truncate">{n.folder || NO_FOLDER}</span>
        <span>/</span>
        <span className="max-w-[260px] truncate font-medium text-[#1b1838]">
          {n.title}
        </span>
      </nav>
      <div
        className={`grid items-start gap-4 ${side ? "xl:grid-cols-[minmax(0,1fr)_300px]" : ""}`}
      >
        <article className={`${card(a)} min-w-0 sm:p-7`}>
          <header className="flex flex-wrap items-start gap-3">
            <KindBadge n={n} a={a} />
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold text-[#1b1838]">
                {n.title}
                {n.pinned && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                    📌 Pinned
                  </span>
                )}
                {n.draft && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    Draft
                  </span>
                )}
              </h1>
              {n.summary && !tldr && (
                <p className="mt-1 text-sm text-slate-600">{n.summary}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                {tags.map((t) => (
                  <Tag key={t} t={t} />
                ))}
              </div>
            </div>
            {actions}
          </header>
          <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
            {meta.map(([kk, v]) => (
              <div key={kk} className="min-w-0">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {kk}
                </dt>
                <dd className="truncate text-sm font-medium text-[#1b1838]">
                  {v}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 space-y-5">
            {n.url && safeUrl(n.url) && (
              <a
                href={n.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-3 rounded-xl border ${ACC[a].border} p-4 hover:shadow-md`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-xl text-lg"
                  style={{ background: ACC[a].soft, color: ACC[a].hex }}
                >
                  ↗
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-[#1b1838]">
                    {hostOf(n.url)}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {n.url}
                  </span>
                </span>
                <span
                  className={`rounded-lg px-3 py-2 text-sm font-semibold text-white ${ACC[a].btn}`}
                >
                  Open
                </span>
              </a>
            )}
            {n.pdf && <PdfView pdf={n.pdf} />}
            {tldr && (
              <div className="flex items-start gap-3 rounded-2xl border border-pink-200 bg-[#fff7fb] px-4 py-3">
                <span aria-hidden="true" className="text-lg">
                  💡
                </span>
                <p className="text-sm leading-relaxed text-[#1b1838]">
                  <b className="text-pink-700">TL;DR</b> · {n.summary}{" "}
                  <span className="text-slate-500">
                    · {n.images.length} pages · about {readMin} min
                  </span>
                </p>
              </div>
            )}
            {n.images.length > 0 && <ImagePages images={n.images} />}
            {n.content.trim() && (
              <div
                className="md text-[15px] leading-relaxed text-slate-700"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )}
          </div>

          {n.folder && (prev || next) && (
            <div className="mt-6 grid gap-3 border-t border-[#eee8f2] pt-4 sm:grid-cols-2">
              {prev ? (
                <Link
                  href={hrefOf(prev.id)}
                  className={`rounded-xl border ${ACC[a].border} p-3 hover:shadow-sm`}
                >
                  <span className="block text-xs text-slate-500">
                    ← Previous in {folderShort}
                  </span>
                  <span className="block truncate text-sm font-semibold text-[#1b1838]">
                    {prev.title}
                  </span>
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link
                  href={hrefOf(next.id)}
                  className={`rounded-xl border ${ACC[a].border} p-3 text-right hover:shadow-sm`}
                >
                  <span className="block text-xs text-slate-500">
                    Next in {folderShort} →
                  </span>
                  <span className="block truncate text-sm font-semibold text-[#1b1838]">
                    {next.title}
                  </span>
                </Link>
              )}
            </div>
          )}
          {footer && <p className="mt-4 text-xs text-slate-400">{footer}</p>}
        </article>

        {side && (
          <aside className="space-y-4">
            {toc.length > 0 && (
              <Box a={a} title="On this page">
                <ul className="space-y-0.5">
                  {toc.map((t, i) => (
                    <li key={i}>
                      <a
                        href={`#sec-${i}`}
                        onClick={(e) => {
                          e.preventDefault();
                          document
                            .getElementById(`sec-${i}`)
                            ?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className="block border-l-2 border-[#eee8f2] py-1 pl-3 text-sm text-[#4b4869] hover:text-[#1b1838]"
                        style={
                          i === 0 ? { borderColor: ACC[a].hex } : undefined
                        }
                      >
                        {t}
                      </a>
                    </li>
                  ))}
                </ul>
              </Box>
            )}
            {n.folder && folderList.length > 0 && (
              <Box a={a} title="In this folder" sub="Read in this order.">
                <ol className="space-y-1">
                  {folderList.map((x, i) => (
                    <li key={x.id}>
                      <Link
                        href={hrefOf(x.id)}
                        aria-current={x.id === n.id ? "page" : undefined}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                        style={
                          x.id === n.id
                            ? { background: ACC[a].soft }
                            : undefined
                        }
                      >
                        <span
                          className="flex h-6 w-6 flex-none items-center justify-center rounded-full text-[11px] font-bold"
                          style={
                            x.id === n.id
                              ? { background: ACC[a].hex, color: "#fff" }
                              : { background: "#f3f1f6", color: "#4b4869" }
                          }
                        >
                          {i + 1}
                        </span>
                        <span
                          className={`min-w-0 flex-1 truncate ${x.id === n.id ? "font-bold" : "font-medium"}`}
                        >
                          {x.title}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {KIND_LABEL[kindOf(x)]}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </Box>
            )}
            {related.length > 0 && (
              <Box a={a} title="Related notes">
                <ul className="space-y-1">
                  {related.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={hrefOf(r.id)}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                      >
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {r.title}
                        </span>
                        <Tag
                          t={tagsOf(r).find((t) => tags.includes(t)) ?? ""}
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Box>
            )}
            {links.length > 0 && (
              <Box a={a} title="Links in this note">
                <ResList
                  a={a}
                  items={links.map((u) => ({
                    title: hostOf(u),
                    url: u,
                    sub: u,
                  }))}
                />
              </Box>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

/* ---------- Learning Library: pathways ---------- */

export const PATHWAYS = [
  {
    key: "frontend",
    name: "Frontend Development",
    desc: "UI development, React, TypeScript, state management and frontend best practices.",
    icon: "M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01M10 13l-2 2 2 2M14 13l2 2-2 2",
  },
  {
    key: "backend",
    name: "Backend Development",
    desc: "API development, LoopBack, authentication, authorization and database.",
    icon: "M4 4h16v5H4zM4 10h16v5H4zM4 16h16v4H4zM16 6.5h.01M16 12.5h.01M7 18h.01",
  },
  {
    key: "general",
    name: "General Development",
    desc: "Development workflow, Git, documentation, SOP and useful tools.",
    icon: "M12 3 3 8l9 5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5",
  },
] as const;
export type PathKey = (typeof PATHWAYS)[number]["key"];
export const pathOf = (k?: string | null) =>
  PATHWAYS.find((p) => p.key === k) ?? PATHWAYS[2];

const LSvg = ({
  d,
  className = "h-5 w-5",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`flex-none ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
const BOOK =
  "M2 5c3-1.5 6.5-1.5 10 1 3.5-2.5 7-2.5 10-1v14c-3-1.5-6.5-1.5-10 1-3.5-2.5-7-2.5-10-1zM12 6v14";
const FOLDER =
  "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
const EYE =
  "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";
const TYPE_ICON = {
  pdf: "M6 3h9l4 4v14H6zM14 3v5h5",
  images: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  write: BOOK,
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
};
/** "PDF", "Images", "Note" or "Link", with its icon. */
export function typeOf(n: LNote) {
  const k = kindOf(n);
  if (k === "link") return { label: "Link", d: TYPE_ICON.link };
  if (k === "a4")
    return n.pdf
      ? { label: "PDF", d: TYPE_ICON.pdf }
      : { label: "Images", d: TYPE_ICON.images };
  return { label: "Note", d: TYPE_ICON.write };
}

/** Big header used on the library and pathway pages. */
export function LibHead({
  a,
  icon,
  title,
  sub,
  right,
}: {
  a: Accent;
  icon: string;
  title: string;
  sub: string;
  right?: ReactNode;
}) {
  return (
    <header
      className={`relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl px-5 py-5 sm:px-7 ${ACC[a].head}`}
    >
      <span
        aria-hidden="true"
        className="flex h-16 w-16 flex-none items-center justify-center rounded-2xl bg-white/80 shadow-sm"
        style={{ color: ACC[a].hex }}
      >
        <LSvg d={icon} className="h-8 w-8" />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-3xl font-bold text-[#1b1838]">{title}</h1>
        <p className="text-[15px] text-[#4b4869]">{sub}</p>
      </div>
      {right}
    </header>
  );
}

/** The three pathway cards. */
export function PathwayCards({
  a,
  count,
  onOpen,
}: {
  a: Accent;
  count: (k: PathKey) => { folders: number; notes: number };
  onOpen: (k: PathKey) => void;
}) {
  const tints =
    a === "pink"
      ? ["#fdf2f8", "#fce7f3", "#fff1f5"]
      : ["#f0fdfa", "#e6f7f4", "#ecfeff"];
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {PATHWAYS.map((p, i) => {
        const c = count(p.key);
        return (
          <section
            key={p.key}
            className={`relative flex flex-col overflow-hidden rounded-3xl border ${ACC[a].border} p-6 shadow-[0_6px_24px_rgba(27,24,56,0.06)]`}
            style={{
              background: `linear-gradient(160deg, #fff 35%, ${tints[i]})`,
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-16 h-40 w-64 rounded-[50%]"
              style={{ background: tints[i] }}
            />
            <span className="relative" style={{ color: ACC[a].hex }}>
              <LSvg d={p.icon} className="h-16 w-16" />
            </span>
            <h2 className="relative mt-4 text-2xl font-bold text-[#1b1838]">
              {p.name}
            </h2>
            <p className="relative mt-2 flex-1 text-[15px] leading-relaxed text-[#4b4869]">
              {p.desc}
            </p>
            <p className="relative mt-3 text-xs font-semibold text-slate-500">
              {c.folders} {c.folders === 1 ? "folder" : "folders"} · {c.notes}{" "}
              {c.notes === 1 ? "note" : "notes"}
            </p>
            <button
              type="button"
              onClick={() => onOpen(p.key)}
              className={`relative mt-4 inline-flex min-h-[46px] w-fit items-center gap-2 rounded-xl px-5 text-[15px] font-semibold text-white ${ACC[a].btn}`}
            >
              View Pathway <span aria-hidden="true">→</span>
            </button>
          </section>
        );
      })}
    </div>
  );
}

export interface LibFolder {
  name: string;
  description: string;
  notes: LNote[];
}

/** One pathway: its folders as sections, each with its notes in reading order. */
export function PathwayFolders({
  a,
  folders,
  onOpen,
  menu,
  folderMenu,
  extra,
  empty,
}: {
  a: Accent;
  folders: LibFolder[];
  onOpen: (id: string) => void;
  menu?: (n: LNote) => ReactNode;
  folderMenu?: (f: LibFolder) => ReactNode;
  extra?: (n: LNote) => ReactNode;
  empty: string;
}) {
  const [shut, setShut] = useState<string[]>(
    folders.slice(1).map((f) => f.name),
  );
  if (!folders.length)
    return (
      <p className={`${card(a)} py-10 text-center text-sm text-slate-500`}>
        {empty}
      </p>
    );
  return (
    <div className="space-y-3">
      {folders.map((f) => {
        const on = !shut.includes(f.name);
        const toggle = () =>
          setShut((s) => (on ? [...s, f.name] : s.filter((x) => x !== f.name)));
        return (
          <section
            key={f.name}
            className={`rounded-2xl border ${ACC[a].border} bg-white`}
          >
            <div
              className={`flex items-center gap-3 px-4 py-3 ${on ? "rounded-t-2xl" : "rounded-2xl"}`}
              style={{ background: ACC[a].soft }}
            >
              <button
                type="button"
                onClick={toggle}
                aria-expanded={on}
                className="flex min-w-0 flex-1 items-center gap-4 text-left"
              >
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-white/70"
                  style={{ color: ACC[a].hex }}
                >
                  <LSvg d={FOLDER} className="h-7 w-7" />
                </span>
                <span className="min-w-0">
                  <b className="block truncate text-lg text-[#1b1838]">
                    {f.name}
                  </b>
                  <span className="block truncate text-sm text-[#4b4869]">
                    {f.description ||
                      `${f.notes.length} ${f.notes.length === 1 ? "note" : "notes"}`}
                  </span>
                </span>
              </button>
              {folderMenu?.(f)}
              <button
                type="button"
                onClick={toggle}
                aria-label={on ? `Close ${f.name}` : `Open ${f.name}`}
                aria-expanded={on}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#1b1838] hover:bg-white/60"
              >
                <LSvg
                  d="M6 9l6 6 6-6"
                  className={`h-5 w-5 transition ${on ? "rotate-180" : ""}`}
                />
              </button>
            </div>
            {on &&
              (f.notes.length ? (
                <ul className="divide-y divide-[#f3eff6] px-2 py-1">
                  {f.notes.map((n) => {
                    const ty = typeOf(n);
                    return (
                      <li
                        key={n.id}
                        className="flex flex-wrap items-center gap-3 px-2 py-2.5 lg:flex-nowrap"
                      >
                        <button
                          type="button"
                          onClick={() => onOpen(n.id)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-10 w-10 flex-none items-center justify-center rounded-lg"
                            style={{
                              background: ACC[a].soft,
                              color: ACC[a].hex,
                            }}
                          >
                            <LSvg d={ty.d} />
                          </span>
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2">
                              <b className="text-[15px] text-[#1b1838] hover:underline">
                                {n.title}
                              </b>
                              {n.pinned && (
                                <span aria-label="Pinned" title="Pinned">
                                  📌
                                </span>
                              )}
                              {n.draft && (
                                <span className="rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">
                                  Draft
                                </span>
                              )}
                              {n.hidden && (
                                <span className="rounded bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">
                                  Only you
                                </span>
                              )}
                              {extra?.(n)}
                            </span>
                            {n.summary && (
                              <span className="block truncate text-[13px] text-[#4b4869]">
                                {n.summary}
                              </span>
                            )}
                          </span>
                        </button>
                        <span className="hidden w-[260px] flex-none flex-wrap gap-1.5 md:flex">
                          {tagsOf(n)
                            .slice(0, 3)
                            .map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-[#f3f1f6] px-2.5 py-0.5 text-xs font-medium text-[#4b4869]"
                              >
                                {t}
                              </span>
                            ))}
                        </span>
                        <span
                          className={`inline-flex w-[96px] flex-none items-center justify-center gap-1.5 rounded-full border ${ACC[a].border} bg-white py-1 text-xs font-semibold text-[#1b1838]`}
                        >
                          <LSvg d={ty.d} className="h-3.5 w-3.5" />
                          {ty.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpen(n.id)}
                          aria-label={`View ${n.title}`}
                          className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-[#1b1838] hover:bg-slate-100"
                        >
                          <LSvg d={EYE} />
                        </button>
                        {menu?.(n)}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-4 py-5 text-center text-sm text-slate-500">
                  No notes in this folder yet.
                </p>
              ))}
          </section>
        );
      })}
    </div>
  );
}

/** Search box for the library header. */
export function LibSearch({
  value,
  onChange,
  ph,
}: {
  value: string;
  onChange: (v: string) => void;
  ph: string;
}) {
  return (
    <label className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-[#ece6f0] bg-white px-3 sm:w-[340px]">
      <span aria-hidden="true" className="text-slate-400">
        ⌕
      </span>
      <input
        aria-label="Search notes"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={ph}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
      />
    </label>
  );
}
export const LIB_BOOK = BOOK;

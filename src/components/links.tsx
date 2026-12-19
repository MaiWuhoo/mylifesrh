"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useUi } from "@/components/providers/UiProvider";
import { safeUrl, stripProto } from "@/lib/format";
import {
  detectPlatform,
  GROUP_INFO,
  LINK_GROUPS,
  orderGroups,
  OTHER_GROUP,
  PLATFORM_STYLE,
  PLATFORMS,
  type Visibility,
} from "@/lib/links";

/* ------------------------------ looks ------------------------------ */
export type Accent = "pink" | "teal";
const A = {
  pink: {
    hero: "bg-gradient-to-r from-[#fde7f1] via-[#fdf2f8] to-[#f9d2e6]",
    btn: "bg-pink-600 text-white hover:bg-pink-700",
    soft: "bg-pink-50 text-pink-700",
    ring: "ring-pink-300 bg-pink-50",
    text: "text-pink-600",
    focus: "focus:border-pink-400 focus:ring-pink-100",
    check: "accent-pink-600",
    chip: "border-pink-300 bg-pink-50",
    icon: "text-[#f9a8d4]",
  },
  teal: {
    hero: "bg-gradient-to-r from-[#d9f3ee] via-[#e9f8f5] to-[#c7efe7]",
    btn: "bg-teal-600 text-white hover:bg-teal-700",
    soft: "bg-teal-50 text-teal-700",
    ring: "ring-teal-300 bg-teal-50",
    text: "text-teal-700",
    focus: "focus:border-teal-400 focus:ring-teal-100",
    check: "accent-teal-600",
    chip: "border-teal-300 bg-teal-50",
    icon: "text-[#5eead4]",
  },
};
const Svg = ({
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
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
const D = {
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z",
  pin: "M9 4h6l-1 6 4 3v2H6v-2l4-3zM12 15v6",
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  chev: "M6 9l6 6 6-6",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
};

export function PlatIcon({
  platform,
  size = "h-10 w-10",
}: {
  platform: string;
  size?: string;
}) {
  const p = PLATFORM_STYLE[platform] ?? PLATFORM_STYLE.Website;
  return (
    <span
      className={`flex ${size} flex-none items-center justify-center rounded-full text-[13px] font-bold ${p.cls}`}
    >
      {p.short}
    </span>
  );
}
function GroupIcon({ name }: { name: string }) {
  const g = GROUP_INFO[name] ?? OTHER_GROUP;
  return (
    <span
      className={`flex h-11 w-11 flex-none items-center justify-center rounded-full ${g.cls}`}
    >
      <Svg d={g.d} className="h-[22px] w-[22px]" />
    </span>
  );
}

/* ------------------------------ the page body ------------------------------ */
export interface LinkRow {
  id: string;
  name: string;
  url: string;
  notes: string;
  group: string;
  platform: string;
  /** "Shared with interns", "Only me"… */
  vis: { label: string; kind: "shared" | "some" | "private" };
  fav: boolean;
  pinned: boolean;
  /** Edit, pin and delete are offered. */
  canEdit: boolean;
  /** Small extra tag (project name). */
  tag?: string;
}
export interface LinkFilter {
  key: string;
  label: string;
  test: (r: LinkRow) => boolean;
}

const VIS_CLS = {
  shared: "bg-emerald-50 text-emerald-700",
  some: "bg-blue-50 text-blue-700",
  private: "bg-slate-100 text-slate-600",
};
const VIS_ICON = { shared: D.users, some: D.users, private: D.lock };

export function LinksView({
  accent,
  title,
  sub,
  pinSub,
  rows,
  scopes,
  filters,
  onNew,
  onFav,
  onEdit,
  onPin,
  onDelete,
  emptyText,
  canPin = true,
}: {
  accent: Accent;
  title: string;
  sub: ReactNode;
  pinSub: string;
  rows: LinkRow[];
  scopes: LinkFilter[];
  filters: LinkFilter[];
  onNew: () => void;
  onFav: (r: LinkRow) => void;
  onEdit: (r: LinkRow) => void;
  onPin?: (r: LinkRow) => void;
  onDelete: (r: LinkRow) => void;
  emptyText: ReactNode;
  canPin?: boolean;
}) {
  const a = A[accent];
  const { toast } = useUi();
  const [scope, setScope] = useState(scopes[0].key);
  const [filter, setFilter] = useState(filters[0].key);
  const [view, setView] = useState<"list" | "grid">("list");
  const [q, setQ] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<string | null>(null);

  const ql = q.trim().toLowerCase();
  const sc = scopes.find((s) => s.key === scope) ?? scopes[0];
  const fl = filters.find((f) => f.key === filter) ?? filters[0];
  const list = rows.filter(
    (r) =>
      sc.test(r) &&
      fl.test(r) &&
      (!ql ||
        `${r.name} ${r.notes} ${r.group} ${r.platform} ${r.url} ${r.tag ?? ""}`
          .toLowerCase()
          .includes(ql)),
  );
  const groups = orderGroups(list.map((r) => r.group)).map(
    (g) =>
      [
        g,
        list
          .filter((r) => r.group === g)
          .sort((x, y) => x.name.localeCompare(y.name)),
      ] as const,
  );
  const pinned = rows.filter((r) => r.pinned).slice(0, 6);
  const showPinned =
    canPin &&
    pinned.length > 0 &&
    scope === scopes[0].key &&
    filter === filters[0].key &&
    !ql;

  const copy = async (r: LinkRow) => {
    setMenu(null);
    try {
      await navigator.clipboard.writeText(r.url);
      toast("Link copied");
    } catch {
      toast("Couldn't copy. Open the link and copy it from the address bar.");
    }
  };
  const run = (fn: () => void) => () => {
    setMenu(null);
    fn();
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            {title}
            <span className={a.text}>_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">{sub}</p>
        </div>
        <div
          role="group"
          aria-label="Which links"
          className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
        >
          {scopes.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={s.key === scope}
              onClick={() => setScope(s.key)}
              className={`min-h-[40px] whitespace-nowrap rounded-[9px] px-4 text-sm font-medium ${s.key === scope ? "bg-[#1e1b3a] text-white" : "text-[#1e1b3a] hover:bg-slate-50"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onNew}
          className={`min-h-[44px] whitespace-nowrap rounded-xl px-4 text-sm font-semibold shadow-sm ${a.btn}`}
        >
          + New link
        </button>
      </header>

      {showPinned && (
        <section
          className={`flex items-center gap-5 rounded-[20px] px-5 py-4 ${a.hero}`}
        >
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex items-center gap-2.5">
              <span className={a.text}>
                <Svg d={D.pin} className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-lg font-semibold leading-tight">
                  Pinned Links
                </h2>
                <p className="text-xs text-[#4b4769]">{pinSub}</p>
              </div>
            </div>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(230px,1fr))]">
              {pinned.map((r) => (
                <a
                  key={r.id}
                  href={safeUrl(r.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm hover:shadow"
                >
                  <PlatIcon platform={r.platform} size="h-11 w-11" />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{r.name}</b>
                    <span className="block truncate text-xs text-[#4b4769]">
                      {r.notes || stripProto(r.url)}
                    </span>
                  </span>
                  <Svg d={D.ext} className="h-4 w-4 text-slate-500" />
                </a>
              ))}
            </div>
          </div>
          <span
            aria-hidden="true"
            className={`hidden h-[100px] w-[160px] flex-none items-center justify-center rounded-2xl bg-[#1e1b3a] text-4xl font-bold shadow-lg xl:flex ${a.icon}`}
          >
            &lt;/&gt;
          </span>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-[44px] min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[#e7e1ee] bg-white px-3">
          <Svg d={D.search} className="h-[18px] w-[18px] text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search links, categories, or description…"
            aria-label="Search links"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={f.key === filter}
              onClick={() => setFilter(f.key)}
              className={`min-h-[44px] whitespace-nowrap rounded-xl border px-3.5 text-[13px] font-medium ${f.key === filter ? "border-[#1e1b3a] bg-[#1e1b3a] text-white" : "border-[#e7e1ee] bg-white text-[#1e1b3a] hover:bg-slate-50"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label="Layout"
          className="inline-flex rounded-xl border border-[#e7e1ee] bg-white p-[3px]"
        >
          {(
            [
              ["grid", D.grid, "Grid view"],
              ["list", D.list, "List view"],
            ] as const
          ).map(([k, d, l]) => (
            <button
              key={k}
              type="button"
              aria-label={l}
              aria-pressed={view === k}
              onClick={() => setView(k)}
              className={`flex h-9 w-10 items-center justify-center rounded-[9px] ${view === k ? a.soft : "text-slate-500 hover:bg-slate-50"}`}
            >
              <Svg d={d} className="h-[18px] w-[18px]" />
            </button>
          ))}
        </div>
      </div>

      {!groups.length && (
        <p className="rounded-2xl border border-[#efe9f3] bg-white p-8 text-center text-sm text-slate-500">
          {rows.length
            ? "No links match. Try another word or filter."
            : emptyText}
        </p>
      )}

      {groups.map(([g, items]) => {
        const open = !closed[g];
        const info = GROUP_INFO[g];
        return (
          <section
            key={g}
            className="rounded-2xl border border-[#efe9f3] bg-white px-4 pb-1 sm:px-5"
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setClosed((c) => ({ ...c, [g]: open }))}
              className="flex w-full items-center gap-3.5 py-3.5 text-left"
            >
              <GroupIcon name={g} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2.5">
                  <b className="text-lg">{g}</b>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${(info ?? OTHER_GROUP).cls}`}
                  >
                    {items.length} {items.length === 1 ? "link" : "links"}
                  </span>
                </span>
                {info?.desc && (
                  <span className="block text-[13px] text-[#4b4769]">
                    {info.desc}
                  </span>
                )}
              </span>
              <Svg
                d={D.chev}
                className={`h-5 w-5 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
              />
            </button>
            {open && view === "list" && (
              <ul className="border-t border-[#f3eff6]">
                {items.map((r) => (
                  <li
                    key={r.id}
                    className="relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#f6f3f8] py-3 last:border-0 sm:flex-nowrap"
                  >
                    <PlatIcon platform={r.platform} />
                    <div className="min-w-0 flex-1">
                      <a
                        href={safeUrl(r.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#1e1b3a] hover:underline"
                      >
                        {r.name}
                        <Svg d={D.ext} className="h-3.5 w-3.5 text-slate-500" />
                      </a>
                      <p className="truncate text-[13px] text-[#4b4769]">
                        {r.notes || stripProto(r.url)}
                        {r.tag ? (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                            {r.tag}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <span className="flex flex-none items-center gap-2 sm:w-[320px] sm:justify-end">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#fbf4f9] px-2.5 py-1 text-xs font-semibold text-[#1e1b3a]">
                        {r.platform}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${VIS_CLS[r.vis.kind]}`}
                      >
                        <Svg d={VIS_ICON[r.vis.kind]} className="h-3.5 w-3.5" />
                        {r.vis.label}
                      </span>
                    </span>
                    <StarBtn on={r.fav} onClick={() => onFav(r)} />
                    <span className="w-10 flex-none">
                      {r.canEdit && (
                        <button
                          type="button"
                          aria-label={`More for ${r.name}`}
                          aria-expanded={menu === r.id}
                          onClick={() => setMenu(menu === r.id ? null : r.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-lg font-bold text-[#1e1b3a] hover:bg-slate-100"
                        >
                          ⋯
                        </button>
                      )}
                    </span>
                    {menu === r.id && (
                      <Menu onClose={() => setMenu(null)}>
                        <MenuBtn onClick={run(() => onEdit(r))}>
                          Edit link
                        </MenuBtn>
                        {onPin && (
                          <MenuBtn onClick={run(() => onPin(r))}>
                            {r.pinned
                              ? "Unpin from quick access"
                              : "Pin to quick access"}
                          </MenuBtn>
                        )}
                        <MenuBtn onClick={() => copy(r)}>Copy URL</MenuBtn>
                        <MenuBtn danger onClick={run(() => onDelete(r))}>
                          Delete
                        </MenuBtn>
                      </Menu>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {open && view === "grid" && (
              <div className="grid gap-3 border-t border-[#f3eff6] py-3 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
                {items.map((r) => (
                  <div
                    key={r.id}
                    className="flex min-w-0 flex-col gap-2 rounded-2xl border border-[#efe9f3] p-3.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <PlatIcon platform={r.platform} size="h-9 w-9" />
                      <a
                        href={safeUrl(r.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 truncate text-sm font-semibold hover:underline"
                      >
                        {r.name} ↗
                      </a>
                      <StarBtn on={r.fav} onClick={() => onFav(r)} />
                    </div>
                    <p className="line-clamp-2 flex-1 text-[13px] text-[#4b4769]">
                      {r.notes || stripProto(r.url)}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-[#fbf4f9] px-2 py-0.5 text-xs font-semibold">
                        {r.platform}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${VIS_CLS[r.vis.kind]}`}
                      >
                        {r.vis.label}
                      </span>
                      {r.canEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(r)}
                          className={`ml-auto min-h-[32px] rounded-lg px-2 text-xs font-semibold ${a.text} hover:bg-slate-50`}
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function StarBtn({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={on}
      onClick={onClick}
      className={`flex h-10 w-10 flex-none items-center justify-center rounded-lg hover:bg-slate-100 ${on ? "text-amber-500" : "text-slate-400"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill={on ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={D.star} />
      </svg>
    </button>
  );
}
function Menu({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const t = setTimeout(() => document.addEventListener("mousedown", out), 0);
    document.addEventListener("keydown", esc);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      role="menu"
      className="absolute right-0 top-[52px] z-20 flex w-56 flex-col rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-black/5"
    >
      {children}
    </div>
  );
}
const MenuBtn = ({
  children,
  onClick,
  danger,
}: {
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
}) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className={`min-h-[40px] rounded-lg px-3 text-left text-sm hover:bg-slate-50 ${danger ? "text-red-600" : "text-[#1e1b3a]"}`}
  >
    {children}
  </button>
);

/* ------------------------------ the form ------------------------------ */
export interface LinkFormValue {
  name: string;
  url: string;
  group: string;
  platform: string;
  notes: string;
  visibility: Visibility;
  internIds: string[];
  pinned: boolean;
}

export function LinkForm({
  accent,
  initial,
  editing,
  interns,
  groups,
  mentorMode,
  onSave,
  onCancel,
  onDelete,
}: {
  accent: Accent;
  initial?: Partial<LinkFormValue>;
  editing: boolean;
  /** Mentor only: who can be picked for "Selected interns". */
  interns?: { id: string; name: string }[];
  /** Groups already in use, so a new one you typed shows up again. */
  groups: string[];
  mentorMode: boolean;
  onSave: (v: LinkFormValue, notify: boolean) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const a = A[accent];
  const [f, setF] = useState<LinkFormValue>({
    name: initial?.name ?? "",
    url: initial?.url ?? "",
    group: initial?.group ?? "Documentation",
    platform: initial?.platform ?? "",
    notes: initial?.notes ?? "",
    visibility: initial?.visibility ?? (mentorMode ? "all" : "private"),
    internIds: initial?.internIds ?? [],
    pinned: initial?.pinned ?? false,
  });
  const [newGroup, setNewGroup] = useState(false);
  const [notify, setNotify] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof LinkFormValue>(k: K, v: LinkFormValue[K]) =>
    setF((s) => ({ ...s, [k]: v }));
  const detected = detectPlatform(f.url);
  const allGroups = orderGroups(
    [...LINK_GROUPS, ...groups, f.group].filter(Boolean),
  );
  const inp = `w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 sm:text-sm ${a.focus}`;
  const lbl = "mb-1.5 block text-sm font-semibold text-[#1e1b3a]";

  const onUrl = (v: string) => {
    const p = detectPlatform(v);
    setF((s) => ({ ...s, url: v, platform: p || s.platform }));
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const url = f.url.trim();
    if (!safeUrl(url))
      return setErr("The URL must start with https:// or http://");
    if (!f.group.trim()) return setErr("Pick a category.");
    if (f.visibility === "selected" && !f.internIds.length)
      return setErr("Pick at least one intern, or choose another option.");
    setErr("");
    setBusy(true);
    try {
      await onSave(
        {
          ...f,
          name: f.name.trim(),
          url,
          group: f.group.trim(),
          notes: f.notes.trim(),
          platform: f.platform || detected || "Website",
        },
        notify && f.visibility !== "private",
      );
    } finally {
      setBusy(false);
    }
  };
  const VIS: [Visibility, string, string][] = [
    ["private", "Private", "Only me"],
    ["all", "All interns", "Share with all interns"],
    ["selected", "Selected interns", "Choose specific interns"],
  ];

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className={lbl}>
          Link title <span className={a.text}>*</span>
        </span>
        <input
          autoFocus
          required
          className={inp}
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="e.g. Backend Documentation Template"
        />
      </label>
      <label className="block">
        <span className={lbl}>
          URL <span className={a.text}>*</span>
        </span>
        <input
          required
          type="url"
          inputMode="url"
          className={inp}
          value={f.url}
          onChange={(e) => onUrl(e.target.value)}
          placeholder="https://"
        />
        {detected && (
          <span className="mt-1 block text-xs font-medium text-emerald-700">
            ✓ {detected} link: platform set for you
          </span>
        )}
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className={lbl}>
            Category <span className={a.text}>*</span>
          </span>
          {newGroup ? (
            <div className="flex gap-2">
              <input
                autoFocus
                aria-label="New category"
                className={inp}
                value={f.group}
                onChange={(e) => set("group", e.target.value)}
                placeholder="e.g. Onboarding"
              />
              <button
                type="button"
                onClick={() => {
                  setNewGroup(false);
                  if (!f.group.trim()) set("group", "Documentation");
                }}
                className="min-h-[44px] rounded-xl px-3 text-sm text-slate-600 hover:bg-slate-100"
              >
                Back
              </button>
            </div>
          ) : (
            <select
              aria-label="Category"
              className={inp}
              value={f.group}
              onChange={(e) => {
                if (e.target.value === "__new") {
                  setNewGroup(true);
                  set("group", "");
                } else set("group", e.target.value);
              }}
            >
              {allGroups.map((g) => (
                <option key={g}>{g}</option>
              ))}
              <option value="__new">+ New category…</option>
            </select>
          )}
        </div>
        <label className="block">
          <span className={lbl}>Platform</span>
          <select
            className={inp}
            value={f.platform || detected || "Website"}
            onChange={(e) => set("platform", e.target.value)}
          >
            {PLATFORMS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className={lbl}>Description</span>
        <textarea
          rows={3}
          maxLength={200}
          className={`${inp} py-2.5`}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="What is this link for?"
        />
        <span className="mt-0.5 block text-right text-xs text-slate-500">
          {f.notes.length} / 200
        </span>
      </label>

      {mentorMode ? (
        <>
          <fieldset className="border-t border-slate-100 pt-3">
            <legend className="mb-1 text-sm font-semibold text-[#1e1b3a]">
              Visibility &amp; Access
            </legend>
            {VIS.map(([k, t, d]) => (
              <label
                key={k}
                className="flex min-h-[40px] cursor-pointer items-center gap-3 text-sm"
              >
                <input
                  type="radio"
                  name="vis"
                  checked={f.visibility === k}
                  onChange={() => set("visibility", k)}
                  className={`h-4 w-4 ${a.check}`}
                />
                <span>
                  <b>{t}</b> <span className="text-slate-500">– {d}</span>
                </span>
              </label>
            ))}
            {f.visibility === "selected" && (
              <div className="ml-7 mt-1">
                {interns && interns.length ? (
                  <div className="flex flex-wrap gap-2">
                    {interns.map((i) => {
                      const on = f.internIds.includes(i.id);
                      return (
                        <button
                          key={i.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            set(
                              "internIds",
                              on
                                ? f.internIds.filter((x) => x !== i.id)
                                : [...f.internIds, i.id],
                            )
                          }
                          className={`flex min-h-[38px] items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] font-medium ${on ? a.chip : "border-slate-200 bg-white"}`}
                        >
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e1b3a] text-xs font-bold text-white">
                            {i.name.charAt(0).toUpperCase()}
                          </span>
                          {i.name}
                          {on && " ✓"}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No active interns yet.
                  </p>
                )}
                <p className="mt-1.5 text-xs text-slate-500">
                  {f.internIds.length} of {interns?.length ?? 0} interns can see
                  this link.
                </p>
              </div>
            )}
          </fieldset>
          <div className="space-y-1 border-t border-slate-100 pt-3">
            <label className="flex min-h-[40px] cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={f.pinned}
                onChange={(e) => set("pinned", e.target.checked)}
                className={`h-4 w-4 ${a.check}`}
              />
              <span>
                <b>Pin to quick access</b>{" "}
                <span className="text-slate-500">(Pinned Links)</span>
              </span>
            </label>
            <label
              className={`flex min-h-[40px] items-center gap-3 text-sm ${f.visibility === "private" ? "opacity-50" : "cursor-pointer"}`}
            >
              <input
                type="checkbox"
                disabled={f.visibility === "private"}
                checked={notify && f.visibility !== "private"}
                onChange={(e) => setNotify(e.target.checked)}
                className={`h-4 w-4 ${a.check}`}
              />
              <span>
                <b>Tell interns by email</b>{" "}
                <span className="text-slate-500">
                  {f.visibility === "private"
                    ? "(off for private links)"
                    : f.visibility === "all"
                      ? `(all ${interns?.length ?? 0} interns)`
                      : `(${f.internIds.length} selected)`}
                </span>
              </span>
            </label>
          </div>
        </>
      ) : (
        <p
          className={`flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm ${a.soft}`}
        >
          <Svg d={D.lock} className="mt-0.5 h-4 w-4" />
          <span>
            <b>Only you can see this link.</b> It shows under My Links.
          </span>
        </p>
      )}

      {err && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {err}
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-slate-100 pt-4">
        {editing && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="min-h-[44px] rounded-xl px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            Delete link
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className={`min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-60 ${a.btn}`}
        >
          {busy ? "Saving…" : editing ? "Save changes" : "Save link"}
        </button>
      </div>
    </form>
  );
}

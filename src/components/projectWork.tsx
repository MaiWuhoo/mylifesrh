"use client";

import { useEffect, useState, type FormEvent } from "react";
import { detectPlatform } from "@/lib/links";
import { onProject, safeUrl, shortName, stripProto, uid } from "@/lib/format";
import {
  PLINK_GROUPS,
  type Module,
  type Project,
  type ProjectLink,
  type SubModule,
  type Task,
} from "@/lib/types";
import {
  addCount,
  docInfo,
  docStatus,
  docTypesOf,
  emptyCount,
  moduleCount,
  moduleNeeds,
  pctOf,
  projectCount,
  subNeeds,
} from "@/lib/docs";
import type { DocKey, DocMetaMap } from "@/lib/types";
import {
  CountChips,
  DocChip,
  DocLegend,
  DocTypesForm,
  NeedsChips,
  ReadyLine,
  Ring,
  useDocEditor,
} from "./docStatus";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { useRo } from "./providers/ReadOnly";
import { TaskBoard } from "./taskBoard";
import { useTaskActions } from "./tasks";

/* ------------------------------ shared ------------------------------ */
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
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  circle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  doc: "M6 3h9l4 4v14H6zM9 12h6M9 16h6M9 8h3",
  folder:
    "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
};
const card = "min-w-0 rounded-2xl border border-[#efe9f3] bg-white";
const inp =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";
const sel =
  "min-h-[40px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-sm";
const Search = ({
  value,
  onChange,
  ph,
}: {
  value: string;
  onChange: (v: string) => void;
  ph: string;
}) => (
  <label className="flex min-h-[40px] min-w-[200px] items-center gap-2 rounded-xl border border-[#e7e1ee] bg-white px-3">
    <Svg d={D.search} className="h-4 w-4 text-slate-400" />
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={ph}
      aria-label={ph}
      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
    />
  </label>
);
const Av = ({ name, teal }: { name: string; teal?: boolean }) => (
  <span
    title={name}
    className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ring-white ${teal ? "bg-teal-600" : "bg-[#1e1b3a]"}`}
  >
    {name.trim().charAt(0).toUpperCase() || "?"}
  </span>
);
function Actions({
  onCancel,
  onDelete,
  busy,
  label,
}: {
  onCancel: () => void;
  onDelete?: () => void;
  busy: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="min-h-[44px] rounded-xl px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          Delete
        </button>
      )}
      <span className="flex-1" />
      <button
        type="button"
        onClick={onCancel}
        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={busy}
        className="min-h-[44px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}
/** People who can be picked on this project: you and its interns. */
function usePeople(p: Project) {
  const { db } = useData();
  return [
    { id: "me", name: "You", teal: false },
    ...db.interns
      .filter((i) => onProject(i, p.id))
      .map((i) => ({ id: i.id, name: shortName(i), teal: true })),
  ];
}

/* ------------------------------ modules ------------------------------ */
const MI = {
  dash: "M4 4h16v16H4zM4 9h16M9 9v11M12 13h5M12 16h3",
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
  pin: "M12 21s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12zM12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  phone:
    "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2zM15 3a6 6 0 0 1 6 6M15 7a2 2 0 0 1 2 2",
  doc: "M6 3h9l4 4v14H6zM9 12h6M9 16h6M9 8h3",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  server: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
  chev: "M6 9l6 6 6-6",
};
function modIcon(name: string) {
  const n = name.toLowerCase();
  if (/dash|overview|summary|home/.test(n)) return MI.dash;
  if (/user|manage|role|access|member|staff/.test(n)) return MI.users;
  if (/zone|location|map|area|site/.test(n)) return MI.pin;
  if (/call|phone|contact/.test(n)) return MI.phone;
  if (/report|log|document|export/.test(n)) return MI.doc;
  if (/auth|login|security|password/.test(n)) return MI.lock;
  if (/pay|claim|billing|invoice|salary/.test(n)) return MI.card;
  if (/notif|alert|announce/.test(n)) return MI.bell;
  if (/setting|config|setup/.test(n)) return MI.gear;
  return MI.layers;
}
export function ModulesTab({
  p,
  save,
}: {
  p: Project;
  save: (d: Partial<Project>) => Promise<void>;
}) {
  const ro = useRo();
  const { openModal, closeModal, toast, confirm } = useUi();
  const { openTask } = useTaskActions();
  const people = usePeople(p);
  const keys = docTypesOf(p);
  const info = (k: DocKey) => docInfo(k, p);
  // ?mod=<id> (from the Docs tracker) opens that module.
  const [focus] = useState(() =>
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("mod"),
  );
  const [open, setOpen] = useState<string[]>(() => {
    const first = p.modules[0] ? [p.modules[0].id] : [];
    return focus && !first.includes(focus) ? [...first, focus] : first;
  });
  const [missingOnly, setMissingOnly] = useState(false);
  const subs = p.modules.reduce((n, m) => n + m.subs.length, 0);
  const toggle = (id: string) =>
    setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const editDoc = useDocEditor((_, d) => save(d));
  const all = projectCount(p, keys);

  // ...and scrolls to it.
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(
      () =>
        document
          .getElementById(`mod-${focus}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      150,
    );
    return () => clearTimeout(t);
  }, [focus]);

  const openM = (m?: Module) =>
    openModal(
      <ModuleForm
        m={m}
        p={p}
        people={people}
        onCancel={closeModal}
        onDelete={m ? () => delM(m) : undefined}
        onSave={async (d) => {
          await save({
            modules: m
              ? p.modules.map((x) => {
                  if (x.id !== m.id) return x;
                  const next = { ...x, ...d };
                  // "Every doc type" is stored as no list at all.
                  if (!d.needs) delete next.needs;
                  return next;
                })
              : [...p.modules, { id: uid(), ...d }],
          });
          closeModal();
          toast(m ? "Saved" : "Module added");
        }}
      />,
      { title: m ? "Edit Module" : "Add Module", wide: true },
    );
  const delM = async (m: Module) => {
    if (
      !(await confirm(
        <>
          Delete module <b>{m.name}</b> and its sub-modules? Linked tasks are
          kept.
        </>,
      ))
    )
      return;
    await save({ modules: p.modules.filter((x) => x.id !== m.id) });
    closeModal();
    toast("Module deleted");
  };
  const openTypes = () =>
    openModal(
      <DocTypesForm
        p={p}
        onCancel={closeModal}
        onSave={async (d) => {
          await save(d);
          closeModal();
          toast("Saved");
        }}
      />,
      { title: `⚙ Doc types · ${p.name}`, wide: true },
    );

  const hasMissing = (m: Module, s: SubModule) =>
    subNeeds(keys, m, s).some((k) => docStatus(s, k, p) === "missing");
  const shown = missingOnly
    ? p.modules.filter((m) => moduleCount(m, keys, p).missing > 0)
    : p.modules;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold text-[#1e1b3a]">Project Modules</h2>
          <p className="text-[15px] text-[#4b4769]">
            {p.modules.length} {p.modules.length === 1 ? "module" : "modules"} •{" "}
            {subs} {subs === 1 ? "sub-module" : "sub-modules"}
          </p>
        </div>
        {!ro.on && (
          <button
            type="button"
            onClick={() => openM()}
            className="flex min-h-[46px] items-center gap-2 rounded-xl bg-pink-600 px-5 text-[15px] font-semibold text-white hover:bg-pink-700"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              +
            </span>
            Add Module
          </button>
        )}
      </div>

      {p.modules.length > 0 && (
        <>
          <section
            className={`${card} flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3`}
          >
            <span className="flex items-center gap-2.5">
              <Ring pct={pctOf(all)} />
              <span>
                <b className="text-lg text-[#1e1b3a]">{pctOf(all)}%</b>{" "}
                <span className="text-[13px] text-[#6b6889]">
                  docs ready · {all.done} of {all.need}
                </span>
              </span>
            </span>
            <span className="hidden h-8 w-px bg-[#efe7f1] sm:block" />
            <CountChips c={all} />
            <span className="flex-1" />
            <button
              type="button"
              role="switch"
              aria-checked={missingOnly}
              onClick={() => setMissingOnly(!missingOnly)}
              className="flex min-h-[38px] items-center gap-2 rounded-xl px-1 text-[13px] font-semibold"
            >
              <span
                className={`relative inline-block h-5 w-9 rounded-full transition ${missingOnly ? "bg-pink-600" : "bg-slate-200"}`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${missingOnly ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
              Missing only
            </button>
            {!ro.on && (
              <button
                type="button"
                onClick={openTypes}
                className="min-h-[38px] rounded-xl border border-[#efe7f1] bg-white px-3 text-[13px] hover:bg-slate-50"
              >
                ⚙ Doc types
              </button>
            )}
          </section>
          <DocLegend types={keys.map(info)} />
        </>
      )}

      {shown.map((m) => {
        const on = open.includes(m.id);
        const c = moduleCount(m, keys, p);
        const rows = missingOnly
          ? m.subs.filter((s) => hasMissing(m, s))
          : m.subs;
        const own = moduleNeeds(keys, m);
        return (
          <section
            key={m.id}
            id={`mod-${m.id}`}
            className={`${card} scroll-mt-4 p-4 sm:px-5`}
          >
            <div className="flex flex-wrap items-center gap-3 xl:flex-nowrap">
              <button
                type="button"
                onClick={() => toggle(m.id)}
                aria-expanded={on}
                className="flex min-w-0 flex-1 items-center gap-4 text-left"
              >
                <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
                  <Svg d={modIcon(m.name)} className="h-7 w-7" />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-3">
                    <b className="text-xl text-[#1e1b3a]">{m.name}</b>
                    <span className="rounded-lg bg-pink-50 px-2.5 py-0.5 text-[13px] font-semibold text-[#1e1b3a]">
                      {m.subs.length}{" "}
                      {m.subs.length === 1 ? "sub-module" : "sub-modules"}
                    </span>
                  </span>
                  {m.description && (
                    <span className="mt-0.5 block text-[15px] text-[#4b4769]">
                      {m.description}
                    </span>
                  )}
                  <span className="mt-1 block">
                    <ReadyLine c={c} />
                  </span>
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {own.length > 0 && (
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8a87a6]">
                    Module docs
                  </span>
                )}
                {own.map((k) => (
                  <DocChip
                    key={k}
                    h={m}
                    t={info(k)}
                    p={p}
                    where={m.name}
                    onEdit={ro.on ? undefined : () => editDoc(p, m.id, null, k)}
                  />
                ))}
                {!ro.on && (
                  <details className="relative">
                    <summary
                      aria-label={`${m.name} actions`}
                      className="flex h-[42px] w-[48px] cursor-pointer list-none items-center justify-center rounded-xl border border-[#e8e2ef] bg-white text-lg font-bold text-[#1e1b3a] hover:bg-slate-50 [&::-webkit-details-marker]:hidden"
                    >
                      •••
                    </summary>
                    <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-[#eee8f2] bg-white p-1 shadow-lg">
                      {(
                        [
                          ["Edit module", () => openM(m)],
                          [
                            "Add task to this module",
                            () =>
                              openTask(undefined, {
                                projectId: p.id,
                                subId: m.subs[0]?.id ?? null,
                              }),
                          ],
                          ["Delete", () => delM(m), true],
                        ] as [string, () => void, boolean?][]
                      ).map(([t, fn, danger]) => (
                        <button
                          key={t}
                          type="button"
                          onClick={(e) => {
                            e.currentTarget
                              .closest("details")
                              ?.removeAttribute("open");
                            fn();
                          }}
                          className={`block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50 ${danger ? "text-rose-600" : ""}`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </details>
                )}
                <button
                  type="button"
                  onClick={() => toggle(m.id)}
                  aria-label={
                    on
                      ? `Hide ${m.name} sub-modules`
                      : `Show ${m.name} sub-modules`
                  }
                  aria-expanded={on}
                  className="flex h-[42px] w-[42px] items-center justify-center rounded-xl text-[#1e1b3a] hover:bg-slate-50"
                >
                  <Svg
                    d={MI.chev}
                    className={`h-6 w-6 transition ${on ? "rotate-180" : ""}`}
                  />
                </button>
              </div>
            </div>
            {on && (
              <div className="mt-4 overflow-x-auto">
                {rows.length ? (
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="bg-[#fdf2f8] text-left text-[13px] font-bold text-[#1e1b3a]">
                        <th className="w-16 rounded-l-xl px-4 py-3">#</th>
                        <th className="w-[26%] px-3 py-3">Sub-module</th>
                        <th className="px-3 py-3">Documents</th>
                        <th className="w-28 rounded-r-xl px-4 py-3 text-right">
                          Ready
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f3eff6]">
                      {rows.map((s) => {
                        const need = subNeeds(keys, m, s);
                        const sc = addCount(emptyCount(), s, need, p);
                        const sp = pctOf(sc);
                        const tone =
                          sp === 100
                            ? "#16a34a"
                            : sp >= 50
                              ? "#b45309"
                              : "#dc2626";
                        return (
                          <tr key={s.id}>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex h-8 min-w-[38px] items-center justify-center rounded-lg bg-pink-50 px-2 text-[13px] font-bold text-pink-600">
                                {String(m.subs.indexOf(s) + 1).padStart(2, "0")}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <b className="block text-[15px] text-[#1e1b3a]">
                                {s.name}
                              </b>
                              {s.description && (
                                <span className="block text-xs text-[#8a87a6]">
                                  {s.description}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {need.length ? (
                                <span className="flex flex-wrap gap-1.5">
                                  {need.map((k) => (
                                    <DocChip
                                      key={k}
                                      h={s}
                                      t={info(k)}
                                      p={p}
                                      where={`${m.name} › ${s.name}`}
                                      onEdit={
                                        ro.on
                                          ? undefined
                                          : () => editDoc(p, m.id, s.id, k)
                                      }
                                    />
                                  ))}
                                </span>
                              ) : (
                                <span className="text-xs text-[#8a87a6]">
                                  No documents needed
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              {sc.need > 0 && (
                                <span className="flex items-center justify-end gap-2">
                                  <span className="h-1.5 w-12 rounded-full bg-[#eef0f6]">
                                    <span
                                      className="block h-1.5 rounded-full"
                                      style={{
                                        width: `${sp}%`,
                                        background: tone,
                                      }}
                                    />
                                  </span>
                                  <b
                                    className="text-[13px]"
                                    style={{ color: tone }}
                                  >
                                    {sc.done}/{sc.need}
                                  </b>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
                    {m.subs.length
                      ? "No sub-module is missing a document."
                      : "No sub-modules yet."}
                    {!m.subs.length &&
                      !ro.on &&
                      " Open ••• → Edit module to add them."}
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
      {missingOnly && !shown.length && p.modules.length > 0 && (
        <p className={`${card} p-8 text-center text-sm text-green-700`}>
          Nothing missing. Every document is in.
        </p>
      )}
      {!p.modules.length && (
        <p className={`${card} p-8 text-center text-sm text-slate-500`}>
          No modules yet.{!ro.on && " Add the first one with + Add Module."}
        </p>
      )}
    </div>
  );
}

function ModuleForm({
  m,
  p,
  people,
  onSave,
  onCancel,
  onDelete,
}: {
  m?: Module;
  p: Project;
  people: { id: string; name: string }[];
  onSave: (d: Omit<Module, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const keys = docTypesOf(p);
  const types = keys.map((k) => docInfo(k, p));
  const [f, setF] = useState({
    name: m?.name ?? "",
    description: m?.description ?? "",
    start: m?.start ?? "",
    due: m?.due ?? "",
    assignees: m?.assignees ?? [],
  });
  const [needs, setNeeds] = useState<DocKey[]>(() =>
    m ? moduleNeeds(keys, m) : keys,
  );
  const [subs, setSubs] = useState<SubModule[]>(m?.subs ?? []);
  // A sub-module's own pick; missing = same as the module.
  const [subNeed, setSubNeed] = useState<Record<string, DocKey[]>>(() => {
    const o: Record<string, DocKey[]> = {};
    if (m)
      for (const s of m.subs) {
        const mine = subNeeds(keys, m, s);
        const base = moduleNeeds(keys, m);
        if (s.needs || mine.join() !== base.join()) o[s.id] = mine;
      }
    return o;
  });
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const same = (a: DocKey[], b: DocKey[]) =>
    a.length === b.length && a.every((k) => b.includes(k));
  /** Drops old "not needed" marks on docs that are needed again. */
  const clearNa = (docs: DocMetaMap | undefined, need: DocKey[]) => {
    if (!docs) return undefined;
    const o = { ...docs };
    for (const k of need) if (o[k]?.status === "na") delete o[k];
    return o;
  };
  /** "+1 added · 1 removed" for a sub-module that differs from its module. */
  const diffOf = (id: string) => {
    const own = subNeed[id];
    if (!own) return "";
    const add = own.filter((k) => !needs.includes(k)).length;
    const drop = needs.filter((k) => !own.includes(k)).length;
    return [add ? `+${add} added` : "", drop ? `${drop} removed` : ""]
      .filter(Boolean)
      .join(" · ");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    setBusy(true);
    try {
      const modDocs = clearNa(m?.docs, needs);
      await onSave({
        name: f.name.trim(),
        description: f.description.trim(),
        start: f.start || null,
        due: f.due || null,
        assignees: f.assignees,
        ...(same(needs, keys) ? {} : { needs }),
        ...(modDocs ? { docs: modDocs } : {}),
        subs: subs
          .map((s) => {
            const rest = { ...s, name: s.name.trim() };
            delete rest.needs;
            const own = subNeed[s.id];
            const mine = own && !same(own, needs) ? own : null;
            const docs = clearNa(s.docs, mine ?? needs);
            return {
              ...rest,
              ...(mine ? { needs: mine } : {}),
              ...(docs ? { docs } : {}),
            };
          })
          .filter(
            (s) =>
              s.name || s.epic || s.frontend || s.backend || s.erd || s.api,
          ),
      });
    } finally {
      setBusy(false);
    }
  };
  const setSub = (id: string, k: keyof SubModule, v: string) =>
    setSubs((l) => l.map((s) => (s.id === id ? { ...s, [k]: v } : s)));
  return (
    <form onSubmit={submit} className="space-y-3.5">
      <p className="-mt-2 text-sm text-slate-500">
        A part of {p.name}, usually one EPIC.
      </p>
      <label className="block text-sm font-semibold">
        Module name
        <input
          autoFocus
          required
          className={`${inp} mt-1`}
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
          placeholder="e.g. Announcement"
        />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">
          Documents this module needs
        </legend>
        <p className="mb-1.5 text-xs text-slate-500">
          Tap to turn on or off. Sub-modules start with the same set. Add links
          by tapping a box on the Modules tab. More types: ⚙ Doc types.
        </p>
        <NeedsChips
          types={types}
          value={needs}
          onChange={setNeeds}
          label="Documents this module needs"
        />
      </fieldset>
      <label className="block text-sm font-semibold">
        Description
        <textarea
          rows={2}
          className={`${inp} mt-1 py-2`}
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
          placeholder="What this module does"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Start date
          <input
            type="date"
            className={`${inp} mt-1`}
            value={f.start ?? ""}
            onChange={(e) => setF({ ...f, start: e.target.value })}
          />
        </label>
        <label className="block text-sm font-semibold">
          Due date
          <input
            type="date"
            className={`${inp} mt-1`}
            value={f.due ?? ""}
            min={f.start || undefined}
            onChange={(e) => setF({ ...f, due: e.target.value })}
          />
        </label>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Assigned to</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {people.map((x) => {
            const on = f.assignees.includes(x.id);
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setF({
                    ...f,
                    assignees: on
                      ? f.assignees.filter((y) => y !== x.id)
                      : [...f.assignees, x.id],
                  })
                }
                className={`flex min-h-[38px] items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[13px] font-medium ${on ? "border-pink-300 bg-pink-50" : "border-slate-200"}`}
              >
                <Av name={x.name} teal={x.id !== "me"} />
                {x.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">Sub-modules</legend>
        <div className="mt-1 rounded-xl border border-slate-200">
          {subs.map((s) => (
            <div
              key={s.id}
              className="border-b border-slate-100 p-2 last:border-0"
            >
              <div className="flex items-center gap-2">
                <input
                  aria-label="Sub-module name"
                  className="min-h-[38px] flex-1 rounded-lg border border-transparent px-2 text-sm hover:border-slate-200 focus:border-pink-300 focus:outline-none"
                  value={s.name}
                  onChange={(e) => setSub(s.id, "name", e.target.value)}
                  placeholder="Sub-module name"
                />
                <input
                  aria-label="Sub-module description"
                  className="hidden min-h-[38px] flex-[1.3] rounded-lg border border-transparent px-2 text-sm hover:border-slate-200 focus:border-pink-300 focus:outline-none sm:block"
                  value={s.description ?? ""}
                  onChange={(e) => setSub(s.id, "description", e.target.value)}
                  placeholder="Short description"
                />
                <button
                  type="button"
                  onClick={() => setOpenSub(openSub === s.id ? null : s.id)}
                  aria-expanded={openSub === s.id}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold hover:bg-slate-100 ${diffOf(s.id) ? "text-orange-700" : "text-slate-500"}`}
                >
                  {diffOf(s.id) || "Docs: same as module"}{" "}
                  {openSub === s.id ? "▴" : "▾"}
                </button>
                <button
                  type="button"
                  aria-label="Remove sub-module"
                  onClick={() => setSubs(subs.filter((x) => x.id !== s.id))}
                  className="h-8 w-8 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  ✕
                </button>
              </div>
              {openSub === s.id && (
                <div className="mt-1.5 space-y-1.5 pl-2">
                  <NeedsChips
                    types={types}
                    value={subNeed[s.id] ?? needs}
                    base={needs}
                    onChange={(v) => setSubNeed({ ...subNeed, [s.id]: v })}
                    label={`Documents ${s.name || "this sub-module"} needs`}
                  />
                  {subNeed[s.id] && (
                    <button
                      type="button"
                      onClick={() => {
                        const o = { ...subNeed };
                        delete o[s.id];
                        setSubNeed(o);
                      }}
                      className="min-h-[32px] text-xs font-semibold text-pink-600 hover:underline"
                    >
                      Reset to same as module
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const id = uid();
              setSubs([
                ...subs,
                { id, name: "", epic: "", frontend: "", backend: "" },
              ]);
              setOpenSub(null);
            }}
            className="min-h-[40px] w-full px-3 text-left text-sm font-semibold text-pink-600 hover:bg-pink-50"
          >
            + Add sub-module
          </button>
        </div>
      </fieldset>
      <Actions
        onCancel={onCancel}
        onDelete={onDelete}
        busy={busy}
        label={m ? "Save" : "Create Module"}
      />
    </form>
  );
}

/* ------------------------------ tasks ------------------------------ */
export function TasksTab({ p }: { p: Project }) {
  const ro = useRo();
  const { db } = useData();
  const { openTask } = useTaskActions();
  const people = usePeople(p);
  const [q, setQ] = useState("");
  const [who, setWho] = useState(ro.on && ro.me ? ro.me : "");
  const [mod, setMod] = useState("");
  const ts = db.tasks.filter((t) => t.projectId === p.id);
  const isTodo = (t: Task) => t.status === "Backlog" || t.status === "Active";
  const done = ts.filter((t) => t.status === "Complete").length;
  const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
  const modOf = (t: Task) =>
    t.subId
      ? p.modules.find((m) => m.subs.some((s) => s.id === t.subId))
      : undefined;
  const ql = q.trim().toLowerCase();
  const list = ts.filter(
    (t) =>
      (!who || (t.internId ?? "me") === who) &&
      (!mod || modOf(t)?.id === mod) &&
      (!ql || `${t.title} ${t.notes}`.toLowerCase().includes(ql)),
  );
  const filters = (who && !(ro.on && who === ro.me) ? 1 : 0) + (mod ? 1 : 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#efe9f3] bg-white p-3 sm:grid-cols-5">
          {(
            [
              [D.list, ts.length, "Total Tasks", "bg-pink-100 text-pink-700"],
              [
                D.circle,
                ts.filter(isTodo).length,
                "To Do",
                "bg-slate-100 text-slate-600",
              ],
              [
                D.bolt,
                ts.filter((t) => t.status === "In Progress").length,
                "In Progress",
                "bg-violet-100 text-violet-700",
              ],
              [
                D.eye,
                ts.filter((t) => t.status === "In Review").length,
                "In Review",
                "bg-sky-100 text-sky-700",
              ],
              [D.check, done, "Completed", "bg-green-100 text-green-700"],
            ] as const
          ).map(([d, n, l, cls]) => (
            <div key={l} className="flex items-center gap-2.5 px-1 py-1">
              <span
                className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${cls}`}
              >
                <Svg d={d} />
              </span>
              <span>
                <b className="block text-2xl leading-none">{n}</b>
                <span className="text-[13px] text-[#4b4769]">{l}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-[#efe9f3] bg-white p-4">
          <div className="flex justify-between">
            <b className="text-[15px]">Task Completion</b>
            <b>{pct}%</b>
          </div>
          <div className="my-2 h-2 rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full bg-pink-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[13px] text-slate-500">
            {done} of {ts.length} tasks completed
          </span>
        </div>
      </div>
      <section className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[220px] flex-1">
            <h2 className="text-lg font-semibold">
              {ro.on ? "Project Tasks" : "Task Board"}
            </h2>
            <p className="text-[13px] text-[#4b4769]">
              {ro.on
                ? "Your tasks, or the whole team’s. Read only."
                : "Drag a card to another column to change its status."}
            </p>
          </div>
          {ro.on && ro.me && (
            <div
              role="group"
              aria-label="Whose tasks"
              className="flex rounded-xl bg-[#f3f1f6] p-1"
            >
              {(
                [
                  [ro.me, "My tasks"],
                  ["", "Whole team"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={who === v}
                  onClick={() => setWho(v)}
                  className={`min-h-[36px] rounded-lg px-3.5 text-[13px] font-semibold ${who === v ? "bg-white text-pink-700 shadow-sm" : "text-[#4b4769]"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          <Search value={q} onChange={setQ} ph="Search tasks…" />
          {!ro.on && (
            <select
              aria-label="Assignee"
              value={who}
              onChange={(e) => setWho(e.target.value)}
              className={sel}
            >
              <option value="">All assignees</option>
              {people.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Module"
            value={mod}
            onChange={(e) => setMod(e.target.value)}
            className={sel}
          >
            <option value="">All modules</option>
            {p.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {filters > 0 && (
            <button
              type="button"
              onClick={() => {
                setWho(ro.on && ro.me ? ro.me : "");
                setMod("");
              }}
              className="min-h-[40px] rounded-xl px-2 text-sm font-medium text-pink-700 hover:bg-pink-50"
            >
              Clear ({filters})
            </button>
          )}
          {!ro.on && (
            <button
              type="button"
              onClick={() => openTask(undefined, { projectId: p.id })}
              className="min-h-[40px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
            >
              + New Task
            </button>
          )}
        </div>
        <TaskBoard tasks={list} preset={{ projectId: p.id }} />
      </section>
    </div>
  );
}

/* ------------------------------ documentation ------------------------------ */
const DOC_GROUPS = [
  "Project Brief",
  "Requirements",
  "Technical Specs",
  "Meeting Notes",
  "Guides & SOP",
];
const platOf = (l: ProjectLink) => detectPlatform(l.url) || "Website";

/* ------------------------------ resources ------------------------------ */
const RI = {
  code: "M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  pen: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4M14 20h6",
  book: "M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z",
  server: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
  chat: "M4 5h16v11H8l-4 4z",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  db: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  palette:
    "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5S13.3 15 14.5 15H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01",
  file: "M6 3h9l4 4v14H6zM9 12h6M9 16h6M9 8h3",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3M12 15v2",
  key: "M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9M18 11v3M21 11v3",
};

/** Icon and colours of a whole group, from its name. */
function groupLook(g: string): { d: string; cls: string } {
  const t = g.toLowerCase();
  if (/code|repo|resource|git|source/.test(t))
    return { d: RI.code, cls: "text-pink-600" };
  if (/plan|require|epic|scope|canvas/.test(t))
    return { d: RI.layers, cls: "text-violet-600" };
  if (/design|spec|technical|figma|ui/.test(t))
    return { d: RI.pen, cls: "text-pink-600" };
  if (/doc|guide|sop|manual/.test(t))
    return { d: RI.book, cls: "text-pink-600" };
  if (/env|deploy|server|staging|live/.test(t))
    return { d: RI.server, cls: "text-sky-600" };
  if (/comm|meeting|chat|discord/.test(t))
    return { d: RI.chat, cls: "text-indigo-600" };
  return { d: RI.link, cls: "text-slate-600" };
}

/** Icon and colours of one link, from where it points and its name. */
function linkLook(l: ProjectLink): { d: string; cls: string } {
  const pl = platOf(l);
  const t = `${l.name} ${l.notes}`.toLowerCase();
  if (/\berd\b|database|schema/.test(t))
    return { d: RI.db, cls: "bg-violet-50 text-violet-600" };
  if (pl === "GitLab")
    return { d: RI.code, cls: "bg-orange-50 text-orange-600" };
  if (pl === "GitHub")
    return { d: RI.code, cls: "bg-slate-100 text-slate-700" };
  if (pl === "Figma") return { d: RI.palette, cls: "bg-pink-50 text-pink-600" };
  if (pl === "Postman")
    return { d: RI.server, cls: "bg-orange-50 text-orange-600" };
  if (pl === "Discord")
    return { d: RI.chat, cls: "bg-indigo-50 text-indigo-600" };
  if (/doc|guide|setup|readme/.test(t) || pl === "Docmost")
    return { d: RI.book, cls: "bg-pink-50 text-pink-600" };
  if (pl === "Google Drive" || pl === "OpenProject")
    return { d: RI.file, cls: "bg-violet-50 text-violet-600" };
  return { d: RI.file, cls: "bg-slate-100 text-slate-600" };
}

/** Icons a site usually has, best quality first. */
function iconsOf(url: string): string[] {
  try {
    const u = new URL(safeUrl(url));
    if (u.protocol !== "https:" && u.protocol !== "http:") return [];
    return [`${u.origin}/apple-touch-icon.png`, `${u.origin}/favicon.ico`];
  } catch {
    return [];
  }
}

/**
 * The site's own icon (GitLab, Figma, Docmost…), loaded from that site the
 * way a browser tab does. Falls back to a plain icon when it has none.
 */
function SiteIcon({ l }: { l: ProjectLink }) {
  const tries = iconsOf(l.url);
  const [at, setAt] = useState(0);
  const lk = linkLook(l);
  if (at >= tries.length)
    return (
      <span
        className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${lk.cls}`}
      >
        <Svg d={lk.d} className="h-6 w-6" />
      </span>
    );
  return (
    <span className="flex h-11 w-11 flex-none items-center justify-center overflow-hidden rounded-xl border border-[#efe9f3] bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- icon from another site */}
      <img
        src={tries[at]}
        alt=""
        width={28}
        height={28}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-7 w-7 object-contain"
        onError={() => setAt(at + 1)}
        onLoad={(e) => {
          // a 1×1 placeholder some sites send instead of a 404
          if (e.currentTarget.naturalWidth < 8) setAt(at + 1);
        }}
      />
    </span>
  );
}

/**
 * Project resources: every link grouped into cards by category, each with an
 * Open button. Interns see the same page, read-only, without hidden links.
 */
export function DocsTab({
  p,
  save,
  onCreds,
}: {
  p: Project;
  save: (d: Partial<Project>) => Promise<void>;
  /** Opens the Credentials tab (mentor only). */
  onCreds?: () => void;
}) {
  const ro = useRo();
  const { db } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const people = usePeople(p);
  const [q, setQ] = useState("");
  // Your categories first in their usual order, then any others.
  const groups = [...new Set(p.links.map((l) => l.group))].sort(
    (a, b) =>
      (PLINK_GROUPS.indexOf(a) + 1 || 99) -
        (PLINK_GROUPS.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const ql = q.trim().toLowerCase();
  const matches = (l: ProjectLink) =>
    !ql ||
    `${l.name} ${l.notes} ${l.group} ${l.url}`.toLowerCase().includes(ql);

  const open = (l?: ProjectLink, newGroup?: boolean, group?: string) =>
    openModal(
      <LinkForm
        l={l ?? (group ? ({ group } as ProjectLink) : undefined)}
        p={p}
        people={people}
        groups={groups}
        startNewGroup={newGroup}
        onCancel={closeModal}
        onDelete={
          l
            ? async () => {
                if (
                  !(await confirm(
                    <>
                      Delete <b>{l.name}</b>?
                    </>,
                  ))
                )
                  return;
                await save({ links: p.links.filter((x) => x.id !== l.id) });
                closeModal();
                toast("Resource deleted");
              }
            : undefined
        }
        onSave={async (d) => {
          const now = new Date().toISOString();
          await save({
            links: l
              ? p.links.map((x) =>
                  x.id === l.id ? { ...x, ...d, updatedAt: now } : x,
                )
              : [...p.links, { id: uid(), ...d, addedAt: now, updatedAt: now }],
          });
          closeModal();
          toast(l ? "Saved" : "Resource added");
        }}
      />,
      { title: l ? "Edit resource" : "Add resource", wide: true },
    );
  const copy = async (u: string) => {
    try {
      await navigator.clipboard.writeText(u);
      toast("Link copied");
    } catch {
      toast("Couldn't copy");
    }
  };
  const hiddenCount = p.links.filter((l) => l.forInterns === false).length;
  const shown = groups
    .map((g) => ({
      g,
      list: p.links.filter((l) => l.group === g && matches(l)),
    }))
    .filter((x) => x.list.length);
  const iconBtn =
    "flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-[#1e1b3a]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-pink-50 text-pink-600">
          <Svg d={RI.file} className="h-7 w-7" />
        </span>
        <div className="min-w-[220px] flex-1">
          <h2 className="text-[26px] font-bold leading-tight text-[#1e1b3a]">
            Project Resources
          </h2>
          <p className="text-sm text-slate-600">
            All important project links, documents and references for {p.name}{" "}
            in one place.
          </p>
        </div>
        <div className="min-w-[220px]">
          <Search value={q} onChange={setQ} ph="Search resource…" />
        </div>
        {!ro.on && (
          <>
            <button
              type="button"
              onClick={() => open(undefined, true)}
              className="flex min-h-[46px] items-center gap-2 rounded-xl border border-pink-200 bg-white px-4 text-sm font-semibold text-pink-700 hover:bg-pink-50"
            >
              <Svg d={D.folder} className="h-4 w-4" />
              New category
            </button>
            <button
              type="button"
              onClick={() => open()}
              className="flex min-h-[46px] items-center gap-2 rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white hover:bg-pink-700"
            >
              + Add Resource
            </button>
          </>
        )}
      </div>

      {!p.links.length ? (
        <p className={`${card} p-8 text-center text-sm text-slate-500`}>
          No resources yet.
          {!ro.on && " Add the repos, Figma, ERD and docs with + Add Resource."}
        </p>
      ) : !shown.length ? (
        <p className={`${card} p-8 text-center text-sm text-slate-500`}>
          Nothing matches “{q}”.
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {shown.map(({ g, list }) => {
            const gl = groupLook(g);
            return (
              <section key={g} className={`${card} p-4`}>
                <div className="mb-3 flex items-center gap-2.5">
                  <Svg d={gl.d} className={`h-6 w-6 ${gl.cls}`} />
                  <h3 className="flex-1 text-lg font-bold text-[#1e1b3a]">
                    {g}
                  </h3>
                  <span className="text-xs text-slate-400">{list.length}</span>
                  {!ro.on && (
                    <button
                      type="button"
                      onClick={() => open(undefined, false, g)}
                      aria-label={`Add to ${g}`}
                      className={iconBtn + " text-lg"}
                    >
                      +
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {list.map((l) => {
                    const m = l.moduleId
                      ? p.modules.find((x) => x.id === l.moduleId)
                      : undefined;
                    return (
                      <div
                        key={l.id}
                        className="group relative flex min-h-[92px] items-center gap-3 rounded-xl border border-[#efe9f3] bg-white p-3 pb-5 hover:border-pink-200 hover:shadow-[0_2px_12px_rgba(219,39,119,0.06)]"
                      >
                        <SiteIcon key={l.url} l={l} />
                        <div className="min-w-0 flex-1">
                          <b className="line-clamp-2 break-words text-[14.5px] leading-snug text-[#1e1b3a]">
                            {l.name}
                          </b>
                          <span
                            className={`mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-slate-600 ${l.notes ? "break-words" : "break-all"}`}
                          >
                            {l.notes || stripProto(l.url)}
                            {m ? ` · ${m.name}` : ""}
                          </span>
                          {!ro.on && l.forInterns === false && (
                            <span className="mt-0.5 inline-block text-[11px] font-semibold text-slate-400">
                              🔒 Hidden from interns
                            </span>
                          )}
                        </div>
                        <a
                          href={safeUrl(l.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${l.name}`}
                          className="flex min-h-[36px] flex-none items-center gap-1.5 rounded-lg border border-pink-300 px-3 text-[13px] font-semibold text-pink-600 hover:bg-pink-50"
                        >
                          <Svg d={D.ext} className="h-3.5 w-3.5" />
                          Open
                        </a>
                        <span className="absolute bottom-1 right-1.5 flex opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => copy(l.url)}
                            aria-label={`Copy ${l.name} link`}
                            title="Copy link"
                            className={iconBtn}
                          >
                            <Svg d={D.copy} className="h-3.5 w-3.5" />
                          </button>
                          {!ro.on && (
                            <button
                              type="button"
                              onClick={() => open(l)}
                              aria-label={`Edit ${l.name}`}
                              title="Edit"
                              className={iconBtn}
                            >
                              ✎
                            </button>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {!ql && (
        <section className="rounded-2xl border border-pink-200 bg-pink-50/60 p-4">
          <div className="mb-3 flex items-start gap-3">
            <Svg d={RI.lock} className="mt-0.5 h-7 w-7 text-pink-600" />
            <div>
              <h3 className="text-lg font-bold text-[#1e1b3a]">
                Restricted Resources
              </h3>
              <p className="text-sm text-slate-600">
                Access-controlled resources (PIC / authorised members only).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-pink-100 bg-white p-3">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-pink-50 text-pink-600">
              <Svg d={RI.key} className="h-6 w-6" />
            </span>
            <div className="min-w-[180px] flex-1">
              <b className="block text-[14.5px] text-[#1e1b3a]">
                Client Credentials
              </b>
              <span className="text-[12.5px] text-slate-600">
                Access details for client, zone and integration.
              </span>
            </div>
            {!ro.on && onCreds ? (
              <button
                type="button"
                onClick={onCreds}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-pink-50 px-4 text-[13px] font-semibold text-pink-700 hover:bg-pink-100"
              >
                <Svg d={RI.lock} className="h-4 w-4" />
                Open Credentials →
              </button>
            ) : (
              <span className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-pink-50 px-4 text-[13px] font-semibold text-pink-700">
                <Svg d={RI.lock} className="h-4 w-4" />
                Restricted
              </span>
            )}
          </div>
        </section>
      )}

      {!ro.on && (
        <p className="px-1 text-xs text-slate-500">
          {p.links.length - hiddenCount} of {p.links.length} resources visible
          to interns
          {db.interns.filter((i) => onProject(i, p.id)).length
            ? "."
            : " (no interns on this project yet)."}{" "}
          Hide one in its ✎ Edit.
        </p>
      )}
    </div>
  );
}

function LinkForm({
  l,
  p,
  people,
  groups,
  startNewGroup,
  onSave,
  onCancel,
  onDelete,
}: {
  l?: ProjectLink;
  p: Project;
  people: { id: string; name: string }[];
  groups: string[];
  startNewGroup?: boolean;
  onSave: (d: Omit<ProjectLink, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const cats = [
    ...new Set([
      ...DOC_GROUPS,
      ...groups,
      ...PLINK_GROUPS.filter((x) => groups.includes(x)),
    ]),
  ];
  const [f, setF] = useState({
    url: l?.url ?? "",
    name: l?.name ?? "",
    group: l?.group ?? (startNewGroup ? "" : cats[0]),
    moduleId: l?.moduleId ?? "",
    owner: l?.owner ?? "me",
    notes: l?.notes ?? "",
    forInterns: l?.forInterns ?? true,
  });
  const [newCat, setNewCat] = useState(!!startNewGroup);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const det = detectPlatform(f.url);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!safeUrl(f.url.trim()))
      return setErr("The URL must start with https:// or http://");
    if (!f.group.trim()) return setErr("Pick or type a category.");
    setErr("");
    setBusy(true);
    try {
      await onSave({
        url: f.url.trim(),
        name: f.name.trim() || stripProto(f.url.trim()),
        group: f.group.trim(),
        moduleId: f.moduleId || null,
        owner: f.owner,
        notes: f.notes.trim(),
        forInterns: f.forInterns,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3.5">
      <p className="-mt-2 text-sm text-slate-500">
        Documents stay where they are; {p.name} keeps the link.
      </p>
      <label className="block text-sm font-semibold">
        URL
        <input
          autoFocus
          required
          type="url"
          className={`${inp} mt-1`}
          value={f.url}
          onChange={(e) => setF({ ...f, url: e.target.value })}
          placeholder="https://"
        />
        {det && (
          <span className="mt-1 block text-xs font-medium text-green-700">
            ✓ {det} page detected
          </span>
        )}
      </label>
      <label className="block text-sm font-semibold">
        Title
        <input
          className={`${inp} mt-1`}
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
          placeholder="e.g. API Documentation"
        />
      </label>
      <fieldset>
        <legend className="text-sm font-semibold">Category</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={!newCat && f.group === c}
              onClick={() => {
                setNewCat(false);
                setF({ ...f, group: c });
              }}
              className={`min-h-[36px] rounded-xl border px-3 text-[13px] font-medium ${!newCat && f.group === c ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-200"}`}
            >
              {c}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={newCat}
            onClick={() => {
              setNewCat(true);
              setF({ ...f, group: "" });
            }}
            className={`min-h-[36px] rounded-xl border border-dashed px-3 text-[13px] font-medium ${newCat ? "border-pink-300 bg-pink-50 text-pink-700" : "border-slate-300 text-slate-600"}`}
          >
            + New category
          </button>
        </div>
        {newCat && (
          <input
            autoFocus={startNewGroup}
            aria-label="New category name"
            className={`${inp} mt-2`}
            value={f.group}
            onChange={(e) => setF({ ...f, group: e.target.value })}
            placeholder="Category name"
          />
        )}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Module (optional)
          <select
            className={`${inp} mt-1`}
            value={f.moduleId ?? ""}
            onChange={(e) => setF({ ...f, moduleId: e.target.value })}
          >
            <option value="">— None —</option>
            {p.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Owner
          <select
            className={`${inp} mt-1`}
            value={f.owner}
            onChange={(e) => setF({ ...f, owner: e.target.value })}
          >
            {people.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold">
        Description
        <textarea
          rows={2}
          className={`${inp} mt-1 py-2`}
          value={f.notes}
          onChange={(e) => setF({ ...f, notes: e.target.value })}
          placeholder="What's inside"
        />
      </label>
      <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-3 text-sm">
        <input
          type="checkbox"
          checked={f.forInterns}
          onChange={(e) => setF({ ...f, forInterns: e.target.checked })}
          className="h-4 w-4 accent-pink-600"
        />
        <span>
          <b>Visible to interns</b>{" "}
          <span className="text-slate-500">
            Shows in their portal under Documentation.
          </span>
        </span>
      </label>
      {err && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {err}
        </p>
      )}
      <Actions
        onCancel={onCancel}
        onDelete={onDelete}
        busy={busy}
        label={l ? "Save" : "Add Link"}
      />
    </form>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import {
  barColour,
  DocChip,
  DocLegend,
  Ring,
  useDocEditor,
} from "@/components/docStatus";
import { downloadText, toCsv } from "@/lib/csv";
import {
  addCount,
  DOC_INFO,
  DOC_KEYS,
  docLink,
  docStatus,
  docTypesOf,
  dueSoon,
  emptyCount,
  moduleCount,
  pctOf,
  projectCount,
  type DocCount,
  type DocHolder,
} from "@/lib/docs";
import { onProject, shortName, today } from "@/lib/format";
import type { DocKey, Module, Project } from "@/lib/types";

const card = "rounded-[18px] border border-[#efe7f1] bg-white";

const sum = (a: DocCount, b: DocCount) => {
  (Object.keys(a) as (keyof DocCount)[]).forEach((k) => (a[k] += b[k]));
  return a;
};

export default function DocsTrackerPage() {
  const { db, patch } = useData();
  const [q, setQ] = useState("");
  const [pick, setPick] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);

  const peopleOf = (p: Project) => [
    { id: "me", name: "You" },
    ...db.interns
      .filter((i) => onProject(i, p.id))
      .map((i) => ({ id: i.id, name: shortName(i) })),
  ];
  const editDoc = useDocEditor((p, d) => patch("projects", p.id, d), peopleOf);

  const projects = db.projects
    .filter((p) => p.modules.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  const inView = projects.filter((p) => !pick || p.id === pick);

  // Totals over the projects in view.
  const total = inView.reduce((c, p) => sum(c, projectCount(p)), emptyCount());
  const beforeRelease = inView.reduce(
    (n, p) =>
      n +
      p.modules
        .filter((m) => dueSoon(m.due))
        .reduce((x, m) => x + moduleCount(m, docTypesOf(p)).missing, 0),
    0,
  );

  const needle = q.trim().toLowerCase();
  const matches = (m: Module) =>
    !needle ||
    m.name.toLowerCase().includes(needle) ||
    m.subs.some((s) => s.name.toLowerCase().includes(needle));
  const missingIn = (h: DocHolder, keys: DocKey[]) =>
    keys.some((k) => docStatus(h, k) === "missing");

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      [
        "Project",
        "Module",
        "Sub-module",
        ...DOC_KEYS.map((k) => DOC_INFO[k].label),
        "Ready",
      ],
    ];
    const line = (p: Project, m: Module, h: DocHolder, sub: string) => {
      const keys = docTypesOf(p);
      const c = addCount(emptyCount(), h, keys);
      rows.push([
        p.name,
        m.name,
        sub,
        ...DOC_KEYS.map((k) =>
          keys.includes(k)
            ? `${docStatus(h, k)}${docLink(h, k) ? " " + docLink(h, k) : ""}`
            : "",
        ),
        `${c.done}/${c.need}`,
      ]);
    };
    for (const p of inView)
      for (const m of p.modules) {
        line(p, m, m, "(module)");
        m.subs.forEach((s) => line(p, m, s, s.name));
      }
    downloadText(`docs-tracker-${today()}.csv`, toCsv(rows));
  };

  const kpis: [string, number, string, string][] = [
    ["✓", total.done, "Done", "bg-green-100 text-green-700"],
    [
      "↻",
      total.draft + total.review,
      "In draft / review",
      "bg-amber-100 text-amber-700",
    ],
    ["✕", total.missing, "Missing", "bg-red-100 text-red-600"],
    [
      "⚑",
      beforeRelease,
      "Missing, module due in 2 weeks",
      "bg-pink-100 text-pink-700",
    ],
  ];

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-4 rounded-[20px] border border-[#fbd5e8] bg-[linear-gradient(100deg,#fdf2f8,#fce7f3_60%,#fbcfe8)] px-6 py-5">
        <span className="flex h-[60px] w-[60px] flex-none items-center justify-center rounded-2xl border border-pink-200 bg-white text-pink-600">
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 3h9l4 4v14H6zM9 12h6M9 16h6M9 8h3" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight">Docs tracker</h1>
          <p className="text-sm text-[#4b4769]">
            Which documents every module has, across all projects. Spot
            what&apos;s missing before a release. Same data as each
            project&apos;s Modules tab.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="min-h-[44px] rounded-xl border border-pink-300 bg-white px-4 text-sm font-semibold text-pink-700 hover:bg-pink-50"
        >
          ⇩ Export CSV
        </button>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div
          className={`${card} col-span-2 flex items-center gap-3.5 px-4 py-3 lg:col-span-1`}
        >
          <Ring pct={pctOf(total)} size={54} />
          <div>
            <b className="block text-[22px]">{pctOf(total)}%</b>
            <span className="text-xs text-[#6b6889]">
              Docs coverage · {total.done} of {total.need}
            </span>
          </div>
        </div>
        {kpis.map(([icon, n, label, tone]) => (
          <div
            key={label}
            className={`${card} flex items-center gap-3 px-4 py-3`}
          >
            <span
              className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl font-bold ${tone}`}
            >
              {icon}
            </span>
            <div className="min-w-0">
              <b className="block text-[21px] leading-tight">{n}</b>
              <span className="text-xs text-[#6b6889]">{label}</span>
            </div>
          </div>
        ))}
      </div>

      <section className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-[40px] min-w-[220px] items-center gap-2 rounded-xl border border-[#efe7f1] px-3">
            <span aria-hidden="true" className="text-slate-400">
              ⌕
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search module…"
              aria-label="Search module"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          {[
            ["", "All projects"] as const,
            ...projects.map((p) => [p.id, p.name] as const),
          ].map(([id, name]) => (
            <button
              key={id || "all"}
              type="button"
              aria-pressed={pick === id}
              onClick={() => setPick(id)}
              className={`min-h-[36px] rounded-full px-3.5 text-[13px] font-semibold ${pick === id ? "bg-[#1e1b3a] text-white" : "border border-[#efe7f1] bg-white hover:bg-pink-50"}`}
            >
              {name}
            </button>
          ))}
          <span className="flex-1" />
          <button
            type="button"
            role="switch"
            aria-checked={missingOnly}
            onClick={() => setMissingOnly(!missingOnly)}
            className="flex min-h-[38px] items-center gap-2 px-1 text-[13px] font-semibold"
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
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#f1eaf3]">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="bg-[#faf5fc] text-[12px] font-bold text-[#4b4769]">
                <th className="px-4 py-2.5 text-left">Module</th>
                {DOC_KEYS.map((k) => (
                  <th key={k} className="w-[108px] px-1 py-2.5 text-center">
                    {DOC_INFO[k].label}
                    <span className="block text-[10.5px] font-medium text-[#8a87a6]">
                      {DOC_INFO[k].sub}
                    </span>
                  </th>
                ))}
                <th className="w-[130px] px-4 py-2.5 text-right">Coverage</th>
              </tr>
            </thead>
            <tbody>
              {inView.map((p) => {
                const keys = docTypesOf(p);
                const mods = p.modules.filter(
                  (m) =>
                    matches(m) &&
                    (!missingOnly || moduleCount(m, keys).missing > 0),
                );
                if (!mods.length && (needle || missingOnly)) return null;
                const pc = projectCount(p, keys);
                const isClosed = closed.includes(p.id);
                const href = (m: Module) =>
                  `/projects/${p.id}?tab=modules&mod=${m.id}`;
                const row = (
                  m: Module,
                  h: DocHolder,
                  name: string,
                  sub: boolean,
                  id: string,
                ) => {
                  const c = addCount(emptyCount(), h, keys);
                  const pct = pctOf(c);
                  return (
                    <tr
                      key={id}
                      className={`border-t border-[#f4eef6] ${sub ? "" : "bg-white"}`}
                    >
                      <td className={`py-2 pr-3 ${sub ? "pl-12" : "pl-8"}`}>
                        {sub ? (
                          <span className="text-[13px] text-[#1e1b3a]">
                            {name}
                          </span>
                        ) : (
                          <Link
                            href={href(m)}
                            className="group inline-flex flex-wrap items-center gap-2"
                          >
                            <span
                              className="text-[11px] text-pink-600"
                              aria-hidden="true"
                            >
                              ◈
                            </span>
                            <b className="text-[13.5px] text-[#1e1b3a] group-hover:text-pink-700 group-hover:underline">
                              {m.name}
                            </b>
                            <span className="text-[11px] text-[#8a87a6]">
                              {m.due
                                ? `Due ${m.due.slice(8)}/${m.due.slice(5, 7)}`
                                : "Module docs"}
                              {dueSoon(m.due) &&
                                moduleCount(m, keys).missing > 0 && (
                                  <span className="ml-1 font-semibold text-pink-700">
                                    ⚑ due soon
                                  </span>
                                )}
                            </span>
                          </Link>
                        )}
                      </td>
                      {DOC_KEYS.map((k) => (
                        <td key={k} className="px-1 py-2 text-center">
                          {keys.includes(k) ? (
                            <DocChip
                              wide
                              h={h}
                              k={k}
                              where={sub ? `${m.name} › ${name}` : m.name}
                              onEdit={() =>
                                editDoc(
                                  p,
                                  m.id,
                                  sub ? id.split(":")[1] : null,
                                  k,
                                )
                              }
                            />
                          ) : (
                            <span
                              className="text-xs text-slate-300"
                              title="Not tracked on this project"
                            >
                              ·
                            </span>
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-2">
                        <span className="flex items-center justify-end gap-2">
                          <span className="h-1.5 w-[60px] rounded-full bg-[#eef0f6]">
                            <span
                              className="block h-1.5 rounded-full"
                              style={{
                                width: `${pct}%`,
                                background: barColour(pct),
                              }}
                            />
                          </span>
                          <b className="w-9 text-right text-[12.5px]">{pct}%</b>
                        </span>
                      </td>
                    </tr>
                  );
                };
                return [
                  <tr
                    key={p.id}
                    className="border-t border-[#f4eef6] bg-[#fdfafd]"
                  >
                    <td colSpan={DOC_KEYS.length + 2} className="px-3 py-0">
                      <button
                        type="button"
                        aria-expanded={!isClosed}
                        onClick={() =>
                          setClosed((c) =>
                            c.includes(p.id)
                              ? c.filter((x) => x !== p.id)
                              : [...c, p.id],
                          )
                        }
                        className="flex min-h-[44px] w-full items-center gap-2 text-left"
                      >
                        <span
                          className={`text-xs text-[#6b6889] transition ${isClosed ? "-rotate-90" : ""}`}
                          aria-hidden="true"
                        >
                          ▾
                        </span>
                        <b className="text-[14px] text-[#1e1b3a]">{p.name}</b>
                        <span className="text-[11.5px] text-[#8a87a6]">
                          {p.versionLive ? `Ver ${p.versionLive} · ` : ""}
                          {p.modules.length}{" "}
                          {p.modules.length === 1 ? "module" : "modules"}
                        </span>
                        <span className="flex-1" />
                        <span
                          className="text-[12px] font-semibold"
                          style={{ color: barColour(pctOf(pc)) }}
                        >
                          {pctOf(pc)}% · {pc.missing} missing
                        </span>
                      </button>
                    </td>
                  </tr>,
                  ...(isClosed
                    ? []
                    : mods.flatMap((m) => [
                        row(m, m, m.name, false, m.id),
                        ...m.subs
                          .filter(
                            (s) =>
                              (!missingOnly || missingIn(s, keys)) &&
                              (!needle ||
                                m.name.toLowerCase().includes(needle) ||
                                s.name.toLowerCase().includes(needle)),
                          )
                          .map((s) =>
                            row(m, s, s.name, true, `${m.id}:${s.id}`),
                          ),
                      ])),
                ];
              })}
            </tbody>
          </table>
          {!inView.length && (
            <p className="p-8 text-center text-sm text-slate-500">
              No modules yet. Add modules in a project&apos;s Modules tab.
            </p>
          )}
        </div>
        <DocLegend keys={DOC_KEYS} />
        <p className="px-1 text-xs text-[#8a87a6]">
          Tap a box to set its status, link or owner. Tap a module name to open
          it in its project.
        </p>
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { pcard, PHero, PI, PPills, PSvg } from "@/components/portal/layout";
import { usePortal } from "@/components/portal/PortalProvider";
import { safeUrl, stripProto } from "@/lib/format";

/** Project link groups and your general link categories, folded into a few tabs. */
const TAB: Record<string, string> = {
  Environment: "Environments", Staging: "Environments", Production: "Environments",
  Documentation: "Docs", Docmost: "Docs",
  Code: "Code", Repo: "Code",
  Design: "Design",
  Communication: "Tools", Discord: "Tools", Other: "Tools",
};
const CHIP: Record<string, string> = { Environments: "bg-violet-100 text-violet-800", Docs: "bg-pink-100 text-pink-800", Code: "bg-slate-200 text-slate-800", Design: "bg-orange-100 text-orange-800", Tools: "bg-sky-100 text-sky-800" };

export default function PortalLinks() {
  const { view, href } = usePortal();
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  if (!view) return null;
  // General links your mentor shared. Project links live on My Project.
  const all = view.links
    .map((l) => ({ id: l.id, tab: TAB[l.category] ?? "Tools", name: l.name, url: l.url, notes: l.notes, project: view.projects.find((p) => p.id === l.projectId)?.name ?? "" }))
    .filter((l) => safeUrl(l.url));
  const tabs = ["All", ...["Environments", "Docs", "Code", "Design", "Tools"].filter((t) => all.some((l) => l.tab === t))];
  const ql = q.trim().toLowerCase();
  const list = all.filter((l) => (cat === "All" || l.tab === cat) && (!ql || `${l.name} ${l.url} ${l.notes} ${l.project}`.toLowerCase().includes(ql)));

  return (
    <div className="space-y-5">
      <PHero
        title="Links"
        sub={<>General links from {view.mentorName}. Project links are on <Link href={href("/portal/project")} className="font-medium text-teal-700 hover:underline">My Project</Link>.</>}
        below={
          <div className="flex flex-wrap items-center gap-2">
            <PPills label="Category" value={cat} onChange={setCat} options={tabs.map((t) => [t, t] as const)} />
            <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#cfe8e2] bg-white px-3 sm:max-w-sm">
              <PSvg d={PI.search} className="h-[18px] w-[18px] text-slate-500" />
              <input aria-label="Search links" placeholder="Search links…" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </label>
          </div>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className={`${pcard} min-w-0 p-2 sm:p-3`}>
          {list.length ? (
            <ul className="divide-y divide-[#eef2f1]">
              {list.map((l) => (
                <li key={l.id}>
                  <a href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" className="flex min-h-[60px] items-center gap-3 rounded-xl px-3 py-2 hover:bg-[#f6f9f8]">
                    <span className={`w-[100px] flex-none rounded-md py-0.5 text-center text-[11px] font-semibold ${CHIP[l.tab]}`}>{l.tab}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{l.name}</span><span className="block truncate text-xs text-slate-500">{l.notes || stripProto(l.url)}</span></span>
                    {l.project && <span className="hidden whitespace-nowrap text-xs text-teal-700 sm:inline">{l.project}</span>}
                    <span className="text-teal-700">↗</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-slate-500">{all.length ? "No links match." : <>No general links shared yet. Project links are on <Link href={href("/portal/project")} className="font-medium text-teal-700 hover:underline">My Project</Link>.</>}</p>
          )}
        </section>
        <aside className="space-y-4">
          <section className="rounded-[18px] bg-[#1e1b3a] p-5 text-white">
            <b className="block">Keep logins safe</b>
            <span className="mt-1 block text-sm text-[#d4d0ee]">Don&apos;t paste passwords into Discord, chat or code. Logins are on the pages your mentor linked, and your access ends with your internship.</span>
          </section>
          <section className={pcard}>
            <b className="block text-sm">Missing a link?</b>
            <span className="mt-1 block text-sm text-slate-600">Links for your project (repo, Docmost, Figma…) are on <Link href={href("/portal/project")} className="font-medium text-teal-700 hover:underline">My Project</Link>. For anything else, ask {view.mentorName}.</span>
          </section>
        </aside>
      </div>
    </div>
  );
}

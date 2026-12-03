"use client";

import { useState } from "react";
import { pcard, PHead, PHero, PI } from "@/components/portal/layout";
import { usePortal } from "@/components/portal/PortalProvider";
import { today } from "@/lib/format";
import { addDaysFrom } from "@/lib/portal";

type Item = { id: string; date: string; t: string; sub: string; kind: Kind };
type Kind = "due" | "meet" | "leave" | "other" | "intern";
const KIND: Record<Kind, { chip: string; label: string }> = {
  due: { chip: "bg-teal-100 text-teal-900", label: "My due dates" },
  meet: { chip: "bg-violet-100 text-violet-800", label: "Meetings" },
  leave: { chip: "bg-green-100 text-green-800", label: "Leave / holiday" },
  other: { chip: "bg-sky-100 text-sky-800", label: "Training & other" },
  intern: { chip: "bg-amber-100 text-amber-900", label: "Internship" },
};
const kindOf = (type: string): Kind => (type === "Meeting" ? "meet" : type === "Leave" ? "leave" : type === "Deadline" ? "due" : "other");

export default function PortalCalendar() {
  const { view, tasks } = usePortal();
  const [off, setOff] = useState(0);
  if (!view) return null;
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const ym = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}`;
  const t0 = today();

  const items: Item[] = [
    ...tasks.filter((t) => t.dueDate && t.status !== "Complete").map((t) => ({ id: t.id, date: t.dueDate!, t: t.title, sub: `Due · ${view.projects.find((p) => p.id === t.projectId)?.name ?? "Task"}`, kind: "due" as Kind })),
    ...view.events.map((e) => ({ id: e.id, date: e.date, t: e.title, sub: [e.type, e.time, e.forMe ? "just you" : ""].filter(Boolean).join(" · "), kind: kindOf(e.type) })),
    { id: "start", date: view.startDate, t: "Internship starts", sub: "Day 1", kind: "intern" },
    { id: "end", date: view.endDate, t: "Last day of internship", sub: "Internship ends", kind: "intern" },
  ];
  const byDay = new Map<string, Item[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const agenda = items.filter((i) => i.date >= t0 && i.date <= addDaysFrom(t0, 14)).sort((a, b) => a.date.localeCompare(b.date));
  const cells = Math.ceil((lead + days) / 7) * 7;

  return (
    <div className="space-y-5">
      <PHero
        title="Calendar"
        sub="Your due dates, meetings and leave"
        right={
          <div className="flex items-center gap-1 rounded-xl bg-white p-1">
            <button onClick={() => setOff(off - 1)} aria-label="Previous month" className="h-10 w-10 rounded-lg text-lg hover:bg-teal-50">‹</button>
            <b className="min-w-[150px] text-center">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
            <button onClick={() => setOff(off + 1)} aria-label="Next month" className="h-10 w-10 rounded-lg text-lg hover:bg-teal-50">›</button>
            {off !== 0 && <button onClick={() => setOff(0)} className="min-h-[40px] rounded-lg px-3 text-sm font-medium text-teal-700 hover:bg-teal-50">Today</button>}
          </div>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 overflow-x-auto rounded-[18px] border border-[#e3efec] bg-white">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-7 border-b border-[#e3efec] text-center text-xs font-medium text-slate-500">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="py-2">{d}</span>)}</div>
            <div className="grid grid-cols-7">
              {Array.from({ length: cells }, (_, k) => {
                const n = k - lead + 1;
                const inMonth = n >= 1 && n <= days;
                const iso = `${ym}-${String(n).padStart(2, "0")}`;
                const evs = inMonth ? byDay.get(iso) ?? [] : [];
                return (
                  <div key={k} className={`min-h-[96px] min-w-0 border-[#eef2f1] p-1.5 ${k % 7 < 6 ? "border-r" : ""} ${k < cells - 7 ? "border-b" : ""} ${inMonth ? "bg-white" : "bg-[#f7faf9]"}`}>
                    {inMonth && <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs ${iso === t0 ? "bg-teal-600 font-semibold text-white" : "text-[#1e1b3a]"}`}>{n}</span>}
                    {evs.slice(0, 3).map((e) => <span key={e.kind + e.id} title={`${e.t} · ${e.sub}`} className={`mt-1 block truncate rounded px-1.5 py-0.5 text-[11px] font-medium ${KIND[e.kind].chip}`}>{e.t}</span>)}
                    {evs.length > 3 && <span className="mt-0.5 block text-[10px] text-slate-500">+{evs.length - 3} more</span>}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 border-t border-[#e3efec] px-4 py-3 text-xs text-slate-600">
            {(Object.keys(KIND) as Kind[]).map((k) => <span key={k} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${KIND[k].chip}`} />{KIND[k].label}</span>)}
          </div>
        </section>
        <aside className={`${pcard} min-w-0`}>
          <PHead icon={PI.cal} title="Next 14 days" />
          {agenda.length ? (
            <ul className="divide-y divide-[#eef2f1]">
              {agenda.map((a) => {
                const d = new Date(a.date + "T00:00:00");
                return (
                  <li key={a.kind + a.id} className="flex items-center gap-3 py-2.5">
                    <span className={`flex h-11 w-11 flex-none flex-col items-center justify-center rounded-[10px] leading-tight ${KIND[a.kind].chip}`}><b className="text-base">{d.getDate()}</b><span className="text-[10px] uppercase">{d.toLocaleDateString("en-GB", { weekday: "short" })}</span></span>
                    <span className="min-w-0"><span className="block truncate text-sm font-medium">{a.t}</span><span className="text-xs text-slate-500">{a.sub}</span></span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nothing in the next two weeks.</p>
          )}
          <p className="mt-3 rounded-lg bg-[#f6f9f8] px-3 py-2 text-xs text-slate-600">Going on leave? Tell {view.mentorName} and it shows here.</p>
        </aside>
      </div>
    </div>
  );
}

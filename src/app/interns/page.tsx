"use client";

import Link from "next/link";
import { InternTabs, onbProgress, periodInfo, useInternForm } from "@/components/interns";
import { useData } from "@/components/providers/DataProvider";
import { Badge, Bar, Btn, Card, Empty, PageHead } from "@/components/ui";
import { fmt, isActive } from "@/lib/format";
import { C } from "@/lib/styles";

export default function InternsPage() {
  const { db } = useData();
  const openIntern = useInternForm();
  const list = [...db.interns].sort((a, b) => (a.status === b.status ? a.startDate.localeCompare(b.startDate) : a.status === "Active" ? -1 : 1));
  return (
    <div className="space-y-4">
      <PageHead title="Interns"><Btn onClick={() => openIntern()}>+ New intern</Btn></PageHead>
      <InternTabs active="list" />
      {list.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((i) => {
            const o = onbProgress(db, i), pi = periodInfo(i);
            const open = db.tasks.filter((t) => t.internId === i.id && isActive(t)).length;
            return (
              <Link key={i.id} href={`/interns/${i.id}`} className="group flex flex-col gap-3 rounded-xl border border-pink-100 bg-white p-4 shadow-sm hover:border-pink-300 hover:shadow-md hover:shadow-pink-100">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold group-hover:underline">{i.name}</p>
                    <p className="text-xs text-slate-500">{i.university}{i.course ? ` · ${i.course}` : ""}</p>
                  </div>
                  <Badge className={C.istat[i.status]}>{i.status}</Badge>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Project: <b className="font-medium text-slate-700">{db.projects.find((p) => p.id === i.projectId)?.name || "—"}</b></span>
                  <span>{open} active task{open === 1 ? "" : "s"}</span>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Internship period{i.status === "Active" ? ` · week ${pi.week}` : ""}</span><span>{fmt(i.startDate)} – {fmt(i.endDate)}</span></div>
                  <Bar pct={pi.pct} cls="bg-pink-400" h="h-1.5" />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Onboarding</span><span className="font-medium text-slate-700">{o.done}/{o.total}</span></div>
                  <Bar pct={o.pct} cls="bg-pink-600" h="h-1.5" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <Card><Empty>No interns yet.</Empty></Card>
      )}
    </div>
  );
}

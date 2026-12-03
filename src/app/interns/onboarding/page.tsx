"use client";

import Link from "next/link";
import { InternTabs, useOnboardingForm } from "@/components/interns";
import { useData } from "@/components/providers/DataProvider";
import { Badge, Btn, Card, Empty, ExtLink, PageHead } from "@/components/ui";
import { ONB_STAGES } from "@/lib/types";

export default function OnboardingPage() {
  const { db } = useData();
  const openDoc = useOnboardingForm();
  const groups = ONB_STAGES.map((st) => [st, db.onboarding.filter((o) => o.stage === st)] as const).filter(([, it]) => it.length);
  return (
    <div className="space-y-4">
      <PageHead title="Onboarding Docs" sub="What every new intern reads, week by week" below={<InternTabs active="onboarding" />}><Btn onClick={() => openDoc()}>+ Document</Btn></PageHead>
      <p className="text-sm text-slate-500">
        Backend onboarding material by stage. Documents marked <b>Required</b> become a checklist in each intern&apos;s profile. You can also link straight to your Backend Learning notes.
      </p>
      {groups.length ? (
        groups.map(([st, it]) => (
          <section key={st}>
            <h2 className="mb-2 text-sm font-semibold text-slate-500">{st}</h2>
            <Card className="py-1">
              <ul className="divide-y divide-slate-100">
                {it.map((o) => {
                  const ln = o.learningId ? db.learnings.find((l) => l.id === o.learningId) : undefined;
                  return (
                    <li key={o.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{o.title}</span>
                          {o.required && <Badge className="bg-teal-50 text-teal-800 ring-1 ring-teal-200">Required</Badge>}
                          <Badge className="bg-slate-100 text-slate-600">{o.type}</Badge>
                        </div>
                        {o.description && <p className="mt-1 text-xs text-slate-500">{o.description}</p>}
                        <div className="mt-1 flex flex-wrap gap-3">
                          <ExtLink href={o.url}>Open document ↗</ExtLink>
                          {ln && <Link href={`/learning?note=${ln.id}`} className="text-xs text-blue-600 hover:underline">Open note: {ln.title} →</Link>}
                        </div>
                      </div>
                      <Btn variant="ghost" onClick={() => openDoc(o)}>Edit</Btn>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>
        ))
      ) : (
        <Card><Empty>No onboarding documents yet.</Empty></Card>
      )}
    </div>
  );
}

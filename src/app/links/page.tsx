"use client";

import { useState, type FormEvent } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { FormActions } from "@/components/tasks";
import { Btn, Card, Empty, Field, inputCls, PageHead } from "@/components/ui";
import { safeUrl } from "@/lib/format";
import { LINK_CATEGORIES, type LinkItem } from "@/lib/types";

const CAT: Record<string, { d: string; cls: string }> = {
  Docmost: { d: "M5 3h10l4 4v14H5zM15 3v4h4M9 12h6M9 16h4", cls: "bg-purple-50 text-purple-700" },
  Discord: { d: "M4 5h16v11H9l-5 4z", cls: "bg-indigo-50 text-indigo-600" },
  Repo: { d: "M8 7l-5 5 5 5M16 7l5 5-5 5", cls: "bg-slate-100 text-slate-700" },
  Staging: { d: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5", cls: "bg-orange-50 text-orange-600" },
  Production: { d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z", cls: "bg-green-50 text-green-700" },
  Other: { d: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", cls: "bg-pink-50 text-pink-600" },
};

export default function LinksPage() {
  const { db, add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const [q, setQ] = useState("");
  const pName = (id: string | null) => db.projects.find((p) => p.id === id)?.name ?? "General";
  const ql = q.toLowerCase();
  const f = db.links.filter((l) => `${l.name} ${l.url} ${l.notes} ${pName(l.projectId)}`.toLowerCase().includes(ql));

  const openLink = (l?: LinkItem) =>
    openModal(
      <LinkForm
        l={l}
        onCancel={closeModal}
        onDelete={l ? async () => { if (await confirm(<>Delete <b>{l.name}</b>?</>)) { await del("links", l.id); closeModal(); toast("Deleted"); } } : undefined}
        onSave={async (d) => { if (l) await patch("links", l.id, d); else await add("links", d); closeModal(); toast(l ? "Saved" : "Link added"); }}
      />,
      { title: l ? "Edit link" : "New link" },
    );

  const groups = LINK_CATEGORIES.map((c) => [c, f.filter((l) => l.category === c).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, it]) => it.length);
  return (
    <div className="space-y-4">
      <PageHead
        title="Links"
        sub={`${db.links.length} shared links. Project-specific links live on each project page.`}
        below={<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search links…" aria-label="Search links" className="min-h-[44px] w-full rounded-xl border border-[#f3d3e6] bg-white px-4 py-2 text-sm sm:max-w-md" />}
      >
        <Btn onClick={() => openLink()}>+ New link</Btn>
      </PageHead>
      {groups.length ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(340px,1fr))]">
          {groups.map(([cat, items]) => (
            <Card key={cat} className="min-w-0 p-5">
              <h2 className="mb-2 flex items-center gap-3 text-base font-semibold">
                <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-[10px] ${(CAT[cat] ?? CAT.Other).cls}`}>
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={(CAT[cat] ?? CAT.Other).d} /></svg>
                </span>
                {cat}
                <span className="ml-auto rounded-full bg-[#f4f2f8] px-2 text-xs font-medium text-[#4b4769]">{items.length}</span>
              </h2>
              <ul className="divide-y divide-[#f4eef3]">
                {items.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <a href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[#1e1b3a] hover:text-pink-700 hover:underline">{l.name} <span className="text-pink-500">↗</span></a>{l.forInterns && <span title="Shared with interns" className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">Interns</span>}
                      <p className="truncate text-xs text-slate-400">{pName(l.projectId)}{l.notes ? ` · ${l.notes}` : ""}</p>
                    </div>
                    <Btn variant="ghost" onClick={() => openLink(l)}>Edit</Btn>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : (
        <Card><Empty>No links.</Empty></Card>
      )}
    </div>
  );
}

function LinkForm({ l, onSave, onCancel, onDelete }: { l?: LinkItem; onSave: (d: Omit<LinkItem, "id">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const [f, setF] = useState({ category: l?.category ?? "Docmost", name: l?.name ?? "", url: l?.url ?? "", projectId: l?.projectId ?? "", notes: l?.notes ?? "", forInterns: l?.forInterns ?? false });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => { e.preventDefault(); await onSave({ ...f, name: f.name.trim(), url: f.url.trim(), projectId: f.projectId || null }); };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Category"><select className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}>{LINK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Project"><select className={inputCls} value={f.projectId} onChange={(e) => set("projectId", e.target.value)}><option value="">All / general</option>{db.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      </div>
      <Field label="Name"><input autoFocus required className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
      <Field label="URL"><input type="url" required className={inputCls} placeholder="https://" value={f.url} onChange={(e) => set("url", e.target.value)} /></Field>
      <Field label="Notes"><input className={inputCls} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
      <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" checked={f.forInterns} onChange={(e) => setF((s) => ({ ...s, forInterns: e.target.checked }))} className="h-4 w-4 accent-pink-600" />Share with interns (shows on their Links page)</label>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

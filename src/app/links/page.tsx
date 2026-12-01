"use client";

import { useState, type FormEvent } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { FormActions } from "@/components/tasks";
import { Btn, Card, Empty, Field, inputCls, PageHead } from "@/components/ui";
import { safeUrl } from "@/lib/format";
import { LINK_CATEGORIES, type LinkItem } from "@/lib/types";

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
      <PageHead title="Links"><Btn onClick={() => openLink()}>+ New link</Btn></PageHead>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search links…" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs" />
      {groups.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map(([cat, items]) => (
            <Card key={cat}>
              <h2 className="mb-2 text-sm font-semibold text-slate-500">{cat}</h2>
              <ul className="divide-y divide-slate-100">
                {items.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <a href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-600 hover:underline">{l.name} ↗</a>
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
      <p className="text-xs text-slate-400">Project-specific links (Backend Overview, ERD, repo, staging…) are managed on each project&apos;s page.</p>
    </div>
  );
}

function LinkForm({ l, onSave, onCancel, onDelete }: { l?: LinkItem; onSave: (d: Omit<LinkItem, "id">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const [f, setF] = useState({ category: l?.category ?? "Docmost", name: l?.name ?? "", url: l?.url ?? "", projectId: l?.projectId ?? "", notes: l?.notes ?? "" });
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
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

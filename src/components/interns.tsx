"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { addDays, daysBetween, today } from "@/lib/format";
import { INTERN_STATUSES, ONB_STAGES, ONB_TYPES, type Db, type Intern, type OnboardingDoc } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { FormActions } from "./tasks";
import { Field, inputCls } from "./ui";

export function InternTabs({ active }: { active: "list" | "onboarding" }) {
  const tab = (href: string, l: string, on: boolean) => (
    <Link href={href} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${on ? "border-pink-600 text-pink-700" : "border-transparent text-slate-500 hover:text-slate-900"}`}>{l}</Link>
  );
  return <div className="flex gap-1 border-b border-slate-200">{tab("/interns", "Interns", active === "list")}{tab("/interns/onboarding", "Onboarding Docs", active === "onboarding")}</div>;
}

export function onbProgress(db: Db, i: Intern) {
  const req = db.onboarding.filter((o) => o.required);
  const done = req.filter((o) => i.checklist?.[o.id]).length;
  return { done, total: req.length, pct: req.length ? Math.round((done / req.length) * 100) : 0 };
}
export function periodInfo(i: Intern) {
  const total = Math.max(1, daysBetween(i.startDate, i.endDate));
  const gone = Math.max(0, Math.min(total, daysBetween(i.startDate, today())));
  return { pct: Math.round((gone / total) * 100), week: Math.floor(gone / 7) + 1, left: daysBetween(today(), i.endDate) };
}

export function useInternForm() {
  const { add, patch } = useData();
  const { openModal, closeModal, toast } = useUi();
  return (i?: Intern, onDelete?: () => void) =>
    openModal(
      <InternForm i={i} onCancel={closeModal} onDelete={onDelete} onSave={async (d) => { if (i) await patch("interns", i.id, d); else await add("interns", { ...d, checklist: {} }); closeModal(); toast(i ? "Saved" : "Intern added"); }} />,
      { title: i ? "Edit intern" : "New intern" },
    );
}
function InternForm({ i, onSave, onCancel, onDelete }: { i?: Intern; onSave: (d: Omit<Intern, "id" | "checklist">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const [f, setF] = useState({ name: i?.name ?? "", university: i?.university ?? "", course: i?.course ?? "", email: i?.email ?? "", startDate: i?.startDate ?? today(), endDate: i?.endDate ?? addDays(120), projectId: i?.projectId ?? "", status: i?.status ?? "Active", notes: i?.notes ?? "" });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => { e.preventDefault(); await onSave({ ...f, name: f.name.trim(), projectId: f.projectId || null }); };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Name"><input autoFocus required className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="University"><input className={inputCls} value={f.university} onChange={(e) => set("university", e.target.value)} /></Field>
        <Field label="Course"><input className={inputCls} value={f.course} onChange={(e) => set("course", e.target.value)} /></Field>
        <Field label="Start date"><input type="date" required className={inputCls} value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
        <Field label="End date"><input type="date" required className={inputCls} value={f.endDate} onChange={(e) => set("endDate", e.target.value)} /></Field>
        <Field label="Project"><select className={inputCls} value={f.projectId} onChange={(e) => set("projectId", e.target.value)}><option value="">— None —</option>{db.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Status"><select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}>{INTERN_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <Field label="Email"><input type="email" className={inputCls} value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
      <Field label="Notes"><textarea rows={2} className={inputCls} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function useOnboardingForm() {
  const { db, add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  return (o?: OnboardingDoc) =>
    openModal(
      <OnbForm
        o={o}
        onCancel={closeModal}
        onDelete={o ? async () => {
          if (!(await confirm(<>Delete <b>{o.title}</b>?</>))) return;
          for (const i of db.interns.filter((x) => x.checklist?.[o.id])) { const c = { ...i.checklist }; delete c[o.id]; await patch("interns", i.id, { checklist: c }); }
          await del("onboarding", o.id); closeModal(); toast("Deleted");
        } : undefined}
        onSave={async (d) => { if (o) await patch("onboarding", o.id, d); else await add("onboarding", d); closeModal(); toast(o ? "Saved" : "Document added"); }}
      />,
      { title: o ? "Edit onboarding document" : "New onboarding document" },
    );
}
function OnbForm({ o, onSave, onCancel, onDelete }: { o?: OnboardingDoc; onSave: (d: Omit<OnboardingDoc, "id">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const [f, setF] = useState({ title: o?.title ?? "", stage: o?.stage ?? "Week 1", type: o?.type ?? "Docmost", url: o?.url ?? "", learningId: o?.learningId ?? "", description: o?.description ?? "" });
  const [required, setRequired] = useState(o?.required ?? true);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => { e.preventDefault(); await onSave({ ...f, title: f.title.trim(), url: f.url.trim(), learningId: f.learningId || null, required }); };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Document title"><input autoFocus required className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Stage"><select className={inputCls} value={f.stage} onChange={(e) => set("stage", e.target.value)}>{ONB_STAGES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Type"><select className={inputCls} value={f.type} onChange={(e) => set("type", e.target.value)}>{ONB_TYPES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <Field label="Document link"><input type="url" className={inputCls} placeholder="https://" value={f.url} onChange={(e) => set("url", e.target.value)} /></Field>
      <Field label="Link a Backend Learning note (optional)">
        <select className={inputCls} value={f.learningId} onChange={(e) => set("learningId", e.target.value)}><option value="">— None —</option>{db.learnings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select>
      </Field>
      <Field label="Description"><textarea rows={2} className={inputCls} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="h-4 w-4 accent-pink-600" /> Required (added to intern checklist)</label>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

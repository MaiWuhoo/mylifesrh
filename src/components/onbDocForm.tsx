"use client";

import { useState, type FormEvent } from "react";
import { uploadFile } from "@/lib/images";
import {
  ONB_CATEGORIES,
  ONB_ROLES,
  ONB_STAGES,
  type OnboardingDoc,
} from "@/lib/types";
import { useData } from "./providers/DataProvider";

const inp =
  "w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-base focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";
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
const RES = [
  [
    "link",
    "External Link",
    "Link to Google Doc, Docmost, etc.",
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
  [
    "upload",
    "Upload File",
    "Upload PDF, DOCX, or other file.",
    "M12 16V4M7 9l5-5 5 5M5 20h14",
  ],
  [
    "note",
    "Learning Note",
    "Link to a note in Learning.",
    "M6 3h9l4 4v14H6zM9 12h6M9 16h6",
  ],
] as const;
/** Old "type" values from the resource choice. */
const typeOf = (res: string, url: string) =>
  res === "note"
    ? "Learning Note"
    : res === "upload"
      ? "File"
      : /docmost/i.test(url)
        ? "Docmost"
        : /docs\.google|drive\.google/i.test(url)
          ? "Google Doc"
          : /youtu|vimeo|loom/i.test(url)
            ? "Video"
            : /github|gitlab/i.test(url)
              ? "Repo"
              : "Other";

export function OnbDocForm({
  o,
  onSave,
  onCancel,
  onDelete,
}: {
  o?: OnboardingDoc;
  onSave: (d: Omit<OnboardingDoc, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { db, demo } = useData();
  const [f, setF] = useState({
    title: o?.title ?? "",
    stage: o?.stage ?? "Week 1",
    category: o?.category ?? "Development Guide",
    url: o?.url ?? "",
    learningId: o?.learningId ?? "",
    description: o?.description ?? "",
    fileName: o?.fileName ?? "",
  });
  const [roles, setRoles] = useState<string[]>(
    o?.roles?.length ? o.roles : ["All"],
  );
  const [res, setRes] = useState<"link" | "upload" | "note">(
    o?.resource ?? (o?.learningId && !o.url ? "note" : "link"),
  );
  const [required, setRequired] = useState(o?.required ?? true);
  const [draft, setDraft] = useState(o?.draft ?? false);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const pickRole = (r: string) => {
    if (r === "All") return setRoles(["All"]);
    const next = roles.filter((x) => x !== "All");
    const out = next.includes(r) ? next.filter((x) => x !== r) : [...next, r];
    setRoles(out.length ? out : ["All"]);
  };
  const onFile = async (file?: File | null) => {
    if (!file) return;
    setErr("");
    setUp(true);
    try {
      const r = await uploadFile(file, demo);
      setF((s) => ({ ...s, url: r.url, fileName: file.name }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUp(false);
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return setErr("Add a title.");
    if (res === "link" && !/^https?:\/\//i.test(f.url.trim()))
      return setErr("The link must start with https:// or http://");
    if (res === "upload" && !f.url) return setErr("Upload a file first.");
    if (res === "note" && !f.learningId) return setErr("Pick a Learning note.");
    setErr("");
    setBusy(true);
    try {
      await onSave({
        title: f.title.trim(),
        stage: f.stage,
        category: f.category,
        type: typeOf(res, f.url),
        url: res === "note" ? "" : f.url.trim(),
        learningId: res === "note" ? f.learningId : null,
        description: f.description.trim(),
        required,
        draft,
        roles: roles.includes("All") ? [] : roles,
        resource: res,
        fileName: res === "upload" ? f.fileName : "",
      });
    } finally {
      setBusy(false);
    }
  };
  const lbl = "mb-1.5 block text-[15px] font-semibold";
  const radio = (on: boolean, green?: boolean) => (
    <span
      className={`mt-0.5 h-[18px] w-[18px] flex-none rounded-full ${on ? (green ? "border-[5px] border-green-500" : "border-[5px] border-pink-600") : "border-2 border-slate-400"}`}
    />
  );
  const card = (on: boolean) =>
    `flex items-start gap-3 rounded-xl border p-3 text-left ${on ? "border-pink-300 bg-pink-50" : "border-slate-200 bg-white hover:bg-slate-50"}`;

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="-mt-2 text-sm text-slate-500">
        {o
          ? "Changes show for every intern who has this document."
          : "Add a new resource to the onboarding roadmap for interns."}
      </p>
      <label className="block">
        <span className={lbl}>
          Document Title <span className="text-pink-600">*</span>
        </span>
        <input
          autoFocus
          className={inp}
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="e.g. Guide to GitLab"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={lbl}>
            Onboarding Stage <span className="text-pink-600">*</span>
          </span>
          <select
            className={inp}
            value={f.stage}
            onChange={(e) => set("stage", e.target.value)}
          >
            {ONB_STAGES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={lbl}>
            Category <span className="text-pink-600">*</span>
          </span>
          <select
            className={inp}
            value={f.category}
            onChange={(e) => set("category", e.target.value)}
          >
            {ONB_CATEGORIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <legend className={lbl}>
            Applicable Role <span className="text-pink-600">*</span>
          </legend>
          <div className="rounded-xl border border-slate-200 p-1.5">
            {["All", ...ONB_ROLES].map((r) => {
              const on = roles.includes(r);
              return (
                <label
                  key={r}
                  className={`flex min-h-[42px] cursor-pointer items-center gap-3 rounded-lg px-2.5 text-[15px] ${on ? "bg-pink-50" : "hover:bg-slate-50"}`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => pickRole(r)}
                    className="h-[18px] w-[18px] accent-pink-600"
                  />
                  {r === "All" ? "All Interns" : r}
                </label>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className={lbl}>
            Resource Type <span className="text-pink-600">*</span>
          </legend>
          <div className="space-y-2">
            {RES.map(([k, t, d, icon]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={res === k}
                onClick={() => setRes(k)}
                className={`${card(res === k)} w-full`}
              >
                <span
                  className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${res === k ? "bg-pink-100 text-pink-600" : "bg-slate-50 text-slate-500"}`}
                >
                  <Svg d={icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px]">{t}</b>
                  <span className="text-xs text-slate-500">{d}</span>
                </span>
                {radio(res === k)}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      {res === "link" && (
        <label className="block">
          <span className={lbl}>
            Document Link <span className="text-pink-600">*</span>
          </span>
          <input
            type="url"
            className={inp}
            value={f.url}
            onChange={(e) => set("url", e.target.value)}
            placeholder="https://"
          />
        </label>
      )}
      {res === "upload" && (
        <div>
          <span className={lbl}>
            File <span className="text-pink-600">*</span>
          </span>
          <label className="flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-pink-200 bg-pink-50/40 px-4 text-sm hover:bg-pink-50">
            <Svg d={RES[1][3]} className="h-6 w-6 text-pink-600" />
            <span className="flex-1">
              {up ? (
                "Uploading…"
              ) : f.fileName ? (
                <b>{f.fileName}</b>
              ) : (
                "Choose a PDF, DOCX or other file"
              )}
            </span>
            <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-pink-700 ring-1 ring-pink-200">
              {f.fileName ? "Replace" : "Browse"}
            </span>
            <input
              type="file"
              className="sr-only"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.png,.jpg,.jpeg"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
        </div>
      )}
      {res === "note" && (
        <label className="block">
          <span className={lbl}>
            Learning Note <span className="text-pink-600">*</span>
          </span>
          <select
            className={inp}
            value={f.learningId}
            onChange={(e) => set("learningId", e.target.value)}
          >
            <option value="">— Pick a note —</option>
            {db.learnings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block">
        <span className={lbl}>Description</span>
        <textarea
          rows={3}
          maxLength={300}
          className={`${inp} py-2.5`}
          value={f.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="Brief description about this document, its purpose and what the intern will learn."
        />
        <span className="mt-0.5 block text-right text-xs text-slate-500">
          {f.description.length} / 300
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <legend className={lbl}>
            Requirement <span className="text-pink-600">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [true, "Required", "Added to intern checklist"],
                [false, "Optional", "Reference only"],
              ] as const
            ).map(([v, t, d]) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={required === v}
                onClick={() => setRequired(v)}
                className={card(required === v)}
              >
                {radio(required === v)}
                <span>
                  <b
                    className={`block text-[15px] ${required === v ? "text-pink-700" : ""}`}
                  >
                    {t}
                  </b>
                  <span className="text-xs text-slate-500">{d}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className={lbl}>
            Visibility <span className="text-pink-600">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [false, "Published", "Visible to interns"],
                [true, "Draft", "Save as draft (not visible)"],
              ] as const
            ).map(([v, t, d]) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={draft === v}
                onClick={() => setDraft(v)}
                className={card(draft === v)}
              >
                {radio(draft === v, true)}
                <span>
                  <b className="block text-[15px]">{t}</b>
                  <span className="text-xs text-slate-500">{d}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      {err && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {err}
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-slate-100 pt-4">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="min-h-[46px] rounded-xl px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            Delete
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || up}
          className="min-h-[46px] rounded-xl bg-pink-600 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Saving…" : "✓ Save Document"}
        </button>
      </div>
    </form>
  );
}

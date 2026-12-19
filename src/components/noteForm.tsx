"use client";

/* eslint-disable @next/next/no-img-element -- images come from Cloudinary (already optimised) or data URLs in demo mode */
import { useCallback, useRef, useState, type FormEvent } from "react";
import { Btn, inputCls } from "@/components/ui";
import {
  byName,
  hostOf,
  inFolder,
  sizeOf,
  type LNote,
} from "@/components/learning";
import { deleteImage, imgUrl, uploadFile, uploadImage } from "@/lib/images";
import { renderMarkdown } from "@/lib/markdown";
import { safeUrl, today } from "@/lib/format";
import type { Learning, LearningImage } from "@/lib/types";

type Mode = "write" | "a4" | "link";
type Pdf = NonNullable<Learning["pdf"]>;
export interface NoteSave {
  data: Omit<Learning, "id">;
  removed: LearningImage[];
  notify: boolean;
}

const MAX_PDF = 20_000_000;
const TOOLS: [string, string, string, string][] = [
  ["Bold", "B", "**", "**"],
  ["Italic", "I", "_", "_"],
  ["Heading", "H", "\n### ", ""],
  ["Bullet list", "•", "\n- ", ""],
  ["Numbered list", "1.", "\n1. ", ""],
  ["Code block", "</>", "\n```\n", "\n```\n"],
  ["Quote", "❝", "\n> ", ""],
  ["Link", "⛓", "[", "](https://)"],
];

function Toggle({
  on,
  label,
  hint,
  onFlip,
  disabled,
}: {
  on: boolean;
  label: string;
  hint: string;
  onFlip: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onFlip}
      className="flex w-full items-start gap-3 rounded-xl px-1 py-1.5 text-left disabled:opacity-40"
    >
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-5 w-9 flex-none rounded-full transition"
        style={{ background: on ? "#e0217a" : "#d6d1e0" }}
      >
        <span
          className="absolute top-[3px] h-3.5 w-3.5 rounded-full bg-white transition-all"
          style={{ left: on ? 19 : 3 }}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[#1b1838]">
          {label}
        </span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </button>
  );
}

export function NoteForm({
  n,
  folder = "",
  mode: startMode,
  folders,
  notes,
  allTags,
  demo,
  onSave,
  onCancel,
  onDelete,
}: {
  n?: Learning;
  folder?: string;
  mode?: Mode;
  folders: string[];
  notes: LNote[];
  allTags: string[];
  demo: boolean;
  onSave: (s: NoteSave) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const startKind: Mode =
    n?.kind ??
    (n
      ? n.pdf || (n.images.length && !n.content.trim())
        ? "a4"
        : "write"
      : (startMode ?? "write"));
  const [mode, setMode] = useState<Mode>(startKind);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [title, setTitle] = useState(n?.title ?? "");
  const [content, setContent] = useState(n?.content ?? "");
  const [summary, setSummary] = useState(n?.summary ?? "");
  const [url, setUrl] = useState(n?.url ?? "");
  const [links, setLinks] = useState(n?.links ?? "");
  const [fold, setFold] = useState(n ? (n.stage ?? "").trim() : folder);
  const [newFold, setNewFold] = useState("");
  const [tags, setTags] = useState<string[]>(
    (n?.tags ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  );
  const [newTag, setNewTag] = useState("");
  const [pin, setPin] = useState(!!n?.pinned);
  const [visible, setVisible] = useState(!n?.hidden);
  const [notify, setNotify] = useState(false);
  const [images, setImages] = useState<LearningImage[]>(n?.images ?? []);
  const [pdf, setPdf] = useState<Pdf | null>(n?.pdf ?? null);
  const [uploaded, setUploaded] = useState<LearningImage[]>([]);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const allFolders = [
    ...new Set([
      ...folders,
      ...(fold && !folders.includes(fold) ? [fold] : []),
    ]),
  ].sort(byName);
  const tagChoices = [...new Set([...allTags, ...tags])].slice(0, 16);
  const last = fold
    ? inFolder(notes, fold)
        .filter((x) => x.id !== n?.id)
        .at(-1)
    : undefined;

  const wrap = (pre: string, post: string) => {
    const el = area.current;
    if (!el) return;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const next =
      content.slice(0, s) + pre + content.slice(s, e) + post + content.slice(e);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + pre.length, e + pre.length);
    });
  };

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      setErr("");
      for (const file of [...files]) {
        if (file.type === "application/pdf") {
          if (file.size > MAX_PDF) {
            setErr("That PDF is over 20 MB.");
            continue;
          }
          setUploading((u) => u + 1);
          try {
            const r = await uploadFile(file, demo);
            const p = {
              url: r.url,
              publicId: r.publicId,
              name: file.name,
              size: file.size,
            };
            setPdf(p);
            setUploaded((xs) => [...xs, { url: r.url, publicId: r.publicId }]);
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Upload failed");
          } finally {
            setUploading((u) => u - 1);
          }
        } else if (file.type.startsWith("image/")) {
          setUploading((u) => u + 1);
          try {
            const im = await uploadImage(file, demo);
            setImages((xs) => [...xs, im]);
            setUploaded((xs) => [...xs, im]);
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Upload failed");
          } finally {
            setUploading((u) => u - 1);
          }
        } else setErr("Pick a PDF or an image (PNG, JPG).");
      }
    },
    [demo],
  );

  const cancel = async () => {
    // files uploaded in this form but never saved are removed again
    await Promise.all(uploaded.map((im) => deleteImage(im, demo)));
    onCancel();
  };

  const save = async (draft: boolean) => {
    if (uploading || busy) return;
    const t = title.trim();
    if (!t) return setErr("Give the note a title.");
    if (mode === "link" && !safeUrl(url.trim()))
      return setErr("Paste a full link that starts with https://");
    if (mode === "a4" && !pdf && !images.length)
      return setErr("Upload a PDF or the page images first.");
    setErr("");
    setBusy(true);
    const keepImages = mode === "a4" ? images : n?.kind ? [] : images;
    const keepPdf = mode === "a4" ? pdf : null;
    const removed = [
      ...(n?.images ?? []).filter(
        (im) => !keepImages.some((x) => x.url === im.url),
      ),
      ...(n?.pdf && n.pdf.url !== keepPdf?.url
        ? [{ url: n.pdf.url, publicId: n.pdf.publicId ?? "" }]
        : []),
      // uploaded here but left out (e.g. switched mode)
      ...uploaded.filter(
        (im) =>
          !keepImages.some((x) => x.url === im.url) && im.url !== keepPdf?.url,
      ),
    ];
    const st = (newFold.trim() || fold).trim();
    try {
      await onSave({
        data: {
          title: t,
          stage:
            allFolders.find((x) => x.toLowerCase() === st.toLowerCase()) ?? st,
          category: n?.category || tags[0] || "",
          status: n?.status ?? "Understood",
          date: n?.date ?? today(),
          tags: tags.join(", "),
          content: mode === "link" ? "" : content,
          links: mode === "link" ? "" : links,
          images: keepImages,
          kind: mode,
          url: mode === "link" ? url.trim() : "",
          summary: summary.trim(),
          pinned: pin,
          hidden: !visible,
          pdf: keepPdf,
          draft,
        },
        removed,
        notify: notify && visible && !draft,
      });
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save(false);
  };

  const addTag = () => {
    const t = newTag.trim().replace(/,/g, "");
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase()))
      setTags((xs) => [...xs, t]);
    setNewTag("");
  };
  const lbl = "mb-1.5 block text-sm font-semibold text-[#1b1838]";

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="-mt-2 text-sm text-slate-500">
        Write it here, upload an A4 PDF, or save a link.
      </p>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <label className="block">
            <span className={lbl}>Title</span>
            <input
              autoFocus
              required
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. REST API Design P3"
            />
          </label>
          <div>
            <span className={lbl}>Content</span>
            <div
              role="tablist"
              aria-label="Note type"
              className="mb-3 inline-flex rounded-xl bg-[#f3f1f6] p-1"
            >
              {(
                [
                  ["write", "✎ Write"],
                  ["a4", "⇪ Upload A4"],
                  ["link", "⛓ Link"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={mode === k}
                  onClick={() => setMode(k)}
                  className="min-h-[36px] rounded-lg px-3.5 text-sm font-semibold"
                  style={
                    mode === k
                      ? {
                          background: "#fff",
                          color: "#e0217a",
                          boxShadow: "0 1px 3px #1b18381f",
                        }
                      : { color: "#4b4869" }
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "write" && (
              <div className="overflow-hidden rounded-xl border border-[#e3deec]">
                <div className="flex flex-wrap items-center gap-0.5 border-b border-[#eee8f2] bg-slate-50 px-2 py-1">
                  {TOOLS.map(([name, icon, pre, post]) => (
                    <button
                      key={name}
                      type="button"
                      title={name}
                      aria-label={name}
                      disabled={view === "preview"}
                      onClick={() => wrap(pre, post)}
                      className="flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-sm font-semibold text-slate-600 hover:bg-white disabled:opacity-40"
                    >
                      {icon}
                    </button>
                  ))}
                  <span className="ml-auto inline-flex rounded-lg bg-white p-0.5 ring-1 ring-[#eee8f2]">
                    {(
                      [
                        ["edit", "Write"],
                        ["preview", "Preview"],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={view === k}
                        onClick={() => setView(k)}
                        className="rounded-md px-2.5 py-1 text-xs font-semibold"
                        style={
                          view === k
                            ? { background: "#1b1838", color: "#fff" }
                            : { color: "#4b4869" }
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </span>
                </div>
                {view === "edit" ? (
                  <textarea
                    ref={area}
                    aria-label="Note content"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={14}
                    placeholder={
                      "## Heading\nWrite in Markdown. **bold**, `code`, - lists, ```code blocks```"
                    }
                    className="block min-h-[300px] w-full resize-y bg-white p-3 font-mono text-[13px] leading-relaxed outline-none"
                  />
                ) : (
                  <div
                    className="md min-h-[300px] bg-white p-4 text-[15px] leading-relaxed text-slate-700"
                    dangerouslySetInnerHTML={{
                      __html: content.trim()
                        ? renderMarkdown(content)
                        : "<p>Nothing to preview yet.</p>",
                    }}
                  />
                )}
              </div>
            )}

            {mode === "a4" && (
              <div className="space-y-3">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    addFiles(e.dataTransfer.files);
                  }}
                  className={`rounded-xl border-2 border-dashed p-6 text-center ${over ? "border-pink-400 bg-pink-50" : "border-[#e3deec] bg-slate-50/60"}`}
                >
                  <p className="text-2xl" aria-hidden="true">
                    ⇪
                  </p>
                  <p className="text-sm font-semibold text-[#1b1838]">
                    Drop a PDF or images here or{" "}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-pink-600 underline"
                    >
                      choose a file
                    </button>
                  </p>
                  <p className="text-xs text-slate-500">
                    PDF, PNG, JPG up to 20 MB
                    {demo ? " (1.5 MB in demo mode)" : ""}
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept="application/pdf,image/*"
                    className="sr-only"
                    aria-label="Choose PDF or images"
                    onChange={(e) => {
                      if (e.target.files) addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </div>
                {uploading > 0 && (
                  <p className="text-sm text-slate-500">Uploading…</p>
                )}
                {pdf && (
                  <div className="flex items-center gap-3 rounded-xl border border-[#eee8f2] p-3">
                    <span className="rounded bg-rose-100 px-1.5 py-1 text-[11px] font-bold text-rose-700">
                      PDF
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {pdf.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        A4 · {sizeOf(pdf.size)}
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">
                      ✓ Uploaded
                    </span>
                    <button
                      type="button"
                      aria-label="Remove PDF"
                      onClick={() => setPdf(null)}
                      className="h-8 w-8 rounded-lg text-slate-400 hover:bg-slate-100"
                    >
                      ✕
                    </button>
                  </div>
                )}
                {images.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs text-slate-500">
                      Preview · shown full width at A4 size when opened
                    </p>
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {images.map((im, i) => (
                        <li key={im.url} className="relative">
                          <img
                            src={imgUrl(im, "thumb")}
                            alt={`Page ${i + 1}`}
                            className="aspect-[210/297] w-full rounded-md border border-slate-200 object-cover object-top"
                          />
                          <span className="absolute bottom-1 left-1 rounded bg-slate-900/70 px-1.5 text-[11px] text-white">
                            {i + 1}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove page ${i + 1}`}
                            onClick={() =>
                              setImages((xs) =>
                                xs.filter((x) => x.url !== im.url),
                              )
                            }
                            className="absolute right-1 top-1 h-6 w-6 rounded-full bg-white/90 text-xs shadow"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    Notes under the pages (optional)
                  </span>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={3}
                    className={inputCls}
                  />
                </label>
              </div>
            )}

            {mode === "link" && (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    URL
                  </span>
                  <input
                    type="url"
                    className={inputCls}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://"
                  />
                </label>
                {safeUrl(url.trim()) && (
                  <div className="rounded-xl border border-[#eee8f2] p-3">
                    <p className="text-xs font-semibold text-emerald-700">
                      ✓ {hostOf(url.trim())} page detected
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-[#1b1838]">
                      {title.trim() || hostOf(url.trim())}
                    </p>
                    <p className="text-xs text-slate-500">
                      {hostOf(url.trim())} · Opens in a new tab. The note keeps
                      only the link.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          {mode === "write" && (
            <label className="block">
              <span className={lbl}>Reference links</span>
              <textarea
                value={links}
                onChange={(e) => setLinks(e.target.value)}
                rows={2}
                placeholder="One link per line"
                className={inputCls}
              />
            </label>
          )}
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className={lbl}>Short description</span>
            <input
              className={inputCls}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Shown under the title in lists."
            />
          </label>
          <fieldset>
            <legend className={lbl}>Folder</legend>
            <div className="max-h-[190px] space-y-0.5 overflow-y-auto rounded-xl border border-[#eee8f2] p-1">
              {[...allFolders, ""].map((f) => (
                <label
                  key={f || "none"}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm"
                  style={
                    fold === f && !newFold.trim()
                      ? { background: "#fdf2f8", color: "#1b1838" }
                      : { color: "#4b4869" }
                  }
                >
                  <input
                    type="radio"
                    name="folder"
                    checked={fold === f && !newFold.trim()}
                    onChange={() => {
                      setFold(f);
                      setNewFold("");
                    }}
                    className="accent-pink-600"
                  />
                  <span className="truncate">{f || "No folder"}</span>
                </label>
              ))}
            </div>
            <input
              className={`${inputCls} mt-2`}
              value={newFold}
              onChange={(e) => setNewFold(e.target.value)}
              placeholder="+ New folder name"
              aria-label="New folder name"
            />
            {!newFold.trim() && last && (
              <p className="mt-1 text-xs text-slate-500">
                Goes to the end of the folder, so it reads after {last.title}.
              </p>
            )}
          </fieldset>
          <div>
            <span className={lbl}>Tags</span>
            <div className="flex flex-wrap gap-1.5">
              {tagChoices.map((t) => {
                const on = tags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setTags((xs) =>
                        on ? xs.filter((x) => x !== t) : [...xs, t],
                      )
                    }
                    className="rounded-full px-2.5 py-1 text-xs font-semibold"
                    style={
                      on
                        ? {
                            border: "1.5px solid #e0217a",
                            background: "#fdf2f8",
                            color: "#be185d",
                          }
                        : { border: "1px solid #e3deec", color: "#4b4869" }
                    }
                  >
                    {on ? "✓ " : ""}
                    {t}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                className={inputCls}
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder="+ New tag"
                aria-label="New tag"
              />
              <Btn variant="outline" onClick={addTag}>
                Add
              </Btn>
            </div>
          </div>
          <div className="space-y-1 rounded-xl border border-[#eee8f2] p-2">
            <Toggle
              on={pin}
              onFlip={() => setPin((v) => !v)}
              label="Pin to Featured"
              hint="Shows on Overview and in interns’ Pinned Notes."
            />
            <Toggle
              on={visible}
              onFlip={() => setVisible((v) => !v)}
              label="Visible to interns"
              hint="Turn off to keep it as your own note."
            />
            <Toggle
              on={notify && visible}
              disabled={!visible}
              onFlip={() => setNotify((v) => !v)}
              label="Tell interns by email"
              hint="One short email to interns who can read this folder."
            />
          </div>
        </div>
      </div>

      {err && (
        <p
          role="alert"
          className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {err}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#eee8f2] pt-3">
        {onDelete && (
          <Btn variant="danger" onClick={onDelete}>
            Delete
          </Btn>
        )}
        <span className="ml-auto" />
        <Btn variant="ghost" onClick={cancel}>
          Cancel
        </Btn>
        <Btn
          variant="outline"
          disabled={busy || uploading > 0}
          onClick={() => save(true)}
        >
          Save draft
        </Btn>
        <Btn type="submit" disabled={busy || uploading > 0}>
          {busy ? "Saving…" : n && !n.draft ? "Save changes" : "Publish note"}
        </Btn>
      </div>
    </form>
  );
}

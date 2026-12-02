"use client";

/* eslint-disable @next/next/no-img-element -- images come from Cloudinary (already optimised) or data URLs in demo mode */
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { FormActions } from "@/components/tasks";
import {
  Badge,
  Btn,
  Card,
  Empty,
  Field,
  inputCls,
  PageHead,
} from "@/components/ui";
import { deleteImage, imgUrl, uploadImage } from "@/lib/images";
import { renderMarkdown } from "@/lib/markdown";
import { fmt, safeUrl, today } from "@/lib/format";
import { C } from "@/lib/styles";
import {
  LEARNING_CATEGORIES,
  LEARNING_STATUSES,
  type Learning,
  type LearningImage,
} from "@/lib/types";

const NO_STAGE = "No folder";
const FOLD_KEY = "mylifesrh-learn-folds";
const stageOf = (l: Learning) => (l.stage ?? "").trim();
/** "S2 - API" sorts before "S10 - Ops". */
const byStage = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

export default function LearningPage() {
  return (
    <Suspense>
      <LearningView />
    </Suspense>
  );
}

function LearningView() {
  const params = useSearchParams();
  const { db, add, patch, del, demo } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [sel, setSel] = useState<string | null>(params.get("note"));
  const [lb, setLb] = useState<{ imgs: LearningImage[]; i: number } | null>(
    null,
  );
  const [folded, setFolded] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(FOLD_KEY) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(v)) setFolded(v.filter((x) => typeof x === "string"));
    } catch {}
  }, []);
  const toggleFold = (st: string) =>
    setFolded((xs) => {
      const next = xs.includes(st) ? xs.filter((x) => x !== st) : [...xs, st];
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  const ql = q.toLowerCase();
  const list = db.learnings
    .filter(
      (l) =>
        (cat === "All" || l.category === cat) &&
        `${l.title} ${l.tags} ${l.content} ${l.category} ${stageOf(l)}`
          .toLowerCase()
          .includes(ql),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const filtering = !!q.trim() || cat !== "All";
  // a folder exists if it was created, or if a note still points at it (notes from before folders were separate)
  const stages = [
    ...new Map(
      [
        ...db.learningFolders.map((f) => f.name.trim()),
        ...db.learnings.map(stageOf),
      ]
        .filter(Boolean)
        .map((n) => [n.toLowerCase(), n]),
    ).values(),
  ].sort(byStage);
  const sameName = (a: string, b: string) =>
    a.toLowerCase() === b.toLowerCase();
  const groups = [...stages, ""]
    .map((st) => ({
      st,
      notes: list.filter((l) => sameName(stageOf(l), st)),
      total: db.learnings.filter((l) => sameName(stageOf(l), st)),
    }))
    .filter((g) => g.notes.length > 0 || (!filtering && g.st));
  const cur = db.learnings.find((l) => l.id === sel);
  const usedIn = cur
    ? db.onboarding.filter((o) => o.learningId === cur.id)
    : [];

  const folderDocs = (name: string) =>
    db.learningFolders.filter((f) => sameName(f.name.trim(), name));
  const notesIn = (name: string) =>
    db.learnings.filter((l) => sameName(stageOf(l), name));

  const newFolder = () =>
    openModal(
      <StageForm
        stages={stages}
        onCancel={closeModal}
        onSave={async (name) => {
          await add("learningFolders", { name });
          closeModal();
          toast(`Folder ${name} created`);
        }}
      />,
      { title: "New folder" },
    );

  const editFolder = (from: string) =>
    openModal(
      <StageForm
        from={from}
        stages={stages}
        onCancel={closeModal}
        onDelete={async () => {
          const n = notesIn(from).length;
          if (
            !(await confirm(
              <>
                Delete folder <b>{from}</b>?
                {n > 0 && (
                  <>
                    {" "}
                    The {n} note{n > 1 ? "s" : ""} inside will not be deleted.{" "}
                    {n > 1 ? "They move" : "It moves"} to “{NO_STAGE}”.
                  </>
                )}
              </>,
            ))
          )
            return;
          for (const l of notesIn(from))
            await patch("learnings", l.id, { stage: "" });
          for (const f of folderDocs(from)) await del("learningFolders", f.id);
          closeModal();
          toast("Folder deleted");
        }}
        onSave={async (to) => {
          const target = stages.find(
            (x) => !sameName(x, from) && sameName(x, to),
          );
          for (const l of notesIn(from))
            await patch("learnings", l.id, { stage: target ?? to });
          const docs = folderDocs(from);
          if (target) for (const f of docs) await del("learningFolders", f.id);
          else if (docs.length)
            await patch("learningFolders", docs[0].id, { name: to });
          else await add("learningFolders", { name: to });
          setFolded((xs) => xs.filter((x) => x !== from));
          closeModal();
          toast(target ? `Merged into ${target}` : `Folder renamed to ${to}`);
        }}
      />,
      { title: "Edit folder" },
    );

  const openNote = (n?: Learning, stage = "") =>
    openModal(
      <LearningForm
        n={n}
        stage={stage}
        stages={stages}
        demo={demo}
        onCancel={closeModal}
        onDelete={
          n
            ? async () => {
                if (
                  !(await confirm(
                    <>
                      Delete <b>{n.title}</b>?
                    </>,
                  ))
                )
                  return;
                await Promise.all(n.images.map((im) => deleteImage(im, demo)));
                for (const o of db.onboarding.filter(
                  (x) => x.learningId === n.id,
                ))
                  await patch("onboarding", o.id, { learningId: null });
                await del("learnings", n.id);
                setSel(null);
                closeModal();
                toast("Deleted");
              }
            : undefined
        }
        onSave={async (d, removed) => {
          await Promise.all(removed.map((im) => deleteImage(im, demo)));
          if (n) await patch("learnings", n.id, d);
          else setSel(await add("learnings", d));
          closeModal();
          toast(n ? "Saved" : "Note added");
        }}
      />,
      { title: n ? "Edit note" : "New note", wide: true },
    );

  return (
    <div className="space-y-4">
      <PageHead
        title="Backend Learning"
        sub={LEARNING_STATUSES.map(
          (s) =>
            `${db.learnings.filter((l) => l.status === s).length} ${s.toLowerCase()}`,
        ).join(" · ")}
      >
        <div className="flex gap-2">
          <Btn variant="outline" onClick={newFolder}>
            + New folder
          </Btn>
          <Btn onClick={() => openNote()}>+ New note</Btn>
        </div>
      </PageHead>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
        <div className={`min-w-0 space-y-3 ${cur ? "hidden lg:block" : ""}`}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search notes, tags, code…"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-1.5">
            {["All", ...LEARNING_CATEGORIES].map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`rounded-full px-2.5 py-1 text-xs ${cat === c ? "bg-pink-600 text-white" : "bg-white text-slate-600 ring-1 ring-pink-100 hover:bg-pink-50"}`}
              >
                {c}
              </button>
            ))}
          </div>
          {groups.length ? (
            groups.map(({ st, notes, total }) => {
              const open = filtering || !folded.includes(st);
              const done = total.filter(
                (l) => l.status === "Understood",
              ).length;
              return (
                <div
                  key={st || NO_STAGE}
                  className="rounded-xl border border-pink-100 bg-white shadow-sm"
                >
                  <div className="flex items-center gap-0.5 px-1.5 py-1">
                    <button
                      onClick={() => toggleFold(st)}
                      aria-expanded={open}
                      className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left hover:bg-pink-50/60"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className={`h-4 w-4 flex-none text-slate-400 transition-transform ${open ? "rotate-90" : ""}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                      >
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                      <svg
                        viewBox="0 0 24 24"
                        className={`h-5 w-5 flex-none ${st ? "text-pink-500" : "text-slate-400"}`}
                        fill="currentColor"
                        fillOpacity={0.15}
                        stroke="currentColor"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      >
                        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                      </svg>
                      <span
                        className={`truncate text-sm font-semibold ${st ? "text-slate-800" : "text-slate-500"}`}
                      >
                        {st || NO_STAGE}
                      </span>
                      <span
                        className="ml-auto flex-none rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500"
                        title={
                          filtering
                            ? `${notes.length} of ${total.length} notes match`
                            : `${done} of ${total.length} understood`
                        }
                      >
                        {filtering
                          ? `${notes.length}/${total.length}`
                          : `${done}/${total.length} ✓`}
                      </span>
                    </button>
                    <button
                      onClick={() => openNote(undefined, st)}
                      title={`New note in ${st || NO_STAGE}`}
                      aria-label={`New note in ${st || NO_STAGE}`}
                      className="flex h-8 w-7 flex-none items-center justify-center rounded-lg text-lg text-pink-600 hover:bg-pink-50"
                    >
                      +
                    </button>
                    {st && (
                      <button
                        onClick={() => editFolder(st)}
                        title="Rename or delete folder"
                        aria-label={`Edit folder ${st}`}
                        className="flex h-8 w-7 flex-none items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        >
                          <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {open && notes.length === 0 && (
                    <p className="border-t border-pink-50 px-4 py-3 text-xs text-slate-400">
                      Empty folder.{" "}
                      <button
                        onClick={() => openNote(undefined, st)}
                        className="font-medium text-pink-600 hover:underline"
                      >
                        + Add a note
                      </button>
                    </p>
                  )}
                  {open && notes.length > 0 && (
                    <ul className="divide-y divide-slate-100 border-t border-pink-50 px-2 pb-1">
                      {notes.map((l) => (
                        <li key={l.id}>
                          <button
                            onClick={() => setSel(l.id)}
                            className={`flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left ${l.id === sel ? "bg-pink-50/60" : ""}`}
                          >
                            {l.images[0] ? (
                              <img
                                src={imgUrl(l.images[0], "thumb")}
                                alt=""
                                className="h-12 w-12 flex-none rounded-md border border-slate-200 object-cover object-top"
                              />
                            ) : (
                              <span className="flex h-12 w-12 flex-none items-center justify-center rounded-md bg-pink-50 text-xs font-semibold text-pink-400">
                                {l.category.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {l.title}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                <Badge className={C.lstat[l.status]}>
                                  {l.status}
                                </Badge>
                                <span>{l.category}</span>
                                {l.images.length > 0 && (
                                  <span>
                                    · {l.images.length} image
                                    {l.images.length > 1 ? "s" : ""}
                                  </span>
                                )}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          ) : (
            <Card>
              <Empty>
                {db.learnings.length ? "No matching notes." : "No notes yet."}
              </Empty>
            </Card>
          )}
        </div>

        {cur ? (
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <button
                  onClick={() => setSel(null)}
                  className="mb-2 text-sm text-slate-500 hover:text-slate-900 lg:hidden"
                >
                  ← List
                </button>
                {stageOf(cur) && (
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-pink-600">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-3.5 w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    >
                      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    </svg>
                    {stageOf(cur)}
                  </p>
                )}
                <h2 className="text-xl font-bold">{cur.title}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <Badge className={C.lstat[cur.status]}>{cur.status}</Badge>
                  <span>{cur.category}</span>
                  <span>· {fmt(cur.date)}</span>
                  {cur.tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .map((t) => (
                      <span
                        key={t}
                        className="rounded bg-slate-100 px-1.5 py-0.5"
                      >
                        #{t}
                      </span>
                    ))}
                </div>
              </div>
              <Btn variant="outline" onClick={() => openNote(cur)}>
                Edit
              </Btn>
            </div>
            {usedIn.length > 0 && (
              <p className="mt-3 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-800">
                Used in intern onboarding:{" "}
                {usedIn.map((o) => o.stage).join(", ")}
              </p>
            )}
            {cur.images.length > 0 &&
              (cur.images.length === 1 ? (
                <button
                  onClick={() => setLb({ imgs: cur.images, i: 0 })}
                  className="relative mt-4 block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                >
                  <img
                    src={imgUrl(cur.images[0], "card")}
                    alt="Poster"
                    className="max-h-[460px] w-full object-cover object-top"
                  />
                  <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/80 px-2 py-1 text-xs text-white">
                    Click to enlarge
                  </span>
                </button>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {cur.images.map((im, i) => (
                    <button
                      key={i}
                      onClick={() => setLb({ imgs: cur.images, i })}
                      className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 hover:ring-2 hover:ring-pink-300"
                    >
                      <img
                        src={imgUrl(im, "card")}
                        alt=""
                        className="h-40 w-full object-cover object-top"
                      />
                    </button>
                  ))}
                </div>
              ))}
            <div
              className="md mt-4 text-[15px] leading-relaxed text-slate-700"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(cur.content) }}
            />
            {cur.links && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-1 text-xs font-semibold text-slate-500">
                  References
                </p>
                {cur.links
                  .split("\n")
                  .map((u) => u.trim())
                  .filter(safeUrl)
                  .map((u) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate text-sm text-blue-600 hover:underline"
                    >
                      {u} ↗
                    </a>
                  ))}
              </div>
            )}
          </Card>
        ) : (
          <div className="hidden lg:block">
            <Card>
              <Empty>Pick a note on the left, or add a new one.</Empty>
            </Card>
          </div>
        )}
      </div>
      {lb && (
        <Lightbox imgs={lb.imgs} start={lb.i} onClose={() => setLb(null)} />
      )}
    </div>
  );
}

function Lightbox({
  imgs,
  start,
  onClose,
}: {
  imgs: LearningImage[];
  start: number;
  onClose: () => void;
}) {
  const [i, setI] = useState(start);
  const [full, setFull] = useState(false);
  const step = useCallback(
    (d: number) => setI((x) => (x + d + imgs.length) % imgs.length),
    [imgs.length],
  );
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, step]);
  const b = "min-h-[40px] rounded-lg px-3 hover:bg-white/10";
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-950/95">
      <div className="flex items-center justify-between gap-2 px-4 py-2 text-sm text-white">
        <span className="text-slate-300">
          {imgs.length > 1 ? `${i + 1} / ${imgs.length}` : ""}
        </span>
        <div className="flex gap-1">
          <button className={b} onClick={() => setFull((f) => !f)}>
            {full ? "Fit to screen" : "Actual size"}
          </button>
          {imgs.length > 1 && (
            <>
              <button
                className={b}
                aria-label="Previous"
                onClick={() => step(-1)}
              >
                ‹
              </button>
              <button className={b} aria-label="Next" onClick={() => step(1)}>
                ›
              </button>
            </>
          )}
          <button className={b} onClick={onClose}>
            ✕ Close
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-2 sm:p-4">
        <img
          src={imgUrl(imgs[i])}
          alt="Poster"
          className={`mx-auto rounded ${full ? "max-w-none" : "w-full max-w-5xl"}`}
        />
      </div>
    </div>
  );
}

function StageForm({
  from,
  stages,
  onSave,
  onCancel,
  onDelete,
}: {
  from?: string;
  stages: string[];
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState(from ?? "");
  const [busy, setBusy] = useState(false);
  const to = v.trim();
  const clash = stages.find(
    (x) => x.toLowerCase() === to.toLowerCase() && x !== from,
  );
  const blocked = !to || (!from && !!clash) || to === from;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || blocked) return;
    setBusy(true);
    try {
      await onSave(to);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Folder name">
        <input
          autoFocus
          required
          className={inputCls}
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="e.g. S1 - Foundation"
        />
      </Field>
      {clash && (
        <p className={`text-xs ${from ? "text-slate-500" : "text-red-600"}`}>
          {from ? (
            <>
              A folder named <b>{clash}</b> already exists. Saving merges the
              notes into it.
            </>
          ) : (
            <>
              A folder named <b>{clash}</b> already exists.
            </>
          )}
        </p>
      )}
      {!from && (
        <p className="text-xs text-slate-400">
          Tip: start with a number (S1, S2 … S10) and folders stay in order.
        </p>
      )}
      <FormActions
        busy={busy}
        onCancel={onCancel}
        onDelete={onDelete}
        saveLabel={from ? "Save" : "Create folder"}
      />
    </form>
  );
}

function LearningForm({
  n,
  stage = "",
  stages,
  demo,
  onSave,
  onCancel,
  onDelete,
}: {
  n?: Learning;
  stage?: string;
  stages: string[];
  demo: boolean;
  onSave: (d: Omit<Learning, "id">, removed: LearningImage[]) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    title: n?.title ?? "",
    stage: n ? stageOf(n) : stage,
    category: n?.category ?? "Database",
    status: n?.status ?? "To learn",
    date: n?.date ?? today(),
    tags: n?.tags ?? "",
    content: n?.content ?? "",
    links: n?.links ?? "",
  });
  const [images, setImages] = useState<LearningImage[]>(n?.images ?? []);
  const [uploaded, setUploaded] = useState<LearningImage[]>([]);
  const [uploading, setUploading] = useState(0);
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = [...files].filter((x) => x.type.startsWith("image/"));
      if (!list.length) return;
      setErr("");
      setUploading((u) => u + list.length);
      for (const file of list) {
        try {
          const im = await uploadImage(file, demo);
          setImages((xs) => [...xs, im]);
          setUploaded((xs) => [...xs, im]);
        } catch (e) {
          setErr(e instanceof Error ? e.message : "Upload failed");
        } finally {
          setUploading((u) => u - 1);
        }
      }
    },
    [demo],
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.items ?? [])]
        .filter((i) => i.kind === "file")
        .map((i) => i.getAsFile())
        .filter(Boolean) as File[];
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const cancel = async () => {
    // images uploaded during this edit but not saved are cleaned up
    await Promise.all(uploaded.map((im) => deleteImage(im, demo)));
    onCancel();
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (uploading || busy) return;
    setBusy(true);
    const removed = (n?.images ?? []).filter(
      (im) => !images.some((x) => x.url === im.url),
    );
    try {
      const st = f.stage.trim();
      await onSave(
        {
          ...f,
          title: f.title.trim(),
          stage: stages.find((x) => x.toLowerCase() === st.toLowerCase()) ?? st,
          status: f.status as Learning["status"],
          images,
        },
        removed,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Title">
        <input
          autoFocus
          required
          className={inputCls}
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
        />
      </Field>
      <Field
        label={
          <>
            Folder{" "}
            <span className="font-normal text-slate-400">
              (create folders with “+ New folder”)
            </span>
          </>
        }
      >
        <select
          className={inputCls}
          value={
            stages.find((x) => x.toLowerCase() === f.stage.toLowerCase()) ??
            f.stage
          }
          onChange={(e) => set("stage", e.target.value)}
        >
          <option value="">{NO_STAGE}</option>
          {stages.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Category">
          <select
            className={inputCls}
            value={f.category}
            onChange={(e) => set("category", e.target.value)}
          >
            {LEARNING_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select
            className={inputCls}
            value={f.status}
            onChange={(e) => set("status", e.target.value)}
          >
            {LEARNING_STATUSES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input
            type="date"
            required
            className={inputCls}
            value={f.date}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
      </div>
      <div>
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Images / posters
        </span>
        <label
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
          className={`flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-4 text-center text-sm text-slate-500 hover:border-pink-400 ${over ? "border-pink-500 bg-pink-50" : "border-pink-200"}`}
        >
          <span>
            <b className="text-slate-800">Choose images</b>, drag here, or paste
            (Ctrl+V)
          </span>
          <span className="text-xs text-slate-400">
            PNG / JPG · multiple allowed · compressed automatically
            {demo
              ? " · demo: kept in this browser"
              : " · uploaded to Cloudinary"}
          </span>
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((im, i) => (
            <div
              key={im.url}
              className="relative h-24 w-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
            >
              <img
                src={imgUrl(im, "thumb")}
                alt=""
                className="h-full w-full object-cover object-top"
              />
              <button
                type="button"
                aria-label="Remove image"
                onClick={() => setImages((xs) => xs.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/80 text-xs text-white"
              >
                ✕
              </button>
            </div>
          ))}
          {uploading > 0 && (
            <span className="self-center text-xs text-slate-500">
              Uploading {uploading} image{uploading > 1 ? "s" : ""}…
            </span>
          )}
        </div>
        {err && <p className="mt-1 text-sm text-red-600">{err}</p>}
      </div>
      <Field label="Tags (comma separated)">
        <input
          className={inputCls}
          placeholder="mysql, index"
          value={f.tags}
          onChange={(e) => set("tags", e.target.value)}
        />
      </Field>
      <Field
        label={
          <>
            Notes{" "}
            <span className="font-normal text-slate-400">
              (supports ### heading, - list, **bold**, `code`, ```code block```)
            </span>
          </>
        }
      >
        <textarea
          rows={8}
          className={`${inputCls} font-mono`}
          value={f.content}
          onChange={(e) => set("content", e.target.value)}
        />
      </Field>
      <Field label="Reference links (one per line)">
        <textarea
          rows={2}
          className={inputCls}
          value={f.links}
          onChange={(e) => set("links", e.target.value)}
        />
      </Field>
      <FormActions
        busy={busy || uploading > 0}
        onCancel={cancel}
        onDelete={onDelete}
      />
    </form>
  );
}

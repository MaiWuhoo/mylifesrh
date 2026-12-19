"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { FormActions } from "@/components/tasks";
import { Btn, Field, inputCls } from "@/components/ui";
import {
  Box,
  byName,
  byUpdated,
  card,
  inFolder,
  LIB_BOOK,
  LibHead,
  LibSearch,
  PathwayCards,
  PathwayFolders,
  PATHWAYS,
  pathOf,
  type LibFolder,
  type PathKey,
  NoteDetail,
  NoteTable,
  NO_FOLDER,
  RowMenu,
  tagCounts,
  TextBtn,
  type LNote,
  type Res,
} from "@/components/learning";
import { NoteForm, type NoteSave } from "@/components/noteForm";
import { deleteImage } from "@/lib/images";
import { normLink, PLATFORM_STYLE } from "@/lib/links";
import { mentorDisplayName, notifyMessage, sendNotify } from "@/lib/notify";
import { byCreated } from "@/lib/format";
import type { Db, Learning } from "@/lib/types";

const A = "pink" as const;

export const toLNote = (l: Learning): LNote => ({
  ...l,
  folder: (l.stage ?? "").trim(),
  tags: l.tags ?? "",
  content: l.content ?? "",
  links: l.links ?? "",
  images: l.images ?? [],
});

/** Folders in the order they were made (the first one on top), then any only named on a note. */
export function folderOrder(db: Db) {
  const seen = new Map<string, string>();
  [...db.learningFolders]
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""))
    .forEach((f) => {
      const n = f.name.trim();
      if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
    });
  const extra = db.learnings
    .map((l) => (l.stage ?? "").trim())
    .filter((n) => n && !seen.has(n.toLowerCase()))
    .sort(byName);
  for (const n of extra)
    if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
  return [...seen.values()];
}

/** Quick Access: your pinned links from the Links page. */
export function quickAccess(db: Db): Res[] {
  const all = db.links.map(normLink);
  const pinned = all.filter((l) => l.pinned);
  const list = (
    pinned.length
      ? pinned
      : all.filter((l) =>
          ["Documentation", "Tools & Workspaces"].includes(l.group),
        )
  ).slice(0, 6);
  return list.map((l) => {
    const st = PLATFORM_STYLE[l.platform];
    return { title: l.name, url: l.url, short: st?.short, cls: st?.cls };
  });
}

export default function LearningPage() {
  return (
    <Suspense>
      <LearningView />
    </Suspense>
  );
}

function LearningView() {
  const params = useSearchParams();
  const router = useRouter();
  const { db, add, patch, del, demo } = useData();
  const { user } = useAuth();
  const { openModal, closeModal, toast, confirm } = useUi();
  const [q, setQ] = useState("");
  const path = PATHWAYS.find((x) => x.key === params.get("path"));

  const notes = db.learnings.map(toLNote);
  const folders = folderOrder(db);
  const tags = tagCounts(notes);
  const noteId = params.get("note");
  const cur = noteId ? notes.find((n) => n.id === noteId) : undefined;
  const author =
    db.profile?.[0]?.name || mentorDisplayName(user?.name) || "You";
  const open = (id: string) => router.push(`/learning?note=${id}`);
  const hrefOf = (id: string) => `/learning?note=${id}`;
  const sameName = (a: string, b: string) =>
    a.toLowerCase() === b.toLowerCase();
  /** The folder's pathway (folders without one are General). */
  const folderPath = (name: string): PathKey =>
    pathOf(
      db.learningFolders.find((f) => sameName(f.name.trim(), name))?.pathway,
    ).key;
  const folderDesc = (name: string) =>
    db.learningFolders.find((f) => sameName(f.name.trim(), name))
      ?.description ?? "";
  const goPath = (k?: PathKey) =>
    router.push(k ? `/learning?path=${k}` : "/learning");
  const folderDocs = (name: string) =>
    db.learningFolders.filter((f) => sameName(f.name.trim(), name));
  const notesIn = (name: string) =>
    db.learnings.filter((l) => sameName((l.stage ?? "").trim(), name));

  /* ----- folders ----- */
  const newFolder = () =>
    openModal(
      <StageForm
        stages={folders}
        pathway={path?.key ?? "general"}
        onCancel={closeModal}
        onSave={async (name, meta) => {
          await add("learningFolders", { name, ...meta });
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
        stages={folders}
        pathway={folderPath(from)}
        description={folderDesc(from)}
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
                    {n > 1 ? "They move" : "It moves"} to “{NO_FOLDER}”.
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
        onSave={async (to, meta) => {
          const target = folders.find(
            (x) => !sameName(x, from) && sameName(x, to),
          );
          if (to !== from)
            for (const l of notesIn(from))
              await patch("learnings", l.id, { stage: target ?? to });
          const docs = folderDocs(from);
          if (target) for (const f of docs) await del("learningFolders", f.id);
          else if (docs.length)
            await patch("learningFolders", docs[0].id, { name: to, ...meta });
          else await add("learningFolders", { name: to, ...meta });
          closeModal();
          toast(
            target
              ? `Merged into ${target}`
              : to !== from
                ? `Folder renamed to ${to}`
                : "Folder saved",
          );
        }}
      />,
      { title: "Edit folder" },
    );

  /* ----- notes ----- */
  const tellInterns = async (d: Omit<Learning, "id">) => {
    const st = (d.stage ?? "").trim().toLowerCase();
    const to = db.interns.filter(
      (i) =>
        i.portal?.status === "active" &&
        (i.portal?.learningFolders ?? []).some((f) => f.toLowerCase() === st),
    );
    if (!st || !to.length) {
      toast("No intern can read this folder yet, so no email was sent.");
      return;
    }
    let sent = 0;
    let last: Awaited<ReturnType<typeof sendNotify>> | null = null;
    for (const i of to) {
      const email = i.portal?.email || i.email;
      if (!email) continue;
      last = await sendNotify({
        kind: "note",
        to: email,
        internName: i.name,
        mentorName: mentorDisplayName(user?.name),
        note: `New learning note: ${d.title}${d.stage ? ` (in ${d.stage})` : ""}.${d.summary ? ` ${d.summary}` : ""} Open Learning in your portal to read it.`,
      });
      if (last.ok) sent++;
    }
    toast(
      sent
        ? `Emailed ${sent} intern${sent > 1 ? "s" : ""}`
        : last
          ? notifyMessage(last, "your interns")
          : "No intern email on file.",
    );
  };

  const delNote = async (n: Learning) => {
    if (
      !(await confirm(
        <>
          Delete <b>{n.title}</b>?
        </>,
      ))
    )
      return false;
    await Promise.all(n.images.map((im) => deleteImage(im, demo)));
    if (n.pdf)
      await deleteImage(
        { url: n.pdf.url, publicId: n.pdf.publicId ?? "" },
        demo,
      );
    for (const o of db.onboarding.filter((x) => x.learningId === n.id))
      await patch("onboarding", o.id, { learningId: null });
    await del("learnings", n.id);
    toast("Deleted");
    return true;
  };

  const noteForm = (
    n?: Learning,
    opts: { folder?: string; mode?: "write" | "a4" | "link" } = {},
  ) =>
    openModal(
      <NoteForm
        n={n}
        folder={opts.folder ?? ""}
        mode={opts.mode}
        folders={folders}
        notes={notes}
        allTags={tags.map(([t]) => t)}
        demo={demo}
        onCancel={closeModal}
        onDelete={
          n
            ? async () => {
                if (await delNote(n)) {
                  closeModal();
                  if (noteId === n.id) router.push("/learning");
                }
              }
            : undefined
        }
        onSave={async ({ data, removed, notify }: NoteSave) => {
          await Promise.all(removed.map((im) => deleteImage(im, demo)));
          const st = (data.stage ?? "").trim();
          if (st && !folderDocs(st).length && !notesIn(st).length)
            await add("learningFolders", { name: st });
          let id = n?.id;
          if (n) await patch("learnings", n.id, data);
          else id = await add("learnings", data);
          closeModal();
          toast(
            data.draft
              ? "Draft saved"
              : n && !n.draft
                ? "Saved"
                : "Note published",
          );
          if (notify) await tellInterns(data);
          if (!n && id) open(id);
        }}
      />,
      { title: n ? "Edit note" : "New note", xl: true },
    );

  const rawOf = (id: string) => db.learnings.find((l) => l.id === id);
  const togglePin = async (n: LNote) => {
    await patch("learnings", n.id, { pinned: !n.pinned });
    toast(n.pinned ? "Unpinned" : "Pinned to Featured");
  };
  const menu = (n: LNote) => (
    <RowMenu
      label={`Actions for ${n.title}`}
      items={[
        ["Open", () => open(n.id)],
        ["Edit", () => noteForm(rawOf(n.id))],
        [n.pinned ? "Unpin" : "Pin to Featured", () => togglePin(n)],
        [
          "Delete",
          () => {
            const r = rawOf(n.id);
            if (r) delNote(r);
          },
          true,
        ],
      ]}
    />
  );

  /* ----- detail ----- */
  if (noteId) {
    if (!cur)
      return (
        <div className={`${card(A)} text-center text-sm text-slate-500`}>
          This note was deleted or moved.{" "}
          <button
            onClick={() => router.push("/learning")}
            className="font-semibold text-pink-600 hover:underline"
          >
            Back to Learning
          </button>
        </div>
      );
    const raw = rawOf(cur.id)!;
    const used = db.onboarding.filter((o) => o.learningId === cur.id);
    return (
      <NoteDetail
        a={A}
        n={cur}
        notes={notes}
        author={author}
        backHref={`/learning?path=${folderPath(cur.folder)}`}
        hrefOf={hrefOf}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="outline" onClick={() => togglePin(cur)}>
              📌 {cur.pinned ? "Unpin" : "Pin"}
            </Btn>
            <Btn onClick={() => noteForm(raw)}>✎ Edit</Btn>
            <RowMenu
              label="More actions"
              items={[
                [
                  "Copy link",
                  () => {
                    navigator.clipboard
                      ?.writeText(`${location.origin}/learning?note=${cur.id}`)
                      .then(() => toast("Link copied"))
                      .catch(() => toast("Couldn't copy"));
                  },
                ],
                ...(cur.pdf
                  ? ([
                      [
                        "Download PDF",
                        () => window.open(cur.pdf!.url, "_blank", "noopener"),
                      ],
                    ] as [string, () => void][])
                  : []),
                [
                  "Delete",
                  async () => {
                    if (await delNote(raw)) router.push("/learning");
                  },
                  true,
                ],
              ]}
            />
          </div>
        }
        footer={
          <>
            {cur.draft
              ? "Draft: only you can see it"
              : cur.hidden
                ? "Only you can see it"
                : "Visible to interns who can read this folder"}
            {raw.createdAt &&
              ` · Created ${new Date(raw.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}
            {used.length > 0 &&
              ` · Used in onboarding: ${used.map((o) => o.stage).join(", ")}`}
          </>
        }
      />
    );
  }

  /* ----- library ----- */
  const ql = q.trim().toLowerCase();
  const inPath = (n: LNote) =>
    !path || (n.folder ? folderPath(n.folder) : "general") === path.key;
  const matches = ql
    ? notes
        .filter(
          (n) =>
            inPath(n) &&
            `${n.title} ${n.summary ?? ""} ${n.tags} ${n.category} ${n.content} ${n.folder}`
              .toLowerCase()
              .includes(ql),
        )
        .sort(byUpdated)
    : [];
  const libFolders: LibFolder[] = path
    ? [
        ...folders
          .filter((f) => folderPath(f) === path.key)
          .map((f) => ({
            name: f,
            description: folderDesc(f),
            notes: inFolder(notes, f),
          })),
        ...(path.key === "general" && notes.some((n) => !n.folder)
          ? [
              {
                name: NO_FOLDER,
                description: "Notes not in any folder yet.",
                notes: notes.filter((n) => !n.folder).sort(byCreated),
              },
            ]
          : []),
      ]
    : [];
  const buttons = (
    <div className="flex flex-wrap gap-2">
      <Btn variant="outline" onClick={newFolder}>
        + New folder
      </Btn>
      <Btn onClick={() => noteForm()}>+ New note</Btn>
    </div>
  );
  const results = ql && (
    <Box
      a={A}
      title={`Search: “${q.trim()}”`}
      sub={`${matches.length} ${matches.length === 1 ? "note" : "notes"} found`}
      right={
        <TextBtn a={A} onClick={() => setQ("")}>
          Clear
        </TextBtn>
      }
    >
      <NoteTable
        a={A}
        notes={matches}
        onOpen={open}
        menu={menu}
        empty="No note matches. Try another word."
      />
    </Box>
  );

  if (!path)
    return (
      <div className="space-y-5">
        <LibHead
          a={A}
          icon={LIB_BOOK}
          title="Learning Library"
          sub="Technical notes, guides and resources for your interns, grouped by pathway."
          right={buttons}
        />
        <div className="flex justify-end">
          <LibSearch
            value={q}
            onChange={setQ}
            ph="Search all notes, topics, tags…"
          />
        </div>
        {results || (
          <PathwayCards
            a={A}
            count={(k) => {
              const fs = folders.filter((f) => folderPath(f) === k);
              return {
                folders: fs.length,
                notes: notes.filter(
                  (n) => (n.folder ? folderPath(n.folder) : "general") === k,
                ).length,
              };
            }}
            onOpen={goPath}
          />
        )}
      </div>
    );

  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-2 text-sm text-slate-600">
        <button
          type="button"
          onClick={() => goPath()}
          aria-label="Back to Learning Library"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ece6f0] bg-white hover:bg-slate-50"
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => goPath()}
          className="hover:underline"
        >
          Learning Library
        </button>
        <span aria-hidden="true">›</span>
        <b className="text-[#1b1838]">{path.name}</b>
      </nav>
      <LibHead
        a={A}
        icon={path.icon}
        title={path.name}
        sub={`Notes, guides and references for ${path.name.toLowerCase()}.`}
        right={buttons}
      />
      <div className="flex justify-end">
        <LibSearch value={q} onChange={setQ} ph={`Search in ${path.name}…`} />
      </div>
      {results || (
        <PathwayFolders
          key={path.key}
          a={A}
          folders={libFolders}
          onOpen={open}
          menu={menu}
          folderMenu={(f) =>
            f.name === NO_FOLDER ? null : (
              <RowMenu
                label={`Folder ${f.name} actions`}
                items={[
                  [
                    "New note here",
                    () => noteForm(undefined, { folder: f.name }),
                  ],
                  ["Edit folder", () => editFolder(f.name)],
                ]}
              />
            )
          }
          empty="No folders in this pathway yet. Click + New folder to add one."
        />
      )}
    </div>
  );
}

function StageForm({
  from,
  stages,
  pathway = "general",
  description = "",
  onSave,
  onCancel,
  onDelete,
}: {
  from?: string;
  stages: string[];
  pathway?: string;
  description?: string;
  onSave: (
    name: string,
    meta: { pathway: string; description: string },
  ) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [v, setV] = useState(from ?? "");
  const [pw, setPw] = useState(pathway);
  const [desc, setDesc] = useState(description);
  const [busy, setBusy] = useState(false);
  const to = v.trim();
  const clash = stages.find(
    (x) => x.toLowerCase() === to.toLowerCase() && x !== from,
  );
  const blocked =
    !to ||
    (!from && !!clash) ||
    (to === from && pw === pathway && desc.trim() === description);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || blocked) return;
    setBusy(true);
    try {
      await onSave(to, { pathway: pw, description: desc.trim() });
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
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700">
          Pathway
        </legend>
        <div className="flex flex-wrap gap-2">
          {PATHWAYS.map((x) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={pw === x.key}
              onClick={() => setPw(x.key)}
              className={`min-h-[38px] rounded-full px-3.5 text-sm font-semibold ${pw === x.key ? "bg-pink-600 text-white" : "border border-slate-200 text-slate-700 hover:bg-slate-50"}`}
            >
              {x.name}
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="Short description">
        <input
          className={inputCls}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="e.g. Basic web fundamentals to get started."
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

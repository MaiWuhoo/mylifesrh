"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  Box,
  byUpdated,
  card,
  inFolder,
  NO_FOLDER,
  LIB_BOOK,
  LibHead,
  LibSearch,
  NoteDetail,
  NoteTable,
  PathwayCards,
  PathwayFolders,
  PATHWAYS,
  pathOf,
  type LibFolder,
  type LNote,
  type PathKey,
} from "@/components/learning";
import { usePortal } from "@/components/portal/PortalProvider";
import { useUi } from "@/components/providers/UiProvider";

const A = "teal" as const;

export default function PortalLearning() {
  return (
    <Suspense>
      <PortalLearningView />
    </Suspense>
  );
}

function PortalLearningView() {
  const { view, notes: raw, progress, setProgress, readOnly } = usePortal();
  const { toast } = useUi();
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const path = PATHWAYS.find((x) => x.key === params.get("path"));
  if (!view) return null;

  const notes: LNote[] = raw.map((n) => ({
    ...n,
    images: n.images ?? [],
    content: n.content ?? "",
    tags: n.tags ?? "",
    links: n.links ?? "",
  }));
  const folders = view.learningFolders.filter((f) =>
    notes.some((n) => n.folder === f),
  );
  const folderPath = (f: string): PathKey =>
    pathOf(view.folderInfo?.[f]?.pathway).key;
  const goPath = (k?: PathKey) =>
    router.push(k ? `/portal/learning?path=${k}` : "/portal/learning");
  const isRead = (id: string) => !!progress.read[id];
  const toggleRead = async (id: string) => {
    const r = { ...progress.read };
    if (r[id]) delete r[id];
    else r[id] = new Date().toISOString();
    try {
      await setProgress({ ...progress, read: r });
      toast(r[id] ? "Marked as read" : "Marked as unread");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save");
    }
  };
  const open = (id: string) => router.push(`/portal/learning?note=${id}`);
  const hrefOf = (id: string) => `/portal/learning?note=${id}`;
  const readMark = (n: LNote) =>
    isRead(n.id) ? (
      <span className="rounded bg-teal-50 px-1.5 font-semibold text-teal-700">
        ✓ Read
      </span>
    ) : null;

  const noteId = params.get("note");
  if (noteId) {
    const cur = notes.find((n) => n.id === noteId);
    if (!cur)
      return (
        <div className={`${card(A)} text-center text-sm text-slate-500`}>
          This note is no longer shared with you.{" "}
          <button
            onClick={() => router.push("/portal/learning")}
            className="font-semibold text-teal-700 hover:underline"
          >
            Back to Learning
          </button>
        </div>
      );
    const read = isRead(cur.id);
    return (
      <NoteDetail
        a={A}
        n={cur}
        notes={notes}
        author={view.mentorName}
        backHref={`/portal/learning?path=${folderPath(cur.folder)}`}
        hrefOf={hrefOf}
        actions={
          <button
            onClick={() => toggleRead(cur.id)}
            disabled={readOnly}
            aria-pressed={read}
            className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${read ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200" : "bg-teal-600 text-white hover:bg-teal-700"}`}
          >
            {read ? "✓ Read" : "Mark as read"}
          </button>
        }
        footer={`Shared by ${view.mentorName}`}
      />
    );
  }

  const ql = q.trim().toLowerCase();
  const inPath = (n: LNote) => !path || folderPath(n.folder) === path.key;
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
  const readCount = notes.filter((n) => isRead(n.id)).length;
  const results = ql && (
    <Box
      a={A}
      title={`Search: “${q.trim()}”`}
      sub={`${matches.length} ${matches.length === 1 ? "note" : "notes"} found`}
    >
      <NoteTable
        a={A}
        notes={matches}
        onOpen={open}
        extra={readMark}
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
          sub={`Explore technical notes, guides and resources shared by your mentor. Learn at your own pace.${notes.length ? ` You have read ${readCount} of ${notes.length}.` : ""}`}
        />
        {!notes.length ? (
          <div className={card(A)}>
            <p className="text-sm text-slate-500">
              No notes shared yet. {view.mentorName} picks which learning
              folders you can read.
            </p>
          </div>
        ) : (
          <>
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
                count={(k) => ({
                  folders: folders.filter((f) => folderPath(f) === k).length,
                  notes: notes.filter((n) => folderPath(n.folder) === k).length,
                })}
                onOpen={goPath}
              />
            )}
          </>
        )}
      </div>
    );

  const loose = notes.filter((n) => !n.folder);
  const libFolders: LibFolder[] = [
    ...folders
      .filter((f) => folderPath(f) === path.key)
      .map((f) => ({
        name: f,
        description: view.folderInfo?.[f]?.description ?? "",
        notes: inFolder(notes, f),
      })),
    ...(path.key === "general" && loose.length
      ? [{ name: NO_FOLDER, description: "General notes.", notes: loose }]
      : []),
  ];
  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-2 text-sm text-slate-600">
        <button
          type="button"
          onClick={() => goPath()}
          aria-label="Back to Learning Library"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e3efec] bg-white hover:bg-slate-50"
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
        sub={`A curated collection of notes, guides and references for ${path.name.toLowerCase()}.`}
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
          extra={readMark}
          empty="Nothing shared in this pathway yet."
        />
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { pcard, PHero, PI, PSvg } from "@/components/portal/layout";
import { usePortal } from "@/components/portal/PortalProvider";
import { useUi } from "@/components/providers/UiProvider";
import { byCreated, fmt, safeUrl } from "@/lib/format";
import { imgUrl } from "@/lib/images";
import { renderMarkdown } from "@/lib/markdown";

export default function PortalLearning() {
  const { view, notes, progress, setProgress, readOnly } = usePortal();
  const { toast } = useUi();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [big, setBig] = useState<string | null>(null);
  if (!view) return null;

  const ql = q.trim().toLowerCase();
  const list = notes
    .filter(
      (n) =>
        !ql ||
        `${n.title} ${n.tags} ${n.category} ${n.content}`
          .toLowerCase()
          .includes(ql),
    )
    .sort(byCreated);
  const folders = view.learningFolders.filter((f) =>
    list.some((n) => n.folder === f),
  );
  const cur = notes.find((n) => n.id === sel) ?? null;
  const isRead = (id: string) => !!progress.read[id];
  const toggleRead = async (id: string) => {
    const r = { ...progress.read };
    if (r[id]) delete r[id];
    else r[id] = new Date().toISOString();
    try {
      await setProgress({ ...progress, read: r });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save");
    }
  };

  return (
    <div className="space-y-5">
      <PHero
        title="Learning"
        sub={`Notes ${view.mentorName} has shared with you`}
      />
      {!notes.length ? (
        <div className={pcard}>
          <p className="text-sm text-slate-500">
            No notes shared yet. Your mentor picks which learning folders you
            can read.
          </p>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <aside
            className={`${pcard} min-w-0 space-y-4 ${cur ? "hidden lg:block" : ""}`}
          >
            <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e3efec] px-3 focus-within:border-teal-400">
              <PSvg
                d={PI.search}
                className="h-[18px] w-[18px] text-slate-500"
              />
              <input
                aria-label="Search notes"
                placeholder="Search notes, tags…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
            {folders.map((f) => {
              const fn = list.filter((n) => n.folder === f);
              return (
                <div key={f}>
                  <div className="mb-1.5 flex items-center gap-2">
                    <PSvg d={PI.folder} className="h-5 w-5 text-teal-600" />
                    <b className="text-sm">{f}</b>
                    <span className="ml-auto text-xs text-slate-500">
                      {fn.filter((n) => isRead(n.id)).length}/{fn.length} read
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {fn.map((n) => (
                      <li key={n.id}>
                        <button
                          onClick={() => setSel(n.id)}
                          aria-pressed={sel === n.id}
                          className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left ${sel === n.id ? "bg-teal-50 ring-1 ring-teal-200" : "hover:bg-[#f6f9f8]"}`}
                        >
                          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-[#e6f6f2] text-xs font-bold text-teal-800">
                            {n.title
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((w) => w[0])
                              .join("")
                              .toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              {n.title}
                            </span>
                            <span className="text-xs text-slate-500">
                              {n.category}
                              {n.date ? ` · ${fmt(n.date)}` : ""}
                            </span>
                          </span>
                          {isRead(n.id) && (
                            <span aria-label="Read" className="text-green-600">
                              ✓
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {!list.length && (
              <p className="text-sm text-slate-500">No notes match.</p>
            )}
          </aside>

          {cur ? (
            <article className={`${pcard} min-w-0 sm:p-7`}>
              <button
                onClick={() => setSel(null)}
                className="mb-3 text-sm font-medium text-teal-700 lg:hidden"
              >
                ← All notes
              </button>
              <p className="text-xs text-slate-500">
                <span className="rounded-md bg-[#e6f6f2] px-2 py-0.5 font-semibold text-teal-800">
                  {cur.folder}
                </span>{" "}
                · {cur.category}
                {cur.date ? ` · ${fmt(cur.date)}` : ""}
              </p>
              <h2 className="mt-2 text-2xl font-bold">{cur.title}</h2>
              {cur.images.length > 0 && (
                <div
                  className={`mt-5 grid gap-4 ${cur.images.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "mx-auto max-w-[560px]"}`}
                >
                  {cur.images.map((im, k) => (
                    <figure key={k} className="min-w-0">
                      <button
                        onClick={() => setBig(imgUrl({ ...im, publicId: "" }))}
                        aria-label={`Open page ${k + 1} full screen`}
                        className="block w-full overflow-hidden rounded-md border border-[#e3efec] bg-white shadow-[0_2px_10px_rgba(30,27,58,0.08)]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl({ ...im, publicId: "" })}
                          alt={cur.images.length > 1 ? `Page ${k + 1}` : ""}
                          loading={k ? "lazy" : "eager"}
                          className="block h-auto w-full"
                          style={
                            im.width && im.height
                              ? { aspectRatio: `${im.width} / ${im.height}` }
                              : undefined
                          }
                        />
                      </button>
                      {cur.images.length > 1 && (
                        <figcaption className="mt-1.5 text-center text-xs text-slate-400">
                          Page {k + 1} of {cur.images.length}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}
              <div
                className="md mt-4 text-[15px] leading-relaxed text-slate-700"
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown(cur.content),
                }}
              />
              {cur.tags && (
                <p className="mt-4 flex flex-wrap gap-1.5">
                  {cur.tags
                    .split(/[,\s]+/)
                    .filter(Boolean)
                    .map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-[#f1eef6] px-2.5 py-0.5 text-xs text-[#4b4769]"
                      >
                        #{t.replace(/^#/, "")}
                      </span>
                    ))}
                </p>
              )}
              {cur.links && (
                <div className="mt-4 border-t border-[#eef2f1] pt-3">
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
                        className="block truncate text-sm text-teal-700 hover:underline"
                      >
                        {u} ↗
                      </a>
                    ))}
                </div>
              )}
              <div className="mt-5 flex flex-wrap gap-2 border-t border-[#eef2f1] pt-4">
                <button
                  disabled={readOnly}
                  onClick={() => toggleRead(cur.id)}
                  className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold disabled:opacity-40 ${isRead(cur.id) ? "bg-green-50 text-green-800 ring-1 ring-green-200" : "bg-teal-600 text-white hover:bg-teal-700"}`}
                >
                  {isRead(cur.id) ? "✓ Read · mark as unread" : "Mark as read"}
                </button>
              </div>
            </article>
          ) : (
            <div
              className={`${pcard} hidden text-center text-sm text-slate-500 lg:block`}
            >
              Pick a note on the left to read it.
            </div>
          )}
        </div>
      )}
      {big && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setBig(null)}
          role="dialog"
          aria-label="Image"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={big}
            alt=""
            className="max-h-full max-w-full overflow-auto rounded-lg"
          />
        </div>
      )}
    </div>
  );
}

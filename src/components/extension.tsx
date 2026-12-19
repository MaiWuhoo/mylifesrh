"use client";

import { useState } from "react";
import { daysBetweenDates, pendingExt } from "@/lib/extensions";
import { fmt, shortName, today } from "@/lib/format";
import type { Task } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";

/** A timestamp as a local date, e.g. 20 Dec 2026. */
const onDay = (at: string) =>
  new Date(at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** Opens the popup where you approve or decline an intern's extension request. */
export function useExtensionReview() {
  const { openModal, closeModal } = useUi();
  return (t: Task) =>
    openModal(<ExtensionReview taskId={t.id} onDone={closeModal} />, {
      title: "Extension request",
    });
}

function ExtensionReview({
  taskId,
  onDone,
}: {
  taskId: string;
  onDone: () => void;
}) {
  const { db, patch } = useData();
  const { toast } = useUi();
  const t = db.tasks.find((x) => x.id === taskId);
  const ext = t ? pendingExt(t) : undefined;
  const [date, setDate] = useState(ext?.to ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (!t || !ext)
    return (
      <p className="text-sm text-slate-600">
        This request was already answered or withdrawn.
      </p>
    );
  const it = db.interns.find((x) => x.id === t.internId);
  const who = it ? shortName(it) : "The intern";
  const days = ext.from ? daysBetweenDates(ext.from, ext.to) : 0;
  const waiting = db.tasks.filter(
    (x) => x.waitingOn === t.id && x.status !== "Complete",
  );
  const nameOf = (id: string | null) => {
    const i = id ? db.interns.find((x) => x.id === id) : undefined;
    return i ? shortName(i) : "you";
  };
  const decide = async (ok: boolean) => {
    if (ok && !date) return toast("Pick the new due date.");
    if (!ok && !note.trim())
      return toast("Write a short reason so the intern knows why.");
    setBusy(true);
    try {
      const at = new Date().toISOString();
      await patch("tasks", t.id, {
        ...(ok ? { dueDate: date } : {}),
        extensions: (t.extensions ?? []).map((e) =>
          e.id === ext.id
            ? {
                ...e,
                status: ok ? "approved" : "declined",
                decidedAt: at,
                granted: ok ? date : null,
                note: note.trim(),
              }
            : e,
        ),
      });
      toast(
        ok
          ? `Approved: ${t.title} is now due ${fmt(date)}`
          : "Declined. The intern will see your reason.",
      );
      onDone();
    } finally {
      setBusy(false);
    }
  };
  const past = (t.extensions ?? []).filter((e) => e.status !== "pending");

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-slate-500">{who} asked for more time on</p>
        <h3 className="text-lg font-semibold">{t.title}</h3>
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Due now</dt>
          <dd className="font-semibold">
            {ext.from ? fmt(ext.from) : "No due date"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Asked for</dt>
          <dd className="font-semibold text-pink-700">{fmt(ext.to)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Extra time</dt>
          <dd className="font-semibold">
            {days > 0 ? `${days} day${days === 1 ? "" : "s"}` : "—"}
          </dd>
        </div>
      </dl>
      <div className="rounded-xl border border-[#eee8f2] p-3 text-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Reason · {ext.kind}
        </p>
        <p className="mt-1 whitespace-pre-line text-[#1e1b3a]">
          {ext.reason || "No details given."}
        </p>
        <p className="mt-1 text-xs text-slate-400">Asked {onDay(ext.at)}</p>
      </div>
      {waiting.length > 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
          ⚠{" "}
          {waiting.length === 1 ? "This task blocks" : "These tasks wait on it"}
          :{" "}
          {waiting
            .map((x) => `“${x.title}” (${nameOf(x.internId)})`)
            .join(", ")}
          . They may be late too.
        </p>
      )}
      {past.length > 0 && (
        <p className="text-xs text-slate-500">
          Earlier on this task:{" "}
          {past
            .map(
              (e) =>
                `${e.status === "approved" ? "approved" : "declined"} ${onDay(e.at)}`,
            )
            .join(" · ")}
        </p>
      )}
      <label className="block text-sm font-semibold">
        New due date
        <input
          type="date"
          value={date}
          min={today()}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          You can give a different date from the one asked.
        </span>
      </label>
      <label className="block text-sm font-semibold">
        Note to {who}
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional when approving. Needed when declining."
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </label>
      <div className="flex flex-wrap justify-end gap-2 border-t border-[#eee8f2] pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(false)}
          className="min-h-[42px] rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
        >
          Decline
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(true)}
          className="min-h-[42px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
        >
          {date && date !== ext.to ? `Approve with ${fmt(date)}` : "Approve"}
        </button>
      </div>
    </div>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { EXT_REASONS, lastExt, pendingExt } from "@/lib/extensions";
import { fmt, today, uid } from "@/lib/format";
import { addDaysFrom } from "@/lib/portal";
import type { Task } from "@/lib/types";
import { useUi } from "../providers/UiProvider";
import { usePortal } from "./PortalProvider";

/** Intern side: ask for more time on a task and see the answer. */
export function ExtensionBox({ t }: { t: Task }) {
  const { view, update, readOnly } = usePortal();
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  const base = t.dueDate && t.dueDate > today() ? t.dueDate : today();
  const [to, setTo] = useState("");
  const [kind, setKind] = useState<string>(EXT_REASONS[0]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!view) return null;
  const mine = t.internId === view.internId;
  const pend = pendingExt(t);
  const last = lastExt(t);
  // shown in your preview too (turned off there), so you can see what interns get
  const show = mine && t.status !== "Complete" && !!t.dueDate && !pend;
  const can = show && !readOnly;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!to || to <= (t.dueDate ?? ""))
      return toast("Pick a date after the current due date.");
    if (!reason.trim())
      return toast("Tell your mentor why you need more time.");
    setBusy(true);
    try {
      await update(t, {
        extensions: [
          ...(t.extensions ?? []),
          {
            id: uid(),
            at: new Date().toISOString(),
            from: t.dueDate,
            to,
            kind,
            reason: reason.trim(),
            status: "pending",
          },
        ],
      });
      toast(`Request sent to ${view.mentorName}`);
      setOpen(false);
      setReason("");
      setTo("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't send");
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async () => {
    if (!pend) return;
    try {
      await update(t, {
        extensions: (t.extensions ?? []).filter((x) => x.id !== pend.id),
      });
      toast("Request withdrawn");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't withdraw");
    }
  };

  if (!mine) return null;
  return (
    <div className="space-y-2">
      {pend && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm">
          <b className="block text-amber-900">
            ⏳ Extension asked: {fmt(pend.to)}
          </b>
          <span className="text-amber-800">
            Waiting for {view.mentorName}. Your due date stays{" "}
            {pend.from ? fmt(pend.from) : "the same"} until it is approved.
          </span>
          {!readOnly && (
            <button
              type="button"
              onClick={withdraw}
              className="mt-1 block text-xs font-semibold text-amber-900 underline"
            >
              Withdraw request
            </button>
          )}
        </div>
      )}
      {!pend && last?.status === "approved" && (
        <p className="rounded-xl bg-teal-50 px-3.5 py-2.5 text-sm text-teal-900 ring-1 ring-teal-200">
          ✓ Extended to <b>{fmt(last.granted ?? last.to)}</b>
          {last.granted && last.granted !== last.to
            ? ` (you asked for ${fmt(last.to)})`
            : ""}
          {last.note ? ` · “${last.note}”` : ""}
        </p>
      )}
      {!pend && last?.status === "declined" && (
        <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900 ring-1 ring-rose-200">
          Extension declined{last.note ? `: “${last.note}”` : "."} The due date
          stays {t.dueDate ? fmt(t.dueDate) : ""}.
        </p>
      )}
      {show && !open && (
        <button
          type="button"
          disabled={readOnly}
          title={readOnly ? "Turned off in preview" : undefined}
          onClick={() => {
            setTo(addDaysFrom(base, 3));
            setOpen(true);
          }}
          className="min-h-[38px] w-full rounded-[10px] border border-dashed border-teal-300 text-[13px] font-semibold text-teal-800 enabled:hover:bg-teal-50 disabled:opacity-50"
        >
          ⏳ Request extension
        </button>
      )}
      {can && open && (
        <form
          onSubmit={submit}
          className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/40 p-3"
        >
          <p className="text-sm font-semibold text-[#1e1b3a]">
            Ask for more time
          </p>
          <label className="block text-xs font-semibold text-[#4b4769]">
            New due date
            <input
              type="date"
              required
              min={addDaysFrom(t.dueDate ?? today(), 1)}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[#e3efec] bg-white px-3 text-sm"
            />
            <span className="font-normal text-slate-500">
              Due now: {t.dueDate ? fmt(t.dueDate) : "—"}
            </span>
          </label>
          <fieldset>
            <legend className="text-xs font-semibold text-[#4b4769]">
              Why
            </legend>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {EXT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={kind === r}
                  onClick={() => setKind(r)}
                  className={`min-h-[32px] rounded-full px-3 text-xs font-semibold ${kind === r ? "bg-teal-600 text-white" : "border border-[#e3efec] bg-white text-[#1e1b3a]"}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </fieldset>
          <textarea
            aria-label="Reason"
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="What happened, and what's left to do"
            className="w-full rounded-[10px] border border-[#e3efec] bg-white px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[38px] rounded-[10px] px-3 text-[13px] text-slate-600 hover:bg-white"
            >
              Cancel
            </button>
            <button
              disabled={busy}
              className="min-h-[38px] rounded-[10px] bg-teal-600 px-4 text-[13px] font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              Send request
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { similar } from "@/lib/opDraft";
import { buildPrompt } from "@/lib/opPrompt";
import type { OpItem, OpSync } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";

const btn =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-4 text-[13px] font-semibold";
// "Focus on" is remembered per OP project, in this browser
const FKEY = (p: string) => `orvexa-op-focus:${p}`;
const readFocus = (p: string) => {
  try {
    return localStorage.getItem(FKEY(p)) ?? "";
  } catch {
    return "";
  }
};

/** 🤖 Prompt: copy, paste into Claude with your src, paste its answer into OP. */
export function OpPrompt({ item, op }: { item: OpItem; op: OpSync }) {
  const { db } = useData();
  const { toast } = useUi();
  const picks = useMemo(
    () => similar(item, op.examples ?? [], 5),
    [item, op.examples],
  );
  const [focus, setFocus] = useState(() => readFocus(item.project));
  const [exId, setExId] = useState<number | null>(picks[0]?.e.id ?? null);
  const [facts, setFacts] = useState(true);
  const [standups, setStandups] = useState(true);
  const [useExample, setUseExample] = useState(true);
  const example = (op.examples ?? []).find((e) => e.id === exId) ?? null;
  const built = buildPrompt(item, op, db, {
    focus,
    example,
    facts,
    standups,
    useExample: useExample && !!example,
  });
  // your edits to the text; changing an option starts from the built prompt again
  const [edit, setEdit] = useState<{ from: string; text: string } | null>(null);
  const text = edit && edit.from === built ? edit.text : built;

  const copy = async (andOpen: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast("Couldn't copy: select the prompt and press Ctrl+C");
      return;
    }
    try {
      localStorage.setItem(FKEY(item.project), focus.trim());
    } catch {}
    toast(
      andOpen
        ? "Copied · in Claude, attach your src and paste"
        : "Prompt copied",
    );
    if (andOpen) window.open("https://claude.ai/new", "_blank", "noopener");
  };

  const step = (n: number, label: string, on: boolean) => (
    <div className="flex min-w-[180px] flex-1 items-center gap-2 text-[13px]">
      <span
        className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold ${on ? "bg-pink-600 text-white" : "bg-[#f1ebf4] text-[#6b6889]"}`}
      >
        {n}
      </span>
      <span className={on ? "font-semibold" : "text-[#4b4769]"}>{label}</span>
    </div>
  );
  const check = (
    label: string,
    v: boolean,
    set: (b: boolean) => void,
    disabled = false,
  ) => (
    <label
      className={`flex min-h-[32px] items-center gap-2 text-[13px] ${disabled ? "opacity-50" : ""}`}
    >
      <input
        type="checkbox"
        checked={v}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
        className="h-4 w-4 accent-pink-600"
      />
      {label}
    </label>
  );

  return (
    <div className="-mx-1 space-y-3">
      <div className="flex flex-wrap gap-3 border-b border-slate-100 pb-3">
        {step(1, "Copy this prompt", true)}
        {step(2, "In Claude: attach your src + paste", false)}
        {step(3, "Copy its answer → ✎ Write in OP", false)}
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <div className="mb-1.5 text-xs text-[#6b6889]">
            Prompt · ✎ you can edit it before copying
            {edit && edit.from === built && (
              <button
                type="button"
                onClick={() => setEdit(null)}
                className="ml-2 font-semibold text-pink-700 hover:underline"
              >
                ↺ Undo my edits
              </button>
            )}
          </div>
          <textarea
            aria-label="Prompt"
            value={text}
            onChange={(e) => setEdit({ from: built, text: e.target.value })}
            spellCheck={false}
            className="h-[52vh] w-full resize-none rounded-xl border border-[#e3dceb] bg-[#fcfafd] px-4 py-3 font-mono text-[12.2px] leading-relaxed text-[#1e1b3a] outline-none focus:border-pink-300"
          />
        </div>

        <div className="space-y-4 text-[12.5px] text-[#4b4769]">
          <label className="block">
            <b className="text-[13px] text-[#1e1b3a]">Focus on</b>{" "}
            <span className="text-[#8a87a6]">(optional)</span>
            <input
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="src/controllers/device*.ts"
              className="mt-1.5 block min-h-[40px] w-full rounded-[10px] border border-[#e3dceb] bg-white px-2.5 font-mono text-xs outline-none focus:border-pink-400"
            />
            <span className="mt-1 block text-[11.5px] text-[#8a87a6]">
              Folders or files for this task, so the AI doesn&apos;t mix in
              other modules. Remembered for this OP project.
            </span>
          </label>
          <label className="block">
            <b className="text-[13px] text-[#1e1b3a]">Example to follow</b>
            <select
              value={exId ?? ""}
              onChange={(e) =>
                setExId(e.target.value ? Number(e.target.value) : null)
              }
              className="mt-1.5 block min-h-[40px] w-full rounded-[10px] border border-[#e3dceb] bg-white px-2 text-xs"
            >
              {picks.map((p) => (
                <option key={p.e.id} value={p.e.id}>
                  #{p.e.id} {p.e.subject}
                </option>
              ))}
              {(op.examples ?? [])
                .filter(
                  (e) =>
                    !picks.some((p) => p.e.id === e.id) && e.id !== item.id,
                )
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    #{e.id} {e.subject}
                  </option>
                ))}
              <option value="">No example</option>
            </select>
            <span className="mt-1 block text-[11.5px] text-[#8a87a6]">
              {(op.examples ?? []).length
                ? "Your closest described OP, so it writes in your style."
                : "Sync once to get your described OPs as examples."}
            </span>
          </label>
          <div>
            <b className="text-[13px] text-[#1e1b3a]">Include</b>
            <div className="mt-1">
              {check(
                "Facts from my tracker (link, checklist, dates)",
                facts,
                setFacts,
              )}
              {check(
                "Stand-up notes as Remarks",
                standups,
                setStandups,
                !facts,
              )}
              {check(
                "The example description",
                useExample,
                setUseExample,
                !example,
              )}
            </div>
          </div>
          <p className="border-t border-dashed border-[#e3dceb] pt-3 text-[11.5px] text-[#6b6889]">
            Nothing is sent anywhere: it&apos;s only copied to your clipboard.
            Tip: zip just the folders in “Focus on” to keep the upload small.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => copy(false)}
          className={`${btn} border border-[#e3dceb] bg-white hover:bg-slate-50`}
        >
          Copy prompt
        </button>
        <button
          type="button"
          onClick={() => copy(true)}
          className={`${btn} bg-pink-600 text-white hover:bg-pink-700`}
        >
          🤖 Copy &amp; open Claude ↗
        </button>
      </div>
    </div>
  );
}

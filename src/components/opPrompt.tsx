"use client";

import { useMemo, useState } from "react";
import { cleanMd, forCopy, mdToHtml, similar } from "@/lib/opDraft";
import { opUrl } from "@/lib/openproject";
import { watchOp } from "./openproject";
import { buildPrompt } from "@/lib/opPrompt";
import type { OpItem, OpSync } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";

const btn =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-4 text-[13px] font-semibold";
// "Focus on" is remembered per OP project, in this browser
const FKEY = (p: string) => `orvexa-op-focus:${p}`;
// Claude's answer you pasted, per work package, until you copy it into OP
const AKEY = (id: number) => `orvexa-op-answer:${id}`;
const readAnswer = (id: number) => {
  try {
    return localStorage.getItem(AKEY(id)) ?? "";
  } catch {
    return "";
  }
};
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
  // step 1 (the prompt) or step 3 (paste the answer)
  const [answer, setAnswer] = useState(() => readAnswer(item.id));
  const [stage, setStage] = useState<1 | 3>(() =>
    readAnswer(item.id) ? 3 : 1,
  );
  const html = useMemo(() => (answer.trim() ? mdToHtml(answer) : ""), [answer]);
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
    if (andOpen) {
      window.open("https://claude.ai/new", "_blank", "noopener");
      // next: come back with the answer
      setStage(3);
    }
  };
  const putAnswer = (v: string) => {
    setAnswer(v);
    try {
      if (v.trim()) localStorage.setItem(AKEY(item.id), v);
      else localStorage.removeItem(AKEY(item.id));
    } catch {}
  };
  // formatted, so OP's editor gets headings, bullets and the table
  const copyAnswer = async (andOpen: boolean) => {
    const out = forCopy(html);
    // plain text is the markdown itself: pasted in OP's Markdown mode it comes out exactly
    const md = cleanMd(answer);
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write)
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([out.html], { type: "text/html" }),
            "text/plain": new Blob([md], { type: "text/plain" }),
          }),
        ]);
      else await navigator.clipboard.writeText(md);
    } catch {
      toast("Couldn't copy: select the preview and press Ctrl+C");
      return;
    }
    toast(
      andOpen
        ? "Copied · paste it into the description in OP"
        : "Copied with formatting",
    );
    if (andOpen) {
      // checked when you come back to this tab
      watchOp(item.id);
      window.open(opUrl(op.url, item.id), "_blank", "noopener");
    }
  };

  const step = (n: number, label: string, on: boolean, go?: () => void) => (
    <button
      type="button"
      disabled={!go}
      onClick={go}
      aria-current={on ? "step" : undefined}
      className="flex min-h-[36px] min-w-[180px] flex-1 items-center gap-2 rounded-lg text-left text-[13px] enabled:hover:bg-pink-50"
    >
      <span
        className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold ${on ? "bg-pink-600 text-white" : "bg-[#f1ebf4] text-[#6b6889]"}`}
      >
        {n}
      </span>
      <span className={on ? "font-semibold" : "text-[#4b4769]"}>{label}</span>
    </button>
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
        {step(1, "Copy this prompt", stage === 1, () => setStage(1))}
        {step(2, "In Claude: attach your src + paste", false)}
        {step(3, "Paste Claude's answer → OP", stage === 3, () => setStage(3))}
      </div>

      {stage === 3 && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs text-[#6b6889]">
                Paste Claude&apos;s answer here (the markdown, as it gave it)
              </span>
              <textarea
                value={answer}
                onChange={(e) => putAnswer(e.target.value)}
                spellCheck={false}
                placeholder={"### 1. Link Docmost\n…"}
                className="h-[52vh] w-full resize-none rounded-xl border border-[#e3dceb] bg-[#fcfafd] px-4 py-3 font-mono text-[12.2px] leading-relaxed text-[#1e1b3a] outline-none focus:border-pink-300"
              />
            </label>
            <div className="min-w-0">
              <span className="mb-1.5 block text-xs text-[#6b6889]">
                How it will look in OP
              </span>
              {html ? (
                <div
                  aria-label="Preview"
                  className="h-[52vh] overflow-y-auto rounded-xl border border-[#e3dceb] bg-white px-5 py-3 text-[13.5px] leading-relaxed text-[#1e1b3a] [&_a]:text-blue-600 [&_a]:underline [&_h3]:mb-1 [&_h3]:mt-4 [&_h3]:text-[16px] [&_h3]:font-bold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_table]:my-1 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[12.5px] [&_td]:border [&_td]:border-[#e3dceb] [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-[#e3dceb] [&_th]:bg-[#faf6fb] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-5 [&>h3:first-child]:mt-1"
                  // mdToHtml keeps only plain formatting (sanitized)
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              ) : (
                <div className="flex h-[52vh] items-center justify-center rounded-xl border border-dashed border-[#e3dceb] p-6 text-center text-[13px] text-[#8a87a6]">
                  In Claude, tap Copy on its answer, then paste it on the left.
                </div>
              )}
            </div>
          </div>
          <p className="rounded-xl bg-[#faf6fb] px-3 py-2 text-xs text-[#4b4769]">
            💡 In OP, paste into an <b>empty</b> description. If the lists still
            come out wrong, click OP&apos;s <b>Markdown source</b> button (
            <code className="rounded bg-white px-1">&lt;/&gt;</code>, far right
            of the toolbar) and paste there: it&apos;s exactly what Claude
            wrote.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            {answer && (
              <button
                type="button"
                onClick={() => putAnswer("")}
                className={`${btn} mr-auto border border-[#e3dceb] bg-white text-[#6b6889] hover:bg-slate-50`}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={!html}
              onClick={() => copyAnswer(false)}
              className={`${btn} border border-[#e3dceb] bg-white hover:bg-slate-50 disabled:opacity-50`}
            >
              Copy formatted
            </button>
            <button
              type="button"
              disabled={!html}
              onClick={() => copyAnswer(true)}
              className={`${btn} bg-pink-600 text-white hover:bg-pink-700 disabled:opacity-50`}
            >
              📋 Copy formatted &amp; open OP ↗
            </button>
          </div>
        </>
      )}

      {stage === 1 && (
        <>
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
                Nothing is sent anywhere: it&apos;s only copied to your
                clipboard. Tip: zip just the folders in “Focus on” to keep the
                upload small.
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
        </>
      )}
    </div>
  );
}

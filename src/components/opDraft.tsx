"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { opUrl } from "@/lib/openproject";
import { watchOp } from "./openproject";
import { buildDraft, forCopy, similar } from "@/lib/opDraft";
import type { OpExample, OpItem, OpSync } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";

const btn =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-4 text-[13px] font-semibold";
// drafts you edited, per work package, kept in this browser until ↺ Reset
const KEY = (id: number) => `orvexa-op-draft:${id}`;
type Saved = { html: string; base: number | null };
const load = (id: number): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY(id)) || "null");
  } catch {
    return null;
  }
};
const save = (id: number, s: Saved | null) => {
  try {
    if (s) localStorage.setItem(KEY(id), JSON.stringify(s));
    else localStorage.removeItem(KEY(id));
  } catch {}
};

/** 📋 Draft: your 6-part description, ready to edit and paste into OP. */
export function OpDraft({ item, op }: { item: OpItem; op: OpSync }) {
  const { db } = useData();
  const { toast, confirm } = useUi();
  const box = useRef<HTMLDivElement>(null);
  const picks = useMemo(
    () => similar(item, op.examples ?? [], 3),
    [item, op.examples],
  );
  const saved = useMemo(() => load(item.id), [item.id]);
  // which example it follows: yours from last time, else the closest
  const [base, setBase] = useState<OpExample | null>(() => {
    if (saved)
      return (op.examples ?? []).find((e) => e.id === saved.base) ?? null;
    return picks[0]?.e ?? null;
  });
  const [edited, setEdited] = useState(!!saved);
  const draft = useMemo(
    () => buildDraft({ item, op, db, base }),
    [item, op, db, base],
  );

  // fill the editor once (and when you pick another example); typing never re-renders it
  const first = useRef(true);
  useEffect(() => {
    if (!box.current) return;
    box.current.innerHTML = first.current && saved ? saved.html : draft.html;
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.base?.id ?? -1]);

  const onInput = () => {
    const el = box.current;
    if (!el) return;
    // what you typed in loses its colour: you've checked it
    const sel = window.getSelection();
    const mk = sel?.anchorNode?.parentElement?.closest("mark");
    if (mk && el.contains(mk)) {
      const r = sel!.getRangeAt(0);
      const node = sel!.anchorNode!;
      const off = r.startOffset;
      mk.replaceWith(...mk.childNodes);
      try {
        const nr = document.createRange();
        nr.setStart(node, Math.min(off, node.textContent?.length ?? 0));
        nr.collapse(true);
        sel!.removeAllRanges();
        sel!.addRange(nr);
      } catch {}
    }
    setEdited(true);
    save(item.id, { html: el.innerHTML, base: base?.id ?? null });
  };

  const pick = async (id: string) => {
    const next =
      id === "blank"
        ? null
        : ((op.examples ?? []).find((e) => String(e.id) === id) ?? null);
    if (
      edited &&
      !(await confirm(
        "Start again from this one? Your edits to the draft will go.",
        { title: "Change example", yes: "Change" },
      ))
    )
      return;
    save(item.id, null);
    setEdited(false);
    first.current = false;
    setBase(next);
  };
  const reset = async () => {
    if (
      edited &&
      !(await confirm("Throw away your edits and build the draft again?", {
        title: "Reset draft",
        yes: "Reset",
      }))
    )
      return;
    save(item.id, null);
    setEdited(false);
    if (box.current) box.current.innerHTML = draft.html;
  };
  const copy = async (andOpen: boolean) => {
    const { html, text } = forCopy(box.current?.innerHTML ?? draft.html);
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write)
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      else await navigator.clipboard.writeText(text);
      toast(
        andOpen ? "Copied · paste it into the description in OP" : "Copied",
      );
    } catch {
      toast("Couldn't copy: select the draft and press Ctrl+C");
      return;
    }
    if (andOpen) {
      // checked when you come back to this tab
      watchOp(item.id);
      window.open(opUrl(op.url, item.id), "_blank", "noopener");
    }
  };

  return (
    <div className="-mx-1 space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-[13px] text-[#1e1b3a]">
        {base ? (
          <>
            <span>
              Based on your <b>#{base.id}</b> {base.subject}
            </span>
            {draft.swaps.map(([a, b]) => (
              <span
                key={a}
                className="rounded-full border border-blue-200 bg-white px-2 text-xs text-blue-700"
              >
                “{a}” → “{b}”
              </span>
            ))}
          </>
        ) : (
          <span>
            {(op.examples ?? []).length
              ? "From the blank template"
              : "From the blank template (sync once so drafts can follow your own described OPs)"}
          </span>
        )}
        <span className="flex-1" />
        <select
          aria-label="Example to follow"
          value={base ? String(base.id) : "blank"}
          onChange={(e) => pick(e.target.value)}
          className="min-h-[36px] max-w-[260px] rounded-[10px] border border-blue-200 bg-white px-2 text-xs font-semibold text-blue-700"
        >
          {base && !picks.some((p) => p.e.id === base.id) && (
            <option value={base.id}>
              #{base.id} {base.subject}
            </option>
          )}
          {picks.map((p) => (
            <option key={p.e.id} value={p.e.id}>
              #{p.e.id} {p.e.subject}
              {p.why ? ` · ${p.why}` : ""}
            </option>
          ))}
          <option value="blank">Blank template</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11.5px] text-[#6b6889]">
        <span>
          <mark className="rounded bg-blue-100 px-1">blue</mark> from your
          similar OP
        </span>
        <span>
          <mark className="rounded bg-green-100 px-1">green</mark> this task:
          Docs tracker, checklist, stand-ups, dates
        </span>
        <span>
          <mark className="rounded bg-amber-100 px-1">yellow</mark> standard
          wording, check it
        </span>
        <span>✎ Click any text to edit it</span>
      </div>

      <div
        ref={box}
        contentEditable
        suppressContentEditableWarning
        onInput={onInput}
        aria-label="Draft description, editable"
        role="textbox"
        aria-multiline="true"
        className="max-h-[58vh] overflow-y-auto rounded-xl border border-[#e3dceb] bg-white px-5 py-3 text-[13.5px] leading-relaxed text-[#1e1b3a] outline-none focus:border-pink-300 [&_a]:text-blue-600 [&_a]:underline [&_h3]:mb-1 [&_h3]:mt-4 [&_h3]:text-[16px] [&_h3]:font-bold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_table]:my-1 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[12.5px] [&_td]:border [&_td]:border-[#e3dceb] [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-[#e3dceb] [&_th]:bg-[#faf6fb] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-5 [&>h3:first-child]:mt-1"
      />

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={reset}
          className={`${btn} border border-[#e3dceb] bg-white text-[#6b6889] hover:bg-slate-50`}
        >
          ↺ Reset
        </button>
        <span className="min-w-[180px] flex-1 text-xs text-[#6b6889]">
          Copies with headings, bullets and the table, so it pastes straight
          into OP.
        </span>
        <button
          type="button"
          onClick={() => copy(false)}
          className={`${btn} border border-[#e3dceb] bg-white hover:bg-slate-50`}
        >
          Copy
        </button>
        <button
          type="button"
          onClick={() => copy(true)}
          className={`${btn} bg-pink-600 text-white hover:bg-pink-700`}
        >
          📋 Copy &amp; open OP ↗
        </button>
      </div>
    </div>
  );
}

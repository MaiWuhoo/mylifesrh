"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** A button that opens a small panel; closes on outside click or Esc. */
export function Dropdown({
  label,
  children,
  align = "left",
  width = 290,
  active = false,
}: {
  label: ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  width?: number;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex min-h-[40px] max-w-[340px] items-center gap-2 whitespace-nowrap rounded-xl border bg-white px-3 text-[13px] ${open || active ? "border-pink-500 ring-[3px] ring-pink-100" : "border-[#e3dceb] hover:border-pink-300"}`}
      >
        {label}
        <span aria-hidden="true" className="text-[#8a87a6]">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="menu"
          style={{ width }}
          className={`absolute top-[46px] z-30 rounded-[14px] border border-[#e3dceb] bg-white p-1.5 shadow-[0_14px_40px_rgba(30,27,58,.18)] ${align === "right" ? "right-0" : "left-0"}`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export const MenuHead = ({ children }: { children: ReactNode }) => (
  <div className="px-2.5 pb-1 pt-2 text-[11px] font-bold tracking-[.06em] text-[#8a87a6]">
    {children}
  </div>
);
export const MenuSep = () => <div className="mx-1.5 my-1 h-px bg-[#f1ebf4]" />;

/** One choice in a menu, with an optional count. */
export function MenuItem({
  on,
  onClick,
  children,
  n,
  red,
  sub,
}: {
  on?: boolean;
  onClick: () => void;
  children: ReactNode;
  n?: number;
  red?: boolean;
  sub?: string;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={!!on}
      onClick={onClick}
      className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] hover:bg-pink-50 ${on ? "bg-[#fdf2f8] font-semibold" : ""}`}
    >
      <span className="w-3.5 text-pink-600">{on ? "✓" : ""}</span>
      <span className="min-w-0 flex-1">
        {children}
        {sub && (
          <span className="block text-[11px] font-normal text-[#8a87a6]">
            {sub}
          </span>
        )}
      </span>
      {n !== undefined && (
        <span
          className={`rounded-full px-2 text-[11px] font-bold ${red && n ? "bg-red-100 text-red-600" : "bg-slate-100 text-slate-600"}`}
        >
          {n}
        </span>
      )}
    </button>
  );
}

/** 🤖 Prompt ▾: the main part does your last choice, ▾ lets you pick the other. */
export function SplitAction({
  onPrompt,
  onDraft,
}: {
  onPrompt: () => void;
  onDraft: () => void;
}) {
  const KEY = "orvexa-op-action";
  const [last, setLast] = useState<"prompt" | "draft">(() => {
    try {
      return localStorage.getItem(KEY) === "draft" ? "draft" : "prompt";
    } catch {
      return "prompt";
    }
  });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const go = (k: "prompt" | "draft") => {
    setLast(k);
    setOpen(false);
    try {
      localStorage.setItem(KEY, k);
    } catch {}
    if (k === "prompt") onPrompt();
    else onDraft();
  };
  const item = (k: "prompt" | "draft", t: string, sub: string) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => go(k)}
      className={`block w-full rounded-[10px] px-2.5 py-2 text-left hover:bg-pink-50 ${last === k ? "bg-[#fdf2f8]" : ""}`}
    >
      <b className="block text-[13px] text-[#1e1b3a]">{t}</b>
      <span className="block whitespace-normal text-[11.5px] font-normal text-[#6b6889]">
        {sub}
      </span>
    </button>
  );
  return (
    <span ref={ref} className="relative mr-1.5 inline-flex align-middle">
      <button
        type="button"
        onClick={() => go(last)}
        className="inline-flex min-h-[36px] items-center rounded-l-[10px] bg-pink-600 px-3 text-[12.5px] font-semibold text-white hover:bg-pink-700"
      >
        {last === "prompt" ? "🤖 Prompt" : "📋 Draft"}
      </button>
      <button
        type="button"
        aria-label="More ways to write it"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-[36px] items-center rounded-r-[10px] border-l border-pink-400 bg-pink-700 px-2 text-xs text-white hover:bg-pink-800"
      >
        ▾
      </button>
      {open && (
        <span
          role="menu"
          className="absolute right-0 top-[42px] z-30 block w-[270px] rounded-[14px] border border-[#e3dceb] bg-white p-1.5 text-left shadow-[0_14px_40px_rgba(30,27,58,.18)]"
        >
          {item(
            "prompt",
            "🤖 Prompt for AI",
            "Copy a prompt, paste it in Claude with your src",
          )}
          {item(
            "draft",
            "📋 Draft from similar OP",
            "Quick draft from your closest described OP",
          )}
          <span className="mx-1.5 my-1 block h-px bg-[#f1ebf4]" />
          <span className="block px-2.5 py-1.5 text-[11.5px] text-[#8a87a6]">
            The button remembers your last choice
          </span>
        </span>
      )}
    </span>
  );
}

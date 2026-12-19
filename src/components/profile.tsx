"use client";

import type { ReactNode } from "react";

/** Shared pieces for the mentor and intern Profile pages. */
export type PAccent = "pink" | "teal";
export const PA = {
  pink: {
    hero: "bg-gradient-to-r from-[#fde7f1] via-[#fdf2f8] to-[#f9d2e6]",
    av: "bg-pink-200 text-pink-700",
    text: "text-pink-600",
    btn: "bg-pink-600 text-white hover:bg-pink-700",
    outline: "border-pink-300 text-pink-700 hover:bg-pink-50",
    tile: "bg-[#fbf6fa]",
    art: "text-[#f9a8d4]",
    focus: "focus:border-pink-400 focus:ring-pink-100",
  },
  teal: {
    hero: "bg-gradient-to-r from-[#d9f3ee] via-[#e9f8f5] to-[#c7efe7]",
    av: "bg-teal-100 text-teal-700",
    text: "text-teal-700",
    btn: "bg-teal-600 text-white hover:bg-teal-700",
    outline: "border-teal-300 text-teal-700 hover:bg-teal-50",
    tile: "bg-[#f4faf9]",
    art: "text-[#5eead4]",
    focus: "focus:border-teal-400 focus:ring-teal-100",
  },
};

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("") || "?";

export const PSvg = ({
  d,
  className = "h-5 w-5",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`flex-none ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
export const PI = {
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a7 7 0 0 1 14 0v1",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  phone:
    "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  pin: "M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  brief: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  dept: "M4 21V7l8-4 8 4v14M9 21v-6h6v6",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  users:
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z",
  tool: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  grad: "M12 4 2 9l10 5 10-5zM6 11v5c3 2 9 2 12 0v-5",
  uni: "M3 21h18M5 21V10M19 21V10M9 21v-8M15 21v-8M3 10l9-6 9 6",
  chart: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  chat: "M4 5h16v11H9l-5 4z",
  out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11",
  move: "M4 12h14M14 8l4 4-4 4",
};

export function PCard({
  icon,
  title,
  sub,
  right,
  children,
  accent,
}: {
  icon: string;
  title: string;
  sub?: string;
  right?: ReactNode;
  children: ReactNode;
  accent: PAccent;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#efe9f3] bg-white p-5">
      <div className="mb-3 flex items-start gap-2.5">
        <span className={`mt-0.5 ${PA[accent].text}`}>
          <PSvg d={icon} className="h-[22px] w-[22px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-tight">{title}</h2>
          {sub && <p className="text-[13px] text-[#4b4769]">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/** One labelled value in a soft tile. With `edit`, it becomes an input. */
export function PTile({
  icon,
  label,
  value,
  accent,
  edit,
  onChange,
  locked,
  placeholder,
}: {
  icon: string;
  label: string;
  value: string;
  accent: PAccent;
  edit?: boolean;
  onChange?: (v: string) => void;
  locked?: string;
  placeholder?: string;
}) {
  const a = PA[accent];
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-xl p-3 ${a.tile}`}>
      <span
        className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-white ${a.text}`}
      >
        <PSvg d={icon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-[#4b4769]">
          {label}
        </span>
        {edit && onChange && !locked ? (
          <input
            aria-label={label}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            className={`mt-0.5 w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-base focus:outline-none focus:ring-2 sm:text-sm ${a.focus}`}
          />
        ) : (
          <span className="block break-words text-[15px]">
            {value || (
              <span className="text-slate-400">{placeholder ?? "Not set"}</span>
            )}
          </span>
        )}
        {edit && locked && (
          <span className="block text-[11px] text-slate-500">{locked}</span>
        )}
      </div>
    </div>
  );
}

export function ProfileHero({
  accent,
  name,
  title,
  badges,
  children,
}: {
  accent: PAccent;
  name: string;
  title: string;
  badges: ReactNode;
  children?: ReactNode;
}) {
  const a = PA[accent];
  return (
    <section
      className={`flex flex-wrap items-center gap-5 rounded-[20px] px-5 py-5 sm:px-7 ${a.hero}`}
    >
      <span
        className={`flex h-24 w-24 flex-none items-center justify-center rounded-full border-4 border-white text-4xl font-bold shadow-md sm:h-28 sm:w-28 ${a.av}`}
      >
        {initials(name)}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-2xl font-bold sm:text-3xl">
          {name || "Your name"}
        </h2>
        <p className="text-base text-[#1e1b3a]">{title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">{badges}</div>
        {children}
      </div>
      <span
        aria-hidden="true"
        className={`hidden h-[100px] w-[170px] flex-none items-center justify-center rounded-2xl bg-[#1e1b3a] text-4xl font-bold shadow-lg lg:flex ${a.art}`}
      >
        &lt;/&gt;
      </span>
    </section>
  );
}

export function PRow({
  icon,
  title,
  sub,
  href,
  onClick,
  right,
}: {
  icon: string;
  title: string;
  sub?: string;
  href?: string;
  onClick?: () => void;
  right?: ReactNode;
}) {
  const inner = (
    <>
      <PSvg d={icon} className="h-5 w-5 text-slate-500" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{title}</span>
        {sub && <span className="block text-xs text-slate-500">{sub}</span>}
      </span>
      {right ?? <span className="text-slate-400">›</span>}
    </>
  );
  const cls =
    "flex min-h-[52px] w-full items-center gap-3 border-t border-[#f3eff6] py-2 text-left first:border-0 hover:bg-slate-50/60";
  if (href)
    return (
      <a href={href} className={cls}>
        {inner}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

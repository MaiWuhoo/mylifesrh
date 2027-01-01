"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { safeUrl, stripProto } from "@/lib/format";

/* --------------------------------- icons --------------------------------- */
const ICONS = {
  op: (
    <>
      <circle cx="7" cy="17" r="3" />
      <circle cx="17" cy="7" r="3" />
      <path d="M9.5 14.5 14.5 9.5M7 14V7h7" />
    </>
  ),
  home: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />,
  timeline: <path d="M3 6h8M7 12h10M5 18h7M3 3v18" />,
  docs: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="m9 14 2 2 4-4" />
    </>
  ),
  reports: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  tasks: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  projects: (
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />
  ),
  clients: (
    <>
      <ellipse cx="12" cy="5.5" rx="8" ry="2.5" />
      <path d="M4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </>
  ),
  learning: (
    <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zM4 19.5A1.5 1.5 0 0 0 5.5 21H20" />
  ),
  interns: (
    <path d="M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.5 3.6 5.2" />
  ),
  links: (
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  ),
  analytics: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  layers: <path d="M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5" />,
  check: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6" />,
  notes: (
    <>
      <path d="M5 3h10l4 4v14H5z" />
      <path d="M15 3v4h4M9 12h6M9 16h4" />
    </>
  ),
  logout: (
    <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15M10 16l-4-4 4-4M6 12h10" />
  ),
  left: <path d="m15 6-6 6 6 6" />,
  right: <path d="m9 6 6 6-6 6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
};
export type IconName = keyof typeof ICONS;
export function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} flex-none`}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

/* -------------------------------- basics -------------------------------- */
export const Badge = ({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) => (
  <span
    className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${className}`}
  >
    {children}
  </span>
);

export const Card = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => (
  <div
    className={`rounded-2xl border border-[#f1e4ef] bg-white p-4 ${className}`}
  >
    {children}
  </div>
);

type BtnVariant = "primary" | "ghost" | "danger" | "outline";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-pink-600 text-white shadow-sm shadow-pink-200 hover:bg-pink-700",
  ghost: "text-slate-600 hover:bg-slate-100",
  danger: "text-red-600 hover:bg-red-50",
  outline: "bg-white text-pink-700 ring-1 ring-pink-200 hover:bg-pink-50",
};
export function Btn({
  variant = "primary",
  className = "",
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      type="button"
      {...p}
      className={`min-h-[40px] whitespace-nowrap rounded-xl px-3.5 py-1.5 text-sm font-medium disabled:opacity-50 ${BTN[variant]} ${className}`}
    />
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-8 text-center text-sm text-slate-400">{children}</p>
);

export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100 sm:text-sm";

export function Field({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

export function ExtLink({
  href,
  children,
  className = "text-xs text-blue-600 hover:underline",
}: {
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  const u = safeUrl(href);
  if (!u) return null;
  return (
    <a href={u} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

/** "LINK" cell used in sheet-style tables. */
export const LK = ({ href }: { href?: string }) =>
  safeUrl(href) ? (
    <a
      href={safeUrl(href)}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[13px] font-bold tracking-wide text-blue-700 underline"
    >
      LINK
    </a>
  ) : (
    <span className="text-slate-300">—</span>
  );

/** URL shown as its address. */
export const UrlText = ({ href }: { href?: string }) =>
  safeUrl(href) ? (
    <a
      href={safeUrl(href)}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      className="block max-w-[240px] truncate text-xs text-blue-600 hover:underline"
    >
      {stripProto(href!)}
    </a>
  ) : (
    <span className="text-slate-300">—</span>
  );

export const Bar = ({
  pct,
  cls = "bg-pink-500",
  h = "h-2",
}: {
  pct: number;
  cls?: string;
  h?: string;
}) => (
  <div className={`${h} rounded-full bg-slate-100`}>
    <div
      className={`${h} rounded-full ${cls}`}
      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
    />
  </div>
);

/** Page banner: soft pink panel, title with a pink underscore, actions on the right. */
export function PageHead({
  title,
  sub,
  crumb,
  children,
  below,
}: {
  title: ReactNode;
  sub?: ReactNode;
  crumb?: ReactNode;
  children?: ReactNode;
  below?: ReactNode;
}) {
  return (
    <section className="rounded-[20px] bg-[#fdf0f7] px-5 py-5 sm:px-7">
      {crumb && <div className="mb-2 text-sm text-slate-600">{crumb}</div>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            {title}
            <span className="text-pink-500">_</span>
          </h1>
          {sub && <p className="mt-1.5 text-[15px] text-[#4b4769]">{sub}</p>}
        </div>
        {children && (
          <div className="flex flex-wrap items-center gap-2">{children}</div>
        )}
      </div>
      {below && <div className="mt-4">{below}</div>}
    </section>
  );
}

/** Segmented control (dark pill for the picked option). */
export function Seg<T extends string>({
  value,
  onChange,
  options,
  label,
  accent = false,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (T | readonly [T, string])[];
  label: string;
  accent?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-xl border border-[#f3d3e6] bg-white p-[3px]"
    >
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(v as T)}
            className={`min-h-[36px] whitespace-nowrap rounded-[9px] px-3.5 text-[13px] ${on ? (accent ? "bg-pink-500 font-medium text-white" : "bg-[#1e1b3a] font-medium text-white") : "text-[#1e1b3a] hover:bg-pink-50"}`}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function SecHead({
  title,
  right,
  icon,
}: {
  title: ReactNode;
  right?: ReactNode;
  icon?: IconName;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-lg font-semibold">
        {icon && (
          <span className="text-pink-500">
            <Icon name={icon} className="h-[22px] w-[22px]" />
          </span>
        )}
        {title}
      </h2>
      {right}
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  className = "",
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  options: (string | [string, string])[];
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`min-h-[40px] rounded-xl border border-[#ece6f0] bg-white px-3 py-2 text-sm ${className}`}
      {...rest}
    >
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return (
          <option key={v} value={v}>
            {l}
          </option>
        );
      })}
    </select>
  );
}

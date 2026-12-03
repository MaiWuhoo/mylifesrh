import type { ReactNode } from "react";

export const pcard = "rounded-[18px] border border-[#e3efec] bg-white p-5";
export const PI = {
  chart: "M5 20v-6M10 20V9M15 20v-8M20 20V5",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  doc: "M6 3h9l4 4v14H6zM9 12h6M9 16h6M9 8h3",
  ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5",
  discord: "M4 5h16v11H8l-4 4z",
};
export const PSvg = ({ d, className = "h-[22px] w-[22px] text-teal-600" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`flex-none ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export function PHead({ icon, title, sub, right }: { icon: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start gap-2.5">
      <span className="mt-0.5"><PSvg d={icon} /></span>
      <span className="min-w-0 flex-1"><b className="block text-lg font-semibold leading-tight">{title}</b>{sub && <span className="text-xs text-slate-500">{sub}</span>}</span>
      {right}
    </div>
  );
}
/** Mint page banner with a teal underscore. */
export function PHero({ title, sub, right, below }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; below?: ReactNode }) {
  return (
    <section className="rounded-[20px] bg-[#e6f6f2] px-5 py-5 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">{title}<span className="text-teal-600">_</span></h1>
          {sub && <p className="mt-1.5 text-[15px] text-[#4b4769]">{sub}</p>}
        </div>
        {right}
      </div>
      {below && <div className="mt-4">{below}</div>}
    </section>
  );
}
/** Teal pills (dark for the picked one). */
export function PPills<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-[#cfe8e2] bg-white p-[3px]">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`min-h-[36px] whitespace-nowrap rounded-[9px] px-3.5 text-[13px] ${v === value ? "bg-[#1e1b3a] font-medium text-white" : "text-[#1e1b3a] hover:bg-teal-50"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

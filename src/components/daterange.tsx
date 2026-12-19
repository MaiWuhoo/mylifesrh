"use client";

import { useEffect, useRef, useState } from "react";
import { iso, today } from "@/lib/format";

export type RangeField = "due" | "done";
export interface DateRange {
  from: string;
  to: string;
  field: RangeField;
  /** Preset key, "custom", or "" for no filter. */
  preset: string;
}
export const NO_RANGE: DateRange = {
  from: "",
  to: "",
  field: "due",
  preset: "",
};

const D = (s: string) => new Date(s + "T00:00:00");
const plus = (s: string, n: number) => {
  const d = D(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const monday = (s: string) => plus(s, -((D(s).getDay() + 6) % 7));
const short = (s: string) =>
  D(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function presetRange(k: string): [string, string] {
  const t = today();
  switch (k) {
    case "today":
      return [t, t];
    case "week":
      return [monday(t), plus(monday(t), 6)];
    case "last7":
      return [plus(t, -6), t];
    case "next7":
      return [t, plus(t, 6)];
    case "month":
      return [
        t.slice(0, 8) + "01",
        iso(new Date(+t.slice(0, 4), +t.slice(5, 7), 0)),
      ];
    default:
      return ["", ""];
  }
}
const PRESETS: [string, string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["last7", "Last 7 days"],
  ["next7", "Next 7 days"],
  ["month", "This month"],
];

export function rangeLabel(r: DateRange) {
  if (!r.preset) return "Any time";
  const p = PRESETS.find((x) => x[0] === r.preset);
  if (p) return p[1];
  return r.from === r.to ? short(r.from) : `${short(r.from)} – ${short(r.to)}`;
}

/** Button that opens a date-range picker: Due date or Completed, presets, and a month to click. */
export function DateRangeButton({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (r: DateRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState(value);
  const [month, setMonth] = useState((value.from || today()).slice(0, 7));
  const [picking, setPicking] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) =>
      box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setR(value);
      setMonth((value.from || today()).slice(0, 7));
      setPicking(false);
    }
    setOpen(!open);
  };
  const pickPreset = (k: string) => {
    const [from, to] = presetRange(k);
    setR({ ...r, preset: k, from, to });
    setMonth(from.slice(0, 7));
    setPicking(false);
  };
  const pickDay = (d: string) => {
    if (!picking || !r.from) {
      setR({ ...r, preset: "custom", from: d, to: d });
      setPicking(true);
    } else {
      setR({
        ...r,
        preset: "custom",
        from: d < r.from ? d : r.from,
        to: d < r.from ? r.from : d,
      });
      setPicking(false);
    }
  };

  const first = `${month}-01`;
  const start = monday(first);
  const cells: string[] = [];
  for (let k = 0; k < 42; k++) cells.push(plus(start, k));
  const t0 = today();
  const days = r.preset ? Math.round((+D(r.to) - +D(r.from)) / 864e5) + 1 : 0;
  const step = (n: number) =>
    setMonth(
      iso(new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1)).slice(
        0,
        7,
      ),
    );

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className={`flex min-h-[42px] items-center gap-2 rounded-xl border bg-white px-3 text-[13px] ${value.preset ? "border-pink-400 text-pink-700" : "border-[#e7e1ee]"}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
        </svg>
        <span>
          {value.preset
            ? value.field === "due"
              ? "Due: "
              : "Completed: "
            : ""}
          {rangeLabel(value)}
        </span>
        <span className="text-slate-400">▾</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Pick dates"
          className="absolute right-0 z-30 mt-2 w-[min(560px,92vw)] rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-black/5"
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Filter by</span>
            <div
              role="group"
              className="inline-flex rounded-lg bg-slate-100 p-0.5"
            >
              {(
                [
                  ["due", "Due date"],
                  ["done", "Completed"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={r.field === k}
                  onClick={() => setR({ ...r, field: k })}
                  className={`min-h-[34px] rounded-md px-3 text-[13px] font-medium ${r.field === k ? "bg-white text-pink-700 shadow-sm" : "text-slate-600"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
            <div className="flex flex-row flex-wrap gap-1 sm:flex-col">
              {PRESETS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => pickPreset(k)}
                  className={`min-h-[36px] rounded-lg px-3 text-left text-[13px] ${r.preset === k ? "bg-pink-50 font-semibold text-pink-700" : "hover:bg-slate-50"}`}
                >
                  {l}
                </button>
              ))}
              <span
                className={`min-h-[36px] rounded-lg px-3 py-2 text-[13px] ${r.preset === "custom" ? "bg-pink-50 font-semibold text-pink-700" : "text-slate-500"}`}
              >
                Custom: click two days
              </span>
            </div>
            <div>
              <div className="mb-2 flex items-center">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => step(-1)}
                  className="h-8 w-8 rounded-lg hover:bg-slate-100"
                >
                  ‹
                </button>
                <b className="flex-1 text-center text-sm">
                  {D(first).toLocaleDateString("en-GB", {
                    month: "long",
                    year: "numeric",
                  })}
                </b>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => step(1)}
                  className="h-8 w-8 rounded-lg hover:bg-slate-100"
                >
                  ›
                </button>
              </div>
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
                {["M", "T", "W", "T", "F", "S", "S"].map((d, k) => (
                  <span key={k} className="py-1">
                    {d}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-0.5 text-center text-[13px]">
                {cells.map((d) => {
                  const inM = d.slice(0, 7) === month;
                  const edge = r.preset && (d === r.from || d === r.to);
                  const mid = r.preset && d > r.from && d < r.to;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => pickDay(d)}
                      aria-label={D(d).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "long",
                      })}
                      className={`h-9 ${edge ? "rounded-lg bg-pink-600 font-bold text-white" : mid ? "bg-pink-50 text-pink-700" : d === t0 ? "rounded-lg font-bold ring-1 ring-inset ring-[#1e1b3a]" : "rounded-lg hover:bg-slate-100"} ${inM ? "" : "opacity-40"}`}
                    >
                      {+d.slice(8)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="flex-1 text-xs text-slate-500">
              {r.preset
                ? `${r.from === r.to ? short(r.from) : `${short(r.from)} – ${short(r.to)}`} · ${days} ${days === 1 ? "day" : "days"}`
                : "No date filter"}
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(NO_RANGE);
                setOpen(false);
              }}
              className="min-h-[38px] rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(r.preset ? r : { ...NO_RANGE, field: r.field });
                setOpen(false);
              }}
              className="min-h-[38px] rounded-lg bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

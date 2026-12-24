// Colour classes shared across the app (Tailwind).
export const C = {
  status: {
    Backlog: "bg-slate-100 text-slate-600",
    Active: "bg-blue-100 text-blue-700",
    "In Progress": "bg-indigo-100 text-indigo-700",
    "In Review": "bg-pink-100 text-pink-700",
    "On Hold": "bg-amber-100 text-amber-800",
    Complete: "bg-green-100 text-green-700",
  } as Record<string, string>,
  statusDot: {
    Backlog: "bg-slate-400",
    Active: "bg-blue-500",
    "In Progress": "bg-indigo-500",
    "In Review": "bg-pink-500",
    "On Hold": "bg-amber-500",
    Complete: "bg-green-500",
  } as Record<string, string>,
  prio: {
    High: "bg-red-50 text-red-700 ring-1 ring-red-200",
    Medium: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    Low: "bg-slate-50 text-slate-600 ring-1 ring-slate-200",
  } as Record<string, string>,
  prioBar: {
    High: "bg-red-400",
    Medium: "bg-amber-400",
    Low: "bg-slate-300",
  } as Record<string, string>,
  phase: {
    Planning: "bg-purple-100 text-purple-700",
    Development: "bg-blue-100 text-blue-700",
    "Testing/UAT": "bg-orange-100 text-orange-700",
    Live: "bg-green-100 text-green-700",
    Maintenance: "bg-slate-100 text-slate-700",
    "On Hold": "bg-slate-200 text-slate-500",
  } as Record<string, string>,
  role: {
    PIC: "bg-pink-600 text-white",
    Developer: "bg-slate-100 text-slate-600",
  } as Record<string, string>,
  lstat: {
    "To learn": "bg-slate-100 text-slate-600",
    Learning: "bg-blue-100 text-blue-700",
    Understood: "bg-green-100 text-green-700",
  } as Record<string, string>,
  etype: {
    Meeting: "bg-blue-100 text-blue-800",
    Deadline: "bg-red-100 text-red-800",
    Leave: "bg-green-100 text-green-800",
    Other: "bg-slate-100 text-slate-700",
  } as Record<string, string>,
  istat: {
    Active: "bg-teal-100 text-teal-800",
    Completed: "bg-slate-100 text-slate-600",
  } as Record<string, string>,
  env: {
    Staging: "bg-orange-100 text-orange-800",
    Development: "bg-slate-100 text-slate-700",
    UAT: "bg-purple-100 text-purple-800",
    Production: "bg-red-100 text-red-800",
  } as Record<string, string>,
  tlink: {
    OpenProject: "bg-sky-50 text-sky-800 ring-sky-200",
    Docmost: "bg-purple-50 text-purple-800 ring-purple-200",
    Discord: "bg-indigo-50 text-indigo-800 ring-indigo-200",
    "GitHub / PR": "bg-slate-100 text-slate-800 ring-slate-300",
    Figma: "bg-pink-50 text-pink-800 ring-pink-200",
    Other: "bg-white text-slate-700 ring-slate-200",
  } as Record<string, string>,
};
export const TL_SHORT: Record<string, string> = {
  OpenProject: "OP",
  Docmost: "Docs",
  Discord: "Discord",
  "GitHub / PR": "PR",
  Figma: "Figma",
  Other: "Link",
};
export const deployCls = (v: string) =>
  v === "DONE" || v === "DEPLOYED"
    ? "bg-green-100 text-green-800"
    : v === "PENDING"
      ? "bg-amber-100 text-amber-800"
      : "bg-slate-100 text-slate-600";

/** Colours for one person, picked from their name so each intern keeps the same colour everywhere. */
const PERSON_TONES = [
  {
    solid: "bg-teal-600",
    soft: "bg-teal-50 text-teal-800 ring-teal-200",
    light: "bg-teal-100 text-teal-800",
  },
  {
    solid: "bg-indigo-600",
    soft: "bg-indigo-50 text-indigo-800 ring-indigo-200",
    light: "bg-indigo-100 text-indigo-800",
  },
  {
    solid: "bg-amber-600",
    soft: "bg-amber-50 text-amber-900 ring-amber-200",
    light: "bg-amber-100 text-amber-900",
  },
  {
    solid: "bg-rose-600",
    soft: "bg-rose-50 text-rose-800 ring-rose-200",
    light: "bg-rose-100 text-rose-800",
  },
  {
    solid: "bg-violet-600",
    soft: "bg-violet-50 text-violet-800 ring-violet-200",
    light: "bg-violet-100 text-violet-800",
  },
  {
    solid: "bg-sky-600",
    soft: "bg-sky-50 text-sky-800 ring-sky-200",
    light: "bg-sky-100 text-sky-800",
  },
  {
    solid: "bg-emerald-600",
    soft: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    light: "bg-emerald-100 text-emerald-800",
  },
  {
    solid: "bg-orange-600",
    soft: "bg-orange-50 text-orange-900 ring-orange-200",
    light: "bg-orange-100 text-orange-900",
  },
  {
    solid: "bg-fuchsia-600",
    soft: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200",
    light: "bg-fuchsia-100 text-fuchsia-800",
  },
  {
    solid: "bg-cyan-700",
    soft: "bg-cyan-50 text-cyan-800 ring-cyan-200",
    light: "bg-cyan-100 text-cyan-800",
  },
];
export function personTone(name: string) {
  let h = 5381;
  for (const ch of name.trim().toLowerCase())
    h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return PERSON_TONES[h % PERSON_TONES.length]!;
}

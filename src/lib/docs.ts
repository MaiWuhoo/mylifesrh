import { safeUrl, today } from "./format";
import type {
  BuiltinDocKey,
  CustomDocType,
  DocKey,
  DocMeta,
  Module,
  Project,
  SubModule,
} from "./types";

/** The ready-made document types, in display order. */
export const DOC_KEYS: BuiltinDocKey[] = [
  "epic",
  "erd",
  "frontend",
  "backend",
  "api",
];
export const isBuiltin = (k: DocKey): k is BuiltinDocKey =>
  (DOC_KEYS as string[]).includes(k);

export interface DocInfo {
  key: DocKey;
  label: string;
  long: string;
  sub: string;
  c: string;
  bg: string;
  line: string;
  custom?: boolean;
}

export const DOC_INFO: Record<BuiltinDocKey, Omit<DocInfo, "key">> = {
  epic: {
    label: "EPIC",
    long: "EPIC documentation",
    sub: "Scope",
    c: "#6d28d9",
    bg: "#ede9fe",
    line: "#c4b5fd",
  },
  erd: {
    label: "ERD",
    long: "ERD",
    sub: "Database",
    c: "#0f766e",
    bg: "#ccfbf1",
    line: "#5eead4",
  },
  frontend: {
    label: "FE",
    long: "FE documentation",
    sub: "Frontend",
    c: "#1d4ed8",
    bg: "#dbeafe",
    line: "#93c5fd",
  },
  backend: {
    label: "BE",
    long: "BE documentation",
    sub: "Backend",
    c: "#a21caf",
    bg: "#fae8ff",
    line: "#f0abfc",
  },
  api: {
    label: "API",
    long: "API spec",
    sub: "Postman / Swagger",
    c: "#c2410c",
    bg: "#ffedd5",
    line: "#fdba74",
  },
};

/** Colours you can pick for a doc type you add. */
export const DOC_COLOURS = [
  "#6d28d9",
  "#0f766e",
  "#1d4ed8",
  "#a21caf",
  "#c2410c",
  "#0369a1",
  "#475569",
  "#be123c",
  "#4d7c0f",
];

/** Mixes a hex colour with white: 0 = colour, 1 = white. */
function tint(hex: string, t: number) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const ch = (v: number) =>
    Math.round(v + (255 - v) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export const customInfo = (t: CustomDocType): DocInfo => ({
  key: t.key,
  label: t.label,
  long: t.long,
  sub: "Custom",
  c: t.color,
  bg: tint(t.color, 0.87),
  line: tint(t.color, 0.55),
  custom: true,
});

type DocTypesHolder = Pick<Project, "docTypes" | "customDocs">;

/** Name and colours of a doc type on this project. */
export function docInfo(k: DocKey, p?: DocTypesHolder): DocInfo {
  if (isBuiltin(k)) return { key: k, ...DOC_INFO[k] };
  const t = p?.customDocs?.find((x) => x.key === k);
  return t
    ? customInfo(t)
    : customInfo({ key: k, label: k, long: k, color: "#475569" });
}

/** Every doc type the project could use: ready-made, then its own. */
export const allTypesOf = (p: DocTypesHolder): DocKey[] => [
  ...DOC_KEYS,
  ...(p.customDocs ?? []).map((t) => t.key),
];

/** What a box shows. */
export type DocStatus = "done" | "draft" | "review" | "missing" | "na";

/** A module or a sub-module: both hold the same document fields. */
export type DocHolder = Pick<
  Module,
  "epic" | "frontend" | "backend" | "erd" | "api" | "docs" | "needs"
>;

/** Doc types the project tracks, in its column order. */
export const docTypesOf = (p: DocTypesHolder): DocKey[] => {
  if (!p.docTypes?.length) return [...DOC_KEYS];
  const known = allTypesOf(p);
  return p.docTypes.filter(
    (k, i, a) => known.includes(k) && a.indexOf(k) === i,
  );
};

/** A doc marked "not needed" before per-module needs existed. */
const oldNa = (h: DocHolder, k: DocKey) => h.docs?.[k]?.status === "na";

/** Docs a module needs (its own boxes, and what its sub-modules start with). */
export const moduleNeeds = (keys: DocKey[], m: DocHolder): DocKey[] =>
  (m.needs ? keys.filter((k) => m.needs!.includes(k)) : keys).filter(
    (k) => !oldNa(m, k),
  );

/** Docs a sub-module needs: its own pick, or the same as its module. */
export const subNeeds = (
  keys: DocKey[],
  m: DocHolder,
  s: DocHolder,
): DocKey[] =>
  (s.needs
    ? keys.filter((k) => s.needs!.includes(k))
    : moduleNeeds(keys, m)
  ).filter((k) => !oldNa(s, k));

export const docUrl = (h: DocHolder, k: DocKey) =>
  ((isBuiltin(k) ? h[k] : h.docs?.[k]?.url) ?? "").trim();
export const docLink = (h: DocHolder, k: DocKey) => {
  const u = docUrl(h, k);
  return u && safeUrl(u) ? safeUrl(u) : "";
};

type ChecksHolder = Pick<Project, "docChecks">;

/** The checklist set for a doc type on this project (empty = none). */
export const checksOf = (p: ChecksHolder | undefined, k: DocKey) =>
  p?.docChecks?.[k] ?? [];

/** How many checklist items are ticked on this module or sub-module. */
export function checkProgress(h: DocHolder, k: DocKey, p?: ChecksHolder) {
  const items = checksOf(p, k);
  const ticked = new Set(h.docs?.[k]?.checks ?? []);
  return {
    done: items.filter((i) => ticked.has(i.id)).length,
    total: items.length,
  };
}

/**
 * With a checklist: done when every item is ticked, being written when some are
 * (or there's a link). Without: the status you set, or done once it has a link.
 */
export function docStatus(
  h: DocHolder,
  k: DocKey,
  p?: ChecksHolder,
): DocStatus {
  const s = h.docs?.[k]?.status;
  const cp = checkProgress(h, k, p);
  if (cp.total) {
    if (s === "na") return "na";
    if (cp.done === cp.total) return "done";
    if (s === "review") return "review";
    return cp.done || docUrl(h, k) ? "draft" : "missing";
  }
  if (s) return s;
  return docUrl(h, k) ? "done" : "missing";
}

export interface DocCount {
  done: number;
  draft: number;
  review: number;
  missing: number;
  na: number;
  /** Docs that count: everything but "not needed". */
  need: number;
}
export const emptyCount = (): DocCount => ({
  done: 0,
  draft: 0,
  review: 0,
  missing: 0,
  na: 0,
  need: 0,
});
export function addCount(
  c: DocCount,
  h: DocHolder,
  keys: DocKey[],
  p?: ChecksHolder,
) {
  for (const k of keys) {
    const s = docStatus(h, k, p);
    c[s]++;
    if (s !== "na") c.need++;
  }
  return c;
}
export const pctOf = (c: DocCount) =>
  c.need ? Math.round((c.done / c.need) * 100) : 100;

/** The module's own docs plus all its sub-modules', each by what it needs. */
export const moduleCount = (m: Module, keys: DocKey[], p?: ChecksHolder) =>
  m.subs.reduce(
    (c, s) => addCount(c, s, subNeeds(keys, m, s), p),
    addCount(emptyCount(), m, moduleNeeds(keys, m), p),
  );

export const projectCount = (p: Project, keys = docTypesOf(p)) =>
  p.modules.reduce((c, m) => {
    const x = moduleCount(m, keys, p);
    (Object.keys(c) as (keyof DocCount)[]).forEach((k) => (c[k] += x[k]));
    return c;
  }, emptyCount());

/** Drops empty values so Firestore never sees undefined. */
function cleanMeta(m: DocMeta): DocMeta | null {
  const o: DocMeta = {};
  if (m.status) o.status = m.status;
  if (m.owner) o.owner = m.owner;
  if (m.due) o.due = m.due;
  if (m.note?.trim()) o.note = m.note.trim();
  if (m.url?.trim()) o.url = m.url.trim();
  if (m.checks?.length) o.checks = m.checks;
  if (!Object.keys(o).length) return null;
  o.updatedAt = new Date().toISOString();
  return o;
}

export interface DocEdit {
  url: string;
  status: DocStatus;
  owner: string;
  due: string;
  note: string;
  /** Ticked checklist items, when the doc type has a checklist. */
  checks?: string[];
}

/** Writes one doc's link and status into a module or sub-module. */
export function applyDoc<T extends DocHolder>(h: T, k: DocKey, e: DocEdit): T {
  const url = e.url.trim();
  // "done" with a link and "missing" without one need no stored status.
  const status =
    e.status === "missing" || (e.status === "done" && url)
      ? undefined
      : e.status;
  const keepUrl = e.status === "missing" ? "" : url;
  const meta = cleanMeta({
    status,
    owner: e.owner,
    due: e.due || null,
    note: e.note,
    url: isBuiltin(k) ? "" : keepUrl,
    checks: e.checks,
  });
  const docs = { ...(h.docs ?? {}) };
  if (meta) docs[k] = meta;
  else delete docs[k];
  return isBuiltin(k) ? { ...h, [k]: keepUrl, docs } : { ...h, docs };
}

/** Saves one doc on a project: subId null = the module's own doc. */
export function projectWithDoc(
  p: Project,
  modId: string,
  subId: string | null,
  k: DocKey,
  e: DocEdit,
): Module[] {
  return p.modules.map((m) => {
    if (m.id !== modId) return m;
    if (!subId) return applyDoc(m, k, e);
    return {
      ...m,
      subs: m.subs.map((s: SubModule) =>
        s.id === subId ? applyDoc(s, k, e) : s,
      ),
    };
  });
}

/** Not done and due within `days` (or past due). */
export const dueSoon = (due: string | null | undefined, days = 14) => {
  if (!due) return false;
  const t = new Date(today() + "T00:00:00").getTime();
  return new Date(due + "T00:00:00").getTime() - t <= days * 864e5;
};

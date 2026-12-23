import { safeUrl, today } from "./format";
import type { DocKey, DocMeta, Module, Project, SubModule } from "./types";

/** Every document type, in display order. */
export const DOC_KEYS: DocKey[] = ["epic", "erd", "frontend", "backend", "api"];

export const DOC_INFO: Record<
  DocKey,
  {
    label: string;
    long: string;
    sub: string;
    c: string;
    bg: string;
    line: string;
  }
> = {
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

/** What a box shows. */
export type DocStatus = "done" | "draft" | "review" | "missing" | "na";

/** A module or a sub-module: both hold the same document fields. */
export type DocHolder = Pick<
  Module,
  "epic" | "frontend" | "backend" | "erd" | "api" | "docs"
>;

export const docTypesOf = (p: Pick<Project, "docTypes">): DocKey[] =>
  p.docTypes?.length
    ? DOC_KEYS.filter((k) => p.docTypes!.includes(k))
    : DOC_KEYS;

export const docUrl = (h: DocHolder, k: DocKey) => (h[k] ?? "").trim();
export const docLink = (h: DocHolder, k: DocKey) => {
  const u = docUrl(h, k);
  return u && safeUrl(u) ? safeUrl(u) : "";
};

export function docStatus(h: DocHolder, k: DocKey): DocStatus {
  const s = h.docs?.[k]?.status;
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
export function addCount(c: DocCount, h: DocHolder, keys: DocKey[]) {
  for (const k of keys) {
    const s = docStatus(h, k);
    c[s]++;
    if (s !== "na") c.need++;
  }
  return c;
}
export const pctOf = (c: DocCount) =>
  c.need ? Math.round((c.done / c.need) * 100) : 100;

/** The module's own docs plus all its sub-modules'. */
export const moduleCount = (m: Module, keys: DocKey[]) =>
  m.subs.reduce(
    (c, s) => addCount(c, s, keys),
    addCount(emptyCount(), m, keys),
  );

export const projectCount = (p: Project, keys = docTypesOf(p)) =>
  p.modules.reduce((c, m) => {
    const x = moduleCount(m, keys);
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
}

/** Writes one doc's link and status into a module or sub-module. */
export function applyDoc<T extends DocHolder>(h: T, k: DocKey, e: DocEdit): T {
  const url = e.url.trim();
  // "done" with a link and "missing" without one need no stored status.
  const status =
    e.status === "missing" || (e.status === "done" && url)
      ? undefined
      : e.status;
  const meta = cleanMeta({
    status,
    owner: e.owner,
    due: e.due || null,
    note: e.note,
  });
  const docs = { ...(h.docs ?? {}) };
  if (meta) docs[k] = meta;
  else delete docs[k];
  return { ...h, [k]: e.status === "missing" ? "" : url, docs };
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

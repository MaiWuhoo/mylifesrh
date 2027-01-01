"use client";

/**
 * 📋 Draft: an OpenProject description in your 6-part format, built from
 *  1. your closest described work package (names swapped), shown blue,
 *  2. this task's own facts (Docs tracker link, checklist, stand-ups, dates), green,
 *  3. standard wording when there is nothing better, yellow.
 * Runs in the browser only (uses DOMParser).
 */
import type {
  DailyStandup,
  Db,
  OpExample,
  OpItem,
  OpSync,
  Project,
  Task,
  TaskStatus,
} from "./types";

export type Src = "b" | "g" | "y";
const BG: Record<Src, string> = { b: "#dbeafe", g: "#dcfce7", y: "#fef3c7" };

const esc = (t: string) =>
  t.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
/** Coloured text: the colour goes away when you edit it, and never gets copied. */
export const mark = (src: Src, html: string) =>
  `<mark data-src="${src}" style="background:${BG[src]};color:inherit;border-radius:3px;padding:0 2px">${html}</mark>`;
const m = (src: Src, text: string) => mark(src, esc(text));

// ───────────── subjects: what kind of work, and for what ─────────────

export interface SubjectParts {
  /** The kind of work, e.g. "api development" or "client go-live data & access preparation". */
  pattern: string;
  /** What it's for, e.g. "Device Management" or the client in [brackets]. */
  name: string;
}
export function subjectParts(subject: string): SubjectParts {
  const s = subject.trim();
  const br = s.match(/^\[([^\]]+)\]\s*(.+)$/);
  if (br) return { name: br[1].trim(), pattern: br[2].trim().toLowerCase() };
  const segs = s
    .split(/\s*:\s+|\s+:\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (segs.length < 2) return { name: "", pattern: s.toLowerCase() };
  return {
    name: segs[segs.length - 1],
    pattern: segs.slice(0, -1).join(" : ").toLowerCase(),
  };
}
const words = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1),
  );
const jac = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / (a.size + b.size - n);
};

/** Your described work packages closest to this one, best first. */
export function similar(item: OpItem, examples: OpExample[], n = 3) {
  const me = subjectParts(item.subject);
  const pw = words(me.pattern);
  const sw = words(item.subject);
  return examples
    .filter((e) => e.id !== item.id)
    .map((e) => {
      const p = subjectParts(e.subject);
      const score =
        jac(pw, words(p.pattern)) * 2 +
        (p.pattern === me.pattern ? 1 : 0) +
        (e.project === item.project ? 0.5 : 0) +
        jac(sw, words(e.subject)) * 0.5;
      return {
        e,
        score,
        why:
          p.pattern === me.pattern
            ? "same kind of work"
            : e.project === item.project
              ? "same project"
              : "",
      };
    })
    .filter((x) => x.score > 0.35)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

// ───────────── OP markdown → safe HTML ─────────────

const KEEP = new Set([
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "P",
  "BR",
  "UL",
  "OL",
  "LI",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "A",
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TH",
  "TD",
  "CODE",
  "PRE",
  "BLOCKQUOTE",
]);
/** Only plain formatting survives: no scripts, styles, events or odd links. */
export function sanitize(html: string): string {
  const doc = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html",
  );
  const walk = (el: Element) => {
    for (const c of [...el.children]) {
      walk(c);
      if (!KEEP.has(c.tagName)) {
        if (
          ["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE"].includes(
            c.tagName,
          )
        )
          c.remove();
        else c.replaceWith(...c.childNodes);
        continue;
      }
      for (const a of [...c.attributes]) {
        const ok =
          (c.tagName === "A" &&
            a.name === "href" &&
            /^(https?:|mailto:)/i.test(a.value)) ||
          ((c.tagName === "TD" || c.tagName === "TH") &&
            (a.name === "colspan" || a.name === "rowspan"));
        if (!ok) c.removeAttribute(a.name);
      }
      if (c.tagName === "A") c.setAttribute("target", "_blank");
    }
  };
  const root = doc.body.firstElementChild!;
  walk(root);
  return root.innerHTML;
}

const fmt = (t: string) =>
  t
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<b>${a ?? b}</b>`)
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,:;!?]|$)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/(^|[\s>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2">$2</a>')
    // markdown escapes like "1\." or "\*"
    .replace(/\\([\\`*_{}[\]()#+\-.!|~])/g, "$1");
/** Bold, italic, links; `code` is left exactly as written. */
const inline = (t: string) =>
  t
    .split(/(`[^`]+`)/)
    .map((part) =>
      /^`[^`]+`$/.test(part) ? `<code>${part.slice(1, -1)}</code>` : fmt(part),
    )
    .join("");

/** Claude's answer tidied for OP's Markdown mode: no ``` fence, no bold inside headings. */
export function cleanMd(raw: string) {
  return raw
    .replace(/^\s*```[a-z]*\s*\n/i, "")
    .replace(/\n\s*```\s*$/, "")
    .replace(/^([ \t]*#{1,6}[ \t]+)(\*\*|__)(.*)\2[ \t]*$/gm, "$1$3")
    .trim();
}

/** The little markdown OP uses: headings, bullets, bold/italic, links, HTML tables. */
export function mdToHtml(raw: string): string {
  // \<placeholder\> and a bare <placeholder> are text, not tags; a ``` fence around it goes
  const src = raw
    .replace(/^\s*```[a-z]*\s*\n/i, "")
    .replace(/\n\s*```\s*$/, "")
    .replace(/\\([<>])/g, (_, c) => (c === "<" ? "&lt;" : "&gt;"))
    .replace(
      /<(?!\/?(figure|table|thead|tbody|tr|td|th|br|b|strong|i|em|u|s|a|p|ul|ol|li|span|mention|code|pre|blockquote|h[1-6])\b)/gi,
      "&lt;",
    );
  const out: string[] = [];
  // open lists, innermost last, each with the indent of its bullets
  const stack: { ind: number; kind: "ul" | "ol" }[] = [];
  let gap = false;
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${para.join("<br>")}</p>`);
    para = [];
  };
  const closeTo = (n: number) => {
    while (stack.length > n) out.push(`</li></${stack.pop()!.kind}>`);
  };
  const close = () => {
    closeTo(0);
    gap = false;
  };
  const indentOf = (l: string) =>
    (l.match(/^[ \t]*/)?.[0] ?? "").replace(/\t/g, "    ").length;
  const lines = src.split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const l = lines[n];
    if (/^\s*<(figure|table)\b/i.test(l)) {
      // an HTML table: take it whole
      flush();
      close();
      const buf = [l];
      while (
        !/<\/(figure|table)>\s*$/i.test(buf[buf.length - 1]) &&
        n + 1 < lines.length
      )
        buf.push(lines[++n]);
      out.push(buf.join("\n"));
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      // a markdown table: | a | b |, with a |---|---| line under the header
      flush();
      close();
      const buf = [l];
      while (n + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[n + 1]))
        buf.push(lines[++n]);
      const cells = (r: string) =>
        r
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => inline(c.trim()));
      const sep = (r: string) =>
        /^\s*\|?[\s:|-]+\|?\s*$/.test(r) && r.includes("-");
      const hasHead = buf.length > 1 && sep(buf[1]);
      const head = hasHead ? cells(buf[0]) : null;
      const body = buf.slice(hasHead ? 2 : 0).filter((r) => !sep(r));
      out.push(
        `<table>${head ? `<thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead>` : ""}<tbody>${body
          .map(
            (r) =>
              `<tr>${cells(r)
                .map((c) => `<td>${c}</td>`)
                .join("")}</tr>`,
          )
          .join("")}</tbody></table>`,
      );
      continue;
    }
    const h = l.match(/^\s*#{1,6}\s+(.*)$/);
    if (h) {
      flush();
      close();
      // "### **1. Link Docmost**": the heading is bold already
      out.push(
        `<h3>${inline(h[1].replace(/^\*\*(.*)\*\*$|^__(.*)__$/, "$1$2"))}</h3>`,
      );
      continue;
    }
    const li = l.match(/^\s*([*+-]|\d+[.)])\s+(.*)$/);
    if (li) {
      flush();
      gap = false;
      const ind = indentOf(l);
      const kind = /\d/.test(li[1]) ? "ol" : "ul";
      // back out of deeper lists
      while (stack.length && ind < stack[stack.length - 1].ind - 1)
        closeTo(stack.length - 1);
      const top = stack[stack.length - 1];
      if (top && Math.abs(ind - top.ind) <= 1) {
        if (top.kind === kind) out.push("</li>");
        else {
          closeTo(stack.length - 1);
          out.push(`<${kind}>`);
          stack.push({ ind, kind });
        }
      } else {
        // a new list, or one nested in the open item
        out.push(`<${kind}>`);
        stack.push({ ind, kind });
      }
      out.push(`<li>${inline(li[2])}`);
      continue;
    }
    if (!l.trim()) {
      flush();
      // a blank line between bullets keeps the list going
      if (stack.length) gap = true;
      continue;
    }
    if (stack.length && indentOf(l) > 0) {
      // a line under a bullet belongs to it
      out.push(`<br>${inline(l.trim())}`);
      gap = false;
      continue;
    }
    if (gap || stack.length) close();
    // a bold line on its own is a heading too
    const bh = l.match(/^\s*(\*\*|__)([^*_]{2,60})\1\s*$/);
    if (bh) {
      flush();
      out.push(`<h3>${bh[2]}</h3>`);
      continue;
    }
    para.push(inline(l.trim()));
  }
  flush();
  close();
  return sanitize(out.join("\n"));
}

// ───────────── sections ─────────────

type Key = "link" | "desc" | "plan" | "ac" | "progress" | "outcome";
const KEYS: [Key, RegExp, string][] = [
  ["link", /link|docmost|doc/i, "1. Link Docmost"],
  ["desc", /description/i, "2. Description"],
  ["plan", /plan/i, "3. Plan"],
  ["ac", /acceptance|criteria/i, "4. Acceptance Criteria"],
  ["progress", /progress/i, "5. Progress"],
  ["outcome", /outcome|result/i, "6. Outcome"],
];
interface Sect {
  key: Key | null;
  title: string;
  body: Element[];
}
function sections(html: string): Sect[] {
  const doc = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html",
  );
  const out: Sect[] = [];
  for (const el of [...doc.body.firstElementChild!.children]) {
    if (/^H\d$/.test(el.tagName)) {
      const title = el.textContent?.trim() ?? "";
      out.push({
        key: KEYS.find(([, re]) => re.test(title))?.[0] ?? null,
        title,
        body: [],
      });
    } else if (out.length) out[out.length - 1].body.push(el);
  }
  return out;
}

/** Swap the example's name for this one's in every text, keeping its case. */
function swapText(root: Element, pairs: [string, string][]) {
  const walker = root.ownerDocument.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
  );
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const t of nodes)
    for (const [from, to] of pairs) {
      if (!from || !to || from.toLowerCase() === to.toLowerCase()) continue;
      const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      t.data = t.data.replace(re, (hit) =>
        hit === hit.toLowerCase()
          ? to.toLowerCase()
          : hit === hit.toUpperCase()
            ? to.toUpperCase()
            : to,
      );
    }
}
/** Each list item / paragraph of a copied section, coloured blue. */
function copied(body: Element[], pairs: [string, string][]): string {
  return body
    .map((el) => {
      const c = el.cloneNode(true) as Element;
      swapText(c, pairs);
      if (c.tagName === "UL" || c.tagName === "OL")
        for (const li of c.querySelectorAll(":scope > li"))
          li.innerHTML = mark("b", li.innerHTML);
      else if (c.tagName === "P") c.innerHTML = mark("b", c.innerHTML);
      return c.outerHTML;
    })
    .join("");
}

// ───────────── this task's own facts ─────────────

export const dmy = (iso: string) => {
  const [y, mo, d] = iso.slice(0, 10).split("-");
  return `${d}/${mo}/${y}`;
};
const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Docmost page for this work: the task's own link, else the Docs tracker module. */
export function docLink(
  task: Task | undefined,
  project: Project | undefined,
  name: string,
) {
  const own = task?.links?.find(
    (l) => /docmost/i.test(l.type) || /docs\./i.test(l.url),
  );
  if (own) return own.url;
  if (!project || !name) return "";
  const n = norm(name);
  const hit = (x: string) => {
    const k = norm(x);
    return !!k && (k === n || k.includes(n) || n.includes(k));
  };
  for (const mod of project.modules ?? []) {
    for (const sub of mod.subs ?? [])
      if (hit(sub.name) && (sub.backend || sub.epic))
        return sub.backend || sub.epic;
    if (hit(mod.name)) return mod.backend || mod.epic || "";
  }
  return "";
}

const STATUS_WORD: Partial<Record<TaskStatus, string>> = {
  Active: "To Do",
  Backlog: "Backlog",
  "In Progress": "In Progress",
  "In Review": "In Review",
  "On Hold": "On Hold",
  Complete: "Complete",
};
const STD: Partial<Record<TaskStatus, (w: string) => string>> = {
  "In Progress": (w) => `Development of ${w} started.`,
  "In Review": (w) => `${w} submitted for review.`,
  "On Hold": () => "Task on hold pending clarification.",
  Complete: (w) => `${w} fully developed and verified.`,
};

export interface Row {
  at: string;
  status: string;
  note?: string;
  noteSrc?: Src;
}
/** What you said about this task, by day: stand-ups and ticked checklist items. */
function notesOf(task: Task, standups: DailyStandup[]) {
  const out: { day: string; text: string }[] = [];
  for (const s of standups)
    for (const p of s.snap ?? [])
      if (p.who === "me")
        for (const it of [...p.yday, ...p.plan])
          if (it.taskId === task.id)
            for (const l of it.lines)
              if (l.text.trim() && l.mark !== "todo")
                out.push({ day: s.date, text: l.text.trim() });
  for (const c of task.checklist ?? [])
    if (c.done && c.doneAt) out.push({ day: c.doneAt, text: c.t });
  return out;
}
export function progressRows(
  task: Task | undefined,
  item: OpItem,
  standups: DailyStandup[],
): Row[] {
  const rows: Row[] = [
    { at: task?.createdAt || item.createdAt, status: "Task Created" },
  ];
  if (task) {
    const log = task.statusLog ?? [];
    type Step = { s: TaskStatus; at: string };
    const guess: (Step | null)[] = [
      task.startedAt ? { s: "In Progress", at: task.startedAt } : null,
      task.submittedAt ? { s: "In Review", at: task.submittedAt } : null,
      task.returnedAt ? { s: "In Progress", at: task.returnedAt } : null,
      task.completedAt ? { s: "Complete", at: task.completedAt } : null,
    ];
    const steps: Step[] = log.length
      ? [...log]
      : guess.filter((x): x is Step => !!x);
    for (const st of steps.sort((a, b) => a.at.localeCompare(b.at)))
      if (
        STATUS_WORD[st.s] &&
        rows[rows.length - 1].status !== STATUS_WORD[st.s]
      )
        rows.push({ at: st.at, status: STATUS_WORD[st.s]! });
    // put each note on the row of its day (or the last row before it)
    const notes = notesOf(task, standups).sort((a, b) =>
      a.day.localeCompare(b.day),
    );
    for (const nt of notes) {
      let k = 0;
      for (let i = 0; i < rows.length; i++)
        if (rows[i].at.slice(0, 10) <= nt.day) k = i;
      const r = rows[k];
      if (!r.note) {
        r.note = nt.text;
        r.noteSrc = "g";
      } else if (!r.note.includes(nt.text) && r.note.length < 160)
        r.note += `; ${nt.text}`;
    }
  }
  if (item.closed && rows[rows.length - 1].status !== "Complete")
    rows.push({ at: item.updatedAt, status: "Complete" });
  return rows;
}

// ───────────── the draft ─────────────

export interface DraftInput {
  item: OpItem;
  op: OpSync;
  db: Db;
  /** Example to follow; null = the blank template. Unset = the closest one. */
  base?: OpExample | null;
}
export interface Draft {
  html: string;
  base: OpExample | null;
  /** [from, to] names swapped from the example. */
  swaps: [string, string][];
}

export function buildDraft({ item, op, db, base }: DraftInput): Draft {
  const ex =
    base === undefined
      ? (similar(item, op.examples ?? [], 1)[0]?.e ?? null)
      : base;
  const me = subjectParts(item.subject);
  const task = db.tasks.find((t) => t.opId === item.id);
  const project = db.projects.find(
    (p) => p.id === (task?.projectId || op.projectMap[item.project]),
  );
  const name = me.name || item.subject;
  const who = op.me ? `@${op.me}` : "@me";
  const done = item.closed || task?.status === "Complete";

  const swaps: [string, string][] = [];
  let parts: Sect[] = [];
  if (ex) {
    const exName = subjectParts(ex.subject).name;
    if (exName && me.name) swaps.push([exName, me.name]);
    parts = sections(mdToHtml(ex.raw));
  }
  const exProject = ex
    ? db.projects.find((p) => p.id === op.projectMap[ex.project])
    : undefined;
  const platform = project ? project.fullName || project.name : item.project;
  const get = (k: Key) => parts.find((p) => p.key === k);
  const out: string[] = [];
  const head = (k: Key) =>
    out.push(
      `<h3>${get(k)?.title ? esc(get(k)!.title) : KEYS.find((x) => x[0] === k)![2]}</h3>`,
    );

  // 1. Link Docmost
  head("link");
  const link = docLink(task, project, me.name);
  out.push(
    `<p>${link ? mark("g", `<a href="${esc(link)}" target="_blank">${esc(link)}</a>`) : m("y", "<Insert documentation link (if applicable)>")}</p>`,
  );

  // 2. Description
  head("desc");
  const desc = get("desc");
  if (desc?.body.length) {
    const doc = new DOMParser().parseFromString(
      `<div>${copied(desc.body, swaps)}</div>`,
      "text/html",
    );
    const root = doc.body.firstElementChild!;
    // the client line is this project's, not the example's
    for (const li of root.querySelectorAll("li")) {
      const t = li.textContent ?? "";
      if (
        /^\s*client\s*\/\s*platform\s*:/i.test(t) &&
        exProject?.id !== project?.id
      )
        li.innerHTML = `<b>Client / Platform:</b> ${m("g", `${platform}.`)}`;
    }
    out.push(root.innerHTML);
  } else {
    out.push(
      `<ul><li><b>Purpose:</b> ${m("y", `${name} backend service.`)}</li><li><b>Client / Platform:</b> ${m("g", `${platform}.`)}</li><li><b>Objective:</b> ${m("y", `<what we want to achieve>`)}</li></ul>`,
    );
  }

  // 3. Plan: the example's steps, plus this task's checklist
  head("plan");
  const plan = get("plan");
  const have = norm(plan?.body.map((b) => b.textContent).join(" ") ?? "");
  const extra = (task?.checklist ?? []).filter(
    (c) => c.t.trim() && !have.includes(norm(c.t)),
  );
  const extraLis = extra.map((c) => `<li>${m("g", c.t)}</li>`).join("");
  if (plan?.body.length) {
    let h = copied(plan.body, swaps);
    if (extraLis)
      h = h.replace(/<\/ul>(?![\s\S]*<\/ul>)/, `${extraLis}</ul>`) || h;
    if (extraLis && !/<\/ul>/.test(h)) h += `<ul>${extraLis}</ul>`;
    out.push(h);
  } else if (extraLis) out.push(`<ul>${extraLis}</ul>`);
  else
    out.push(
      /api/i.test(me.pattern)
        ? `<ul>${[
            `Design and implement database schema/models for ${name.toLowerCase()}.`,
            `Develop CRUD endpoints (Create, Read, Update, Delete) for ${name.toLowerCase()}.`,
            `Perform integration testing for ${name.toLowerCase()} flows.`,
          ]
            .map((t) => `<li>${m("y", t)}</li>`)
            .join("")}</ul>`
        : `<ul><li>${m("y", "What will be done: <meeting / follow-up / posting>")}</li></ul>`,
    );

  // 4. Acceptance Criteria: same every time
  head("ac");
  const ac = get("ac");
  out.push(
    ac?.body.length
      ? ac.body.map((b) => b.outerHTML).join("")
      : "<p>✅ Task done<br>✅ Feedback / response received <i>(if applicable)</i><br>✅ Next step identified</p>",
  );

  // 5. Progress: from the task itself
  head("progress");
  const rows = progressRows(task, item, db.standups);
  const td = (h: string) => `<td>${h}</td>`;
  out.push(
    `<table><thead><tr><th>Date</th><th>Status</th><th>PIC</th><th>Remarks</th></tr></thead><tbody>${rows
      .map((r) => {
        const st = (Object.keys(STATUS_WORD) as TaskStatus[]).find(
          (k) => STATUS_WORD[k] === r.status,
        );
        const note = r.note
          ? m(r.noteSrc ?? "g", r.note)
          : r.status === "Task Created"
            ? m(
                "y",
                `Task assigned to ${who} for ${name.toLowerCase()} module.`,
              )
            : st && STD[st]
              ? m("y", STD[st]!(name))
              : "";
        return `<tr>${td(m("g", dmy(r.at)))}${td(m("g", r.status))}${td(esc(who))}${td(note)}</tr>`;
      })
      .join("")}</tbody></table>`,
  );

  // 6. Outcome: only once it's done
  head("outcome");
  const oc = get("outcome");
  if (done) {
    const env =
      task?.env && task.env !== "None"
        ? ` ${m("g", `Live on ${task.env}${task.envVersion ? ` (${task.envVersion})` : ""}.`)}`
        : "";
    if (task?.doneNote)
      out.push(
        `<ul><li><b>Result:</b> ${m("g", task.doneNote)}${env}</li><li><b>Next step:</b> ${m("y", "<if any>")}</li></ul>`,
      );
    else if (oc?.body.length && ex?.closed)
      out.push(copied(oc.body, swaps).replace(/<\/li>/, `${env}</li>`));
    else
      out.push(
        `<ul><li><b>Result:</b> ${m("y", `Successfully implemented ${name}.`)}${env}</li><li><b>Next step:</b> ${m("y", "<if any>")}</li></ul>`,
      );
  } else
    out.push(
      `<ul><li><b>Result:</b> &lt;short summary&gt;</li><li><b>Next step:</b> &lt;if any&gt;</li></ul>`,
    );

  return { html: out.join("\n"), base: ex, swaps };
}

/** What gets copied: no colours, no editing marks. */
export function forCopy(html: string) {
  const doc = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html",
  );
  const root = doc.body.firstElementChild!;
  for (const mk of root.querySelectorAll("mark"))
    mk.replaceWith(...mk.childNodes);
  for (const t of root.querySelectorAll("table")) t.setAttribute("border", "1");
  return {
    html: root.innerHTML,
    text: (root as HTMLElement).innerText || root.textContent || "",
  };
}

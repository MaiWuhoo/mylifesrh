"use client";

/**
 * 🤖 Prompt: everything an AI needs to write the OP description from your src,
 * as one block of text you paste into Claude with your source code attached.
 * Nothing is sent anywhere: it's only copied.
 */
import { docLink, dmy, progressRows, subjectParts } from "./opDraft";
import type { Db, OpExample, OpItem, OpSync } from "./types";

export interface PromptOpts {
  focus: string;
  example: OpExample | null;
  facts: boolean;
  standups: boolean;
  useExample: boolean;
}

const TEMPLATE = `1. Link Docmost
2. Description: Purpose / Client / Platform / Objective (bullets)
3. Plan (bullets)
4. Acceptance Criteria: ✅ Task done / ✅ Feedback / response received (if applicable) / ✅ Next step identified
5. Progress: table with columns Date | Status | PIC | Remarks (dates as DD/MM/YYYY)
6. Outcome: Result / Next step`;

export function buildPrompt(item: OpItem, op: OpSync, db: Db, o: PromptOpts) {
  const task = db.tasks.find((t) => t.opId === item.id);
  const project = db.projects.find(
    (p) => p.id === (task?.projectId || op.projectMap[item.project]),
  );
  const name = subjectParts(item.subject).name;
  const done = item.closed || task?.status === "Complete";
  const who = op.me ? `@${op.me}` : "@me";
  const L: string[] = [];

  L.push(
    "# Task",
    "Write the OpenProject description for this work package, from the source code I attached.",
    "Follow my template" +
      (o.useExample && o.example ? " and the example" : "") +
      " exactly: same 6 headings, same style, English, short bullets.",
    "Only write what the code shows. If something isn't in the code, keep the <placeholder>.",
    "Reply with the description only, in markdown: plain headings like `### 1. Link Docmost` (no bold in headings), `*` bullets, and the Progress table as a markdown table.",
    "",
    "# Work package",
    `OP #${item.id} · ${item.subject}`,
    `Project: ${project ? project.fullName || project.name : item.project} · Status: ${item.status}`,
  );
  if (o.focus.trim())
    L.push(`Focus on: ${o.focus.trim()} (ignore other modules)`);
  else if (name) L.push(`Focus on the code for: ${name}`);

  if (o.facts) {
    L.push("", "# Facts from my tracker (use these as they are)");
    const link = docLink(task, project, name);
    L.push(
      `Link Docmost: ${link || "<Insert documentation link (if applicable)>"}`,
    );
    const checks = (task?.checklist ?? []).filter((c) => c.t.trim());
    if (checks.length)
      L.push(
        "Checklist: " +
          checks
            .map(
              (c) =>
                `${c.done ? "✓" : "☐"} ${c.t}${c.done && c.doneAt ? ` (${dmy(c.doneAt)})` : ""}`,
            )
            .join(" · "),
      );
    if (task?.notes?.trim())
      L.push(
        `My notes: ${task.notes.trim().replace(/\s+/g, " ").slice(0, 600)}`,
      );
    const rows = progressRows(task, item, o.standups ? db.standups : []);
    L.push("Progress rows (Date | Status | PIC | Remarks):");
    for (const r of rows)
      L.push(
        `${dmy(r.at)} | ${r.status} | ${who} | ${r.note ? `stand-up: "${r.note}"` : "(write a short remark from the code)"}`,
      );
    if (task?.env && task.env !== "None")
      L.push(
        `Deployed: ${task.env}${task.envVersion ? ` ${task.envVersion}` : ""}`,
      );
    if (task?.doneNote?.trim()) L.push(`Done note: ${task.doneNote.trim()}`);
    L.push(
      done
        ? "Outcome: it's complete, write Result and Next step."
        : "Outcome: not complete yet, keep <short summary> and <if any>.",
    );
  }

  L.push("", "# My template", TEMPLATE);

  if (o.useExample && o.example) {
    L.push(
      "",
      `# Example of how I write it (#${o.example.id} ${o.example.subject})`,
      o.example.raw
        // keep <placeholders> (stored as \<…\> or &lt;…&gt;) while tags go
        .replace(/\\<|&lt;/g, "\u2039")
        .replace(/\\>|&gt;/g, "\u203a")
        // OP's HTML table → a markdown table the AI reads easily
        .replace(/<\/?(figure|thead|tbody)[^>]*>/gi, "")
        .replace(/<tr[^>]*>/gi, "\n| ")
        .replace(/<\/t[dh]>/gi, " | ")
        .replace(/<[^>]+>/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/\u2039/g, "<")
        .replace(/\u203a/g, ">")
        .replace(/\\([.*_#[\]()-])/g, "$1")
        .trim(),
    );
  }
  return L.join("\n");
}

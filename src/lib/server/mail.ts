import "server-only";
import nodemailer from "nodemailer";

/** SMTP settings from environment variables. Gmail by default (needs an App Password). */
export function mailEnv() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  return {
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    user,
    pass,
    from: process.env.MAIL_FROM || `OrvexaPath <${user}>`,
  };
}

export async function sendMail(
  to: string,
  subject: string,
  html: string,
  text: string,
  replyTo?: string,
) {
  const env = mailEnv();
  if (!env) throw new Error("Email is not set up");
  const t = nodemailer.createTransport({
    host: env.host,
    port: env.port,
    secure: env.secure,
    auth: { user: env.user, pass: env.pass },
  });
  await t.sendMail({ from: env.from, to, subject, html, text, replyTo });
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const fmtDate = (d?: string) => {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

/** Simple, email-client-safe layout (tables + inline styles). */
function layout(opts: {
  preheader: string;
  heading: string;
  rows: [string, string][];
  body: string;
  button?: { label: string; href: string };
  footer: string;
}) {
  const rows = opts.rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#6b6889;font-size:13px;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;color:#1e1b3a;font-size:14px">${esc(v)}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f5faf9;font-family:Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5faf9;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3efec;border-radius:16px;overflow:hidden">
<tr><td style="background:#1e1b3a;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:bold">Orvexa<span style="color:#2dd4bf">Path</span> <span style="color:#b8b3d6;font-size:12px;font-weight:normal">Intern Portal</span></td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 14px;font-size:20px;color:#1e1b3a">${esc(opts.heading)}</h1>
${rows ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:14px">${rows}</table>` : ""}
${opts.body}
${opts.button ? `<p style="margin:22px 0 4px"><a href="${esc(opts.button.href)}" style="display:inline-block;background:#0d9488;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 20px;border-radius:10px">${esc(opts.button.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #eef2f1;color:#8a87a6;font-size:12px">${esc(opts.footer)}</td></tr>
</table></td></tr></table></body></html>`;
}
const para = (s: string) =>
  s
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#3b3760;white-space:pre-line">${esc(s)}</p>`
    : "";
const box = (label: string, s: string, tone: "teal" | "red" | "green") => {
  const c = {
    teal: ["#e6f6f2", "#115e59"],
    red: ["#fef2f2", "#991b1b"],
    green: ["#f0fdf4", "#166534"],
  }[tone];
  return s
    ? `<div style="background:${c[0]};border-radius:12px;padding:12px 14px;margin:0 0 12px"><div style="font-size:11px;font-weight:bold;letter-spacing:.08em;color:${c[1]}">${esc(label)}</div><div style="font-size:14px;line-height:1.55;color:#1e1b3a;white-space:pre-line;margin-top:4px">${esc(s)}</div></div>`
    : "";
};

export interface NotifyInput {
  kind: "assigned" | "review" | "note" | "test" | "submitted";
  to: string;
  internName?: string;
  mentorName?: string;
  title?: string;
  project?: string;
  module?: string;
  due?: string;
  priority?: string;
  description?: string;
  checklist?: string[];
  result?: "complete" | "sent_back";
  quality?: string;
  comment?: string;
  note?: string;
  /** submitted: when it was handed in, and what the intern added */
  submittedAt?: string;
  internNotes?: string;
  internLinks?: { type: string; url: string }[];
  checklistDone?: string;
}

/** Builds subject, HTML and plain text for each kind of notification. */
export function buildMail(n: NotifyInput, link: string) {
  const hi = `Hi ${n.internName || "there"},`;
  const from = n.mentorName || "Your mentor";
  const footer = `Sent by ${from} from OrvexaPath. Reply to this email to answer.`;
  if (n.kind === "assigned") {
    const due = fmtDate(n.due);
    const list = (n.checklist ?? []).filter(Boolean).slice(0, 12);
    const html = layout({
      preheader: `New task${due ? `, due ${due}` : ""}: ${n.title}`,
      heading: n.title || "New task",
      rows: [
        ["Project", [n.project, n.module].filter(Boolean).join(" › ")],
        ["Due", due],
        ["Priority", n.priority || ""],
      ],
      body:
        para(`${hi}\n${from} assigned you a new task.`) +
        para(n.description || "") +
        (list.length
          ? `<p style="margin:0 0 6px;font-size:13px;font-weight:bold;color:#1e1b3a">Checklist</p><ul style="margin:0 0 12px;padding-left:20px;color:#3b3760;font-size:14px;line-height:1.6">${list.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>`
          : ""),
      button: { label: "Open in OrvexaPath", href: link },
      footer,
    });
    const text = [
      hi,
      `${from} assigned you a new task: ${n.title}`,
      n.project &&
        `Project: ${[n.project, n.module].filter(Boolean).join(" > ")}`,
      due && `Due: ${due}`,
      n.priority && `Priority: ${n.priority}`,
      n.description,
      list.length ? `Checklist:\n${list.map((c) => `- ${c}`).join("\n")}` : "",
      `Open: ${link}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    return {
      subject: `New task: ${n.title}${due ? ` (due ${due})` : ""}`,
      html,
      text,
    };
  }
  if (n.kind === "review") {
    const ok = n.result === "complete";
    const html = layout({
      preheader: ok
        ? `${n.title} is complete`
        : `${n.title} needs a few changes`,
      heading: ok ? "Task marked complete ✓" : "Task sent back for changes",
      rows: [
        ["Task", n.title || ""],
        ["Quality", ok ? n.quality || "" : ""],
      ],
      body:
        para(
          `${hi}\n${ok ? `${from} reviewed your work and marked it complete. Well done!` : `${from} reviewed your work and sent it back. It is In Progress again on your board.`}`,
        ) +
        box(
          ok ? "COMMENT" : "WHAT TO FIX",
          n.comment || "",
          ok ? "green" : "red",
        ),
      button: { label: ok ? "See your tasks" : "Open the task", href: link },
      footer,
    });
    const text = [
      hi,
      ok
        ? `${from} marked "${n.title}" complete${n.quality ? ` (${n.quality})` : ""}.`
        : `${from} sent "${n.title}" back. It is In Progress again.`,
      n.comment ? `${ok ? "Comment" : "What to fix"}: ${n.comment}` : "",
      `Open: ${link}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    return {
      subject: ok ? `✓ Complete: ${n.title}` : `Changes needed: ${n.title}`,
      html,
      text,
    };
  }
  if (n.kind === "submitted") {
    const due = fmtDate(n.due);
    const handed = n.submittedAt ? n.submittedAt.slice(0, 10) : "";
    const timing = !n.due
      ? ""
      : handed && handed > n.due
        ? `Late (due ${due})`
        : `On time (due ${due})`;
    const links = (n.internLinks ?? [])
      .filter((l) => /^https?:\/\//i.test(l.url))
      .slice(0, 8);
    const html = layout({
      preheader: `${n.internName} submitted "${n.title}" for review`,
      heading: `${n.internName || "Your intern"} submitted a task for review`,
      rows: [
        ["Task", n.title || ""],
        ["Project", [n.project, n.module].filter(Boolean).join(" › ")],
        ["Timing", timing],
        ["Checklist", n.checklistDone || ""],
      ],
      body:
        box(
          `${(n.internName || "INTERN").toUpperCase()}'S NOTES`,
          n.internNotes || "",
          "teal",
        ) +
        (links.length
          ? `<p style="margin:0 0 6px;font-size:13px;font-weight:bold;color:#1e1b3a">Links they added</p><ul style="margin:0 0 12px;padding-left:20px;font-size:14px;line-height:1.6">${links.map((l) => `<li><a href="${esc(l.url)}" style="color:#0f766e">${esc(l.type)}: ${esc(l.url.replace(/^https?:\/\//, ""))}</a></li>`).join("")}</ul>`
          : ""),
      button: { label: "Review now", href: link },
      footer:
        "Sent by OrvexaPath because an intern submitted work. Turn it off per intern in Portal access.",
    });
    const text = [
      `${n.internName} submitted "${n.title}" for review.`,
      timing,
      n.internNotes ? `Notes: ${n.internNotes}` : "",
      links.length
        ? `Links:\n${links.map((l) => `- ${l.url}`).join("\n")}`
        : "",
      `Review: ${link}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    return { subject: `For review: ${n.title} (${n.internName})`, html, text };
  }
  if (n.kind === "note") {
    const html = layout({
      preheader: (n.note || "").slice(0, 90),
      heading: `A note from ${from}`,
      rows: [],
      body: para(hi) + box("NOTE", n.note || "", "teal"),
      button: { label: "Open OrvexaPath", href: link },
      footer,
    });
    return {
      subject: `A note from ${from}`,
      html,
      text: [hi, n.note, `Open: ${link}`].filter(Boolean).join("\n\n"),
    };
  }
  const html = layout({
    preheader: "Email from OrvexaPath works",
    heading: "Email is working ✓",
    rows: [],
    body: para(
      "This is a test from OrvexaPath. Interns will get emails like this when you assign a task, review their work or send a note.",
    ),
    button: { label: "Open OrvexaPath", href: link },
    footer: "Test email",
  });
  return {
    subject: "OrvexaPath: test email",
    html,
    text: `Email from OrvexaPath works.\n\n${link}`,
  };
}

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
  /** Header label; the mentor's own emails say Mentor Workspace. */
  label?: string;
  /** Button colour (teal for interns, pink for you). */
  accent?: string;
  /** Extra HTML under the button. */
  after?: string;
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
<tr><td style="background:#1e1b3a;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:bold">Orvexa<span style="color:#2dd4bf">Path</span> <span style="color:#b8b3d6;font-size:12px;font-weight:normal">${esc(opts.label ?? "Intern Portal")}</span></td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 14px;font-size:20px;color:#1e1b3a">${esc(opts.heading)}</h1>
${rows ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:14px">${rows}</table>` : ""}
${opts.body}
${opts.button ? `<p style="margin:22px 0 4px"><a href="${esc(opts.button.href)}" style="display:inline-block;background:${opts.accent ?? "#0d9488"};color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 20px;border-radius:10px">${esc(opts.button.label)}</a></p>` : ""}
${opts.after ?? ""}
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #eef2f1;color:#8a87a6;font-size:12px">${esc(opts.footer)}</td></tr>
</table></td></tr></table></body></html>`;
}
const para = (s: string) =>
  s
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#3b3760;white-space:pre-line">${esc(s)}</p>`
    : "";
const box = (
  label: string,
  s: string,
  tone: "teal" | "red" | "green" | "amber",
) => {
  const c = {
    teal: ["#e6f6f2", "#115e59"],
    amber: ["#fffbeb", "#92400e"],
    red: ["#fef2f2", "#991b1b"],
    green: ["#f0fdf4", "#166534"],
  }[tone];
  return s
    ? `<div style="background:${c[0]};border-radius:12px;padding:12px 14px;margin:0 0 12px"><div style="font-size:11px;font-weight:bold;letter-spacing:.08em;color:${c[1]}">${esc(label)}</div><div style="font-size:14px;line-height:1.55;color:#1e1b3a;white-space:pre-line;margin-top:4px">${esc(s)}</div></div>`
    : "";
};

export interface NotifyInput {
  kind: "assigned" | "review" | "note" | "link" | "test" | "submitted";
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
  if (n.kind === "link") {
    const html = layout({
      preheader: `New link: ${n.title || ""}`.slice(0, 90),
      heading: `${from} shared a link`,
      rows: [],
      body:
        para(hi) +
        box(
          n.title || "Link",
          n.description || "Open Links in your portal to see it.",
          "teal",
        ),
      button: { label: "Open Links", href: link },
      footer,
    });
    return {
      subject: `New link from ${from}: ${n.title || ""}`,
      html,
      text: [
        hi,
        `${from} shared a link: ${n.title || ""}`,
        n.description,
        `Open: ${link}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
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

/** Monday email to you: the weekly report is filled in and waiting for review. */
export function reportMail(r: {
  week: number;
  range: string;
  meeting: string;
  done: number;
  planned: number;
  blockers: number;
  priorities: number;
  link: string;
}) {
  const meet = fmtDate(r.meeting);
  const subject = `Week ${r.week} report is ready to review`;
  const html = layout({
    preheader: `Filled in from your tasks for ${meet}. ${r.done} done, ${r.planned} planned, ${r.blockers} blockers.`,
    heading: `Your Week ${r.week} report is ready`,
    label: "Mentor Workspace",
    accent: "#db2777",
    rows: [
      ["Week", `${r.week} · ${r.range}`],
      ["Meeting", meet],
      ["Done last week", String(r.done)],
      ["Planned this week", String(r.planned)],
      ["Priorities", String(r.priorities)],
      ["Issues / blockers", String(r.blockers)],
    ],
    body: para(
      "It was filled in from your tasks this morning. Check it, fill in the blanks (Action, manpower needs), then mark it checked before your meeting.",
    ),
    button: { label: "Review report", href: r.link },
    footer: "Sent by OrvexaPath every Monday at 8:30 AM.",
  });
  const text = [
    `Your Week ${r.week} report is ready (${r.range}).`,
    `Meeting: ${meet}`,
    `Done last week: ${r.done} · Planned: ${r.planned} · Priorities: ${r.priorities} · Blockers: ${r.blockers}`,
    "",
    `Review it: ${r.link}`,
  ].join("\n");
  return { subject, html, text };
}

export interface ReminderTask {
  title: string;
  project: string;
  module: string;
  due: string;
  priority: string;
  status: string;
  /** Checklist items not done yet. */
  left: string[];
  checklist: string;
  /** Your latest comment on the task. */
  lastComment: string;
  /** Days past the due date (0 = due today). */
  late: number;
  link: string;
}

/** Morning email to an intern: tasks due today, or tasks past their due date. */
export function reminderMail(r: {
  kind: "due" | "over";
  name: string;
  mentor: string;
  tasks: ReminderTask[];
}) {
  const [t, ...more] = r.tasks;
  const due = r.kind === "due";
  const lateTxt = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  const subject = due
    ? `Due today: ${t.title}${more.length ? ` (+${more.length} more)` : ""}`
    : `Overdue: ${t.title}${more.length ? ` (+${more.length} more)` : ""}`;
  const heading = due
    ? `${t.title} is due today`
    : `${t.title} is ${lateTxt(t.late)} overdue`;
  const chip = due
    ? `<span style="display:inline-block;border-radius:99px;padding:3px 10px;font-size:11px;font-weight:bold;letter-spacing:.06em;background:#fef3c7;color:#92400e">DUE TODAY</span>`
    : `<span style="display:inline-block;border-radius:99px;padding:3px 10px;font-size:11px;font-weight:bold;letter-spacing:.06em;background:#fee2e2;color:#991b1b">OVERDUE</span>`;
  const intro = due
    ? `Hi ${r.name}, this task is due today. When it's done, send it for review in your portal. If you need more time, ask for an extension before the day ends.`
    : `Hi ${r.name}, this task is past its due date. Finish it and send it for review, or ask for an extension and tell ${r.mentor} what's holding it up.`;
  const note = due
    ? t.left.length
      ? box(
          "STILL TO DO ON THE CHECKLIST",
          t.left.slice(0, 6).join(", "),
          "amber",
        )
      : ""
    : t.lastComment
      ? box(`LAST COMMENT FROM ${r.mentor.toUpperCase()}`, t.lastComment, "red")
      : box("OVERDUE", `Was due ${fmtDate(t.due)}.`, "red");
  const others = more.length
    ? `<div style="border:1px dashed #cfe9e3;border-radius:12px;padding:10px 14px;margin:0 0 12px;font-size:13px;line-height:1.6;color:#4b4769">${due ? "Also due today" : "Also overdue"}:<br>${more
        .map(
          (x) =>
            `• <a href="${esc(x.link)}" style="color:#0d9488;font-weight:bold">${esc(x.title)}</a>${x.project ? ` (${esc(x.project)})` : ""}${due ? "" : ` · ${lateTxt(x.late)}`}`,
        )
        .join("<br>")}</div>`
    : "";
  const ext = `<p style="margin:10px 0 0;font-size:13px"><a href="${esc(t.link)}" style="color:#0d9488;font-weight:bold">Request extension</a></p>`;
  const html = layout({
    preheader: due
      ? `Due today · ${t.title}${t.project ? ` (${t.project})` : ""}. Send it for review or ask for more time.`
      : `Overdue by ${lateTxt(t.late)} · ${t.title}${t.project ? ` (${t.project})` : ""}.`,
    heading,
    rows: [
      ["Project", t.project],
      ["Module", t.module],
      [
        due ? "Due" : "Was due",
        due
          ? `Today, ${fmtDate(t.due)}`
          : `${fmtDate(t.due)} (${lateTxt(t.late)} ago)`,
      ],
      ["Priority", t.priority],
      [
        "Status",
        [t.status, t.checklist && `checklist ${t.checklist}`]
          .filter(Boolean)
          .join(" · "),
      ],
    ],
    body:
      chip.replace("<span", '<div style="margin:-6px 0 12px"><span') +
      "</div>" +
      para(intro) +
      note +
      others,
    button: { label: "Open task", href: t.link },
    footer: due
      ? `Sent by OrvexaPath at 8:00 AM on the day a task is due. Questions? Ask ${r.mentor} in the task's comments.`
      : "Sent the day after the due date, then every 3 days while it stays open. It stops when you send it for review, it's completed, or you ask for an extension.",
    after: ext,
  });
  const text = [
    heading,
    "",
    intro,
    "",
    ...r.tasks.map(
      (x) =>
        `- ${x.title}${x.project ? ` (${x.project})` : ""}: ${due ? "due today" : `${lateTxt(x.late)} overdue`} · ${x.link}`,
    ),
  ].join("\n");
  return { subject, html, text };
}

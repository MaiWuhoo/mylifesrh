import { mentorEmails, requireMentor, verifyToken } from "@/lib/server/auth";
import { getDocAs } from "@/lib/server/firestoreRest";
import {
  buildMail,
  mailEnv,
  sendMail,
  type NotifyInput,
} from "@/lib/server/mail";

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const str = (v: unknown, max = 2000) =>
  typeof v === "string" ? v.slice(0, max) : undefined;

/** Is email set up? (mentor only) */
export async function GET(req: Request) {
  const user = await requireMentor(req);
  if (user instanceof Response) return user;
  const env = mailEnv();
  return Response.json({ configured: !!env, from: env?.from ?? null });
}

/** Sends one notification email. You: to an intern (or a test to yourself). An intern: only "submitted", to you. */
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  if (b.kind === "submitted") return internSubmitted(req, b);

  const user = await requireMentor(req);
  if (user instanceof Response) return user;
  if (!mailEnv())
    return Response.json(
      {
        error:
          "Email is not set up. Add SMTP_USER and SMTP_PASS (see EMAIL-SETUP.md).",
      },
      { status: 501 },
    );
  const kind = b.kind;
  if (
    kind !== "assigned" &&
    kind !== "review" &&
    kind !== "note" &&
    kind !== "link" &&
    kind !== "test"
  )
    return Response.json({ error: "Unknown kind" }, { status: 400 });
  const to =
    kind === "test" ? user.email : (str(b.to, 200)?.trim().toLowerCase() ?? "");
  if (!EMAIL.test(to))
    return Response.json(
      { error: "Not a valid email address" },
      { status: 400 },
    );

  const n: NotifyInput = {
    kind,
    to,
    internName: str(b.internName, 80),
    mentorName: str(b.mentorName, 80),
    title: str(b.title, 200),
    project: str(b.project, 120),
    module: str(b.module, 160),
    due: str(b.due, 10),
    priority: str(b.priority, 20),
    description: str(b.description, 3000),
    checklist: Array.isArray(b.checklist)
      ? b.checklist.map((c) => str(c, 200) ?? "").filter(Boolean)
      : [],
    result:
      b.result === "complete" || b.result === "sent_back"
        ? b.result
        : undefined,
    quality: str(b.quality, 30),
    comment: str(b.comment, 3000),
    note: str(b.note, 3000),
  };
  // links always point to this OrvexaPath, never to an address from the request body
  const origin = new URL(req.url).origin;
  const taskId = str(b.taskId, 60)?.replace(/[^A-Za-z0-9_-]/g, "");
  const link = taskId
    ? `${origin}/portal/tasks?task=${taskId}`
    : kind === "link"
      ? `${origin}/portal/links`
      : `${origin}/portal`;
  const m = buildMail(n, link);
  try {
    await sendMail(to, m.subject, m.html, m.text, user.email);
    return Response.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Send failed";
    return Response.json(
      {
        error: /auth|credential|535|534/i.test(msg)
          ? "The email login was refused. Check SMTP_USER and the App Password."
          : msg,
      },
      { status: 502 },
    );
  }
}

/* ---------------------- intern → you: "submitted for review" ---------------------- */
type Access = {
  mentorUid?: string;
  mentorEmail?: string;
  internId?: string;
  name?: string;
  status?: string;
  notifyMentor?: boolean;
  endsAt?: string;
};
type TaskDoc = {
  title?: string;
  status?: string;
  internId?: string;
  projectId?: string | null;
  subId?: string | null;
  dueDate?: string | null;
  submittedAt?: string | null;
  internNotes?: string;
  internLinks?: { type: string; url: string }[];
  checklist?: { done: boolean }[];
};
type View = {
  mentorName?: string;
  projects?: {
    id: string;
    name: string;
    modules?: { name: string; subs?: { id: string; name: string }[] }[];
  }[];
};
const sent = new Set<string>(); // one email per hand-in (task + submittedAt), per server instance

async function internSubmitted(req: Request, b: Record<string, unknown>) {
  const who = await verifyToken(req);
  if (who instanceof Response) return who;
  if (!mailEnv())
    return Response.json({ ok: false, skipped: "email not set up" });
  const taskId = (str(b.taskId, 60) ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!taskId) return Response.json({ error: "Bad request" }, { status: 400 });

  // Everything below is read with the intern's own token, so Firestore rules decide what they can see.
  const access = await getDocAs<Access>(
    who.token,
    `portalAccess/${who.email}`,
  ).catch(() => null);
  if (
    !access ||
    access.status !== "active" ||
    !access.mentorUid ||
    !access.internId
  )
    return Response.json({ error: "No portal access" }, { status: 403 });
  if (access.endsAt && Date.parse(access.endsAt) < Date.now())
    return Response.json({ error: "Access ended" }, { status: 403 });
  if (access.notifyMentor === false)
    return Response.json({ ok: true, skipped: "turned off" });
  const task = await getDocAs<TaskDoc>(
    who.token,
    `users/${access.mentorUid}/tasks/${taskId}`,
  ).catch(() => null);
  if (!task || task.internId !== access.internId || task.status !== "In Review")
    return Response.json(
      { error: "Task is not waiting for review" },
      { status: 409 },
    );

  const key = `${taskId}:${task.submittedAt ?? ""}`;
  if (sent.has(key))
    return Response.json({ ok: true, skipped: "already sent" });

  // the recipient is always you: the email your app stored, and only if it is on the allowed list
  const list = mentorEmails();
  const to =
    access.mentorEmail && list.includes(access.mentorEmail.toLowerCase())
      ? access.mentorEmail
      : list[0];
  if (!to) return Response.json({ ok: true, skipped: "no mentor email" });

  const view = await getDocAs<View>(
    who.token,
    `users/${access.mentorUid}/portals/${access.internId}`,
  ).catch(() => null);
  const p = view?.projects?.find((x) => x.id === task.projectId);
  let modName = "";
  for (const m of p?.modules ?? []) {
    const s = m.subs?.find((x) => x.id === task.subId);
    if (s) modName = s.name ? `${m.name} › ${s.name}` : m.name;
  }
  const ck = task.checklist ?? [];
  const origin = new URL(req.url).origin;
  const m = buildMail(
    {
      kind: "submitted",
      to,
      internName: access.name,
      title: task.title,
      project: p?.name,
      module: modName,
      due: task.dueDate ?? undefined,
      submittedAt: task.submittedAt ?? undefined,
      internNotes: task.internNotes?.slice(0, 3000),
      internLinks: (task.internLinks ?? []).slice(0, 8),
      checklistDone: ck.length
        ? `${ck.filter((c) => c.done).length} of ${ck.length} ticked`
        : "",
    },
    `${origin}/interns/review/${taskId}`,
  );
  try {
    await sendMail(to, m.subject, m.html, m.text, who.email);
    sent.add(key);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 502 });
  }
}

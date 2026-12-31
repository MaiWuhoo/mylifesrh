"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";

import { Badge, Card, Empty, inputCls, PageHead } from "@/components/ui";
import {
  daysBetween,
  fmt,
  safeUrl,
  shortName,
  subLabel,
  today,
  uid,
} from "@/lib/format";
import { C } from "@/lib/styles";
import {
  internEmail,
  mentorDisplayName,
  notifyMessage,
  sendNotify,
} from "@/lib/notify";
import { QUALITIES, type Quality, type TaskComment } from "@/lib/types";
import { useTaskActions } from "@/components/tasks";

const when = (iso: string) => {
  const d = new Date(iso);
  const day = iso.slice(0, 10);
  const time = d.toLocaleTimeString("en-GB", {
    hour: "numeric",
    minute: "2-digit",
  });
  return day === today()
    ? `today, ${time}`
    : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${time}`;
};
const QCLS: Record<string, string> = {
  Excellent: "bg-green-100 text-green-800",
  Good: "bg-violet-100 text-violet-800",
  "Needs work": "bg-amber-100 text-amber-800",
};

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { db, patch } = useData();
  const { toast } = useUi();
  const { openTask } = useTaskActions();
  const [q, setQ] = useState<Quality>("Good");
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<"" | "done" | "back">("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [notify, setNotify] = useState(true);
  const { user } = useAuth();

  const t = db.tasks.find((x) => x.id === id);
  if (!t)
    return (
      <Card>
        <Empty>
          Task not found.{" "}
          <Link href="/interns" className="underline">
            Back to interns
          </Link>
        </Empty>
      </Card>
    );
  const it = db.interns.find((x) => x.id === t.internId);
  const p = db.projects.find((x) => x.id === t.projectId);
  const name = it ? shortName(it) : "the intern";
  const sub = subLabel(db.projects, t);
  const ck = t.checklist ?? [];
  const comments = t.comments ?? [];
  const waiting = db.tasks
    .filter((x) => x.status === "In Review" && x.internId && x.id !== t.id)
    .sort((a, b) => (a.submittedAt || "").localeCompare(b.submittedAt || ""));
  const next = waiting[0];
  const submittedDay = (t.submittedAt || "").slice(0, 10);
  const late = !!t.dueDate && !!submittedDay && submittedDay > t.dueDate;
  const timing = !t.dueDate
    ? "No due date"
    : late
      ? `Late · ${daysBetween(t.dueDate, submittedDay)} day(s) after due date`
      : submittedDay
        ? "On time"
        : `Due ${fmt(t.dueDate)}`;

  const to = it ? internEmail(it) : "";
  /** Emails the intern about the decision when the box is ticked; returns the toast text. */
  const emailDecision = async (
    result: "complete" | "sent_back",
    text: string,
    fallback: string,
  ) => {
    if (!notify || !to || !it) return fallback;
    const r = await sendNotify({
      kind: "review",
      to,
      taskId: t.id,
      internName: name,
      mentorName: mentorDisplayName(user?.name),
      title: t.title,
      result,
      quality: result === "complete" ? q : null,
      comment: text,
    });
    if (r.ok)
      await patch("tasks", t.id, { emailedAt: new Date().toISOString() });
    return r.ok ? `${fallback} · emailed ${name}` : notifyMessage(r, name);
  };
  const addComment = (txt: string): TaskComment[] =>
    txt.trim()
      ? [
          ...comments,
          {
            id: uid(),
            by: "mentor",
            t: txt.trim(),
            at: new Date().toISOString(),
          },
        ]
      : comments;

  const approve = async () => {
    setBusy(true);
    const text = comment.trim();
    await patch("tasks", t.id, {
      status: "Complete",
      completedAt: today(),
      quality: q,
      comments: addComment(comment),
    });
    const note = await emailDecision("complete", text, "Marked complete");
    setBusy(false);
    setResult("done");
    setMsg(
      `Marked complete as ${q}. ${late ? "It counts as late." : t.dueDate ? "It counts as on time." : ""}`,
    );
    setComment("");
    toast(note);
  };
  const sendBack = async () => {
    if (!comment.trim()) {
      setErr(`Tell ${name} what to fix before sending it back.`);
      return;
    }
    setErr("");
    setBusy(true);
    const text = comment.trim();
    await patch("tasks", t.id, {
      status: "In Progress",
      submittedAt: null,
      completedAt: null,
      sentBack: (t.sentBack ?? 0) + 1,
      returnedAt: today(),
      comments: addComment(comment),
    });
    const note = await emailDecision("sent_back", text, "Sent back");
    setBusy(false);
    setResult("back");
    setMsg(`Sent back. The task is In Progress again on ${name}'s board.`);
    setComment("");
    toast(note);
  };
  const postReply = async () => {
    if (!reply.trim()) return;
    await patch("tasks", t.id, { comments: addComment(reply) });
    setReply("");
  };

  return (
    <div className="space-y-5">
      <PageHead
        title={t.title}
        crumb={
          <>
            <Link href="/interns" className="hover:underline">
              Interns
            </Link>
            {it && (
              <>
                {" "}
                <span className="text-[#c4bfe3]">/</span>{" "}
                <Link href={`/interns/${it.id}`} className="hover:underline">
                  {name}
                </Link>
              </>
            )}{" "}
            <span className="text-[#c4bfe3]">/</span>{" "}
            <b className="text-[#1e1b3a]">Review</b>
          </>
        }
        sub={[
          p?.name,
          sub,
          t.createdAt ? `assigned ${fmt(t.createdAt.slice(0, 10))}` : "",
          t.submittedAt ? `submitted ${when(t.submittedAt)}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        below={
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={C.status[t.status]}>{t.status}</Badge>
            <Badge className={C.prio[t.priority]}>{t.priority}</Badge>
            <Badge
              className={
                late ? "bg-red-100 text-red-800" : "bg-white text-[#4b4769]"
              }
            >
              {timing}
            </Badge>
            {(t.sentBack ?? 0) > 0 && (
              <Badge className="bg-red-50 text-red-700">
                Sent back {t.sentBack}×
              </Badge>
            )}
            {t.quality && (
              <Badge className={QCLS[t.quality]}>Quality: {t.quality}</Badge>
            )}
          </div>
        }
      >
        <button
          onClick={() => openTask(t)}
          className="min-h-[40px] rounded-xl bg-white px-3.5 text-sm font-medium text-pink-700 ring-1 ring-pink-200 hover:bg-pink-50"
        >
          Edit task
        </button>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Card className="p-5">
            <p className="text-xs font-semibold tracking-wider text-slate-500">
              DESCRIPTION &amp; NOTES
            </p>
            <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#3b3760]">
              {t.notes || <span className="text-slate-400">No notes.</span>}
            </p>
            {t.internNotes && (
              <div className="mt-4 rounded-xl bg-[#e6f6f2] px-4 py-3">
                <p className="text-xs font-semibold tracking-wider text-teal-800">
                  {name.toUpperCase()}&apos;S NOTES
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-[#1e1b3a]">
                  {t.internNotes}
                </p>
              </div>
            )}
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wider text-slate-500">
                  CHECKLIST · {ck.filter((c) => c.done).length} / {ck.length}
                </p>
                {ck.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {ck.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <span
                          className={`flex h-5 w-5 flex-none items-center justify-center rounded-md text-xs font-bold ${c.done ? "bg-green-100 text-green-700" : "bg-[#f4f2f8] text-slate-400"}`}
                        >
                          {c.done ? "✓" : ""}
                        </span>
                        <span className={c.done ? "" : "text-slate-500"}>
                          {c.t}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">No checklist.</p>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wider text-slate-500">
                  LINKS
                </p>
                {t.links.length || t.internLinks?.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {[
                      ...t.links,
                      ...(t.internLinks ?? []).map((l) => ({
                        ...l,
                        type: `${l.type} · ${name}`,
                      })),
                    ].map((l, n) => (
                      <li key={n}>
                        <a
                          href={safeUrl(l.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 rounded-lg bg-[#faf8fc] px-3 py-2 text-sm hover:bg-pink-50"
                        >
                          <span className="font-medium">{l.type}</span>
                          <span className="min-w-0 flex-1 truncate text-xs text-slate-500">
                            {l.url.replace(/^https?:\/\//, "")}
                          </span>
                          ↗
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">No links.</p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-lg font-semibold">Comments</h2>
            {comments.length ? (
              <ul className="space-y-2">
                {comments.map((m) => {
                  const mine = m.by === "mentor";
                  const who = mine
                    ? "You"
                    : shortName(
                        db.interns.find((i) => i.id === m.by) ?? {
                          name: "Intern",
                        },
                      );
                  return (
                    <li
                      key={m.id}
                      className={`rounded-xl px-3.5 py-2.5 ${mine ? "ml-10 bg-[#fdf2f8]" : "mr-10 bg-[#f4f2f8]"}`}
                    >
                      <span className="block text-[11px] text-slate-500">
                        {who} · {when(m.at)}
                      </span>
                      <span className="whitespace-pre-line text-sm">{m.t}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">No comments yet.</p>
            )}
            <div className="mt-3 flex gap-2">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    postReply();
                  }
                }}
                placeholder={`Write to ${name}…`}
                aria-label="New comment"
                className={`${inputCls} min-w-0 flex-1`}
              />
              <button
                onClick={postReply}
                className="min-h-[40px] rounded-xl bg-[#1e1b3a] px-4 text-sm font-medium text-white"
              >
                Send
              </button>
            </div>
          </Card>
        </div>

        <aside className="space-y-3">
          <Card className="space-y-4 p-5">
            <h2 className="text-lg font-semibold">Your decision</h2>
            {t.status === "In Review" && !result ? (
              <>
                <div>
                  <span className="mb-1.5 block text-[13px] text-[#4b4769]">
                    Quality (goes into the HR summary)
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Quality"
                    className="flex gap-2"
                  >
                    {QUALITIES.map((x) => (
                      <button
                        key={x}
                        role="radio"
                        aria-checked={q === x}
                        onClick={() => setQ(x)}
                        className={`min-h-[42px] flex-1 rounded-[10px] border text-[13px] font-semibold ${q === x ? "border-violet-700 bg-violet-100 text-violet-800" : "border-[#ece6f0] bg-white text-[#4b4769] hover:bg-pink-50"}`}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] text-[#4b4769]">
                    Comment to {name}
                  </span>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => {
                      setComment(e.target.value);
                      setErr("");
                    }}
                    placeholder="Optional for Complete, needed for Send back"
                    className={inputCls}
                  />
                </label>
                {err && (
                  <p className="text-sm text-red-600" role="alert">
                    {err}
                  </p>
                )}
                {it && (
                  <label
                    className={`flex items-start gap-2.5 text-sm ${to ? "cursor-pointer" : "opacity-60"}`}
                  >
                    <input
                      type="checkbox"
                      checked={notify && !!to}
                      disabled={!to}
                      onChange={(e) => setNotify(e.target.checked)}
                      className="mt-0.5 h-4 w-4 flex-none accent-pink-600"
                    />
                    <span>
                      Email {name} about this
                      {!to && (
                        <span className="block text-xs text-slate-500">
                          No email on their profile
                        </span>
                      )}
                    </span>
                  </label>
                )}
                <button
                  disabled={busy}
                  onClick={approve}
                  className="min-h-[46px] w-full rounded-xl bg-green-600 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                >
                  ✓ Mark complete
                </button>
                <button
                  disabled={busy}
                  onClick={sendBack}
                  className="min-h-[46px] w-full rounded-xl border border-red-200 bg-white text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  ↩ Send back to {name}
                </button>
              </>
            ) : result ? (
              <p
                className={`rounded-xl px-3.5 py-3 text-sm leading-relaxed ${result === "done" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
                role="status"
              >
                {msg}
              </p>
            ) : (
              <p className="text-sm text-slate-500">
                This task is <b>{t.status}</b>, so there is nothing to review
                right now.
                {t.status === "Complete" && t.completedAt && (
                  <>
                    {" "}
                    It was completed on {fmt(t.completedAt)}
                    {t.quality ? ` and rated ${t.quality}` : ""}.
                  </>
                )}
              </p>
            )}
          </Card>
          {next ? (
            <Link
              href={`/interns/review/${next.id}`}
              className="flex items-center gap-3 rounded-2xl border border-[#f1e4ef] bg-white px-4 py-3 text-sm hover:border-pink-300"
            >
              <span className="min-w-0 flex-1">
                Next in review: <b className="font-medium">{next.title}</b>{" "}
                <span className="text-slate-500">
                  (
                  {shortName(
                    db.interns.find((i) => i.id === next.internId) ?? {
                      name: "",
                    },
                  )}
                  )
                </span>
              </span>
              →
            </Link>
          ) : (
            <Link
              href="/interns"
              className="block rounded-2xl border border-[#f1e4ef] bg-white px-4 py-3 text-sm text-slate-600 hover:border-pink-300"
            >
              No other tasks waiting. Back to Interns →
            </Link>
          )}
          <p className="px-1 text-xs text-slate-400">
            Until the intern portal is ready, move a task to <b>In Review</b>{" "}
            yourself when the intern tells you it is done. The submission date
            is used for on-time.
          </p>
        </aside>
      </div>
    </div>
  );
}

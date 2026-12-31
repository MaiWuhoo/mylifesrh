"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { mentorDisplayName } from "@/lib/notify";
import { personTone } from "@/lib/styles";
import { shortName, today, uid } from "@/lib/format";
import {
  buildStandup,
  dayLabel,
  defaultPrev,
  newStandup,
  prevWorkday,
  sinceLabel,
  standupMarkdown,
  standupStats,
} from "@/lib/standup";
import type { DailyStandup, StandupItem, StandupPerson } from "@/lib/types";

const card = "rounded-[18px] border border-[#efe7f1] bg-white";
const ok = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

export default function StandupPage() {
  const { date } = useParams<{ date: string }>();
  const { db, ready, add } = useData();
  const s = db.standups.find((x) => x.date === date);
  const made = useRef(false);

  // the first visit to a day makes its stand-up
  useEffect(() => {
    if (!ready || s || made.current || !ok(date) || date > today()) return;
    made.current = true;
    add("standups", newStandup(date, db.standups)).catch(
      () => (made.current = false),
    );
  }, [ready, s, date, add, db.standups]);

  if (!ok(date) || date > today())
    return (
      <div className={`${card} p-8 text-center text-sm text-slate-500`}>
        No stand-up for this day.{" "}
        <Link href="/reports" className="font-semibold text-pink-600 underline">
          All reports
        </Link>
      </div>
    );
  if (!s)
    return (
      <div className={`${card} p-8 text-center text-sm text-slate-500`}>
        Filling in the stand-up from your tasks…
      </div>
    );
  return <Standup key={s.id} s={s} />;
}

const toneOf = (p: { who: string; name: string }) =>
  p.who === "me" ? "bg-pink-600" : personTone(p.name).solid;
const nameTone = (p: { who: string; name: string }) =>
  p.who === "me"
    ? "font-semibold text-[#1e1b3a]"
    : `font-semibold ${
        personTone(p.name)
          .light.split(" ")
          .find((c) => c.startsWith("text-")) ?? ""
      }`;

const STATE: Record<string, [string, string]> = {
  done: ["✓", "bg-green-100 text-green-700"],
  live: ["✓", "bg-green-100 text-green-700"],
  staging: ["✓", "bg-green-100 text-green-700"],
  review: ["✓", "bg-green-100 text-green-700"],
  early: ["✓", "bg-green-100 text-green-700"],
  returned: ["↩", "bg-amber-100 text-amber-800"],
  ongoing: ["↻", "bg-sky-100 text-sky-700"],
  partial: ["↻", "bg-violet-100 text-violet-700"],
  not: ["✕", "bg-red-100 text-red-600"],
};
const stateText = (s: string) =>
  s === "staging" || s === "returned"
    ? "text-amber-700"
    : s === "ongoing"
      ? "text-sky-700"
      : s === "partial"
        ? "text-violet-700"
        : s === "not"
          ? "text-red-600"
          : s === "review"
            ? "text-pink-700"
            : "text-green-700";

function Standup({ s }: { s: DailyStandup }) {
  const { db, patch } = useData();
  const { toast, confirm } = useUi();
  const router = useRouter();
  const [view, setView] = useState<"edit" | "preview" | "md">(
    s.status === "presented" ? "preview" : "edit",
  );
  const [copied, setCopied] = useState(false);
  const [notes, setNotes] = useState(s.notes);
  const full = db.profile[0]?.name || mentorDisplayName("Me");
  // "Nurul Maisarah" → "Maisarah" in the tables; full name on "Prepared by"
  const me = shortName({ name: full }) || full;
  const live = buildStandup(db, s, me);
  const people = s.status === "presented" && s.snap ? s.snap : live;
  const st = standupStats(people);
  const locked = s.status === "presented";

  const save = (d: Partial<DailyStandup>) => patch("standups", s.id, d);
  const mark = (taskId: string, m: { off?: boolean; why?: string }) =>
    save({ marks: { ...s.marks, [taskId]: { ...s.marks[taskId], ...m } } });

  const md = standupMarkdown({ ...s, notes }, people, full);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast("Copied. Paste it into the meeting chat");
    } catch {
      toast("Couldn't copy. Open Markdown and copy it from there.");
    }
  };
  const present = async () => {
    await save({
      status: "presented",
      notes,
      // undefined fields can't be saved, so go through JSON
      snap: JSON.parse(JSON.stringify(live)) as StandupPerson[],
      stats: {
        done: st.done,
        total: st.total,
        planned: st.planned,
        blockers: st.blockers,
      },
    });
    toast("Marked as presented");
  };
  const reopen = async () => {
    if (
      !(await confirm(
        "Open this stand-up again? It fills in from today's tasks again until you mark it presented.",
      ))
    )
      return;
    await save({ status: "draft", snap: null });
    setView("edit");
  };

  const prev = prevWorkday(s.date);
  const next = (() => {
    const d = new Date(s.date + "T00:00:00");
    do d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6);
    const v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return v <= today() ? v : "";
  })();

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-3 rounded-[20px] border border-[#fbd5e8] bg-[linear-gradient(100deg,#fdf2f8,#fce7f3_60%,#fbcfe8)] px-5 py-4">
        <div className="min-w-0 flex-1">
          <Link
            href="/reports"
            className="text-[13px] font-semibold text-pink-700 hover:underline"
          >
            ‹ All reports
          </Link>
          <h1 className="text-[26px] font-bold leading-tight">
            Daily stand-up<span className="text-pink-600">_</span>
          </h1>
          <p className="text-[13.5px] text-[#4b4769]">
            Software meeting before 10 AM · what you and your interns did, plan
            and need.
          </p>
        </div>
      </section>

      <section className={`${card} flex flex-wrap items-center gap-2.5 p-3`}>
        <span className="inline-flex items-center rounded-xl border border-[#efe7f1] p-0.5">
          <button
            type="button"
            aria-label="Previous working day"
            onClick={() => router.push(`/reports/daily/${prev}`)}
            className="h-9 w-9 rounded-lg hover:bg-slate-50"
          >
            ‹
          </button>
          <b className="px-2 text-sm">{dayLabel(s.date, true)}</b>
          <button
            type="button"
            aria-label="Next working day"
            disabled={!next}
            onClick={() => next && router.push(`/reports/daily/${next}`)}
            className="h-9 w-9 rounded-lg hover:bg-slate-50 disabled:opacity-30"
          >
            ›
          </button>
        </span>
        <span className="text-[12.5px] text-[#6b6889]">
          <SincePicker s={s} locked={locked} />
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${locked ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-800"}`}
        >
          {locked ? "Presented" : "Draft · fills in from your tasks"}
        </span>
        <span className="flex-1" />
        <span
          className="inline-flex rounded-xl bg-[#f4f2f8] p-0.5"
          role="tablist"
        >
          {(
            [
              ["edit", "✎ Edit"],
              ["preview", "Preview"],
              ["md", "Markdown"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              disabled={k === "edit" && locked}
              onClick={() => setView(k)}
              className={`min-h-[34px] rounded-lg px-3 text-[13px] ${view === k ? "bg-[#1e1b3a] font-semibold text-white" : "disabled:opacity-40"}`}
            >
              {l}
            </button>
          ))}
        </span>
        <button
          type="button"
          onClick={copy}
          className="min-h-[40px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50"
        >
          {copied ? "Copied ✓" : "⧉ Copy Markdown"}
        </button>
        {locked ? (
          <button
            type="button"
            onClick={reopen}
            className="min-h-[40px] rounded-xl border border-[#e7e1ee] bg-white px-3 text-[13px] hover:bg-slate-50"
          >
            Edit again
          </button>
        ) : (
          <button
            type="button"
            onClick={present}
            className="min-h-[40px] rounded-xl bg-pink-600 px-4 text-[13px] font-semibold text-white hover:bg-pink-700"
          >
            ✓ Mark as presented
          </button>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {(
          [
            [
              `${st.done} / ${st.total}`,
              s.prev === prevWorkday(s.date)
                ? "done yesterday"
                : `done since ${dayLabel(s.prev)}`,
              "text-green-700",
            ],
            [st.planned, "planned today", "text-[#1e1b3a]"],
            [
              st.overdue,
              "overdue",
              st.overdue ? "text-red-600" : "text-slate-400",
            ],
            [
              st.blockers,
              st.blockers === 1 ? "blocker" : "blockers",
              st.blockers ? "text-amber-700" : "text-slate-400",
            ],
          ] as const
        ).map(([n, l, cls]) => (
          <span
            key={l}
            className="flex items-center gap-1.5 rounded-xl border border-[#efe7f1] bg-white px-3 py-1.5 text-[13px]"
          >
            <b className={`text-base ${cls}`}>{n}</b>
            {l}
          </span>
        ))}
      </div>

      {view === "edit" && !locked && (
        <EditView
          s={s}
          people={live}
          mark={mark}
          save={save}
          onReport={() => setView("preview")}
        />
      )}
      {view === "preview" && (
        <section className={`${card} space-y-6 p-5 sm:p-8`}>
          <header className="grid gap-x-8 gap-y-1 text-[14px] sm:grid-cols-2">
            <span>
              <b>Date:</b> {dayLabel(s.date, true)}
            </span>
            <span>
              <b>Meeting:</b> Daily software meeting · before 10 AM
            </span>
            <span>
              <b>Prepared by:</b> {full}
            </span>
            <span>
              <b>Team:</b> {people.map((p) => p.name).join(", ")}
            </span>
          </header>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(
              [
                [
                  `${st.done} / ${st.total}`,
                  s.prev === prevWorkday(s.date)
                    ? "Done yesterday"
                    : `Done since ${dayLabel(s.prev)}`,
                  "bg-green-50 text-green-700",
                ],
                [st.planned, "Planned today", "bg-blue-50 text-blue-700"],
                [st.overdue, "Overdue", "bg-red-50 text-red-700"],
                [st.blockers, "Blockers", "bg-amber-50 text-amber-800"],
              ] as const
            ).map(([n, l, cls]) => (
              <div key={l} className={`rounded-2xl px-4 py-3 ${cls}`}>
                <b className="block text-[22px]">{n}</b>
                <span className="text-xs">{l}</span>
              </div>
            ))}
          </div>
          <Part
            title="1. YESTERDAY'S PROGRESS"
            note={`What was planned or worked on ${dayLabel(s.prev)}, and whether it got done.`}
            cols={[
              "No.",
              "Person",
              "Project",
              "Task",
              "Status",
              "Progress & details",
            ]}
            rows={people.flatMap((p) =>
              p.yday.map((i) => [
                <span key="w" className={nameTone(p)}>
                  {p.name}
                </span>,
                i.project,
                <TaskCell key="t" i={i} />,
                <span key="s" className={`font-bold ${stateText(i.state)}`}>
                  {i.stateLabel}
                </span>,
                <Details key="d" i={i} />,
              ]),
            )}
            empty="Nothing yesterday"
          />
          <Part
            title="2. TODAY'S PLAN"
            note={`What each person works on today, ${dayLabel(s.date)}, and what's left on each task.`}
            cols={[
              "No.",
              "Person",
              "Project",
              "Task",
              "Due",
              "Progress & what's next",
            ]}
            rows={people.flatMap((p) =>
              p.plan
                .filter((i) => !i.off)
                .map((i) => [
                  <span key="w" className={nameTone(p)}>
                    {p.name}
                  </span>,
                  i.project,
                  <TaskCell key="t" i={i} />,
                  <span
                    key="d"
                    className={
                      i.late
                        ? "font-semibold text-red-600"
                        : i.due === "Today"
                          ? "font-semibold text-amber-700"
                          : ""
                    }
                  >
                    {i.due || "—"}
                  </span>,
                  <Details key="x" i={i} />,
                ]),
            )}
            empty="Nothing planned"
          />
          <p className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-[#f1eaf3] bg-[#faf7fc] px-3.5 py-2.5 text-xs text-[#4b4769]">
            <b className="text-[#1e1b3a]">Details:</b>
            <span>
              <b className="text-green-700">✓</b> checklist item done
            </span>
            <span className="rounded bg-green-50 px-1.5">
              <b className="text-green-700">✓</b> ticked yesterday
            </span>
            <span>
              <b className="text-slate-400">○</b> still to do
            </span>
            <span>
              <b className="text-amber-700">“</b> note / why not done
            </span>
            <span className="text-slate-500">
              Grey line under a task = its description
            </span>
          </p>
          <Part
            title="3. BLOCKERS / NEED HELP"
            note="On hold, waiting on others, extension requests."
            cols={["No.", "Person", "Project", "Issue", "Action / Help needed"]}
            rows={people.flatMap((p) =>
              p.blocks.map((b) => [
                <span key="w" className={nameTone(p)}>
                  {p.name}
                </span>,
                b.project,
                b.text,
                <span key="a" className="text-pink-700">
                  {b.action}
                </span>,
              ]),
            )}
            empty="None"
          />
          <label className="block text-[14px]">
            <b>Notes from the meeting:</b>
            <textarea
              value={notes}
              disabled={locked}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== s.notes && save({ notes })}
              rows={2}
              placeholder="Write here after the meeting"
              className="mt-1 block w-full rounded-xl border border-dashed border-[#e3deec] px-3 py-2 text-sm focus:border-pink-400 focus:outline-none disabled:bg-slate-50"
            />
          </label>
        </section>
      )}
      {view === "md" && (
        <pre
          className={`${card} overflow-x-auto whitespace-pre-wrap p-5 font-mono text-[12.5px] leading-relaxed`}
        >
          {md}
        </pre>
      )}
    </div>
  );
}

function TaskCell({ i }: { i: StandupItem }) {
  return (
    <>
      <span className="block font-semibold">{i.title}</span>
      {i.desc && (
        <span className="mt-0.5 block text-xs text-slate-500">{i.desc}</span>
      )}
    </>
  );
}

function Details({ i }: { i: StandupItem }) {
  const [a, b] = i.prog ? i.prog.split("/").map(Number) : [0, 0];
  if (!i.prog && !i.lines.length)
    return <span className="text-slate-300">—</span>;
  return (
    <div className="space-y-0.5">
      {i.prog && (
        <span className="mb-1 flex items-center gap-2">
          <span className="h-1.5 w-20 rounded-full bg-[#eef0f6]">
            <span
              className="block h-1.5 rounded-full bg-violet-600"
              style={{ width: `${b ? Math.round((a! / b!) * 100) : 0}%` }}
            />
          </span>
          <b className="text-xs">{i.prog}</b>
        </span>
      )}
      {i.lines.map((l, k) => (
        <span
          key={k}
          className={`flex gap-1.5 text-xs leading-snug ${l.mark === "new" ? "rounded bg-green-50 px-1 text-green-700" : l.mark === "done" ? "text-green-700" : l.mark === "note" ? "text-amber-800" : "text-slate-500"}`}
        >
          <span className="w-3 flex-none">
            {l.mark === "todo" ? "○" : l.mark === "note" ? "“" : "✓"}
          </span>
          <span>{l.text}</span>
        </span>
      ))}
    </div>
  );
}

function Part({
  title,
  note,
  cols,
  rows,
  empty,
}: {
  title: string;
  note: string;
  cols: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  return (
    <div>
      <h2 className="text-lg font-bold tracking-wide">{title}</h2>
      <p className="mb-2.5 text-xs italic text-slate-500">{note}</p>
      <div className="overflow-x-auto">
        <table className="report-table w-full min-w-[820px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-[#fdf2f8] text-left">
              {cols.map((c) => (
                <th
                  key={c}
                  className={`border border-[#f1e4ee] px-2.5 py-2 font-semibold text-[#4b4769] ${c === "No." ? "w-12" : ""} ${c.startsWith("Progress") ? "w-[300px]" : ""}`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r, i) => (
                <tr key={i} className="break-inside-avoid align-top">
                  <td className="border border-[#f1e4ee] px-2.5 py-2">
                    {i + 1}
                  </td>
                  {r.map((c, j) => (
                    <td key={j} className="border border-[#f1e4ee] px-2.5 py-2">
                      {c}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={cols.length}
                  className="border border-[#f1e4ee] px-2.5 py-3 text-center text-slate-400"
                >
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- edit view */
function EditView({
  s,
  people,
  mark,
  save,
  onReport,
}: {
  s: DailyStandup;
  people: StandupPerson[];
  mark: (taskId: string, m: { off?: boolean; why?: string }) => Promise<void>;
  save: (d: Partial<DailyStandup>) => Promise<void>;
  onReport: () => void;
}) {
  const { db, patch } = useData();
  const [shut, setShut] = useState<string[]>([]);
  /** For a return made before returns were recorded, or done by hand. */
  const setReturned = (taskId: string, on: boolean) => {
    const t = db.tasks.find((x) => x.id === taskId);
    if (!t) return;
    return patch("tasks", taskId, {
      returnedAt: on ? s.prev : null,
      ...(on ? { sentBack: Math.max(1, t.sentBack ?? 0) } : {}),
    });
  };
  const addLine = (who: string, kind: "plan" | "block", text: string) =>
    text.trim() &&
    save({ lines: [...s.lines, { id: uid(), who, kind, text: text.trim() }] });
  const delLine = (id: string) =>
    save({ lines: s.lines.filter((l) => l.id !== id) });

  return (
    <div className="space-y-4">
      {people.map((p) => {
        const open = !shut.includes(p.who);
        const inPlan = new Set(p.plan.map((i) => i.taskId).filter(Boolean));
        const canPick = db.tasks.filter(
          (t) =>
            t.status !== "Complete" &&
            !inPlan.has(t.id) &&
            (p.who === "me" ? !t.internId : t.internId === p.who),
        );
        const myLines = s.lines.filter((l) => l.who === p.who);
        const score = p.total
          ? `${p.done} of ${p.total} done`
          : "nothing yesterday";
        return (
          <section key={p.who} className={`${card} overflow-hidden`}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() =>
                setShut((x) =>
                  open ? [...x, p.who] : x.filter((w) => w !== p.who),
                )
              }
              className="flex w-full items-center gap-3 border-b border-[#f4eef6] bg-[#fcfafd] px-4 py-3 text-left"
            >
              <span
                className={`flex h-9 w-9 flex-none items-center justify-center rounded-full text-[13px] font-bold text-white ${toneOf(p)}`}
              >
                {p.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-[15px]">{p.name}</b>
                <span className="text-xs text-slate-500">{p.role}</span>
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${!p.total ? "bg-slate-100 text-slate-500" : p.done === p.total ? "bg-green-100 text-green-700" : p.done ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`}
              >
                {score}
              </span>
              <span className="text-slate-400">{open ? "⌃" : "⌄"}</span>
            </button>
            {open && (
              <>
                <div className="grid md:grid-cols-2">
                  <div className="border-b border-[#f4eef6] px-4 py-3 md:border-b-0 md:border-r">
                    <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-400">
                      {sinceLabel(s, true)}
                    </h3>
                    {p.yday.length ? (
                      p.yday.map((i) => (
                        <div
                          key={i.taskId}
                          className="flex gap-2.5 border-t border-dashed border-[#f1eaf3] py-2 first:border-0"
                        >
                          <span
                            className={`flex h-6 w-6 flex-none items-center justify-center rounded-lg text-xs font-bold ${STATE[i.state]?.[1]}`}
                          >
                            {STATE[i.state]?.[0]}
                          </span>
                          <div className="min-w-0 flex-1">
                            <b className="block text-[13.5px] leading-snug">
                              {i.title}
                            </b>
                            <span className="text-xs text-slate-500">
                              {i.project}{" "}
                              <b className={stateText(i.state)}>
                                {i.state === "partial" && i.prog
                                  ? `overdue · checklist ${i.prog}`
                                  : i.stateLabel.replace(/^[✓✕↻↩] /, "")}
                              </b>
                            </span>
                            {i.taskId &&
                              [
                                "partial",
                                "not",
                                "ongoing",
                                "returned",
                              ].includes(i.state) && (
                                <WhyBox
                                  value={s.marks[i.taskId]?.why ?? ""}
                                  onSave={(why) => mark(i.taskId!, { why })}
                                  soft={
                                    i.state === "ongoing" ||
                                    i.state === "returned"
                                  }
                                  ph={
                                    i.state === "returned"
                                      ? "What needs changing? (optional)"
                                      : i.state === "ongoing"
                                        ? "Progress note (optional) e.g. API done, UI next"
                                        : undefined
                                  }
                                />
                              )}
                            {i.taskId &&
                              [
                                "partial",
                                "not",
                                "ongoing",
                                "returned",
                              ].includes(i.state) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReturned(
                                      i.taskId!,
                                      i.state !== "returned",
                                    )
                                  }
                                  className="mt-1 min-h-[28px] rounded-md px-1 text-[11.5px] font-semibold text-amber-700 hover:bg-amber-50"
                                >
                                  {i.state === "returned"
                                    ? "Undo: not sent back"
                                    : "↩ This was sent back for changes"}
                                </button>
                              )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400">
                        Nothing{" "}
                        {sinceLabel(s).startsWith("Since")
                          ? sinceLabel(s).toLowerCase()
                          : `on ${dayLabel(s.prev)}`}
                        .
                      </p>
                    )}
                  </div>
                  <div className="px-4 py-3">
                    <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-400">
                      TODAY&apos;S PLAN
                    </h3>
                    {p.plan.map((i, k) => {
                      const line = !i.taskId
                        ? myLines
                            .filter((l) => l.kind === "plan")
                            .find((l) => l.text === i.title)
                        : undefined;
                      return (
                        <div
                          key={i.taskId ?? `l${k}`}
                          className="flex items-start gap-2.5 border-t border-dashed border-[#f1eaf3] py-2 first:border-0"
                        >
                          {i.taskId ? (
                            <input
                              type="checkbox"
                              checked={!i.off}
                              aria-label={`Include ${i.title} in today's plan`}
                              onChange={(e) =>
                                mark(i.taskId!, { off: !e.target.checked })
                              }
                              className="mt-0.5 h-[18px] w-[18px] flex-none accent-pink-600"
                            />
                          ) : (
                            <span className="mt-0.5 flex h-[18px] w-[18px] flex-none items-center justify-center rounded bg-pink-600 text-[11px] text-white">
                              ✓
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <b
                              className={`block text-[13.5px] leading-snug ${i.off ? "text-slate-400" : ""}`}
                            >
                              {i.title}
                              {i.rework && (
                                <span className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 align-middle text-[10.5px] font-bold text-amber-800">
                                  ↩ Rework
                                </span>
                              )}
                            </b>
                            <span className="text-xs text-slate-500">
                              {i.project}
                              {i.due && (
                                <>
                                  {" · "}
                                  <span
                                    className={
                                      i.late
                                        ? "font-semibold text-red-600"
                                        : i.due === "Today"
                                          ? "font-semibold text-amber-700"
                                          : ""
                                    }
                                  >
                                    {i.late ? i.due : `Due ${i.due}`}
                                  </span>
                                </>
                              )}
                              {!i.taskId && " · Added line"}
                            </span>
                          </div>
                          {i.prog && (
                            <span className="text-xs font-bold text-slate-500">
                              {i.prog}
                            </span>
                          )}
                          {line && (
                            <button
                              type="button"
                              aria-label={`Remove ${line.text}`}
                              onClick={() => delLine(line.id)}
                              className="h-7 w-7 rounded text-slate-400 hover:bg-slate-100"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-[#f1eaf3] pt-2">
                      {canPick.length > 0 && (
                        <select
                          aria-label={`Pick a task for ${p.name}`}
                          value=""
                          onChange={(e) =>
                            e.target.value &&
                            save({
                              picked: [...s.picked, e.target.value],
                              marks: {
                                ...s.marks,
                                [e.target.value]: {
                                  ...s.marks[e.target.value],
                                  off: false,
                                },
                              },
                            })
                          }
                          className="min-h-[34px] max-w-[220px] rounded-lg border border-[#e7e1ee] bg-white px-2 text-xs font-semibold text-pink-700"
                        >
                          <option value="">+ Pick a task</option>
                          {canPick.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      )}
                      <AddLine
                        label="+ Add a line"
                        onAdd={(t) => addLine(p.who, "plan", t)}
                      />
                    </div>
                  </div>
                </div>
                {(p.blocks.length > 0 ||
                  myLines.some((l) => l.kind === "block")) && (
                  <div className="space-y-1 border-t border-red-100 bg-red-50/60 px-4 py-2.5 text-[12.5px] text-red-900">
                    {p.blocks.map((b, k) => {
                      const line = myLines.find(
                        (l) => l.kind === "block" && l.text === b.text,
                      );
                      return (
                        <p key={k} className="flex items-center gap-2">
                          <b>⚠ Blocker:</b>
                          <span className="flex-1">
                            {b.text}{" "}
                            <span className="text-red-700/80">
                              · {b.action}
                            </span>
                          </span>
                          {line && (
                            <button
                              type="button"
                              aria-label="Remove blocker"
                              onClick={() => delLine(line.id)}
                              className="h-7 w-7 rounded text-red-400 hover:bg-red-100"
                            >
                              ✕
                            </button>
                          )}
                        </p>
                      );
                    })}
                  </div>
                )}
                <div className="border-t border-[#f4eef6] px-4 py-2">
                  <AddLine
                    label="+ Add a blocker"
                    onAdd={(t) => addLine(p.who, "block", t)}
                  />
                </div>
              </>
            )}
          </section>
        );
      })}

      <section
        className={`${card} flex flex-wrap items-center gap-3 px-4 py-3`}
      >
        <span className="flex-1 text-[13px] text-[#4b4769]">
          All checked? The report puts this into tables, ready to copy for the
          meeting.
        </span>
        <button
          type="button"
          onClick={onReport}
          className="min-h-[42px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
        >
          📄 Open report ›
        </button>
      </section>

      <section className="rounded-2xl border border-violet-100 bg-violet-50/70 px-4 py-3 text-xs leading-relaxed text-[#3b3561] md:columns-2 md:gap-8">
        <b className="block text-[13px] text-[#1e1b3a]">
          How tasks are pulled in
        </b>
        <b>Yesterday:</b> tasks finished, sent for review, sent back or with
        checklist items ticked{" "}
        {sinceLabel(s).startsWith("Since")
          ? `since ${dayLabel(s.prev)}`
          : `on ${dayLabel(s.prev)}`}
        , tasks finished this morning, plus anything in progress or in the last
        plan. Work that isn&apos;t due yet shows as <b>Ongoing</b> and
        doesn&apos;t count against you; only overdue work is <b>Not done</b>.
        After leave it looks back to your last stand-up. <b>Today:</b> In
        Progress, due today, overdue and your pinned tasks. Untick to leave one
        out, pick any other task, or add a line. <b>Blockers:</b> On Hold tasks,
        &quot;waiting on&quot; and extension requests, plus lines you add.
      </section>
    </div>
  );
}

function WhyBox({
  value,
  onSave,
  soft,
  ph,
}: {
  value: string;
  onSave: (v: string) => void;
  /** a note, not an excuse: grey instead of yellow */
  soft?: boolean;
  ph?: string;
}) {
  const [v, setV] = useState(value);
  return (
    <input
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v.trim())}
      onKeyDown={(e) =>
        e.key === "Enter" && (e.target as HTMLInputElement).blur()
      }
      placeholder={ph ?? "Why not done? e.g. waiting for vendor key"}
      aria-label={soft ? "Note" : "Why not done"}
      className={`mt-1.5 block min-h-[34px] w-full rounded-lg border px-2.5 text-xs focus:outline-none ${soft ? "border-slate-200 bg-slate-50 text-slate-700 placeholder:text-slate-400 focus:border-slate-400" : "border-amber-200 bg-amber-50 text-amber-900 placeholder:text-amber-700/60 focus:border-amber-400"}`}
    />
  );
}

function AddLine({
  label,
  onAdd,
}: {
  label: string;
  onAdd: (t: string) => void;
}) {
  const [on, setOn] = useState(false);
  const [t, setT] = useState("");
  if (!on)
    return (
      <button
        type="button"
        onClick={() => setOn(true)}
        className="min-h-[34px] rounded-lg px-1.5 text-xs font-semibold text-pink-700 hover:bg-pink-50"
      >
        {label}
      </button>
    );
  const done = () => {
    if (t.trim()) onAdd(t);
    setT("");
    setOn(false);
  };
  return (
    <input
      autoFocus
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === "Enter") done();
        if (e.key === "Escape") {
          setT("");
          setOn(false);
        }
      }}
      placeholder="Type and press Enter"
      aria-label={label.replace("+ ", "")}
      className="min-h-[34px] min-w-[220px] flex-1 rounded-lg border border-[#e3dceb] px-2.5 text-xs focus:border-pink-400 focus:outline-none"
    />
  );
}

/** "Yesterday = Wed 30 Dec", changeable to look further back (after leave). */
function SincePicker({ s, locked }: { s: DailyStandup; locked: boolean }) {
  const { db, patch } = useData();
  const [editing, setEditing] = useState(false);
  const one = prevWorkday(s.date);
  const auto = defaultPrev(
    s.date,
    db.standups.filter((x) => x.date !== s.date),
  );
  const set = (v: string) =>
    v && v < s.date && v !== s.prev && patch("standups", s.id, { prev: v });
  if (locked)
    return (
      <>
        {sinceLabel(s).startsWith("Since") ? "Since" : "Yesterday ="}{" "}
        <b className="text-[#1e1b3a]">{dayLabel(s.prev)}</b>
      </>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {editing ? (
        <label className="inline-flex items-center gap-1.5">
          {s.prev === one ? "Yesterday =" : "Since"}
          <input
            type="date"
            autoFocus
            value={s.prev}
            max={one}
            onChange={(e) => set(e.target.value)}
            onBlur={() => setEditing(false)}
            aria-label="Look back from"
            className="min-h-[32px] rounded-lg border border-[#e3dceb] px-2 text-[12.5px] font-semibold text-[#1e1b3a]"
          />
        </label>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          title="Change the day it looks back from"
          className="min-h-[32px] rounded-lg px-1 hover:bg-slate-50"
        >
          {s.prev === one ? "Yesterday =" : "Since"}{" "}
          <b className="text-[#1e1b3a]">{dayLabel(s.prev)}</b>{" "}
          <span className="text-slate-400">✎</span>
        </button>
      )}
      {s.prev !== one && (
        <button
          type="button"
          onClick={() => set(one)}
          className="min-h-[32px] rounded-lg px-1.5 text-[12px] font-semibold text-pink-700 hover:bg-pink-50"
        >
          Just yesterday
        </button>
      )}
      {s.prev === one && auto !== one && (
        <button
          type="button"
          onClick={() => set(auto)}
          className="min-h-[32px] rounded-lg px-1.5 text-[12px] font-semibold text-pink-700 hover:bg-pink-50"
        >
          Back from leave? Since {dayLabel(auto)}
        </button>
      )}
      {new Date(s.date + "T00:00:00").getDay() === 1 && s.prev === one && (
        <span>(Monday looks back to Friday)</span>
      )}
    </span>
  );
}

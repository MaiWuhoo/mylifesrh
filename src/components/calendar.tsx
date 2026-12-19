"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { projectMilestones } from "@/lib/milestones";
import { CalSideBox, CalView, type CalItem } from "./calview";
import { addDays, fmtShort, iso, shortName, today } from "@/lib/format";
import { C } from "@/lib/styles";
import { EVENT_TYPES, type CalEvent, type Db } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { FormActions, useTaskActions } from "./tasks";
import { Btn, Card, Empty, Field, inputCls } from "./ui";

interface Ev {
  key: string;
  label: string;
  sub: string;
  cls: string;
  done?: boolean;
  href?: string;
  taskId?: string;
  eventId?: string;
}

export function eventsOn(db: Db, d: string): Ev[] {
  const pn = (id: string | null) => db.projects.find((p) => p.id === id)?.name;
  const out: Ev[] = [];
  db.tasks
    .filter((t) => t.dueDate === d)
    .forEach((t) =>
      out.push({
        key: "t" + t.id,
        taskId: t.id,
        label: t.title,
        done: t.status === "Complete",
        cls:
          C.status[t.status] +
          (t.status === "Complete" ? " line-through opacity-60" : ""),
        sub: "Task due" + (pn(t.projectId) ? ` · ${pn(t.projectId)}` : ""),
      }),
    );
  db.projects
    .filter(
      (p) => !p.milestones?.length && p.milestoneDate === d && p.nextMilestone,
    )
    .forEach((p) =>
      out.push({
        key: "m" + p.id,
        href: `/projects/${p.id}`,
        label: `◆ ${p.nextMilestone}`,
        cls: "bg-purple-100 text-purple-800",
        sub: `Milestone · ${p.name}`,
      }),
    );
  db.projects.forEach((p) =>
    (p.milestones ?? [])
      .filter((m) => (m.end || m.start) === d)
      .forEach((m) =>
        out.push({
          key: "m" + m.id,
          href: `/projects/${p.id}`,
          label: `◆ ${m.title}`,
          cls: "bg-purple-100 text-purple-800",
          sub: `${m.kind} milestone · ${p.name}`,
        }),
      ),
  );
  db.interns.forEach((i) => {
    if (i.startDate === d)
      out.push({
        key: "is" + i.id,
        href: `/interns/${i.id}`,
        label: `Internship starts: ${shortName(i)}`,
        cls: "bg-teal-100 text-teal-800",
        sub: "Intern",
      });
    if (i.endDate === d)
      out.push({
        key: "ie" + i.id,
        href: `/interns/${i.id}`,
        label: `Internship ends: ${shortName(i)}`,
        cls: "bg-teal-100 text-teal-800",
        sub: "Intern",
      });
  });
  db.events
    .filter((e) => e.date === d)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
    .forEach((e) =>
      out.push({
        key: "e" + e.id,
        eventId: e.id,
        label: (e.time ? e.time + " " : "") + e.title,
        cls: C.etype[e.type] || C.etype.Other,
        sub:
          e.type +
          (pn(e.projectId) ? ` · ${pn(e.projectId)}` : "") +
          (e.notes ? ` · ${e.notes}` : ""),
      }),
    );
  return out;
}

export function useEventForm() {
  const { add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  return (ev?: CalEvent, date?: string) =>
    openModal(
      <EventForm
        ev={ev}
        date={date}
        onCancel={closeModal}
        onDelete={
          ev
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete <b>{ev.title}</b>?
                    </>,
                  )
                ) {
                  await del("events", ev.id);
                  closeModal();
                  toast("Deleted");
                }
              }
            : undefined
        }
        onSave={async (d) => {
          if (ev) await patch("events", ev.id, d);
          else await add("events", d);
          closeModal();
          toast(ev ? "Saved" : "Event added");
        }}
      />,
      { title: ev ? "Edit event" : "New event" },
    );
}

function EventForm({
  ev,
  date,
  onSave,
  onCancel,
  onDelete,
}: {
  ev?: CalEvent;
  date?: string;
  onSave: (d: Omit<CalEvent, "id">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { db } = useData();
  const [f, setF] = useState({
    title: ev?.title ?? "",
    date: ev?.date ?? date ?? today(),
    time: ev?.time ?? "",
    type: ev?.type ?? "Meeting",
    projectId: ev?.projectId ?? "",
    notes: ev?.notes ?? "",
    audience: ev?.audience ?? "",
  });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave({
        ...f,
        title: f.title.trim(),
        type: f.type as CalEvent["type"],
        projectId: f.projectId || null,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Title">
        <input
          className={inputCls}
          required
          autoFocus
          value={f.title}
          onChange={(e) => set("title", e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <input
            type="date"
            required
            className={inputCls}
            value={f.date}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
        <Field label="Time">
          <input
            type="time"
            className={inputCls}
            value={f.time}
            onChange={(e) => set("time", e.target.value)}
          />
        </Field>
        <Field label="Type">
          <select
            className={inputCls}
            value={f.type}
            onChange={(e) => set("type", e.target.value)}
          >
            {EVENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Project">
          <select
            className={inputCls}
            value={f.projectId}
            onChange={(e) => set("projectId", e.target.value)}
          >
            <option value="">— None —</option>
            {db.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Notes">
        <textarea
          rows={2}
          className={inputCls}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <Field label="Show in the intern portal">
        <select
          className={inputCls}
          value={f.audience}
          onChange={(e) => set("audience", e.target.value)}
        >
          <option value="">No, only me</option>
          <option value="all">All interns</option>
          {db.interns
            .filter((i) => i.status === "Active")
            .map((i) => (
              <option key={i.id} value={i.id}>
                Only {shortName(i)}
              </option>
            ))}
        </select>
      </Field>
      <FormActions busy={busy} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function CalendarBoard({ readOnly }: { readOnly?: boolean }) {
  const { db } = useData();
  const { openTask } = useTaskActions();
  const openEvent = useEventForm();
  const [cal, setCal] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [sel, setSel] = useState(today);
  const t = today();
  const y = cal.getFullYear(),
    m = cal.getMonth(),
    start = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < start; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(iso(new Date(y, m, d)));
  while (cells.length % 7) cells.push(null);
  const selEvents = eventsOn(db, sel);

  const click = (e: Ev) => {
    if (readOnly) return;
    if (e.taskId) {
      const task = db.tasks.find((x) => x.id === e.taskId);
      if (task) openTask(task);
    }
    if (e.eventId) {
      const ev = db.events.find((x) => x.id === e.eventId);
      if (ev) openEvent(ev);
    }
  };
  const dot = (c: string, l: string) => (
    <span key={l}>
      <span className={`mr-1 inline-block h-2 w-2 rounded-full ${c}`} />
      {l}
    </span>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <Card className="p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <Btn
              variant="ghost"
              aria-label="Previous month"
              onClick={() => setCal(new Date(y, m - 1, 1))}
            >
              ‹
            </Btn>
            <Btn
              variant="ghost"
              aria-label="Next month"
              onClick={() => setCal(new Date(y, m + 1, 1))}
            >
              ›
            </Btn>
            <h2 className="ml-1 text-lg font-semibold">
              {cal.toLocaleDateString("en-GB", {
                month: "long",
                year: "numeric",
              })}
            </h2>
          </div>
          <Btn
            variant="outline"
            onClick={() => {
              const d = new Date();
              setCal(new Date(d.getFullYear(), d.getMonth(), 1));
              setSel(today());
            }}
          >
            Today
          </Btn>
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-[#efe8f2] bg-[#efe8f2]">
          {cells.map((d, i) => {
            if (!d)
              return (
                <div
                  key={"x" + i}
                  className="min-h-[56px] bg-slate-50/70 sm:min-h-[92px]"
                />
              );
            const ev = eventsOn(db, d);
            return (
              <button
                key={d}
                onClick={() => setSel(d)}
                className={`flex min-h-[56px] flex-col gap-1 bg-white p-1 text-left hover:bg-pink-50/60 sm:min-h-[92px] sm:p-1.5 ${d === sel ? "ring-2 ring-inset ring-pink-500" : ""}`}
              >
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${d === t ? "bg-pink-500 font-semibold text-white" : "text-slate-600"}`}
                >
                  {+d.slice(8)}
                </span>
                <span className="hidden flex-col gap-0.5 sm:flex">
                  {ev.slice(0, 3).map((e) => (
                    <span
                      key={e.key}
                      className={`truncate rounded px-1 py-0.5 text-[11px] font-medium ${e.cls}`}
                    >
                      {e.label}
                    </span>
                  ))}
                  {ev.length > 3 && (
                    <span className="px-1 text-[11px] text-slate-500">
                      +{ev.length - 3} more
                    </span>
                  )}
                </span>
                <span className="flex flex-wrap gap-0.5 sm:hidden">
                  {ev.slice(0, 4).map((e) => (
                    <span
                      key={e.key}
                      className={`h-1.5 w-1.5 rounded-full ${e.cls.split(" ")[0]}`}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
          {[
            dot("bg-blue-200", "Task / Meeting"),
            dot("bg-purple-200", "Milestone"),
            dot("bg-red-200", "Deadline"),
            dot("bg-green-200", "Leave / Complete"),
            dot("bg-teal-200", "Intern"),
          ]}
        </div>
      </Card>
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {sel === t ? "Today" : fmtShort(sel)}
          </h2>
          {!readOnly && (
            <Btn variant="ghost" onClick={() => openEvent(undefined, sel)}>
              + Event
            </Btn>
          )}
        </div>
        {selEvents.length ? (
          <ul>
            {selEvents.map((e) => {
              const inner = (
                <>
                  <span
                    className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-xs font-medium ${e.cls}`}
                  >
                    {e.label}
                  </span>
                  <span className="text-xs text-slate-500">{e.sub}</span>
                </>
              );
              const cls =
                "flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-pink-50/60";
              return (
                <li key={e.key}>
                  {e.href ? (
                    <Link href={e.href} className={cls}>
                      {inner}
                    </Link>
                  ) : readOnly ? (
                    <div className="flex items-start gap-2 p-2">{inner}</div>
                  ) : (
                    <button className={cls} onClick={() => click(e)}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>No events on this day.</Empty>
        )}
      </Card>
    </div>
  );
}

/** All your calendar items: task due dates, milestones, internships and events. */
export function calItems(
  db: Db,
  open: { task: (id: string) => void; event: (id: string) => void },
): CalItem[] {
  const pn = (id: string | null) => db.projects.find((p) => p.id === id)?.name;
  const who = (id: string | null) => {
    const i = id ? db.interns.find((x) => x.id === id) : undefined;
    return i ? shortName(i) : "You";
  };
  const join = (...a: (string | undefined | false)[]) =>
    a.filter(Boolean).join(" · ");
  const out: CalItem[] = [];
  for (const t of db.tasks) {
    if (!t.dueDate) continue;
    out.push({
      key: "t" + t.id,
      date: t.dueDate,
      title: t.title,
      meta: join(pn(t.projectId), who(t.internId)),
      kind: "task",
      done: t.status === "Complete",
      projectId: t.projectId,
      person: t.internId ?? "me",
      onClick: () => open.task(t.id),
    });
  }
  for (const p of db.projects) {
    if (p.milestones?.length) {
      for (const m of projectMilestones(p, db.tasks)) {
        const d = m.end || m.start;
        if (d)
          out.push({
            key: "m" + m.id,
            date: d,
            title: m.title,
            meta: join(p.name, `${m.kind} milestone`),
            kind: "ms",
            done: !!m.doneOn,
            projectId: p.id,
            href: `/projects/${p.id}`,
          });
      }
    } else if (p.milestoneDate && p.nextMilestone) {
      out.push({
        key: "m" + p.id,
        date: p.milestoneDate,
        title: p.nextMilestone,
        meta: join(p.name, "Milestone"),
        kind: "ms",
        projectId: p.id,
        href: `/projects/${p.id}`,
      });
    }
  }
  for (const i of db.interns) {
    if (i.startDate)
      out.push({
        key: "is" + i.id,
        date: i.startDate,
        title: `Internship starts: ${shortName(i)}`,
        meta: "Intern",
        kind: "intern",
        person: i.id,
        projectId: i.projectId,
        href: `/interns/${i.id}`,
      });
    if (i.endDate)
      out.push({
        key: "ie" + i.id,
        date: i.endDate,
        title: `Internship ends: ${shortName(i)}`,
        meta: "Intern",
        kind: "intern",
        person: i.id,
        projectId: i.projectId,
        href: `/interns/${i.id}`,
      });
  }
  for (const e of db.events) {
    const kind =
      e.type === "Meeting"
        ? "meet"
        : e.type === "Leave"
          ? "leave"
          : e.type === "Deadline"
            ? "due"
            : "other";
    const aud =
      e.audience === "all"
        ? "All interns"
        : e.audience
          ? `With ${who(e.audience)}`
          : "";
    out.push({
      key: "e" + e.id,
      date: e.date,
      time: e.time,
      title: e.title,
      meta: join(pn(e.projectId), e.time, aud, e.notes),
      kind,
      projectId: e.projectId,
      person: e.audience && e.audience !== "all" ? e.audience : undefined,
      onClick: () => open.event(e.id),
    });
  }
  return out;
}

/** The Calendar page. */
export function MentorCalendar() {
  const { db } = useData();
  const { openTask } = useTaskActions();
  const openEvent = useEventForm();
  const items = calItems(db, {
    task: (id) => {
      const t = db.tasks.find((x) => x.id === id);
      if (t) openTask(t);
    },
    event: (id) => {
      const e = db.events.find((x) => x.id === id);
      if (e) openEvent(e);
    },
  });
  const t0 = today(),
    n30 = addDays(30);
  const fmt = (s: string) =>
    new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  const away = [
    ...db.events
      .filter((e) => e.type === "Leave" && e.date >= t0 && e.date <= n30)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({
        key: "l" + e.id,
        initial:
          e.title
            .replace(/^(AL|MC|EL)\s*[·:-]?\s*/i, "")
            .charAt(0)
            .toUpperCase() || "L",
        name: e.title,
        text: `On leave ${fmt(e.date)}`,
        cls: "bg-green-100 text-green-800",
      })),
    ...db.interns
      .filter(
        (i) =>
          i.status !== "Completed" &&
          i.endDate &&
          i.endDate >= t0 &&
          i.endDate <= n30,
      )
      .map((i) => ({
        key: "ie" + i.id,
        initial: shortName(i).charAt(0).toUpperCase(),
        name: shortName(i),
        text: `Internship ends ${fmt(i.endDate)}`,
        cls: "bg-amber-100 text-amber-800",
        href: `/interns/${i.id}`,
      })),
    ...db.interns
      .filter(
        (i) => i.startDate && i.startDate <= t0 && i.startDate >= addDays(-14),
      )
      .map((i) => ({
        key: "is" + i.id,
        initial: shortName(i).charAt(0).toUpperCase(),
        name: shortName(i),
        text: `Started ${fmt(i.startDate)}`,
        cls: "bg-teal-100 text-teal-800",
        href: `/interns/${i.id}`,
      })),
  ];
  return (
    <CalView
      accent="pink"
      title="Calendar"
      sub="Plan, track and manage project activities, milestones and team availability."
      items={items}
      projects={db.projects.map((p) => ({ id: p.id, name: p.name }))}
      people={[
        { id: "me", name: "You" },
        ...db.interns
          .filter((i) => i.status !== "Completed")
          .map((i) => ({ id: i.id, name: shortName(i) })),
      ]}
      onAdd={(d) => openEvent(undefined, d)}
      aside={
        <CalSideBox
          title="Team availability"
          rows={away}
          empty="Nobody is away in the next 30 days."
        />
      }
    />
  );
}

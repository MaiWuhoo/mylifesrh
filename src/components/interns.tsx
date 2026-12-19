"use client";

import { docFor, onbDoneSet } from "@/lib/portal";
import { OnbDocForm } from "./onbDocForm";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  addDays,
  daysBetween,
  deliveredOn,
  onTime,
  shortName,
  today,
} from "@/lib/format";
import {
  INTERN_STATUSES,
  QUALITIES,
  type Db,
  type Intern,
  type OnboardingDoc,
  type Task,
} from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { FormActions } from "./tasks";
import { Field, inputCls } from "./ui";

export function InternTabs({ active }: { active: "list" | "onboarding" }) {
  const tab = (href: string, l: string, on: boolean) => (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex min-h-[36px] items-center rounded-[9px] px-3.5 text-[13px] ${on ? "bg-[#1e1b3a] font-medium text-white" : "text-[#1e1b3a] hover:bg-pink-50"}`}
    >
      {l}
    </Link>
  );
  return (
    <nav
      aria-label="Interns sections"
      className="inline-flex rounded-xl border border-[#f3d3e6] bg-white p-[3px]"
    >
      {tab("/interns", "Interns", active === "list")}
      {tab("/interns/onboarding", "Onboarding Docs", active === "onboarding")}
    </nav>
  );
}

export function onbProgress(db: Db, i: Intern) {
  const req = db.onboarding.filter((o) => o.required && docFor(o, i));
  const ds = onbDoneSet(db, i);
  const done = req.filter((o) => ds.has(o.id)).length;
  return {
    done,
    total: req.length,
    pct: req.length ? Math.round((done / req.length) * 100) : 0,
  };
}
export function periodInfo(i: Intern) {
  const total = Math.max(1, daysBetween(i.startDate, i.endDate));
  const gone = Math.max(0, Math.min(total, daysBetween(i.startDate, today())));
  return {
    pct: Math.round((gone / total) * 100),
    week: Math.floor(gone / 7) + 1,
    left: daysBetween(today(), i.endDate),
  };
}

/** Task numbers for one intern. `from`/`to` (YYYY-MM-DD, to exclusive) limit completed work to a period. */
export function internStats(db: Db, i: Intern, from = "0000", to = "9999") {
  const all = db.tasks.filter((t) => t.internId === i.id);
  const done = all.filter(
    (t) =>
      t.status === "Complete" &&
      (t.completedAt || "").slice(0, 10) >= from &&
      (t.completedAt || "").slice(0, 10) < to,
  );
  const timed = done.map(onTime).filter((x) => x !== null);
  const durs = done
    .filter((t) => t.startedAt)
    .map((t) => Math.max(0, daysBetween(t.startedAt!, deliveredOn(t))));
  return {
    all,
    done,
    open: all.filter((t) => t.status !== "Complete" && t.status !== "In Review")
      .length,
    review: all.filter((t) => t.status === "In Review"),
    onTimePct: timed.length
      ? Math.round((timed.filter(Boolean).length / timed.length) * 100)
      : null,
    onTimeN: timed.filter(Boolean).length,
    timedN: timed.length,
    avgDays: durs.length
      ? Math.round((durs.reduce((a, b) => a + b, 0) / durs.length) * 10) / 10
      : null,
    sentBack: all.reduce((n, t) => n + (t.sentBack ?? 0), 0),
    quality: QUALITIES.map(
      (q) => [q, done.filter((t) => t.quality === q).length] as const,
    ),
  };
}

const ymdOf = (x: Date) =>
  `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
/** Completed tasks per week (Mon-based) from `from` up to `to` (or today), at most `max` weeks. */
export function weeklyDone(tasks: Task[], from: string, to: string, max = 26) {
  const end = new Date((to > today() ? today() : to) + "T00:00:00");
  const mon = new Date(end);
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const out: { label: string; n: number }[] = [];
  for (let k = 0; k < max; k++) {
    const f = new Date(mon);
    f.setDate(f.getDate() - k * 7);
    const e = new Date(f);
    e.setDate(e.getDate() + 7);
    const a = ymdOf(f),
      b = ymdOf(e);
    if (b <= from) break;
    const lo = a < from ? from : a;
    out.unshift({
      label: f.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      n: tasks.filter(
        (t) =>
          t.status === "Complete" &&
          (t.completedAt || "").slice(0, 10) >= lo &&
          (t.completedAt || "").slice(0, 10) < b,
      ).length,
    });
  }
  return out;
}

/** Simple column chart of weekly completions. Labels thin out when there are many weeks. */
export function WeekBars({
  weeks,
  color = "bg-violet-700",
  height = "h-40",
}: {
  weeks: { label: string; n: number }[];
  color?: string;
  height?: string;
}) {
  const max = Math.max(2, ...weeks.map((w) => w.n));
  const step = Math.ceil(weeks.length / 8);
  return (
    <div
      role="img"
      aria-label={`Tasks completed per week: ${weeks.map((w) => `${w.label} ${w.n}`).join(", ")}`}
    >
      <div
        className={`flex ${height} items-end gap-1.5 border-b border-[#ece6f0]`}
      >
        {weeks.map((w, k) => (
          <span
            key={k}
            title={`Week of ${w.label}: ${w.n}`}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
          >
            {w.n > 0 && (
              <span className="text-[10px] font-semibold text-slate-500">
                {w.n}
              </span>
            )}
            <span
              className={`w-full max-w-[28px] rounded-t-[4px] ${w.n ? color : "bg-[#ece6f2]"}`}
              style={{ height: w.n ? `${(w.n / max) * 82}%` : 3 }}
            />
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {weeks.map((w, k) => (
          <span
            key={k}
            className="min-w-0 flex-1 truncate text-center text-[10px] text-slate-500"
          >
            {(weeks.length - 1 - k) % step === 0 ? w.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Round initial avatar. */
export function Avatar({
  i,
  size = 40,
}: {
  i: { name: string; nickname?: string };
  size?: number;
}) {
  const n = shortName(i);
  const tones = [
    "bg-teal-100 text-teal-800",
    "bg-indigo-100 text-indigo-800",
    "bg-amber-100 text-amber-800",
    "bg-pink-100 text-pink-800",
    "bg-violet-100 text-violet-800",
  ];
  const tone =
    tones[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % tones.length];
  return (
    <span
      className={`flex flex-none items-center justify-center rounded-full font-semibold ${tone}`}
      style={{ width: size, height: size, fontSize: Math.round(size / 2.6) }}
      aria-hidden="true"
    >
      {n.charAt(0).toUpperCase()}
    </span>
  );
}

export function useInternForm() {
  const { add, patch } = useData();
  const { openModal, closeModal, toast } = useUi();
  return (i?: Intern, onDelete?: () => void) =>
    openModal(
      <InternForm
        i={i}
        onCancel={closeModal}
        onDelete={onDelete}
        onSave={async (d) => {
          if (i) await patch("interns", i.id, d);
          else await add("interns", { ...d, checklist: {} });
          closeModal();
          toast(i ? "Saved" : "Intern added");
        }}
      />,
      { title: i ? "Edit intern" : "New intern" },
    );
}
function InternForm({
  i,
  onSave,
  onCancel,
  onDelete,
}: {
  i?: Intern;
  onSave: (d: Omit<Intern, "id" | "checklist">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { db } = useData();
  const [f, setF] = useState({
    name: i?.name ?? "",
    nickname: i?.nickname ?? "",
    university: i?.university ?? "",
    course: i?.course ?? "",
    email: i?.email ?? "",
    startDate: i?.startDate ?? today(),
    endDate: i?.endDate ?? addDays(120),
    projectId: i?.projectId ?? "",
    role: i?.role ?? "",
    status: i?.status ?? "Active",
    notes: i?.notes ?? "",
  });
  const [more, setMore] = useState<{ projectId: string; role: string }[]>(
    i?.moreProjects ?? [],
  );
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const extra = more
      .filter(
        (m, n) =>
          m.projectId &&
          m.projectId !== f.projectId &&
          more.findIndex((x) => x.projectId === m.projectId) === n,
      )
      .map((m) => ({ projectId: m.projectId, role: m.role.trim() }));
    await onSave({
      ...f,
      name: f.name.trim(),
      nickname: f.nickname.trim(),
      projectId: f.projectId || null,
      moreProjects: extra,
    });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-[1fr_160px] gap-3">
        <Field label="Full name">
          <input
            autoFocus
            required
            className={inputCls}
            value={f.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Short name">
          <input
            className={inputCls}
            value={f.nickname}
            onChange={(e) => set("nickname", e.target.value)}
            placeholder={shortName({ name: f.name }) || "e.g. Aiman"}
          />
        </Field>
      </div>
      <p className="-mt-1 text-xs text-slate-400">
        Short name is what task cards, the calendar and project pages show.
        Leave it blank to use{" "}
        <b>{shortName({ name: f.name }) || "a guess from the full name"}</b>.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="University">
          <input
            className={inputCls}
            value={f.university}
            onChange={(e) => set("university", e.target.value)}
          />
        </Field>
        <Field label="Course">
          <input
            className={inputCls}
            value={f.course}
            onChange={(e) => set("course", e.target.value)}
          />
        </Field>
        <Field label="Start date">
          <input
            type="date"
            required
            className={inputCls}
            value={f.startDate}
            onChange={(e) => set("startDate", e.target.value)}
          />
        </Field>
        <Field label="End date">
          <input
            type="date"
            required
            className={inputCls}
            value={f.endDate}
            onChange={(e) => set("endDate", e.target.value)}
          />
        </Field>
        <Field label="Main project">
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
        <Field label="Role on it">
          <input
            className={inputCls}
            list="intern-roles"
            value={f.role}
            onChange={(e) => set("role", e.target.value)}
            placeholder="e.g. Backend"
          />
          <datalist id="intern-roles">
            <option value="Backend" />
            <option value="Frontend" />
            <option value="Full-stack" />
            <option value="QA" />
          </datalist>
        </Field>
        {more.map((m, n) => (
          <div
            key={n}
            className="col-span-2 grid grid-cols-[1fr_1fr_auto] items-end gap-3"
          >
            <Field label="Also on project">
              <select
                className={inputCls}
                value={m.projectId}
                onChange={(e) =>
                  setMore((l) =>
                    l.map((x, k) =>
                      k === n ? { ...x, projectId: e.target.value } : x,
                    ),
                  )
                }
              >
                <option value="">— Pick —</option>
                {db.projects
                  .filter((p) => p.id !== f.projectId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Role on it">
              <input
                className={inputCls}
                list="intern-roles"
                value={m.role}
                onChange={(e) =>
                  setMore((l) =>
                    l.map((x, k) =>
                      k === n ? { ...x, role: e.target.value } : x,
                    ),
                  )
                }
                placeholder="e.g. Frontend (support)"
              />
            </Field>
            <button
              type="button"
              aria-label="Remove project"
              onClick={() => setMore((l) => l.filter((_, k) => k !== n))}
              className="mb-0.5 h-10 w-10 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600"
            >
              ✕
            </button>
          </div>
        ))}
        <div className="col-span-2 -mt-1">
          <button
            type="button"
            onClick={() => setMore((l) => [...l, { projectId: "", role: "" }])}
            className="text-sm font-medium text-pink-700 hover:underline"
          >
            + Also on another project
          </button>
        </div>
        <Field label="Status">
          <select
            className={inputCls}
            value={f.status}
            onChange={(e) => set("status", e.target.value)}
          >
            {INTERN_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Email">
        <input
          type="email"
          className={inputCls}
          value={f.email}
          onChange={(e) => set("email", e.target.value)}
        />
      </Field>
      <Field label="Notes">
        <textarea
          rows={2}
          className={inputCls}
          value={f.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function useOnboardingForm() {
  const { db, add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  return (o?: OnboardingDoc) =>
    openModal(
      <OnbDocForm
        o={o}
        onCancel={closeModal}
        onDelete={
          o
            ? async () => {
                if (
                  !(await confirm(
                    <>
                      Delete <b>{o.title}</b>?
                    </>,
                  ))
                )
                  return;
                for (const i of db.interns.filter((x) => x.checklist?.[o.id])) {
                  const c = { ...i.checklist };
                  delete c[o.id];
                  await patch("interns", i.id, { checklist: c });
                }
                await del("onboarding", o.id);
                closeModal();
                toast("Deleted");
              }
            : undefined
        }
        onSave={async (d) => {
          if (o) await patch("onboarding", o.id, d);
          else await add("onboarding", d);
          closeModal();
          toast(o ? "Saved" : "Document added");
        }}
      />,
      {
        title: o ? "Edit Onboarding Document" : "Add Onboarding Document",
        wide: true,
      },
    );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { ReportTable, STATUS } from "@/components/report";
import {
  buildParts,
  dm,
  keepEdits,
  packParts,
  rangeLabel,
  toMarkdown,
  unpackReport,
} from "@/lib/report";
import type { ReportPart, WeeklyReport } from "@/lib/types";

const card = "rounded-2xl border border-[#efe9f3] bg-white";
const D = (s: string) => new Date(s + "T00:00:00");

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const { db } = useData();
  const r = db.reports.find((x) => x.id === id);
  if (!r)
    return (
      <div className={`${card} p-8 text-center text-sm text-slate-500`}>
        Report not found.{" "}
        <Link href="/reports" className="font-semibold text-pink-600 underline">
          All reports
        </Link>
      </div>
    );
  // a fresh editor per report, so switching weeks starts clean
  return <ReportView key={r.id + r.updatedAt} r={unpackReport(r)} />;
}

function ReportView({ r }: { r: WeeklyReport }) {
  const { db, patch, del } = useData();
  const { toast, confirm } = useUi();
  const router = useRouter();
  const [view, setView] = useState<"preview" | "md">("preview");
  const [edit, setEdit] = useState(false);
  const [parts, setParts] = useState<ReportPart[]>(r.parts);
  const [head, setHead] = useState({
    preparedBy: r.preparedBy,
    position: r.position,
    notes: r.notes,
  });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const list = [...db.reports].sort((a, b) =>
    a.meeting.localeCompare(b.meeting),
  );
  const at = list.findIndex((x) => x.id === r.id);
  const prev = at > 0 ? list[at - 1] : null;
  const next = at < list.length - 1 ? list[at + 1] : null;
  const [label, cls] = STATUS[r.status];
  const shown: WeeklyReport = { ...r, ...head, parts };

  const setCell = (pi: number, si: number, ri: number, ci: number, v: string) =>
    setParts((ps) =>
      ps.map((p, a) =>
        a !== pi
          ? p
          : {
              ...p,
              secs: p.secs.map((s, b) =>
                b !== si
                  ? s
                  : {
                      ...s,
                      rows: s.rows.map((row, c) =>
                        c !== ri ? row : row.map((x, d) => (d === ci ? v : x)),
                      ),
                    },
              ),
            },
      ),
    );
  const renumber = (rows: string[][], numbered: boolean) =>
    numbered ? rows.map((row, i) => [String(i + 1), ...row.slice(1)]) : rows;
  const setRows = (
    pi: number,
    si: number,
    fn: (rows: string[][], cols: string[]) => string[][],
  ) =>
    setParts((ps) =>
      ps.map((p, a) =>
        a !== pi
          ? p
          : {
              ...p,
              secs: p.secs.map((s, b) =>
                b !== si
                  ? s
                  : {
                      ...s,
                      rows: renumber(fn(s.rows, s.cols), s.cols[0] === "No."),
                    },
              ),
            },
      ),
    );

  const save = async (extra: Partial<WeeklyReport> = {}, msg = "Saved") => {
    setBusy(true);
    try {
      await patch("reports", r.id, {
        ...head,
        parts: packParts(parts),
        ...extra,
      });
      setEdit(false);
      toast(msg);
    } finally {
      setBusy(false);
    }
  };
  const refresh = async () => {
    if (
      !(await confirm(
        <>
          Fill in parts 1–7 again from your tasks now? Rows are updated from
          your tasks. What you typed into blanks (Action, Remarks…) on rows that
          are still there is kept. The Meeting Summary and your notes stay.
        </>,
        { title: "Fill in again", yes: "Fill in again" },
      ))
    )
      return;
    const prevReport = list.filter((x) => x.meeting < r.meeting).at(-1);
    const fresh = keepEdits(parts, buildParts(db, r.meeting, prevReport));
    const keep = parts.find((p) => p.key === "p8");
    const merged = fresh.map((p) => (p.key === "p8" && keep ? keep : p));
    setParts(merged);
    await patch("reports", r.id, {
      ...head,
      parts: packParts(merged),
      generatedAt: new Date().toISOString(),
    });
    toast("Filled in again from your tasks");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toMarkdown(shown));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast("Couldn't copy. Select the text in the Markdown view instead.");
    }
  };
  const remove = async () => {
    if (!(await confirm(<>Delete the Week {r.week} report?</>))) return;
    await del("reports", r.id);
    toast("Report deleted");
    router.push("/reports");
  };

  const primary =
    r.status === "draft"
      ? ([
          "Mark as checked",
          { status: "saved" },
          "Checked. Ready for the meeting.",
        ] as const)
      : r.status === "saved"
        ? ([
            "Mark as presented",
            { status: "presented" },
            "Marked as presented",
          ] as const)
        : null;
  const btn =
    "min-h-[40px] rounded-xl px-3.5 text-sm font-semibold disabled:opacity-50";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link
          href="/reports"
          className="text-sm font-semibold text-pink-600 hover:underline"
        >
          ← All reports
        </Link>
        <span className="mx-2 h-5 w-px bg-slate-200" />
        <button
          type="button"
          disabled={!prev}
          onClick={() => prev && router.push(`/reports/${prev.id}`)}
          aria-label="Previous week"
          className="h-9 w-9 rounded-lg border border-[#e8e2ef] bg-white disabled:opacity-40"
        >
          ‹
        </button>
        <b className="text-[15px]">
          Week {r.week} · {rangeLabel(r)}
        </b>
        <button
          type="button"
          disabled={!next}
          onClick={() => next && router.push(`/reports/${next.id}`)}
          aria-label="Next week"
          className="h-9 w-9 rounded-lg border border-[#e8e2ef] bg-white disabled:opacity-40"
        >
          ›
        </button>
        <span className="text-sm text-slate-500">
          Meeting Mon {dm(r.meeting)}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}
        >
          {label}
        </span>
        <span className="flex-1" />
        <div
          role="group"
          aria-label="View"
          className="flex rounded-xl bg-[#f3f1f6] p-1"
        >
          {(
            [
              ["preview", "Preview"],
              ["md", "Markdown"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={view === k}
              onClick={() => setView(k)}
              className={`min-h-[34px] rounded-lg px-3 text-[13px] font-semibold ${view === k ? "bg-white text-pink-700 shadow-sm" : "text-[#4b4769]"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={copy}
          className={`${btn} border border-[#e8e2ef] bg-white hover:bg-slate-50`}
        >
          {copied ? "Copied ✓" : "Copy Markdown"}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className={`${btn} border border-[#e8e2ef] bg-white hover:bg-slate-50`}
        >
          Print / PDF
        </button>
        {edit ? (
          <>
            <button
              type="button"
              onClick={() => {
                setParts(r.parts);
                setHead({
                  preparedBy: r.preparedBy,
                  position: r.position,
                  notes: r.notes,
                });
                setEdit(false);
              }}
              className={`${btn} hover:bg-slate-100`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => save()}
              className={`${btn} bg-pink-600 text-white hover:bg-pink-700`}
            >
              Save changes
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setView("preview");
                setEdit(true);
              }}
              className={`${btn} border border-pink-300 text-pink-700 hover:bg-pink-50`}
            >
              ✎ Edit
            </button>
            {primary && (
              <button
                type="button"
                disabled={busy}
                onClick={() => save(primary[1], primary[2])}
                className={`${btn} bg-pink-600 text-white hover:bg-pink-700`}
              >
                {primary[0]}
              </button>
            )}
          </>
        )}
      </div>

      {view === "md" ? (
        <pre
          className={`${card} overflow-x-auto whitespace-pre-wrap p-5 font-mono text-[13px] leading-relaxed`}
        >
          {toMarkdown(shown)}
        </pre>
      ) : (
        <article
          className={`${card} space-y-6 p-5 sm:p-8 print:block print:border-0 print:p-0`}
        >
          <header className="grid grid-cols-1 gap-x-8 gap-y-1.5 text-[15px] sm:grid-cols-2 print:grid-cols-2 print:text-[12px]">
            <p>
              <b>Week:</b> {r.week} · {rangeLabel(r)}
            </p>
            <p>
              <b>Meeting Date:</b>{" "}
              {D(r.meeting).toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
            {(
              [
                ["preparedBy", "Prepared By"],
                ["position", "Position"],
              ] as const
            ).map(([k, l]) => (
              <p key={k} className="flex items-center gap-1.5">
                <b>{l}:</b>
                {edit ? (
                  <input
                    aria-label={l}
                    value={head[k]}
                    onChange={(e) => setHead({ ...head, [k]: e.target.value })}
                    className="min-h-[34px] flex-1 rounded-md border border-dashed border-[#e3deec] px-2"
                  />
                ) : (
                  <span
                    className={/^\[.*\]$/.test(head[k]) ? "text-pink-600" : ""}
                  >
                    {head[k]}
                  </span>
                )}
              </p>
            ))}
          </header>

          {parts.map((pt, pi) => (
            <section key={pt.key} className="report-part space-y-4">
              <div className="border-b-2 border-pink-200 pb-1.5">
                <h2 className="text-lg font-bold text-[#1e1b3a]">{pt.title}</h2>
                <p className="text-[13px] italic text-[#4b4769]">{pt.note}</p>
              </div>
              {pt.secs.map((s, si) => (
                <div key={s.key} className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold">{s.title}</h3>
                    <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 print:hidden">
                      {s.src}
                    </span>
                  </div>
                  <ReportTable
                    s={s}
                    edit={edit}
                    onCell={(ri, ci, v) => setCell(pi, si, ri, ci, v)}
                    onAddRow={() =>
                      setRows(pi, si, (rows, cols) => [
                        ...rows,
                        cols.map(() => ""),
                      ])
                    }
                    onDelRow={(ri) =>
                      setRows(pi, si, (rows) => rows.filter((_, i) => i !== ri))
                    }
                  />
                </div>
              ))}
            </section>
          ))}

          <section className="space-y-1.5">
            <h3 className="text-[15px] font-semibold">Additional Notes</h3>
            {edit ? (
              <textarea
                aria-label="Additional notes"
                rows={3}
                value={head.notes}
                onChange={(e) => setHead({ ...head, notes: e.target.value })}
                placeholder="Other important updates, management or team feedback"
                className="w-full rounded-xl border border-dashed border-[#e3deec] px-3 py-2 text-sm"
              />
            ) : (
              <p className="whitespace-pre-line text-sm text-[#4b4769]">
                {head.notes || (
                  <span className="text-pink-600">
                    [Other important updates] · [Management / team feedback]
                  </span>
                )}
              </p>
            )}
          </section>
        </article>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 print:hidden">
        <span>
          Pink brackets are blanks you fill in with ✎ Edit. Purple tags show
          where each table comes from. Filled in from your tasks{" "}
          {new Date(r.generatedAt).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
          .
        </span>
        <span className="flex-1" />
        {r.status === "presented" && (
          <button
            type="button"
            onClick={() => save({ status: "saved" }, "Reopened")}
            className="font-semibold text-slate-600 hover:underline"
          >
            Reopen
          </button>
        )}
        <button
          type="button"
          onClick={refresh}
          className="font-semibold text-pink-600 hover:underline"
        >
          Fill in again from tasks
        </button>
        <button
          type="button"
          onClick={remove}
          className="font-semibold text-rose-600 hover:underline"
        >
          Delete report
        </button>
      </div>
    </div>
  );
}

"use client";

import { isBlank } from "@/lib/report";
import type { ReportSection, WeeklyReport } from "@/lib/types";

export const STATUS: Record<WeeklyReport["status"], [string, string]> = {
  draft: ["Draft · needs review", "bg-amber-100 text-amber-900"],
  saved: ["Checked · not presented yet", "bg-blue-100 text-blue-800"],
  presented: ["Presented", "bg-green-100 text-green-800"],
};

/** Colour for status-like words in a cell. */
function tone(v: string) {
  // "On track · 2/3 done" is coloured by its first part
  const t = v.split("·")[0].trim().toLowerCase();
  if (["complete", "done", "on track", "live", "closed"].includes(t))
    return "font-semibold text-green-700";
  if (["at risk", "overdue", "high", "urgent", "blocked"].includes(t))
    return "font-semibold text-rose-700";
  if (["pending", "staging", "bug", "medium", "pending review"].includes(t))
    return "font-semibold text-amber-700";
  if (["development", "testing/uat", "in progress"].includes(t))
    return "font-semibold text-blue-700";
  return "text-[#1e1b3a]";
}

/** One report table, read-only or editable. */
export function ReportTable({
  s,
  edit,
  onCell,
  onAddRow,
  onDelRow,
}: {
  s: ReportSection;
  edit: boolean;
  onCell?: (row: number, col: number, v: string) => void;
  onAddRow?: () => void;
  onDelRow?: (row: number) => void;
}) {
  const numbered = s.cols[0] === "No.";
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="report-table w-full min-w-[760px] border-collapse text-[13px] print:min-w-0">
        <thead>
          <tr className="bg-[#fdf2f8] text-left">
            {s.cols.map((c) => (
              <th
                key={c}
                className={`border border-[#f1e4ee] px-2.5 py-2 font-semibold text-[#4b4769] ${c === "No." ? "w-12" : ""}`}
              >
                {c}
              </th>
            ))}
            {edit && (
              <th className="w-10 border border-[#f1e4ee]">
                <span className="sr-only">Remove</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {s.rows.map((row, ri) => (
            <tr key={ri} className="break-inside-avoid align-top">
              {row.map((c, ci) => (
                <td key={ci} className="border border-[#f1e4ee] px-2.5 py-1.5">
                  {edit && !(numbered && ci === 0) ? (
                    <textarea
                      aria-label={`${s.cols[ci]}, row ${ri + 1}`}
                      value={c}
                      rows={Math.max(1, Math.ceil(c.length / 38))}
                      onChange={(e) => onCell?.(ri, ci, e.target.value)}
                      className={`block w-full resize-none rounded-md border border-dashed border-[#e3deec] bg-white px-1.5 py-1 focus:border-pink-400 focus:outline-none ${isBlank(c) ? "text-pink-600" : ""}`}
                    />
                  ) : (
                    <span
                      className={
                        isBlank(c)
                          ? "text-pink-600"
                          : c === "Nothing this week"
                            ? "text-slate-400"
                            : tone(c)
                      }
                    >
                      {c || "\u00a0"}
                    </span>
                  )}
                </td>
              ))}
              {edit && (
                <td className="border border-[#f1e4ee] text-center">
                  <button
                    type="button"
                    onClick={() => onDelRow?.(ri)}
                    aria-label={`Remove row ${ri + 1}`}
                    className="h-8 w-8 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    ✕
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {edit && (
        <button
          type="button"
          onClick={onAddRow}
          className="mt-1.5 min-h-[34px] rounded-lg px-2 text-[13px] font-semibold text-pink-600 hover:bg-pink-50"
        >
          + Add row
        </button>
      )}
    </div>
  );
}

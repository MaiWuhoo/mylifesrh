import { daysBetween, deliveredOn } from "@/lib/format";
import type { Task } from "@/lib/types";

const d = (v?: string | null) =>
  v
    ? new Date(v.length > 10 ? v : v + "T00:00:00").toLocaleDateString(
        "en-GB",
        { day: "numeric", month: "short", year: "numeric" },
      )
    : "";
const time = (v?: string | null) =>
  v && v.length > 10
    ? new Date(v).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

/** When the task was created, started, sent for review and completed. For task details. */
export function TaskDates({ t }: { t: Task }) {
  const handed = deliveredOn(t);
  const late =
    t.dueDate && handed && (t.status === "In Review" || t.status === "Complete")
      ? daysBetween(t.dueDate, handed)
      : null;
  const rows: [string, string][] = [
    ["Created", d(t.createdAt)],
    ["Started", d(t.startedAt)],
    [
      "Sent for review",
      t.submittedAt ? `${d(t.submittedAt)}, ${time(t.submittedAt)}` : "",
    ],
    ["Completed", d(t.completedAt)],
  ].filter(([, v]) => v) as [string, string][];
  if (!rows.length) return null;
  return (
    <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
      <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-semibold text-slate-800">{v}</dd>
          </div>
        ))}
        {late !== null && (
          <div>
            <dt className="text-slate-500">Handed in</dt>
            <dd
              className={`font-semibold ${late > 0 ? "text-red-700" : "text-green-700"}`}
            >
              {late > 0
                ? `${late} day${late === 1 ? "" : "s"} late`
                : late < 0
                  ? `${-late} day${late === -1 ? "" : "s"} early`
                  : "On the due date"}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

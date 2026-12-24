import { pendingExt } from "./extensions";
import { deliveredOn, iso, onProject, shortName, today } from "./format";
import { projectMilestones } from "./milestones";
import type {
  Db,
  Intern,
  Project,
  ReportPart,
  ReportSection,
  Task,
  WeeklyReport,
} from "./types";

/** Reports are filled in on Monday at this time (local). */
export const REPORT_HOUR = 8;
export const REPORT_MINUTE = 30;

const D = (s: string) => new Date(s + "T00:00:00");
const plus = (s: string, n: number) => {
  const d = D(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
/** "14 Dec" */
export const dm = (s?: string | null) =>
  s ? D(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
const day = (s?: string | null) => (s ? s.slice(0, 10) : "");

/** ISO week number and its year. */
export function isoWeek(s: string) {
  const d = D(s);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const y = d.getFullYear();
  const jan4 = new Date(y, 0, 4);
  const w =
    1 +
    Math.round(
      ((d.getTime() - jan4.getTime()) / 86400000 -
        3 +
        ((jan4.getDay() + 6) % 7)) /
        7,
    );
  return { week: w, year: y };
}

/** The Monday on or after a date. */
export function mondayOnOrAfter(s: string) {
  const dow = (D(s).getDay() + 6) % 7; // Mon = 0
  return dow === 0 ? s : plus(s, 7 - dow);
}
/** The Monday on or before a date. */
export function mondayOnOrBefore(s: string) {
  return plus(s, -((D(s).getDay() + 6) % 7));
}

/** Monday whose report should exist by now (this week's, once it is Monday 8:30), or null. */
export function dueMeeting(now = new Date()) {
  const mon = mondayOnOrBefore(iso(now));
  const at = D(mon);
  at.setHours(REPORT_HOUR, REPORT_MINUTE, 0, 0);
  return now >= at ? mon : null;
}

/** Week covered by the report for a Monday meeting: the 7 days before it. */
export function periodOf(meeting: string) {
  const from = plus(meeting, -7);
  return { from, to: plus(meeting, -1), ...isoWeek(from) };
}
export const rangeLabel = (r: Pick<WeeklyReport, "from" | "to">) => {
  const a = D(r.from),
    b = D(plus(r.from, 4)); // Mon–Fri
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${dm(iso(b))}`
    : `${dm(r.from)} – ${dm(iso(b))}`;
};

/* Firestore can't hold an array inside an array, so each row is saved as { c: [...] }.
 * The app works with plain string[][]: pack before saving, unpack after reading.
 * Unpack also accepts plain rows (demo data saved by the first version). */
type StoredRow = { c: string[] } | string[];
export function packParts(parts: ReportPart[]): ReportPart[] {
  return parts.map((p) => ({
    ...p,
    secs: p.secs.map((s) => ({ ...s, rows: s.rows.map((c) => ({ c })) })),
  })) as unknown as ReportPart[];
}
export function unpackParts(parts: ReportPart[] | undefined): ReportPart[] {
  return (parts ?? []).map((p) => ({
    ...p,
    secs: (p.secs ?? []).map((s) => ({
      ...s,
      rows: ((s.rows ?? []) as unknown as StoredRow[]).map((r) =>
        Array.isArray(r) ? r : (r?.c ?? []),
      ),
    })),
  }));
}
export const unpackReport = (r: WeeklyReport): WeeklyReport => ({
  ...r,
  parts: unpackParts(r.parts),
});

/** "[like this]" is a blank you fill in. */
export const isBlank = (v: string) => /^\[.*\]$/.test(v.trim());

const sec = (
  key: string,
  title: string,
  src: string,
  cols: string[],
  rows: string[][],
  numbered = true,
): ReportSection => ({
  key,
  title,
  src,
  cols: numbered ? ["No.", ...cols] : cols,
  rows: numbered ? rows.map((r, i) => [String(i + 1), ...r]) : rows,
});

/** Builds parts 1–7 from your data, and part 8 from last week's open action items. */
export function buildParts(
  db: Db,
  meeting: string,
  prev?: WeeklyReport | null,
): ReportPart[] {
  const { from, to } = periodOf(meeting);
  const nextEnd = plus(meeting, 6);
  const in2w = plus(meeting, 13);
  const lead = db.projects.filter((p) => p.role === "PIC");
  const projects: Project[] = lead.length ? lead : db.projects;
  const pids = new Set(projects.map((p) => p.id));
  const pn = (id: string | null) =>
    db.projects.find((p) => p.id === id)?.name ?? "—";
  const who = (t: Pick<Task, "internId">) => {
    const i = t.internId
      ? db.interns.find((x) => x.id === t.internId)
      : undefined;
    return i ? shortName(i) : "Me";
  };
  // A report can be for a past week: judge tasks as they stood at that meeting.
  const asOf = meeting < today() ? meeting : today();
  /** Finished before the meeting (handed in or completed). */
  const doneBy = (t: Task) =>
    t.status === "Complete" && deliveredOn(t) < meeting;
  /** Created by the meeting day (leaves out tasks added later, for past weeks). */
  const existed = (t: Task) => !t.createdAt || day(t.createdAt) <= meeting;
  const open = (t: Task) => existed(t) && !doneBy(t) && t.status !== "Backlog";
  const late = (t: Task) =>
    open(t) &&
    t.status !== "In Review" &&
    !!t.dueDate &&
    t.dueDate < asOf &&
    !(t.status === "Complete" && deliveredOn(t) <= t.dueDate);
  const ts = db.tasks.filter((t) => t.projectId && pids.has(t.projectId));
  // counted in the week it was handed in (sent for review), else the week it was completed
  const doneIn = (t: Task) =>
    t.status === "Complete" && deliveredOn(t) >= from && deliveredOn(t) <= to;
  const dueNext = (t: Task) =>
    open(t) && !!t.dueDate && t.dueDate >= meeting && t.dueDate <= nextEnd;
  const byProj = (a: Task, b: Task) =>
    pn(a.projectId).localeCompare(pn(b.projectId)) ||
    (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9");
  const activeInterns = db.interns.filter((i) => i.status === "Active");
  const team = (p: Project) => [
    "Me",
    ...activeInterns.filter((i) => onProject(i, p.id)).map((i) => shortName(i)),
  ];
  const checklist = (t: Task) => {
    const c = t.checklist ?? [];
    return c.length ? `${c.filter((x) => x.done).length}/${c.length}` : "";
  };
  const bare = (v?: string) =>
    (v ?? "")
      .trim()
      .replace(/^v(er)?\.?\s*/i, "")
      .toLowerCase();
  /** Live / Staging when the task's milestone version is what's deployed. */
  const where = (t: Task) => {
    // set by hand in "Mark as done"
    if (t.env === "Live" || t.env === "Staging")
      return t.envVersion ? `${t.env} (${t.envVersion})` : t.env;
    if (t.env === "None") return "Complete";
    const p = db.projects.find((x) => x.id === t.projectId);
    const m = p?.milestones?.find((x) => x.id === t.milestoneId);
    const v = bare(m?.version);
    if (p && v) {
      if (v === bare(p.versionLive)) return "Live";
      if (v === bare(p.versionStaging)) return "Staging";
    }
    return "Complete";
  };
  const daysApart = (a: string, b: string) =>
    Math.round((D(b).getTime() - D(a).getTime()) / 86400000);
  /** "Done 2 days late", "Extended once" … for the Remarks column. */
  const remarkDone = (t: Task) => {
    const out: string[] = [];
    const c = deliveredOn(t);
    if (t.dueDate && c && c > t.dueDate) {
      const n = daysApart(t.dueDate, c);
      out.push(`Done ${n} day${n === 1 ? "" : "s"} late`);
    }
    const ok = (t.extensions ?? []).filter((e) => e.status === "approved");
    if (ok.length)
      out.push(`Extended ${ok.length === 1 ? "once" : `${ok.length}×`}`);
    if (t.sentBack) out.push(`Sent back ${t.sentBack}×`);
    if (t.doneNote) out.unshift(t.doneNote);
    return out.join(" · ");
  };
  const remarkPlan = (t: Task) => {
    const out: string[] = [];
    const w = t.waitingOn
      ? db.tasks.find((x) => x.id === t.waitingOn && x.status !== "Complete")
      : undefined;
    if (w) out.push(`Waiting on ${who(w)}`);
    if (t.status === "In Progress" || t.status === "In Review")
      out.push(t.status === "In Review" ? "In review" : "Started");
    if (t.status === "On Hold") out.push("On hold");
    const e = pendingExt(t);
    if (e) out.push(`Extension asked to ${dm(e.to)}`);
    else {
      const ok = (t.extensions ?? [])
        .filter((x) => x.status === "approved")
        .at(-1);
      if (ok && ok.from) out.push(`Extended from ${dm(ok.from)}`);
    }
    return out.join(" · ");
  };

  /* 1. Project updates */
  const status = projects.map((p) => {
    const pt = db.tasks.filter(
      (t) => t.projectId === p.id && t.status !== "Backlog",
    );
    const d = pt.filter((t) => t.status === "Complete").length;
    const ms = projectMilestones(p, db.tasks).find(
      (m) => m.status !== "Completed",
    );
    return [
      p.name,
      p.phase,
      p.versionLive || "—",
      p.versionStaging || "—",
      pt.length ? `${Math.round((d / pt.length) * 100)}%` : "—",
      ms ? `${ms.title}${ms.end ? ` · ${dm(ms.end)}` : ""}` : "—",
    ];
  });
  const completed = ts
    .filter(doneIn)
    .sort(byProj)
    .map((t) => [pn(t.projectId), t.title, who(t), where(t), remarkDone(t)]);

  /* 2. Weekly planning */
  const plan = ts
    .filter(dueNext)
    .sort(byProj)
    .map((t) => [
      pn(t.projectId),
      t.title,
      who(t),
      dm(t.dueDate),
      remarkPlan(t),
    ]);

  /* 3. Prioritisation */
  const bugLike = (t: Task) => /^(fix|bug)|\bbug\b|fixing/i.test(t.title);
  const reqLike = (t: Task) => /^(fr|cr)\b/i.test(t.title.trim());
  const soon = (t: Task) =>
    !!t.dueDate && t.dueDate >= meeting && t.dueDate <= plus(meeting, 2);
  const prio = ts
    .filter(
      (t) =>
        open(t) &&
        (late(t) ||
          soon(t) ||
          soon(t) ||
          t.priority === "High" ||
          t.status === "In Review" ||
          bugLike(t) ||
          reqLike(t)),
    )
    .map((t) => ({
      t,
      type: late(t)
        ? "Overdue"
        : t.status === "In Review"
          ? "Pending review"
          : bugLike(t)
            ? "Bug"
            : reqLike(t)
              ? "Feature request"
              : t.priority === "High"
                ? "High priority"
                : "Due soon",
      rank: late(t) ? 0 : t.priority === "High" ? 1 : soon(t) ? 2 : 3,
    }))
    .sort((a, b) => a.rank - b.rank || byProj(a.t, b.t))
    .slice(0, 15)
    .map(({ t, type }) => [
      pn(t.projectId),
      t.title,
      type,
      t.priority,
      who(t),
      dm(t.dueDate) || "—",
    ]);

  /* 4. Resource allocation */
  const manpower = projects.map((p) => {
    const pt = db.tasks.filter((t) => t.projectId === p.id);
    const lateN = pt.filter(late).length;
    const hold = pt.filter((t) => t.status === "On Hold").length;
    return [
      p.name,
      team(p).join(", "),
      String(pt.filter(open).length),
      String(pt.filter(dueNext).length),
      [lateN ? `${lateN} overdue` : "", hold ? `${hold} on hold` : ""]
        .filter(Boolean)
        .join(" · "),
    ];
  });
  const people: { name: string; match: (t: Task) => boolean }[] = [
    { name: "Me", match: (t) => !t.internId },
    ...activeInterns.map((i: Intern) => ({
      name: shortName(i),
      match: (t: Task) => t.internId === i.id,
    })),
  ];
  const conflicts = people
    .map((x) => {
      const due = db.tasks.filter((t) => x.match(t) && dueNext(t));
      const ps = [...new Set(due.map((t) => pn(t.projectId)))];
      if (ps.length < 2 && due.length < 4) return null;
      return [
        x.name,
        ps.join(", "),
        `${due.length} tasks due ${dm(meeting)}–${dm(nextEnd)}${ps.length > 1 ? ` across ${ps.length} projects` : ""}`,
        "[Action]",
      ];
    })
    .filter((r): r is string[] => !!r);
  // internships ending in the next 2 weeks with work still open
  for (const i of activeInterns) {
    if (!i.endDate || i.endDate < meeting || i.endDate > in2w) continue;
    const left = db.tasks.filter((t) => t.internId === i.id && open(t));
    conflicts.push([
      shortName(i),
      [...new Set(left.map((t) => pn(t.projectId)))].join(", ") || "—",
      `Internship ends ${dm(i.endDate)}${left.length ? ` · ${left.length} open task${left.length === 1 ? "" : "s"} to hand over` : ""}`,
      "[Action]",
    ]);
  }
  // interns with nothing open: free to take more
  for (const i of activeInterns) {
    if (db.tasks.some((t) => t.internId === i.id && open(t))) continue;
    conflicts.push([
      shortName(i),
      db.projects
        .filter((p) => onProject(i, p.id))
        .map((p) => p.name)
        .join(", ") || "—",
      "No open tasks · free to take more",
      "[Assign]",
    ]);
  }
  conflicts.push([
    "[Name / role]",
    "[Project]",
    "[Manpower needed]",
    "[Action]",
  ]);

  /* 5. Issues & blockers */
  const issues = ts
    .filter((t) => existed(t) && !doneBy(t))
    .map((t) => {
      const w = t.waitingOn
        ? db.tasks.find((x) => x.id === t.waitingOn && x.status !== "Complete")
        : undefined;
      const ext = pendingExt(t);
      const impact = ext
        ? `Extension asked: due ${dm(ext.from)} → ${dm(ext.to)}`
        : t.status === "On Hold"
          ? `On hold${t.notes ? `: ${t.notes.split("\n")[0].slice(0, 80)}` : ""}`
          : w
            ? `Waiting on “${w.title}” (${who(w)})`
            : "";
      return impact
        ? [pn(t.projectId), t.title, impact, "[Action]", who(t)]
        : null;
    })
    .filter((r): r is string[] => !!r);
  for (const t of ts.filter((x) => open(x) && late(x) && !pendingExt(x))) {
    const n = daysApart(
      t.dueDate!,
      iso(new Date()) < meeting ? iso(new Date()) : meeting,
    );
    if (
      n >= 3 &&
      t.status !== "On Hold" &&
      !issues.some((r) => r[1] === t.title)
    )
      issues.push([
        pn(t.projectId),
        t.title,
        `${n} days overdue`,
        "[Action]",
        who(t),
      ]);
  }
  for (const p of projects)
    if (p.blocker?.trim())
      issues.unshift([
        p.name,
        p.blocker.trim(),
        "Project blocker",
        "[Action]",
        "Me",
      ]);
  const decisions = ts
    .filter((t) => t.status === "In Review")
    .map((t) => [
      `${t.title}: waiting for your review`,
      pn(t.projectId),
      "Me",
      dm(day(t.submittedAt)) || "—",
    ]);
  decisions.push([
    "[Item needing a management decision]",
    "[Project]",
    "Management",
    "[Since]",
  ]);

  /* 6. Target & commitment */
  const deliver = projects
    .flatMap((p) =>
      projectMilestones(p, db.tasks)
        .filter(
          (m) =>
            m.status !== "Completed" &&
            !!m.end &&
            m.end >= meeting &&
            m.end <= in2w,
        )
        .map((m) => ({
          p,
          m,
          risk:
            m.overdue ||
            db.tasks.some(
              (t) => t.projectId === p.id && t.milestoneId === m.id && late(t),
            ),
        })),
    )
    .sort((a, b) => (a.m.end ?? "").localeCompare(b.m.end ?? ""))
    .map(({ p, m, risk }) => {
      const pics = [
        ...new Set(
          db.tasks
            .filter((t) => t.projectId === p.id && t.milestoneId === m.id)
            .map(who),
        ),
      ];
      return [
        m.title,
        p.name,
        pics.join(", ") || "Me",
        dm(m.end),
        `${risk ? "At risk" : "On track"}${m.total ? ` · ${m.done}/${m.total} done` : ""}`,
      ];
    });
  // the project's own "next milestone" when it has no timeline yet
  for (const p of projects)
    if (
      !(p.milestones ?? []).length &&
      p.nextMilestone?.trim() &&
      p.milestoneDate &&
      p.milestoneDate >= meeting &&
      p.milestoneDate <= in2w
    )
      deliver.push([
        p.nextMilestone.trim(),
        p.name,
        "Me",
        dm(p.milestoneDate),
        "[Status]",
      ]);
  if (!deliver.length)
    deliver.push(["[Deliverable]", "[Project]", "[PIC]", "[Date]", "[Status]"]);

  /* 7. My work */
  const mine = db.tasks.filter((t) => !t.internId);
  const myDone = mine
    .filter(doneIn)
    .sort(byProj)
    .map((t) => [
      pn(t.projectId),
      t.title,
      (t.checklist ?? [])
        .filter((c) => c.done)
        .map((c) => c.t)
        .join(", ") || "Done",
      where(t),
      remarkDone(t),
    ]);
  const myOngoing = mine
    .filter((t) => t.status === "In Progress" || t.status === "On Hold")
    .sort(byProj)
    .map((t) => [
      pn(t.projectId),
      t.title,
      [checklist(t), t.status === "On Hold" ? "On hold" : ""]
        .filter(Boolean)
        .join(" · ") || "In progress",
      (t.checklist ?? [])
        .filter((c) => !c.done)
        .map((c) => c.t)
        .join(", ") || "[Remaining work]",
      dm(t.dueDate) || "—",
    ]);
  const myPlan = mine
    .filter(dueNext)
    .sort(byProj)
    .map((t) => [
      pn(t.projectId),
      t.title,
      t.notes ? t.notes.split("\n")[0].slice(0, 90) : "",
      dm(t.dueDate),
    ]);

  /* 8. Action items: last week's open ones carry over */
  const carry =
    (prev ? unpackParts(prev.parts) : [])
      .find((x) => x.key === "p8")
      ?.secs[0]?.rows.filter(
        (r) =>
          r.length >= 5 &&
          !isBlank(r[1]) &&
          r[1].trim() &&
          !/^(done|complete|closed)$/i.test(r[4].trim()),
      )
      .map((r) => [
        /\(from Week \d+\)$/.test(r[1])
          ? r[1]
          : `${r[1]} (from Week ${prev?.week})`,
        r[2],
        r[3],
        r[4] || "Pending",
      ]) ?? [];
  const actions = [...carry, ["[Action item]", "[Name]", "[Date]", "Pending"]];

  const none = (rows: string[][], n: number) =>
    rows.length
      ? rows
      : [
          Array(n)
            .fill("")
            .map((_, i) => (i ? "" : "Nothing this week")),
        ];

  return [
    {
      key: "p1",
      title: "1. PROJECT UPDATES",
      note: "Current status of the projects where I am the Project PIC.",
      secs: [
        sec(
          "s11",
          "1.1 Project Status",
          "Projects you lead · phase, versions, progress from tasks",
          [
            "Project",
            "Status",
            "Live",
            "Staging",
            "Progress",
            "Next Milestone",
          ],
          status,
          false,
        ),
        sec(
          "s12",
          "1.2 Completed Last Week",
          "Completed last week in your projects, interns too",
          ["Project", "Task / Activity", "Done By", "Status", "Remarks"],
          none(completed, 5),
        ),
      ],
    },
    {
      key: "p2",
      title: "2. WEEKLY PLANNING",
      note: "Development plan and targets for this week.",
      secs: [
        sec(
          "s21",
          "2.1 This Week's Project Plan",
          `Due ${dm(meeting)}–${dm(nextEnd)} in your projects`,
          ["Project", "Planned Activity", "PIC", "Target Date", "Remark"],
          none(plan, 5),
        ),
      ],
    },
    {
      key: "p3",
      title: "3. TASK PRIORITISATION",
      note: "Urgent tasks, important features, bugs and pending requests.",
      secs: [
        sec(
          "s31",
          "3.1 Priority List",
          "Overdue, High priority, bugs (FR/CR/Fix) and In Review",
          ["Project", "Item", "Type", "Priority", "PIC", "Due"],
          none(prio, 6),
        ),
      ],
    },
    {
      key: "p4",
      title: "4. RESOURCE ALLOCATION",
      note: "Who works on what, and where people are stretched.",
      secs: [
        sec(
          "s41",
          "4.1 Manpower by Project",
          "Interns on each project · open tasks · due this week",
          ["Project", "Team", "Open Tasks", "Due This Week", "Remarks"],
          manpower,
          false,
        ),
        sec(
          "s42",
          "4.2 Conflicts & Manpower Needs",
          "People with many tasks due, or due in more than one project",
          ["Person", "Projects", "Conflict / Need", "Action"],
          conflicts,
        ),
      ],
    },
    {
      key: "p5",
      title: "5. ISSUES & BLOCKERS",
      note: "Challenges, dependencies and decisions that need management attention.",
      secs: [
        sec(
          "s51",
          "5.1 Issues / Risks / Blockers",
          "On Hold, Waiting on, extension requests",
          [
            "Project",
            "Issue / Risk",
            "Impact",
            "Action Taken / Required",
            "PIC",
          ],
          none(issues, 5),
        ),
        sec(
          "s52",
          "5.2 Decisions Needed",
          "Waiting on others · needs management decision",
          ["Item", "Project", "Waiting On", "Since"],
          decisions,
        ),
      ],
    },
    {
      key: "p6",
      title: "6. TARGET & COMMITMENT",
      note: "Deliverables, PIC and expected completion dates.",
      secs: [
        sec(
          "s61",
          "6.1 Deliverables",
          "Milestones due in the next 2 weeks",
          ["Deliverable", "Project", "PIC", "Expected Completion", "Status"],
          deliver,
        ),
      ],
    },
    {
      key: "p7",
      title: "7. MY WORK",
      note: "My own tasks, part of my main job responsibilities.",
      secs: [
        sec(
          "s71",
          "7.1 Last Week's Work Progress",
          "Your own tasks completed last week",
          ["Project", "Task / Module", "Work Done", "Status", "Remarks"],
          none(myDone, 5),
        ),
        sec(
          "s72",
          "7.2 Ongoing Tasks",
          "Yours, In Progress or On Hold · checklist shows progress",
          [
            "Project",
            "Task",
            "Current Progress",
            "Remaining Work",
            "Target Date",
          ],
          none(myOngoing, 5),
        ),
        sec(
          "s73",
          "7.3 This Week's Work Plan",
          `Yours, due ${dm(meeting)}–${dm(nextEnd)}`,
          ["Project", "Task / Module", "Planned Work", "Target Date"],
          none(myPlan, 4),
        ),
      ],
    },
    {
      key: "p8",
      title: "8. MEETING SUMMARY & ACTION ITEMS",
      note: "Fill in during the meeting. Open items carry over to next week.",
      secs: [
        sec(
          "s81",
          "Action items",
          "Filled in the meeting",
          [
            "Discussion / Action Item",
            "Person In Charge",
            "Due Date",
            "Status",
          ],
          actions,
        ),
      ],
    },
  ];
}

/** A whole new report for a Monday meeting. */
export function newReport(
  db: Db,
  meeting: string,
  auto: boolean,
): Omit<WeeklyReport, "id"> {
  const prev = [...db.reports]
    .filter((r) => r.meeting < meeting)
    .sort((a, b) => b.meeting.localeCompare(a.meeting))[0];
  const p = periodOf(meeting);
  const prof = db.profile[0];
  return {
    week: p.week,
    year: p.year,
    from: p.from,
    to: p.to,
    meeting,
    status: "draft",
    preparedBy: prof?.name || "[Your name]",
    position: prof?.title || "[Your position]",
    // saved packed (see packParts)
    parts: packParts(buildParts(db, meeting, prev)),
    notes: "",
    generatedAt: new Date().toISOString(),
    auto,
  };
}

/** Rows that count as content (not blanks or "Nothing this week"). */
export function realRows(r: WeeklyReport, key: string) {
  const s = unpackParts(r.parts)
    .flatMap((p) => p.secs)
    .find((x) => x.key === key);
  return (s?.rows ?? []).filter(
    (row) =>
      !row.slice(1).every((c) => !c || isBlank(c)) &&
      row[1] !== "Nothing this week" &&
      row[0] !== "Nothing this week",
  ).length;
}

/** The report as Markdown, ready to paste. */
export function toMarkdown(r: WeeklyReport) {
  const esc = (v: string) => v.replace(/\|/g, "\\|");
  const table = (s: ReportSection) =>
    [
      `| ${s.cols.join(" | ")} |`,
      `| ${s.cols.map(() => "---").join(" | ")} |`,
      ...s.rows.map(
        (row) => `| ${row.map((c) => esc(c || " ")).join(" | ")} |`,
      ),
    ].join("\n");
  return [
    `**Week:** ${r.week} · ${rangeLabel(r)}  `,
    `**Meeting Date:** ${D(r.meeting).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}  `,
    `**Prepared By:** ${r.preparedBy}  `,
    `**Position:** ${r.position}`,
    "",
    "---",
    "",
    ...r.parts.flatMap((pt) => [
      `# ${pt.title}`,
      "",
      `_${pt.note}_`,
      "",
      ...pt.secs.flatMap((s) => [`## ${s.title}`, "", table(s), ""]),
    ]),
    ...(r.notes.trim()
      ? ["**Additional Notes:**", "", r.notes.trim(), ""]
      : []),
  ].join("\n");
}

/** Fill in again, but keep what you typed: for a row that is still there
 * (same first two columns), cells you filled where the new value is empty or a blank stay. */
export function keepEdits(oldParts: ReportPart[], fresh: ReportPart[]) {
  const key = (r: string[], numbered: boolean) =>
    (numbered ? r.slice(1, 3) : r.slice(0, 2)).join("¦").toLowerCase();
  return fresh.map((p) => {
    const op = oldParts.find((x) => x.key === p.key);
    if (!op) return p;
    return {
      ...p,
      secs: p.secs.map((s) => {
        const os = op.secs.find((x) => x.key === s.key);
        if (!os) return s;
        const numbered = s.cols[0] === "No.";
        return {
          ...s,
          rows: s.rows.map((row) => {
            const old = os.rows.find(
              (r) => key(r, numbered) === key(row, numbered),
            );
            if (!old) return row;
            return row.map((c, i) =>
              (!c.trim() || isBlank(c)) && old[i]?.trim() && !isBlank(old[i])
                ? old[i]
                : c,
            );
          }),
        };
      }),
    };
  });
}

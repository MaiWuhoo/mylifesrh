"use client";

import { CalSideBox, CalView, type CalItem } from "@/components/calview";
import { usePortal } from "@/components/portal/PortalProvider";
import { today } from "@/lib/format";
import { addDaysFrom } from "@/lib/portal";

export default function PortalCalendar() {
  const { view, tasks, href } = usePortal();
  if (!view) return null;
  const pn = (id: string | null) =>
    view.projects.find((p) => p.id === id)?.name;
  const join = (...a: (string | undefined | false)[]) =>
    a.filter(Boolean).join(" · ");

  const items: CalItem[] = [
    ...tasks
      .filter((t) => t.dueDate)
      .map((t) => ({
        key: "t" + t.id,
        date: t.dueDate!,
        title: t.title,
        meta: join(pn(t.projectId), "Due"),
        kind: "task" as const,
        done: t.status === "Complete",
        projectId: t.projectId,
        href: href(`/portal/tasks?task=${t.id}`),
      })),
    ...view.events.map((e) => ({
      key: "e" + e.id,
      date: e.date,
      time: e.time,
      title: e.title,
      meta: join(pn(e.projectId), e.time, e.forMe ? "Just you" : "", e.notes),
      kind: (e.type === "Meeting"
        ? "meet"
        : e.type === "Leave"
          ? "leave"
          : e.type === "Deadline"
            ? "due"
            : "other") as CalItem["kind"],
      projectId: e.projectId,
    })),
    ...view.projects.flatMap((p) =>
      (p.milestones ?? [])
        .filter((m) => m.end || m.start)
        .map((m) => ({
          key: "m" + m.id,
          date: (m.end || m.start)!,
          title: m.title,
          meta: join(p.name, `${m.kind} milestone`),
          kind: "ms" as const,
          done: !!m.doneOn,
          projectId: p.id,
          href: href("/portal/project"),
        })),
    ),
    {
      key: "start",
      date: view.startDate,
      title: "Internship starts",
      meta: "Day 1",
      kind: "intern",
    },
    {
      key: "end",
      date: view.endDate,
      title: "Last day of internship",
      meta: "Internship ends",
      kind: "intern",
    },
  ];

  const t0 = today(),
    n14 = addDaysFrom(t0, 14);
  const fmt = (s: string) =>
    new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  const soon = items
    .filter(
      (i) => !i.done && i.date >= t0 && i.date <= n14 && i.kind !== "task",
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5)
    .map((i) => ({
      key: i.key,
      initial: String(+i.date.slice(8)),
      name: i.title,
      text: fmt(i.date),
      cls:
        i.kind === "leave"
          ? "bg-green-100 text-green-800"
          : i.kind === "ms"
            ? "bg-purple-100 text-purple-800"
            : "bg-amber-100 text-amber-800",
    }));

  return (
    <CalView
      accent="teal"
      title="Calendar"
      sub={`Your due dates, meetings, milestones and leave. Going on leave? Tell ${view.mentorName} and it shows here.`}
      items={items}
      projects={view.projects.map((p) => ({ id: p.id, name: p.name }))}
      aside={
        <CalSideBox
          title="Coming up (14 days)"
          rows={soon}
          empty="Nothing else in the next two weeks."
        />
      }
    />
  );
}

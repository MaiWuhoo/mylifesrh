"use client";

import { CalendarBoard, useEventForm } from "@/components/calendar";
import { useData } from "@/components/providers/DataProvider";
import { Btn, PageHead } from "@/components/ui";
import { addDays, today } from "@/lib/format";

export default function CalendarPage() {
  const openEvent = useEventForm();
  const { db } = useData();
  const t = today(), wk = addDays(7);
  const evs = db.events.filter((e) => e.date >= t && e.date <= wk).length;
  const due = db.tasks.filter((x) => x.status !== "Complete" && !!x.dueDate && x.dueDate >= t && x.dueDate <= wk).length;
  return (
    <div className="space-y-4">
      <PageHead title="Calendar" sub={`Next 7 days: ${evs} ${evs === 1 ? "event" : "events"} · ${due} ${due === 1 ? "task" : "tasks"} due`}>
        <Btn onClick={() => openEvent()}>+ Event</Btn>
      </PageHead>
      <CalendarBoard />
    </div>
  );
}

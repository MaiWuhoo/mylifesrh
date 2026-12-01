"use client";

import { CalendarBoard, useEventForm } from "@/components/calendar";
import { Btn, PageHead } from "@/components/ui";

export default function CalendarPage() {
  const openEvent = useEventForm();
  return (
    <div className="space-y-4">
      <PageHead title="Calendar">
        <Btn onClick={() => openEvent()}>+ Event</Btn>
      </PageHead>
      <CalendarBoard />
    </div>
  );
}

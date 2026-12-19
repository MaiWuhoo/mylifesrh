"use client";

import { useEffect } from "react";
import { dueMeeting, newReport } from "@/lib/report";
import { useAuth } from "./providers/AuthProvider";
import { useData } from "./providers/DataProvider";

// one try per meeting per page load, even if the effect runs twice
const tried = new Set<string>();

/**
 * Monday from 8:30 AM: fills in the weekly report for that day's meeting
 * the first time you open OrvexaPath, if it isn't there yet.
 */
export function useAutoReport() {
  const { user } = useAuth();
  const { db, ready, add } = useData();
  const mentor = !!user && user.role !== "intern";

  useEffect(() => {
    if (!ready || !mentor) return;
    const check = () => {
      const m = dueMeeting();
      if (!m || tried.has(m)) return;
      // already there, or you already made one for a later meeting
      if (db.reports.some((r) => r.meeting >= m)) return;
      // nothing to report on in a brand-new account
      if (!db.tasks.length && !db.projects.length) return;
      // first time ever and it's not Monday: wait for the next Monday instead of
      // filling in a report for a meeting that has already passed
      if (!db.reports.length && new Date().getDay() !== 1) return;
      tried.add(m);
      add("reports", newReport(db, m, true)).catch(() => tried.delete(m));
    };
    check();
    // the app may stay open past 8:30 on a Monday
    const t = setInterval(check, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [ready, mentor, db, add]);
}

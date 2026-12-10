"use client";

import { useEffect, useRef } from "react";
import { syncPortals } from "@/lib/portalStore";
import { useAuth } from "../providers/AuthProvider";
import { useData } from "../providers/DataProvider";
import { useUi } from "../providers/UiProvider";

/**
 * Your app keeps each intern's portal copy up to date (project info, shared links, onboarding, access).
 * Runs a moment after your data changes. Demo mode has nothing to sync.
 */
export function usePortalSync() {
  const { mode, user } = useAuth();
  const { db, ready } = useData();
  const { toast } = useUi();
  const warned = useRef(false);
  const on =
    mode === "firebase" &&
    user?.role === "mentor" &&
    ready &&
    db.interns.some((i) => i.portal && i.portal.status !== "off");

  useEffect(() => {
    if (!on || !user) return;
    const t = setTimeout(() => {
      let name = user.name;
      try {
        name = localStorage.getItem("OrvexaPath-mentor-name") || user.name;
      } catch {}
      syncPortals(user.uid, name || "your mentor", db, user.email).catch(
        (e: Error) => {
          if (warned.current) return;
          warned.current = true;
          toast(
            /permission/i.test(e.message)
              ? "Intern portal not updated: publish the new Firestore rules first."
              : `Intern portal not updated: ${e.message}`,
          );
        },
      );
    }, 1500);
    return () => clearTimeout(t);
  }, [on, db, user, toast]);
}

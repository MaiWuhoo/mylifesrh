"use client";

import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from "firebase/auth";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getFirebase, isFirebaseConfigured } from "@/lib/firebase";

export type Mode = "firebase" | "demo";
interface AppUser {
  uid: string;
  email: string;
  name: string;
}
interface AuthState {
  mode: Mode | null;
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  startDemo: () => void;
  signOut: () => Promise<void>;
}

const MODE_KEY = "mylifesrh-mode";
const allowedEmails = (process.env.NEXT_PUBLIC_ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
const DEMO_USER: AppUser = { uid: "demo", email: "demo@local", name: "Demo" };

const Ctx = createContext<AuthState | null>(null);

function initialMode(): Mode | null {
  if (typeof window === "undefined") return null;
  if (process.env.NEXT_PUBLIC_DEMO === "1") return "demo";
  try {
    if (localStorage.getItem(MODE_KEY) === "demo") return "demo";
  } catch {}
  return isFirebaseConfigured ? "firebase" : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const m = initialMode();
    // Reading localStorage must happen after mount to avoid a hydration mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(m);
    if (m === "demo") {
      setUser(DEMO_USER);
      setLoading(false);
      return;
    }
    if (m !== "firebase") {
      setLoading(false);
      return;
    }
    const { auth } = getFirebase();
    return onAuthStateChanged(auth, async (u) => {
      if (u && allowedEmails.length && !allowedEmails.includes((u.email ?? "").toLowerCase())) {
        setError(`${u.email} is not allowed to use this app.`);
        await fbSignOut(auth);
        setUser(null);
      } else {
        setUser(u ? { uid: u.uid, email: u.email ?? "", name: u.displayName ?? "" } : null);
      }
      setLoading(false);
    });
  }, []);

  const signIn = async () => {
    setError(null);
    try {
      await signInWithPopup(getFirebase().auth, new GoogleAuthProvider());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    }
  };
  const startDemo = () => {
    try {
      localStorage.setItem(MODE_KEY, "demo");
    } catch {}
    setMode("demo");
    setUser(DEMO_USER);
  };
  const signOut = async () => {
    if (mode === "demo") {
      try {
        localStorage.removeItem(MODE_KEY);
      } catch {}
      setUser(null);
      setMode(isFirebaseConfigured ? "firebase" : null);
      return;
    }
    await fbSignOut(getFirebase().auth);
  };

  return <Ctx.Provider value={{ mode, user, loading, error, signIn, startDemo, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
}

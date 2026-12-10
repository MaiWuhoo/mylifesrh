"use client";

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
} from "firebase/auth";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { getFirebase, isFirebaseConfigured } from "@/lib/firebase";
import { readAccess, type AccessInfo } from "@/lib/portalStore";

export type Mode = "firebase" | "demo";
export type Role = "mentor" | "intern";
interface AppUser {
  uid: string;
  email: string;
  name: string;
  role: Role;
  /** Set for interns: whose workspace and which intern record. internId is "" in demo until data loads. */
  access?: { mentorUid: string; internId: string };
}
interface AuthState {
  mode: Mode | null;
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  startDemo: (role?: Role) => void;
  signOut: () => Promise<void>;
}

const MODE_KEY = "mylifesrh-mode";
const ROLE_KEY = "OrvexaPath-demo-role";
const allowedEmails = (process.env.NEXT_PUBLIC_ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
const DEMO_USER: AppUser = {
  uid: "demo",
  email: "demo@local",
  name: "Demo",
  role: "mentor",
};
const DEMO_INTERN: AppUser = {
  uid: "demo-intern",
  email: "intern@local",
  name: "Intern",
  role: "intern",
  access: { mentorUid: "demo", internId: "" },
};
const demoUser = (role?: string | null) =>
  role === "intern" ? DEMO_INTERN : DEMO_USER;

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
      let r: string | null = null;
      try {
        r = localStorage.getItem(ROLE_KEY);
      } catch {}
      setUser(demoUser(r));
      setLoading(false);
      return;
    }
    if (m !== "firebase") {
      setLoading(false);
      return;
    }
    const { auth } = getFirebase();
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setUser(null);
        setLoading(false);
        return;
      }
      const email = (u.email ?? "").toLowerCase();
      const base = { uid: u.uid, email, name: u.displayName ?? "" };
      // 1. you (the allowed list)  2. an intern with portal access  3. nobody else
      if (allowedEmails.includes(email)) {
        setUser({ ...base, role: "mentor" });
        setLoading(false);
        return;
      }
      let acc: AccessInfo | null = null;
      try {
        acc = await readAccess(email);
      } catch {
        acc = null;
      }
      if (acc?.active) {
        setUser({
          ...base,
          role: "intern",
          access: { mentorUid: acc.mentorUid, internId: acc.internId },
        });
      } else if (acc) {
        setError(
          `Portal access for ${u.email} has ended. Ask your mentor if you still need it.`,
        );
        await fbSignOut(auth);
        setUser(null);
      } else if (!allowedEmails.length) {
        // no allowed list set: keep the old behaviour (anyone signing in is the workspace owner)
        setUser({ ...base, role: "mentor" });
      } else {
        setError(
          `${u.email} has no access. Interns: ask your mentor to give portal access to this Google account.`,
        );
        await fbSignOut(auth);
        setUser(null);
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
  const startDemo = (role: Role = "mentor") => {
    try {
      localStorage.setItem(MODE_KEY, "demo");
      localStorage.setItem(ROLE_KEY, role);
    } catch {}
    setMode("demo");
    setUser(demoUser(role));
  };
  const signOut = async () => {
    if (mode === "demo") {
      try {
        localStorage.removeItem(MODE_KEY);
        localStorage.removeItem(ROLE_KEY);
      } catch {}
      setUser(null);
      setMode(isFirebaseConfigured ? "firebase" : null);
      return;
    }
    await fbSignOut(getFirebase().auth);
  };

  return (
    <Ctx.Provider
      value={{ mode, user, loading, error, signIn, startDemo, signOut }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside <AuthProvider>");
  return c;
}

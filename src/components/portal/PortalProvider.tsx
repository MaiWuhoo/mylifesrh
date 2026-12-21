"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  buildPortal,
  internCanMove,
  sharedNotes,
  type PortalNote,
  type PortalView,
} from "@/lib/portal";
import {
  INTERN_TASK_FIELDS,
  internCreateTask,
  internUpdateTask,
  saveProgress,
  watchNotes,
  watchPortalView,
  watchProgress,
  watchTasks,
} from "@/lib/portalStore";
import { notifySubmitted } from "@/lib/notify";
import type { PortalProgress, Task } from "@/lib/types";
import { useAuth } from "../providers/AuthProvider";
import { useData } from "../providers/DataProvider";

interface PortalState {
  ready: boolean;
  error: string | null;
  view: PortalView | null;
  /** The intern's own tasks. */
  tasks: Task[];
  /** Team-mates' tasks on the same projects (read only). Empty when not shared. */
  team: Task[];
  /** You looking at an intern's portal: buttons are off unless it is demo data. */
  preview: boolean;
  readOnly: boolean;
  update: (t: Task, patch: Partial<Task>) => Promise<void>;
  create: (data: Omit<Task, "id">) => Promise<string>;
  /** Builds a portal link (keeps ?as= while previewing). */
  href: (path: string) => string;
  /** Learning notes in the folders shared with this intern. */
  notes: PortalNote[];
  /** The intern's own onboarding ticks and read notes. */
  progress: Prog;
  setProgress: (p: Prog) => Promise<void>;
}
type Prog = Pick<
  PortalProgress,
  "onboarding" | "read" | "favLinks" | "myLinks" | "profile"
>;
const EMPTY_PROGRESS: Prog = {
  onboarding: {},
  read: {},
  favLinks: {},
  myLinks: [],
  profile: {},
};
/** Shows the intern's own onboarding ticks straight away (the mentor's copy catches up later). */
const withTicks = (
  v: PortalView | null,
  p: Pick<PortalProgress, "onboarding">,
) =>
  v
    ? {
        ...v,
        onboarding: v.onboarding.map((o) => ({
          ...o,
          done: o.done || !!p.onboarding[o.id],
        })),
      }
    : v;
const Ctx = createContext<PortalState | null>(null);
const pick = (patch: Partial<Task>) =>
  Object.fromEntries(
    Object.entries(patch).filter(([k]) =>
      (INTERN_TASK_FIELDS as readonly string[]).includes(k),
    ),
  ) as Partial<Task>;
function guard(view: PortalView | null, t: Task, patch: Partial<Task>) {
  if (!view) throw new Error("Not ready");
  if (patch.status && !internCanMove(view.perms, t.status, patch.status))
    throw new Error("You can't move this task there.");
}

/** Firestore source: a signed-in intern. */
export function RemotePortalProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const m = user?.access?.mentorUid ?? "",
    iid = user?.access?.internId ?? "";
  const [view, setView] = useState<PortalView | null>(null);
  const [viewReady, setViewReady] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksReady, setTasksReady] = useState(false);
  const [teamBy, setTeamBy] = useState<Record<string, Task[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<PortalNote[]>([]);
  const [progress, setProg] = useState<Prog>(EMPTY_PROGRESS);
  const onErr = (e: Error) => setError(e.message);

  useEffect(() => {
    if (!m || !iid) return;
    const a = watchPortalView(
      m,
      iid,
      (v) => {
        setView(v);
        setViewReady(true);
      },
      onErr,
    );
    const b = watchTasks(
      m,
      "internId",
      iid,
      (t) => {
        setTasks(t);
        setTasksReady(true);
      },
      onErr,
    );
    const c = watchNotes(m, iid, setNotes, () => setNotes([]));
    const d = watchProgress(
      m,
      iid,
      (p) =>
        setProg(
          p
            ? {
                onboarding: p.onboarding ?? {},
                read: p.read ?? {},
                favLinks: p.favLinks ?? {},
                myLinks: p.myLinks ?? [],
                profile: p.profile ?? {},
              }
            : EMPTY_PROGRESS,
        ),
      () => setProg(EMPTY_PROGRESS),
    );
    return () => {
      a();
      b();
      c();
      d();
    };
  }, [m, iid]);

  const pids = view?.perms.seeTeam
    ? view.projects.map((p) => p.id).join(",")
    : "";
  useEffect(() => {
    if (!m || !pids) return;
    const subs = pids.split(",").map((pid) =>
      watchTasks(
        m,
        "projectId",
        pid,
        (t) => setTeamBy((s) => ({ ...s, [pid]: t })),
        () => setTeamBy((s) => ({ ...s, [pid]: [] })),
      ),
    );
    return () => subs.forEach((u) => u());
  }, [m, pids]);

  const team = useMemo(
    () =>
      pids
        ? Object.entries(teamBy)
            .filter(([k]) => pids.split(",").includes(k))
            .flatMap(([, v]) => v)
            .filter((t) => t.internId !== iid)
        : [],
    [teamBy, pids, iid],
  );
  const value: PortalState = {
    ready: viewReady && tasksReady,
    error,
    view: withTicks(view, progress),
    notes,
    progress,
    setProgress: async (p) => {
      setProg(p);
      await saveProgress(m, iid, p);
    },
    tasks,
    team,
    preview: false,
    readOnly: false,
    update: async (t, patch) => {
      guard(view, t, patch);
      await internUpdateTask(m, t.id, pick(patch));
      // emails you (if you left it on); the server checks the task really is In Review
      if (patch.status === "In Review" && t.status !== "In Review")
        notifySubmitted(t.id);
    },
    create: (data) => internCreateTask(m, data),
    href: (p) => p,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Local source: demo intern, or you previewing an intern (built from your own data). */
export function LocalPortalProvider({
  internId,
  preview,
  children,
}: {
  internId?: string;
  preview?: boolean;
  children: ReactNode;
}) {
  const { db, ready, error, patch, add, demo } = useData();
  const { user } = useAuth();
  const intern =
    db.interns.find((i) => i.id === internId) ??
    (preview
      ? undefined
      : (db.interns.find(
          (i) => i.portal?.status === "active" && i.status === "Active",
        ) ?? db.interns.find((i) => i.status === "Active")));
  const mentorName = useMemo(() => {
    try {
      return (
        localStorage.getItem("OrvexaPath-mentor-name") ||
        (user?.role === "mentor" ? user.name : "") ||
        "your mentor"
      );
    } catch {
      return "your mentor";
    }
  }, [user]);
  const view = useMemo(
    () =>
      intern
        ? buildPortal(
            db,
            intern,
            mentorName,
            user?.role === "mentor" ? user.email : "",
          )
        : null,
    [db, intern, mentorName, user],
  );
  const notes = useMemo(
    () => (intern ? sharedNotes(db, intern) : []),
    [db, intern],
  );
  const prog = intern
    ? db.portalProgress.find((x) => x.id === intern.id)
    : undefined;
  const progress = prog
    ? {
        onboarding: prog.onboarding ?? {},
        read: prog.read ?? {},
        favLinks: prog.favLinks ?? {},
        myLinks: prog.myLinks ?? [],
        profile: prog.profile ?? {},
      }
    : EMPTY_PROGRESS;
  const pids = view?.perms.seeTeam ? view.projects.map((p) => p.id) : [];
  const readOnly = !!preview && !demo;
  const value: PortalState = {
    ready,
    error,
    view,
    tasks: intern ? db.tasks.filter((t) => t.internId === intern.id) : [],
    team: intern
      ? db.tasks.filter(
          (t) =>
            t.internId !== intern.id &&
            !!t.projectId &&
            pids.includes(t.projectId),
        )
      : [],
    preview: !!preview,
    readOnly,
    update: async (t, p) => {
      if (readOnly) throw new Error("Preview only");
      guard(view, t, p);
      await patch("tasks", t.id, pick(p));
    },
    create: async (data) => {
      if (readOnly) throw new Error("Preview only");
      return add("tasks", data);
    },
    href: (p) =>
      preview && intern
        ? `${p}${p.includes("?") ? "&" : "?"}as=${intern.id}`
        : p,
    notes,
    progress,
    setProgress: async (p) => {
      if (readOnly || !intern) throw new Error("Preview only");
      if (prog) await patch("portalProgress", intern.id, p);
      else await add("portalProgress", { id: intern.id, ...p } as never);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * Used while a portal page is still mounted after you leave the portal (Next keeps the
 * last pages alive in the background). Pages render nothing when view is null.
 */
const OUTSIDE: PortalState = {
  ready: false,
  error: null,
  view: null,
  tasks: [],
  team: [],
  preview: true,
  readOnly: true,
  update: async () => {
    throw new Error("Open the intern portal first.");
  },
  create: async () => {
    throw new Error("Open the intern portal first.");
  },
  href: (path) => path,
  notes: [],
  progress: EMPTY_PROGRESS,
  setProgress: async () => {},
};

export function usePortal() {
  return useContext(Ctx) ?? OUTSIDE;
}

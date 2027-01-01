"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  demoIsEmpty,
  demoStore,
  firestoreStore,
  replaceDemo,
  type Store,
} from "@/lib/store";
import { buildDemoData } from "@/lib/seed";
import {
  COLLECTIONS,
  type CollectionName,
  type Collections,
  type Db,
  type TaskStatus,
} from "@/lib/types";
import { useAuth } from "./AuthProvider";

export interface DataState {
  db: Db;
  ready: boolean;
  error: string | null;
  store: Store;
  demo: boolean;
  add: <K extends CollectionName>(
    name: K,
    data: Omit<Collections[K], "id">,
  ) => Promise<string>;
  patch: <K extends CollectionName>(
    name: K,
    id: string,
    data: Partial<Collections[K]>,
  ) => Promise<void>;
  del: (name: CollectionName, id: string) => Promise<void>;
  resetDemo: () => Promise<void>;
}

const emptyDb = () =>
  Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Db;
/** Exported so the intern portal can show mentor screens over its own read-only copy. */
export const DataCtx = createContext<DataState | null>(null);
const Ctx = DataCtx;

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, mode } = useAuth();
  const demo = mode === "demo";
  const store = useMemo(
    () => (demo ? demoStore() : firestoreStore(user?.uid ?? "_")),
    [demo, user?.uid],
  );
  const [db, setDb] = useState<Db>(emptyDb);
  // OP work packages whose task was just deleted (see del)
  const noTaskRef = useRef(new Set<number>());
  const [loaded, setLoaded] = useState<Set<CollectionName>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const unsubs: (() => void)[] = [];
    (async () => {
      if (demo && demoIsEmpty()) replaceDemo(await buildDemoData());
      if (cancelled) return;
      for (const name of COLLECTIONS) {
        unsubs.push(
          store.subscribe(
            name,
            (items) => {
              setDb((d) => ({ ...d, [name]: items }));
              setLoaded((s) => (s.has(name) ? s : new Set(s).add(name)));
            },
            (e) => setError(e.message),
          ),
        );
      }
    })();
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [store, user, demo]);

  const value: DataState = {
    db,
    ready: loaded.size === COLLECTIONS.length,
    error,
    store,
    demo,
    add: (name, data) => {
      const opId = (data as { opId?: number | null }).opId;
      if (name === "tasks" && opId) noTaskRef.current.delete(opId);
      return store.create(name, data);
    },
    patch: (name, id, data) => {
      // remember each status change of a task (for the OP draft's Progress table)
      const next = (data as { status?: TaskStatus }).status;
      if (name === "tasks" && next) {
        const t = db.tasks.find((x) => x.id === id);
        if (t && t.status !== next)
          data = {
            ...data,
            statusLog: [
              ...(t.statusLog ?? []).slice(-40),
              { s: next, at: new Date().toISOString() },
            ],
          };
      }
      return store.update(name, id, data);
    },
    del: async (name, id) => {
      // a task from OpenProject that you delete stays deleted: sync won't make it again
      const opId =
        name === "tasks" ? db.tasks.find((t) => t.id === id)?.opId : null;
      await store.remove(name, id);
      const op = db.opsync[0];
      if (!opId || !op) return;
      // several deletes in a row: build on the ones not saved back yet
      const all = new Set([...(op.noTask ?? []), ...noTaskRef.current, opId]);
      noTaskRef.current.add(opId);
      await store.update("opsync", op.id, { noTask: [...all] });
    },
    resetDemo: async () => replaceDemo(await buildDemoData()),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useData must be used inside <DataProvider>");
  return c;
}

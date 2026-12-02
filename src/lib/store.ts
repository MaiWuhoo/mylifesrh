import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import type { CollectionName, Collections, Db, VaultMeta } from "./types";
import { COLLECTIONS } from "./types";
import { uid } from "./format";

export interface Store {
  subscribe<K extends CollectionName>(
    name: K,
    cb: (items: Collections[K][]) => void,
    onErr: (e: Error) => void,
  ): () => void;
  create<K extends CollectionName>(
    name: K,
    data: Omit<Collections[K], "id">,
  ): Promise<string>;
  update<K extends CollectionName>(
    name: K,
    id: string,
    patch: Partial<Collections[K]>,
  ): Promise<void>;
  remove(name: CollectionName, id: string): Promise<void>;
  getVault(): Promise<VaultMeta | null>;
  setVault(v: VaultMeta): Promise<void>;
}

/** Firestore rejects `undefined`; a JSON round-trip strips it. */
const clean = <T>(o: T): T => JSON.parse(JSON.stringify(o));
const now = () => new Date().toISOString();

/* ------------------------------- Firestore ------------------------------- */
// Layout: users/{uid}/{collection}/{id} and users/{uid}/meta/vault
export function firestoreStore(userId: string): Store {
  const col = (name: CollectionName) =>
    collection(getFirebase().db, "users", userId, name);
  return {
    subscribe(name, cb, onErr) {
      return onSnapshot(
        col(name),
        (snap) =>
          cb(
            snap.docs.map(
              (d) => ({ ...(d.data() as object), id: d.id }) as never,
            ),
          ),
        onErr,
      );
    },
    async create(name, data) {
      const id = uid();
      const stamp = now();
      await setDoc(
        doc(col(name), id),
        clean({ ...data, createdAt: stamp, updatedAt: stamp }),
      );
      return id;
    },
    async update(name, id, patch) {
      await updateDoc(
        doc(col(name), id),
        clean({ ...patch, id: undefined, updatedAt: now() }),
      );
    },
    async remove(name, id) {
      await deleteDoc(doc(col(name), id));
    },
    async getVault() {
      const s = await getDoc(
        doc(getFirebase().db, "users", userId, "meta", "vault"),
      );
      return s.exists() ? (s.data() as VaultMeta) : null;
    },
    async setVault(v) {
      await setDoc(
        doc(getFirebase().db, "users", userId, "meta", "vault"),
        clean(v),
      );
    },
  };
}

/* -------------------- Demo mode (browser localStorage) -------------------- */
const DEMO_KEY = "mylifesrh-demo-db";
type DemoState = { db: Db; vault: VaultMeta | null };
let demoState: DemoState | null = null;
const listeners = new Map<CollectionName, Set<(items: never[]) => void>>();

function loadDemo(): DemoState {
  if (demoState) return demoState;
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) demoState = JSON.parse(raw);
  } catch {}
  if (!demoState)
    demoState = {
      db: Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Db,
      vault: null,
    };
  // demo data saved by an older version may not have newer collections yet
  for (const c of COLLECTIONS)
    if (!Array.isArray(demoState.db[c]))
      (demoState.db as unknown as Record<string, unknown[]>)[c] = [];
  return demoState;
}
function persistDemo() {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(demoState));
  } catch {}
}
function emit(name: CollectionName) {
  const items = [...(loadDemo().db[name] as never[])];
  listeners.get(name)?.forEach((cb) => cb(items));
}
export function replaceDemo(state: DemoState) {
  demoState = state;
  persistDemo();
  COLLECTIONS.forEach(emit);
}
export const demoIsEmpty = () =>
  COLLECTIONS.every((c) => !loadDemo().db[c].length);

export function demoStore(): Store {
  return {
    subscribe(name, cb) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(cb as never);
      queueMicrotask(() => cb([...(loadDemo().db[name] as never[])]));
      return () => listeners.get(name)!.delete(cb as never);
    },
    async create(name, data) {
      const id = uid();
      const stamp = now();
      (loadDemo().db[name] as unknown[]).push(
        clean({ ...data, id, createdAt: stamp, updatedAt: stamp }),
      );
      persistDemo();
      emit(name);
      return id;
    },
    async update(name, id, patch) {
      const list = loadDemo().db[name] as { id: string }[];
      const i = list.findIndex((x) => x.id === id);
      if (i >= 0)
        list[i] = clean({ ...list[i], ...patch, id, updatedAt: now() });
      persistDemo();
      emit(name);
    },
    async remove(name, id) {
      const all = loadDemo().db as unknown as Record<string, { id: string }[]>;
      all[name] = all[name].filter((x) => x.id !== id);
      persistDemo();
      emit(name);
    },
    async getVault() {
      return loadDemo().vault;
    },
    async setVault(v) {
      loadDemo().vault = clean(v);
      persistDemo();
    },
  };
}

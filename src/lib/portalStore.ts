/** Firestore reads and writes for the Intern Portal. Rules: firestore.rules. */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { uid } from "./format";
import {
  accessDoc,
  buildPortal,
  sharedNotes,
  type PortalNote,
  type PortalView,
} from "./portal";
import type { Db, PortalProgress, Task } from "./types";

const fs = () => getFirebase().db;
const clean = <T>(o: T): T => JSON.parse(JSON.stringify(o));
export const emailKey = (e: string) => e.trim().toLowerCase();

/** Fields an intern may change on their own task. Keep in step with firestore.rules. */
export const INTERN_TASK_FIELDS = [
  "status",
  "startedAt",
  "submittedAt",
  "checklist",
  "internNotes",
  "internLinks",
  "comments",
  "extensions",
  "updatedAt",
] as const;

export interface AccessInfo {
  mentorUid: string;
  internId: string;
  status: string;
  endDate: string;
  active: boolean;
}

/** The intern's own access record (null when there is none). */
export async function readAccess(email: string): Promise<AccessInfo | null> {
  const s = await getDoc(doc(fs(), "portalAccess", emailKey(email)));
  if (!s.exists()) return null;
  const d = s.data() as {
    mentorUid: string;
    internId: string;
    status: string;
    endDate: string;
    endsAt?: Timestamp;
  };
  const active =
    d.status === "active" && (!d.endsAt || d.endsAt.toMillis() > Date.now());
  return {
    mentorUid: d.mentorUid,
    internId: d.internId,
    status: d.status,
    endDate: d.endDate,
    active,
  };
}

/* ------------------------------ mentor side ------------------------------ */
const written = new Map<string, string>();
const seeded = new Set<string>();

/** Short content hash (FNV-1a), so unchanged data is not written again. */
export function hashOf(v: unknown) {
  const str = JSON.stringify(v);
  let h = 0x811c9dc5;
  for (let k = 0; k < str.length; k++) {
    h ^= str.charCodeAt(k);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + str.length.toString(36);
}

/**
 * Keeps portalAccess/{email}, users/{me}/portals/{intern} and its learning notes in step with your data.
 * Reads each intern's portal copy once per browser session, then writes only what changed.
 */
export async function syncPortals(
  mentorUid: string,
  mentorName: string,
  db: Db,
  mentorEmail = "",
) {
  const wanted = new Map<string, string>(); // email -> internId
  for (const i of db.interns) {
    const pa = i.portal;
    if (!pa || pa.status === "off" || !pa.email) continue;
    const email = emailKey(pa.email);
    wanted.set(email, i.id);
    const end = new Date(i.endDate + "T00:00:00");
    end.setDate(end.getDate() + 1);
    const a = { ...accessDoc(i, mentorUid, mentorEmail), email };
    const aKey = `a:${email}`,
      aJson = JSON.stringify(a);
    if (written.get(aKey) !== aJson) {
      await setDoc(doc(fs(), "portalAccess", email), {
        ...a,
        endsAt: Timestamp.fromDate(end),
        updatedAt: new Date().toISOString(),
      });
      written.set(aKey, aJson);
    }
    if (pa.status !== "active") continue;

    const viewRef = doc(fs(), "users", mentorUid, "portals", i.id);
    let stored: { hash?: string; noteHashes?: Record<string, string> } = {};
    if (!seeded.has(i.id)) {
      const snap = await getDoc(viewRef);
      if (snap.exists()) stored = snap.data() as typeof stored;
      written.set(`v:${i.id}`, stored.hash ?? "");
      written.set(`n:${i.id}`, JSON.stringify(stored.noteHashes ?? {}));
      seeded.add(i.id);
    }
    // learning notes: write changed ones, delete unshared ones
    const before: Record<string, string> = JSON.parse(
      written.get(`n:${i.id}`) || "{}",
    );
    const noteHashes: Record<string, string> = {};
    for (const n of sharedNotes(db, i)) {
      const h = hashOf(n);
      noteHashes[n.id] = h;
      if (before[n.id] !== h)
        await setDoc(
          doc(fs(), "users", mentorUid, "portals", i.id, "learning", n.id),
          clean(n),
        );
    }
    for (const id of Object.keys(before))
      if (!noteHashes[id])
        await deleteDoc(
          doc(fs(), "users", mentorUid, "portals", i.id, "learning", id),
        );
    written.set(`n:${i.id}`, JSON.stringify(noteHashes));

    const v: PortalView = {
      ...buildPortal(db, i, mentorName, mentorEmail),
      noteHashes,
    };
    const h = hashOf(v);
    if (written.get(`v:${i.id}`) !== h) {
      await setDoc(
        viewRef,
        clean({ ...v, hash: h, updatedAt: new Date().toISOString() }),
      );
      written.set(`v:${i.id}`, h);
    }
  }
  // access records for emails that are no longer used (email changed, intern deleted)
  if (
    !written.has("cleaned") ||
    written.get("wanted") !== JSON.stringify([...wanted])
  ) {
    const mine = await getDocs(
      query(
        collection(fs(), "portalAccess"),
        where("mentorUid", "==", mentorUid),
      ),
    );
    for (const d of mine.docs) {
      if (!wanted.has(d.id)) {
        await deleteDoc(d.ref);
        written.delete(`a:${d.id}`);
      }
    }
    written.set("cleaned", "1");
    written.set("wanted", JSON.stringify([...wanted]));
  }
}

/* ------------------------------ intern side ------------------------------ */
export function watchPortalView(
  mentorUid: string,
  internId: string,
  cb: (v: PortalView | null) => void,
  onErr: (e: Error) => void,
) {
  return onSnapshot(
    doc(fs(), "users", mentorUid, "portals", internId),
    (s) => cb(s.exists() ? (s.data() as PortalView) : null),
    onErr,
  );
}
export function watchTasks(
  mentorUid: string,
  field: "internId" | "projectId",
  value: string,
  cb: (t: Task[]) => void,
  onErr: (e: Error) => void,
) {
  return onSnapshot(
    query(
      collection(fs(), "users", mentorUid, "tasks"),
      where(field, "==", value),
    ),
    (s) =>
      cb(s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as Task)),
    onErr,
  );
}
export async function internUpdateTask(
  mentorUid: string,
  id: string,
  patch: Partial<Task>,
) {
  const allowed = Object.fromEntries(
    Object.entries(patch).filter(([k]) =>
      (INTERN_TASK_FIELDS as readonly string[]).includes(k),
    ),
  );
  await updateDoc(
    doc(fs(), "users", mentorUid, "tasks", id),
    clean({ ...allowed, updatedAt: new Date().toISOString() }),
  );
}
export async function internCreateTask(
  mentorUid: string,
  data: Omit<Task, "id">,
) {
  const id = uid();
  const stamp = new Date().toISOString();
  await setDoc(
    doc(fs(), "users", mentorUid, "tasks", id),
    clean({ ...data, createdAt: stamp, updatedAt: stamp }),
  );
  return id;
}

export function watchNotes(
  mentorUid: string,
  internId: string,
  cb: (n: PortalNote[]) => void,
  onErr: (e: Error) => void,
) {
  return onSnapshot(
    collection(fs(), "users", mentorUid, "portals", internId, "learning"),
    (s) => cb(s.docs.map((d) => ({ ...(d.data() as PortalNote), id: d.id }))),
    onErr,
  );
}
export function watchProgress(
  mentorUid: string,
  internId: string,
  cb: (p: PortalProgress | null) => void,
  onErr: (e: Error) => void,
) {
  return onSnapshot(
    doc(fs(), "users", mentorUid, "portalProgress", internId),
    (s) =>
      cb(s.exists() ? { ...(s.data() as PortalProgress), id: s.id } : null),
    onErr,
  );
}
/** The intern's own ticks and reads. */
export async function saveProgress(
  mentorUid: string,
  internId: string,
  p: Pick<
    PortalProgress,
    "onboarding" | "read" | "favLinks" | "myLinks" | "profile"
  >,
) {
  await setDoc(
    doc(fs(), "users", mentorUid, "portalProgress", internId),
    clean({
      onboarding: p.onboarding,
      read: p.read,
      favLinks: p.favLinks ?? {},
      myLinks: p.myLinks ?? [],
      profile: p.profile ?? {},
      updatedAt: new Date().toISOString(),
    }),
  );
}

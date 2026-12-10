/**
 * Moving your OrvexaPath workspace to another Google account (e.g. personal Gmail → work email).
 *
 * 1. Signed in with the OLD account: offerTransfer() writes transfers/{newEmail} = { fromUid, fromEmail }.
 * 2. Signed in with the NEW account: importWorkspace() copies everything from users/{fromUid} to users/{newUid}.
 *    Firestore rules only let the new account read the old data because step 1 named it.
 * Nothing is deleted from the old account.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebase } from "./firebase";
import { COLLECTIONS } from "./types";

const fs = () => getFirebase().db;
const key = (e: string) => e.trim().toLowerCase();

export interface Transfer {
  fromUid: string;
  fromEmail: string;
  toEmail: string;
  createdAt: string;
}

export async function offerTransfer(
  fromUid: string,
  fromEmail: string,
  toEmail: string,
) {
  const t: Transfer = {
    fromUid,
    fromEmail: key(fromEmail),
    toEmail: key(toEmail),
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(fs(), "transfers", t.toEmail), t);
  return t;
}

/** A transfer waiting for this account (null if none). */
export async function transferFor(email: string): Promise<Transfer | null> {
  const s = await getDoc(doc(fs(), "transfers", key(email)));
  return s.exists() ? (s.data() as Transfer) : null;
}

/** Removes a waiting transfer (cancel it, or clean up after importing). */
export async function cancelTransfer(toEmail: string) {
  await deleteDoc(doc(fs(), "transfers", key(toEmail)));
}

/** Transfers this (old) account has offered. */
export async function offeredBy(fromUid: string): Promise<Transfer[]> {
  const s = await getDocs(
    query(collection(fs(), "transfers"), where("fromUid", "==", fromUid)),
  );
  return s.docs.map((d) => d.data() as Transfer);
}

/** How much is in a workspace (to show before copying). */
export async function countWorkspace(uid: string) {
  const out: Record<string, number> = {};
  for (const c of COLLECTIONS)
    out[c] = (await getDocs(collection(fs(), "users", uid, c))).size;
  return out;
}

/**
 * Copies every collection and the vault settings from the old account into this one.
 * Same ids, so running it twice does not make duplicates. Returns how many documents were copied.
 */
export async function importWorkspace(
  fromUid: string,
  toUid: string,
  onStep?: (label: string) => void,
) {
  let n = 0;
  for (const c of COLLECTIONS) {
    onStep?.(c);
    const snap = await getDocs(collection(fs(), "users", fromUid, c));
    // Firestore batches take up to 500 writes
    for (let k = 0; k < snap.docs.length; k += 450) {
      const b = writeBatch(fs());
      for (const d of snap.docs.slice(k, k + 450))
        b.set(doc(fs(), "users", toUid, c, d.id), d.data());
      await b.commit();
    }
    n += snap.size;
  }
  onStep?.("vault");
  const vault = await getDoc(doc(fs(), "users", fromUid, "meta", "vault"));
  if (vault.exists()) {
    await setDoc(doc(fs(), "users", toUid, "meta", "vault"), vault.data());
    n++;
  }
  return n;
}

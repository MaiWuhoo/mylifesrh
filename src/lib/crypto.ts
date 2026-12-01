// Client-side encryption for tokens & passwords (Web Crypto API).
// PBKDF2(SHA-256, 600k iterations, random salt) -> AES-256-GCM key; random 12-byte IV per value.
import type { Encrypted, VaultMeta } from "./types";
import { today } from "./format";

export const ITERATIONS = 600_000;
const te = new TextEncoder();
const td = new TextDecoder();

export const b64 = (buf: ArrayBuffer | Uint8Array) => {
  let s = "";
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
};
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveKey(pass: string, saltB64: string, iter = ITERATIONS) {
  const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: unb64(saltB64), iterations: iter, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encrypt(key: CryptoKey, text: string): Promise<Encrypted> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(text));
  return { ct: b64(ct), iv: b64(iv), updatedAt: today() };
}

export async function decrypt(key: CryptoKey, e: Encrypted) {
  return td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, key, unb64(e.ct)));
}

const VERIFIER = "mylifesrh-vault-ok";

export async function createVaultMeta(pass: string): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await deriveKey(pass, salt);
  return { meta: { salt, iter: ITERATIONS, verifier: await encrypt(key, VERIFIER) }, key };
}

export async function openVaultKey(pass: string, meta: VaultMeta): Promise<CryptoKey | null> {
  const key = await deriveKey(pass, meta.salt, meta.iter);
  try {
    return (await decrypt(key, meta.verifier)) === VERIFIER ? key : null;
  } catch {
    return null;
  }
}

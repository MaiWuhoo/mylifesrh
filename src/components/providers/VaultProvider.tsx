"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createVaultMeta, decrypt, encrypt, openVaultKey } from "@/lib/crypto";
import { DEMO_PASS } from "@/lib/seed";
import type { Encrypted, VaultMeta } from "@/lib/types";
import { Btn, Field, inputCls } from "../ui";
import { useData } from "./DataProvider";
import { Modal, useUi } from "./UiProvider";

const LOCK_MS = 10 * 60 * 1000;

interface VaultState {
  ready: boolean;
  hasVault: boolean;
  unlocked: boolean;
  until: number;
  /** Resolves true once the vault is unlocked (prompts for the passphrase if needed). */
  ensureUnlocked: () => Promise<boolean>;
  lock: () => void;
  enc: (text: string) => Promise<Encrypted>;
  dec: (cacheKey: string, e: Encrypted) => Promise<string>;
  forget: (cacheKey: string) => void;
}
const Ctx = createContext<VaultState | null>(null);

export function VaultProvider({ children }: { children: ReactNode }) {
  const { store, demo, ready: dataReady } = useData();
  const { toast } = useUi();
  const [meta, setMeta] = useState<VaultMeta | null | undefined>(undefined);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [until, setUntil] = useState(0);
  const [prompt, setPrompt] = useState<{ resolve: (ok: boolean) => void } | null>(null);
  const cache = useRef(new Map<string, string>());
  // a ref so callers that awaited ensureUnlocked() see the new key immediately
  const keyRef = useRef<CryptoKey | null>(null);
  const setKeyBoth = useCallback((k: CryptoKey | null) => {
    keyRef.current = k;
    setKey(k);
  }, []);

  useEffect(() => {
    if (!dataReady) return;
    let live = true;
    store.getVault().then((m) => live && setMeta(m));
    return () => {
      live = false;
    };
  }, [store, dataReady]);

  const lock = useCallback(() => {
    setKeyBoth(null);
    setUntil(0);
    cache.current.clear();
  }, [setKeyBoth]);

  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => {
      lock();
      toast("Vault locked automatically");
    }, Math.max(0, until - Date.now()));
    return () => clearTimeout(t);
  }, [key, until, lock, toast]);

  const touch = useCallback(() => setUntil(Date.now() + LOCK_MS), []);
  const unlocked = !!key; // the auto-lock timer clears the key when time runs out

  const ensureUnlocked = useCallback(() => {
    if (keyRef.current) {
      touch();
      return Promise.resolve(true);
    }
    return new Promise<boolean>((resolve) => setPrompt({ resolve }));
  }, [touch]);

  const enc = useCallback(
    async (text: string) => {
      const k = keyRef.current;
      if (!k) throw new Error("Vault is locked");
      touch();
      return encrypt(k, text);
    },
    [touch],
  );
  const dec = useCallback(
    async (ck: string, e: Encrypted) => {
      const k = keyRef.current;
      if (!k) throw new Error("Vault is locked");
      touch();
      const stamp = `${ck}|${e.iv}`;
      if (!cache.current.has(stamp)) cache.current.set(stamp, await decrypt(k, e));
      return cache.current.get(stamp)!;
    },
    [touch],
  );
  const forget = useCallback((ck: string) => {
    for (const k of cache.current.keys()) if (k.startsWith(ck + "|")) cache.current.delete(k);
  }, []);

  const finish = (ok: boolean) => {
    prompt?.resolve(ok);
    setPrompt(null);
  };

  return (
    <Ctx.Provider value={{ ready: meta !== undefined, hasVault: !!meta, unlocked, until, ensureUnlocked, lock, enc, dec, forget }}>
      {children}
      {prompt && meta !== undefined && (
        <VaultModal
          meta={meta}
          demo={demo}
          onCancel={() => finish(false)}
          onSetup={async (pass) => {
            const { meta: m, key: k } = await createVaultMeta(pass);
            await store.setVault(m);
            setMeta(m);
            setKeyBoth(k);
            touch();
            toast("Vault created");
            finish(true);
          }}
          onUnlock={async (pass) => {
            const k = await openVaultKey(pass, meta!);
            if (!k) return false;
            setKeyBoth(k);
            touch();
            toast("Vault unlocked");
            finish(true);
            return true;
          }}
        />
      )}
    </Ctx.Provider>
  );
}

function VaultModal({ meta, demo, onCancel, onSetup, onUnlock }: { meta: VaultMeta | null; demo: boolean; onCancel: () => void; onSetup: (p: string) => Promise<void>; onUnlock: (p: string) => Promise<boolean> }) {
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const setup = !meta;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr("");
    if (setup) {
      if (pass.length < 8) return setErr("Passphrase must be at least 8 characters.");
      if (pass !== pass2) return setErr("Passphrases don't match.");
    }
    setBusy(true);
    try {
      if (setup) await onSetup(pass);
      else if (!(await onUnlock(pass))) setErr("Wrong passphrase.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={setup ? "Set vault passphrase" : "Unlock vault"} onClose={onCancel} z="z-[60]">
      <form onSubmit={submit} className="space-y-3">
        {setup ? (
          <p className="text-sm text-slate-600">
            This passphrase encrypts all your tokens and passwords. It is <b>not stored anywhere</b>, so if you forget it they can&apos;t be recovered.
          </p>
        ) : (
          <p className="text-sm text-slate-600">Enter your vault passphrase to show, copy or edit secrets. The vault locks again after 10 minutes.</p>
        )}
        <Field label={setup ? "Passphrase (at least 8 characters)" : "Passphrase"}>
          <input type="password" autoFocus required value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={setup ? "new-password" : "current-password"} className={inputCls} />
        </Field>
        {setup && (
          <Field label="Confirm passphrase">
            <input type="password" required value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" className={inputCls} />
          </Field>
        )}
        {demo && !setup && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Demo mode: the passphrase for the sample data is <code>{DEMO_PASS}</code>
          </p>
        )}
        {err && <p className="text-sm font-medium text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onCancel}>
            Cancel
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Processing…" : setup ? "Set passphrase" : "Unlock"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

export function useVault() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVault must be used inside <VaultProvider>");
  return c;
}

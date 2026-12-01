"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ago, pad2 } from "@/lib/format";
import type { Encrypted } from "@/lib/types";
import { useUi } from "./providers/UiProvider";
import { useVault } from "./providers/VaultProvider";
import { Btn, Field, inputCls } from "./ui";

export function VaultBar() {
  const v = useVault();
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!v.unlocked) return;
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(t);
      clearTimeout(first);
    };
  }, [v.unlocked]);
  if (!v.ready) return null;
  if (!v.hasVault)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <span>Vault not set up. Set a passphrase before saving secrets.</span>
        <Btn variant="outline" onClick={() => v.ensureUnlocked()}>
          Set passphrase
        </Btn>
      </div>
    );
  if (!v.unlocked)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
        <span>
          <b>Vault locked.</b> Secrets are stored encrypted (AES-256-GCM).
        </span>
        <Btn onClick={() => v.ensureUnlocked()}>Unlock vault</Btn>
      </div>
    );
  const left = Math.max(0, v.until - (now || v.until - 600000));
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900">
      <span>
        <b>Vault unlocked.</b> Auto-locks in <span className="tabular-nums">{Math.floor(left / 60000)}:{pad2(Math.floor(left / 1000) % 60)}</span>
      </span>
      <Btn variant="outline" onClick={v.lock}>
        Lock now
      </Btn>
    </div>
  );
}

/** Masked secret with Show / Copy / Update. */
export function SecretCell({ owner, field, value, label, onSave }: { owner: string; field: string; value?: Encrypted; label: string; onSave: (e: Encrypted) => Promise<void> }) {
  const v = useVault();
  const { toast, openModal, closeModal } = useUi();
  const [shown, setShown] = useState<string | null>(null);
  const ck = `${owner}:${field}`;

  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 20000);
    return () => clearTimeout(t);
  }, [shown]);

  const read = async () => {
    if (!value || !(await v.ensureUnlocked())) return null;
    try {
      return await v.dec(ck, value);
    } catch {
      toast("Failed to decrypt");
      return null;
    }
  };
  const show = async () => setShown(await read());
  const copy = async () => {
    const p = await read();
    if (p === null) return;
    try {
      await navigator.clipboard.writeText(p);
      toast(`${label} copied`);
    } catch {
      setShown(p);
      toast("Browser blocked copy. Value shown, copy it manually");
    }
  };
  const edit = async () => {
    if (!(await v.ensureUnlocked())) return;
    openModal(
      <SecretForm
        label={label}
        hasValue={!!value}
        updatedAt={value?.updatedAt}
        onCancel={closeModal}
        onSave={async (text) => {
          await onSave(await v.enc(text));
          v.forget(ck);
          setShown(null);
          closeModal();
          toast(`${label} updated`);
        }}
      />,
      { title: `${value ? "Update" : "Add"} ${label}` },
    );
  };

  const visible = v.unlocked ? shown : null;
  const b = (txt: string, fn: () => void, cls = "text-blue-700 hover:bg-blue-50") => (
    <button type="button" onClick={fn} className={`rounded px-1.5 py-0.5 text-xs font-medium ${cls}`}>
      {txt}
    </button>
  );
  if (!value)
    return (
      <div className="flex items-center gap-1 whitespace-nowrap">
        <span className="text-slate-300">—</span>
        {b("+ Add", edit, "text-slate-500 hover:bg-slate-100")}
      </div>
    );
  return (
    <div className="whitespace-nowrap">
      <div className="flex items-center gap-0.5">
        {visible !== null ? (
          <>
            <code className="max-w-[150px] truncate rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-900" title={visible}>
              {visible}
            </code>
            {b("Hide", () => setShown(null))}
          </>
        ) : (
          <>
            <span className="mr-1 font-mono text-xs tracking-widest text-slate-400">••••••</span>
            {b("Show", show)}
          </>
        )}
        {b("Copy", copy)}
        {b("Update", edit, "text-slate-600 hover:bg-slate-100")}
      </div>
      {value.updatedAt && <p className="pl-0.5 text-[11px] text-slate-400">updated {ago(value.updatedAt)}</p>}
    </div>
  );
}

function SecretForm({ label, hasValue, updatedAt, onSave, onCancel }: { label: string; hasValue: boolean; updatedAt?: string; onSave: (t: string) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState("");
  const [vis, setVis] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text || busy) return;
    setBusy(true);
    try {
      await onSave(text);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label={`New ${label}`}>
        <input type={vis ? "text" : "password"} autoFocus required autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className={`${inputCls} font-mono`} placeholder="Paste the new value here" />
      </Field>
      <label className="flex items-center gap-2 text-xs text-slate-500">
        <input type="checkbox" checked={vis} onChange={(e) => setVis(e.target.checked)} className="h-3.5 w-3.5 accent-pink-600" /> Show while typing
      </label>
      {hasValue && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          The current value will be replaced{updatedAt ? ` (last updated ${ago(updatedAt)})` : ""}. The new value is encrypted before saving.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" onClick={onCancel}>
          Cancel
        </Btn>
        <Btn type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Btn>
      </div>
    </form>
  );
}

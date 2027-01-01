"use client";

import { useEffect, useRef, useState } from "react";
import {
  descMissing,
  fetchOp,
  guessProject,
  needDesc,
  opOf,
  runOpSync,
} from "@/lib/openproject";
import type { OpItem, OpSync } from "@/lib/types";

// work packages you opened in OP to write: checked when you come back to this tab
const WATCH = "orvexa-op-watch";
type Watch = { id: number; at: number }[];
const readWatch = (): Watch => {
  try {
    const w = JSON.parse(localStorage.getItem(WATCH) || "[]") as Watch;
    // give up on one after 3 hours
    return w.filter((x) => Date.now() - x.at < 3 * 3600e3);
  } catch {
    return [];
  }
};
const saveWatch = (w: Watch) => {
  try {
    localStorage.setItem(WATCH, JSON.stringify(w));
  } catch {}
};
/** Call when you send someone to OP to write a description. */
export function watchOp(id: number) {
  saveWatch([
    ...readWatch().filter((x) => x.id !== id),
    { id, at: Date.now() },
  ]);
}
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";

const inp =
  "mt-1 block min-h-[42px] w-full rounded-[10px] border border-[#e3dceb] bg-white px-3 text-sm focus:border-pink-400 focus:outline-none";
const btn =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] border border-[#e3dceb] bg-white px-3 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-50";

/** Sync now, with a toast. Shared by the page and the auto-sync. */
export function useOpSync() {
  const { db, add, patch, del, demo } = useData();
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const run = async (quiet = false) => {
    const op = opOf(db);
    if (demo) {
      if (!quiet)
        toast("Demo: syncing with OpenProject works after you sign in");
      return;
    }
    if (!op?.token) {
      if (!quiet) toast("Set up OpenProject first (⚙ Settings)");
      return;
    }
    setBusy(true);
    try {
      const r = await runOpSync(db, op, { add, patch, del } as never);
      if (!quiet || !r.ok)
        toast(r.ok ? `Synced · ${r.msg}` : `OpenProject: ${r.msg}`);
      return r;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

/** When you open the app, syncs once if the last sync is over an hour old. */
export function useOpAutoSync() {
  const { db, ready } = useData();
  const { run } = useOpSync();
  const done = useRef(false);
  const op = opOf(db);
  useEffect(() => {
    if (!ready || done.current || !op?.token) return;
    done.current = true;
    const age = op.lastSync
      ? Date.now() - new Date(op.lastSync).getTime()
      : Infinity;
    if (age > 60 * 60 * 1000) void run(true);
  });

  // back from OP? check the ones you went to write, no Sync needed
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  const { toast } = useUi();
  useEffect(() => {
    let last = 0;
    const back = async () => {
      if (document.visibilityState !== "visible") return;
      const w = readWatch();
      if (!w.length || Date.now() - last < 15000) return;
      last = Date.now();
      const r = await latest.current(true);
      if (!r?.ok || !("items" in r)) return;
      const items = r.items as OpItem[];
      const done = w.filter((x) => {
        const it = items.find((i) => i.id === x.id);
        return !it || !descMissing(it);
      });
      const still = w.filter((x) => !done.includes(x));
      saveWatch(still);
      if (done.length)
        toast(
          `✓ ${done.map((x) => `#${x.id}`).join(", ")} ${done.length > 1 ? "have" : "has"} a description now`,
        );
      else
        toast(
          `Checked OP · ${still.map((x) => `#${x.id}`).join(", ")} still ${still.length > 1 ? "have" : "has"} no description`,
        );
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [toast]);
}

/** URL, token, test, project matching and auto tasks. */
export function OpSettingsForm({ onClose }: { onClose: () => void }) {
  const { db, add, patch } = useData();
  const { toast } = useUi();
  const op = opOf(db);
  const [f, setF] = useState({
    url: op?.url ?? "https://projects.innates.my",
    token: op?.token ?? "",
    autoTasks: op?.autoTasks ?? true,
    projectMap: op?.projectMap ?? ({} as Record<string, string>),
  });
  const [show, setShow] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // OP project names seen in the last sync or the test
  const [names, setNames] = useState<string[]>(() =>
    [
      ...new Set([
        ...(op?.items ?? []).map((i) => i.project),
        ...Object.keys(op?.projectMap ?? {}),
      ]),
    ]
      .filter(Boolean)
      .sort(),
  );
  const projects = [...db.projects].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const runTest = async () => {
    setBusy(true);
    setTest(null);
    try {
      const r = await fetchOp(f.url, f.token);
      if (!r.ok) return setTest({ ok: false, msg: r.error });
      const seen = [...new Set(r.items.map((i) => i.project))]
        .filter(Boolean)
        .sort();
      setNames((n) => [...new Set([...n, ...seen])].sort());
      // fill in the projects you haven't matched yet
      const map = { ...f.projectMap };
      for (const n of seen)
        if (!(n in map)) map[n] = guessProject(n, db.projects);
      setF({ ...f, projectMap: map });
      setTest({
        ok: true,
        msg: `Signed in as ${r.me} · ${r.items.filter((i) => !i.closed).length} open work packages in ${seen.length} project${seen.length === 1 ? "" : "s"}`,
      });
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!/^https:\/\/\S+$/.test(f.url.trim()))
      return toast("The URL must start with https://");
    const d = {
      url: f.url
        .trim()
        .replace(/\/(my\/.*)?$/, "")
        .replace(/\/+$/, ""),
      token: f.token.trim(),
      autoTasks: f.autoTasks,
      projectMap: Object.fromEntries(
        Object.entries(f.projectMap).filter(([, v]) => v),
      ),
    };
    if (op) await patch("opsync", op.id, d);
    else
      await add("opsync", {
        ...d,
        items: [],
        lastSync: null,
        prevSync: null,
        lastError: null,
      } as Omit<OpSync, "id">);
    toast("Saved");
    onClose();
  };

  return (
    <div className="space-y-4">
      <label className="block text-xs font-semibold text-[#4b4769]">
        OpenProject URL
        <input
          className={inp + " font-mono text-[13px]"}
          value={f.url}
          onChange={(e) => setF({ ...f, url: e.target.value })}
          placeholder="https://projects.innates.my"
          inputMode="url"
        />
      </label>
      <div className="text-xs font-semibold text-[#4b4769]">
        API token{" "}
        <span className="font-normal text-slate-400">
          · OP → avatar → My account → Access tokens → + API token
        </span>
        <div className="mt-1 flex flex-wrap gap-2">
          <input
            aria-label="API token"
            type={show ? "text" : "password"}
            value={f.token}
            onChange={(e) => setF({ ...f, token: e.target.value })}
            autoComplete="off"
            className={
              inp + " !mt-0 min-w-[220px] flex-1 font-mono text-[13px]"
            }
          />
          <button
            type="button"
            className={btn}
            onClick={() => setShow(!show)}
            aria-label={show ? "Hide token" : "Show token"}
          >
            {show ? "🙈" : "👁"}
          </button>
          <button
            type="button"
            className={btn}
            disabled={busy || !f.token.trim()}
            onClick={runTest}
          >
            {busy ? "Testing…" : "Test connection"}
          </button>
        </div>
        {test && (
          <p
            className={`mt-1.5 font-normal ${test.ok ? "text-green-700" : "text-red-600"}`}
          >
            {test.ok ? "✓ " : "✕ "}
            {test.msg}
          </p>
        )}
        <p className="mt-1 font-normal text-slate-500">
          Only work packages assigned to you are read. Nothing is changed in
          OpenProject.
        </p>
      </div>

      <div>
        <b className="text-xs text-[#4b4769]">Match OP projects to yours</b>
        {!names.length ? (
          <p className="mt-1 text-xs text-slate-400">
            Test the connection to see your OP projects.
          </p>
        ) : (
          <div className="mt-1 space-y-1.5">
            {names.map((n) => (
              <div
                key={n}
                className="grid grid-cols-[1fr_20px_180px] items-center gap-2 text-[13px]"
              >
                <span
                  className="truncate rounded-[10px] bg-slate-50 px-3 py-2"
                  title={n}
                >
                  {n}
                </span>
                <span aria-hidden="true" className="text-center text-slate-400">
                  →
                </span>
                <select
                  aria-label={`Your project for ${n}`}
                  value={f.projectMap[n] ?? ""}
                  onChange={(e) =>
                    setF({
                      ...f,
                      projectMap: { ...f.projectMap, [n]: e.target.value },
                    })
                  }
                  className={inp + " !mt-0 !min-h-[38px]"}
                >
                  <option value="">Not matched</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      <label className="flex min-h-[40px] items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={f.autoTasks}
          onChange={(e) => setF({ ...f, autoTasks: e.target.checked })}
          className="h-4 w-4 accent-pink-600"
        />
        Make a task for each new work package (in its matched project, with the
        OP link)
      </label>
      <p className="-mt-2 text-xs text-slate-500">
        Syncs when you open the app (at most once an hour) and when you tap ↻
        Sync now. Closed in OP → its task moves to Complete.
      </p>

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
        <button type="button" className={btn} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          className="min-h-[40px] rounded-[10px] bg-pink-600 px-5 text-sm font-semibold text-white hover:bg-pink-700"
        >
          Save
        </button>
      </div>
    </div>
  );
}

/** How many open work packages still need a description (for the sidebar). */
export const useOpMissing = () => {
  const { db } = useData();
  return needDesc(opOf(db)).length;
};

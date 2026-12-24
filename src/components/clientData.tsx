"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  type ClipboardEvent,
  type ReactNode,
} from "react";
import { ago, uid } from "@/lib/format";
import type { Client, Encrypted, SecretField, Zone } from "@/lib/types";
import { hasToken, PinButton, useClientActions } from "./clients";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { useVault } from "./providers/VaultProvider";

/* ------------------------------------------------------------------ helpers */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";
export const regLabel = (v: string) =>
  v === "DONE" ? "Registered" : v === "PENDING" ? "Pending" : "—";
export const depLabel = (v: string) =>
  v === "DEPLOYED"
    ? "Deployed"
    : v === "NOT DEPLOYED"
      ? "Not deployed"
      : "Pending";
const chip = (ok: boolean | "warn") =>
  ok === true
    ? "bg-green-100 text-green-700"
    : ok === "warn"
      ? "bg-amber-100 text-amber-800"
      : "bg-slate-100 text-slate-500";
const SECRETS: { f: SecretField; label: string; short: string }[] = [
  { f: "access", label: "Access Token (CMS GEP)", short: "Access" },
  { f: "eaduan", label: "E-Aduan Access Token", short: "E-Aduan" },
  { f: "bot", label: "Telegram Bot Token", short: "Bot" },
];
const ZONE_COLS: {
  k: keyof ZoneDraft;
  label: string;
  req?: boolean;
  ph: string;
  mono?: boolean;
}[] = [
  { k: "refId", label: "Reference ID", ph: "Ref ID", mono: true },
  { k: "zone", label: "Zone", req: true, ph: "Zone name" },
  { k: "server", label: "Server", req: true, ph: "Server", mono: true },
  { k: "url", label: "URL", req: true, ph: "https://…" },
  { k: "telegram", label: "Telegram account", ph: "Telegram account" },
  { k: "botName", label: "Bot name", ph: "Bot name" },
  { k: "botUsername", label: "Bot username", ph: "@bot_username" },
];
const CO_COL = {
  k: "company" as const,
  label: "Company",
  req: true,
  ph: "Company",
  mono: false,
};
const colsFor = (withCo: boolean) =>
  withCo ? [CO_COL, ...ZONE_COLS] : ZONE_COLS;
export interface ZoneDraft {
  key: string;
  company: string;
  zone: string;
  server: string;
  url: string;
  telegram: string;
  botName: string;
  botUsername: string;
  refId: string;
}
const blankZone = (from?: Partial<ZoneDraft>): ZoneDraft => ({
  key: uid(),
  company: from?.company ?? "",
  zone: "",
  server: from?.server ?? "",
  url: "",
  telegram: from?.telegram ?? "",
  botName: "",
  botUsername: "",
  refId: "",
});
const filled = (z: ZoneDraft) => ZONE_COLS.some((c) => (z[c.k] ?? "").trim());
const zoneOk = (z: ZoneDraft, withCo = false) =>
  !!(
    z.zone.trim() &&
    z.server.trim() &&
    z.url.trim() &&
    (!withCo || (z.company ?? "").trim())
  );
/** Company names typed in the rows that aren't in the list yet, in row order. */
const newCompanies = (rows: ZoneDraft[], have: string[]) => {
  const out: string[] = [];
  for (const r of rows) {
    const n = (r.company ?? "").trim();
    if (
      n &&
      !have.some((h) => h.toLowerCase() === n.toLowerCase()) &&
      !out.includes(n)
    )
      out.push(n);
  }
  return out;
};
const cleanZone = (z: ZoneDraft, withCo = false) => {
  const t = (s: string) => s.trim();
  let url = t(z.url);
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  let bu = t(z.botUsername);
  if (bu && !bu.startsWith("@")) bu = `@${bu}`;
  return {
    ...(withCo ? { company: t(z.company ?? "") } : {}),
    zone: t(z.zone),
    server: t(z.server),
    url,
    telegram: t(z.telegram),
    botName: t(z.botName),
    botUsername: bu,
    refId: t(z.refId ?? ""),
  };
};

/* ------------------------------------------------------------- zone table */
/** Spreadsheet-like zone editor: one row per zone. Pasting rows from Excel fills it. */
export function ZoneTable({
  rows,
  setRows,
  showErrors,
  companies,
}: {
  rows: ZoneDraft[];
  setRows: (r: ZoneDraft[]) => void;
  showErrors: boolean;
  /** Set for a tenant: adds a Company column first. */
  companies?: string[];
}) {
  const withCo = !!companies;
  const COLS = colsFor(withCo);
  const set = (i: number, k: keyof ZoneDraft, v: string) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const onPaste =
    (i: number, col: number) => (e: ClipboardEvent<HTMLInputElement>) => {
      const text = e.clipboardData.getData("text");
      if (!/[\t\n]/.test(text.trim())) return;
      e.preventDefault();
      const lines = text
        .replace(/\r/g, "")
        .split("\n")
        .filter((l) => l.trim());
      const next = [...rows];
      lines.forEach((line, n) => {
        const cells = line.split("\t");
        const at = i + n;
        const base = next[at] ?? blankZone();
        const upd = { ...base };
        cells.forEach((v, c) => {
          const key = COLS[col + c]?.k;
          if (key) upd[key] = v.trim();
        });
        next[at] = upd;
      });
      setRows(next);
    };
  const inputCls = (bad: boolean, mono?: boolean) =>
    `min-h-[38px] w-full min-w-0 rounded-[9px] border bg-white px-2.5 text-[13px] outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100 ${bad ? "border-red-500" : "border-[#e3dceb]"} ${mono ? "font-mono" : ""}`;
  return (
    <div className="overflow-x-auto rounded-[14px] border border-[#ece4f0]">
      {withCo && (
        <datalist id="zone-companies">
          {companies!.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      )}
      <table
        className={`w-full border-collapse text-left ${withCo ? "min-w-[1300px]" : "min-w-[1120px]"}`}
      >
        <thead>
          <tr className="bg-[#faf5fc] text-xs font-bold text-[#4b4769]">
            <th className="w-8 px-3 py-2.5">#</th>
            {COLS.map((c) => (
              <th
                key={c.k}
                className={`px-1.5 py-2.5 ${c.k === "company" ? "text-violet-700" : ""}`}
              >
                {c.label}
                {c.req && <span className="text-pink-600"> *</span>}
              </th>
            ))}
            <th className="w-16" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} className="border-t border-[#f4eef6]">
              <td className="px-3 text-xs text-slate-500">{i + 1}</td>
              {COLS.map((c, ci) => (
                <td
                  key={c.k}
                  className={`px-1.5 py-1.5 ${c.k === "company" ? "min-w-[180px]" : ""}`}
                >
                  <input
                    aria-label={`${c.label}, zone ${i + 1}`}
                    list={c.k === "company" ? "zone-companies" : undefined}
                    value={r[c.k] ?? ""}
                    placeholder={c.ph}
                    onChange={(e) => set(i, c.k, e.target.value)}
                    onPaste={onPaste(i, ci)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (i === rows.length - 1)
                          setRows([...rows, blankZone(r)]);
                      }
                    }}
                    className={`${inputCls(
                      showErrors &&
                        !!c.req &&
                        filled(r) &&
                        !(r[c.k] ?? "").trim(),
                      c.mono,
                    )} ${c.k === "company" ? "border-violet-200 bg-violet-50/60 font-semibold text-violet-800" : ""}`}
                  />
                </td>
              ))}
              <td className="whitespace-nowrap px-2 text-right">
                <button
                  type="button"
                  title="Copy this row to a new row"
                  aria-label={`Copy zone ${i + 1} to a new row`}
                  onClick={() =>
                    setRows([
                      ...rows.slice(0, i + 1),
                      {
                        ...r,
                        key: uid(),
                        zone: "",
                        url: "",
                        botName: "",
                        botUsername: "",
                        refId: "",
                      },
                      ...rows.slice(i + 1),
                    ])
                  }
                  className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  ⧉
                </button>
                <button
                  type="button"
                  aria-label={`Remove zone ${i + 1}`}
                  onClick={() =>
                    setRows(
                      rows.length > 1
                        ? rows.filter((_, j) => j !== i)
                        : [blankZone()],
                    )
                  }
                  className="h-8 w-8 rounded-lg text-red-500 hover:bg-red-50"
                >
                  🗑
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-4 border-t border-[#f4eef6] px-3.5 py-2.5 text-[13px]">
        <button
          type="button"
          onClick={() => setRows([...rows, blankZone(rows.at(-1))])}
          className="font-semibold text-pink-700 hover:underline"
        >
          + Add another zone
        </button>
        <span className="text-slate-500">
          {rows.filter(filled).length}{" "}
          {rows.filter(filled).length === 1 ? "zone" : "zones"} · Telegram
          details can stay empty and be filled in later
        </span>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- big popup shell */
function Shell({
  title,
  sub,
  steps,
  at,
  onClose,
  children,
  footer,
  page,
}: {
  title: string;
  sub: string;
  steps?: string[];
  at?: number;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  page?: boolean;
}) {
  return (
    <div
      className={`flex flex-col ${page ? "overflow-hidden rounded-[20px] border border-[#efe7f1] bg-white" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-3.5 border-b border-[#f1eaf3] px-6 py-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-pink-100 text-xl text-pink-600">
          ◉
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{title}</h2>
          <p className="text-[13px] text-slate-500">{sub}</p>
        </div>
        {steps && (
          <ol
            className="hidden items-center gap-1.5 lg:flex"
            aria-label="Steps"
          >
            {steps.map((l, i) => (
              <li
                key={l}
                aria-current={i === at ? "step" : undefined}
                className={`flex items-center gap-1.5 text-[12.5px] ${i === at ? "font-bold text-pink-700" : "text-slate-500"}`}
              >
                <span
                  className={`inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-xs font-bold ${i < at! ? "bg-green-600 text-white" : i === at ? "bg-pink-600 text-white" : "border-[1.5px] border-[#d9d3e3] bg-white"}`}
                >
                  {i < at! ? "✓" : i + 1}
                </span>
                {l}
                {i < steps.length - 1 && (
                  <span className="mx-1 text-[#d9d3e3]">—</span>
                )}
              </li>
            ))}
          </ol>
        )}
        {!page && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-10 w-10 text-lg text-slate-400 hover:text-slate-700"
          >
            ✕
          </button>
        )}
      </div>
      <div className="px-6 py-5">{children}</div>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2.5 border-t border-[#f1eaf3] bg-[#fdfbfe] px-6 py-3.5">
        {footer}
      </div>
    </div>
  );
}
const btnGhost =
  "min-h-[42px] rounded-[11px] border border-[#e7e1ee] bg-white px-3.5 text-[13.5px] hover:bg-slate-50";
const btnOutline =
  "min-h-[42px] rounded-[11px] border border-pink-300 bg-white px-4 text-[13.5px] font-semibold text-pink-700 hover:bg-pink-50";
const btnMain =
  "min-h-[42px] rounded-[11px] bg-pink-600 px-4 text-[13.5px] font-semibold text-white hover:bg-pink-700 disabled:opacity-50";
const field =
  "min-h-[42px] w-full rounded-xl border border-[#e3dceb] bg-white px-3 text-sm outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100";

/* --------------------------------------------------------- add client wizard */
const STEPS = ["Client info", "Zones & details", "Tokens", "Review"];
const DRAFT_KEY = "OrvexaPath-client-draft";
type Info = {
  name: string;
  tenant: string;
  projectId: string;
  opLink: string;
  companyRegister: string;
  deployStatus: string;
  pinned: boolean;
  /** Tenant whose zones sit under companies. */
  grouped?: boolean;
  companies?: string[];
};
type Tokens = Record<string, Partial<Record<SecretField, string>>>;

function AddClientWizard({
  defaultProject,
  onClose,
  page,
}: {
  defaultProject: string;
  onClose: () => void;
  /** Shown as its own page (no ✕). */
  page?: boolean;
}) {
  const { db, add } = useData();
  const { toast } = useUi();
  const v = useVault();
  const draft = (() => {
    try {
      return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") as {
        info: Info;
        zones: ZoneDraft[];
      } | null;
    } catch {
      return null;
    }
  })();
  const [at, setAt] = useState(0);
  const [info, setInfo] = useState<Info>(
    draft?.info ?? {
      name: "",
      tenant: "",
      projectId: defaultProject || db.projects[0]?.id || "",
      opLink: "",
      companyRegister: "PENDING",
      deployStatus: "PENDING",
      pinned: false,
      grouped: false,
      companies: [""],
    },
  );
  const grouped = !!info.grouped;
  const coList = (info.companies ?? []).map((x) => x.trim()).filter(Boolean);
  const [zones, setZones] = useState<ZoneDraft[]>(
    draft?.zones?.length ? draft.zones : [blankZone(), blankZone()],
  );
  const [tok, setTok] = useState<Tokens>({});
  const [show, setShow] = useState(false);
  const [errs, setErrs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(draft ? "Draft restored" : "");

  // details only (never tokens) are kept as a draft in this browser
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ info, zones }));
        setSavedAt(
          `Draft saved ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`,
        );
      } catch {}
    }, 600);
    return () => clearTimeout(t);
  }, [info, zones]);

  const used = zones.filter(filled);
  const setI = (k: keyof Info, val: string | boolean) =>
    setInfo((s) => ({ ...s, [k]: val }));
  const tCount = (key: string) =>
    SECRETS.filter((s) => tok[key]?.[s.f]?.trim()).length;
  const anyTok = used.some((z) => tCount(z.key) > 0);

  const next = () => {
    if (at === 0 && (!info.name.trim() || (grouped && !coList.length)))
      return setErrs(true);
    if (at === 1) {
      if (!used.length || used.some((z) => !zoneOk(z, grouped)))
        return setErrs(true);
      // a company typed in a row joins the list
      if (grouped) {
        const add = newCompanies(used, coList);
        if (add.length)
          setInfo((s) => ({ ...s, companies: [...coList, ...add] }));
      }
    }
    setErrs(false);
    setAt(at + 1);
  };
  const create = async (withTokens: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (withTokens && anyTok && !(await v.ensureUnlocked())) {
        toast("Unlock the vault to save tokens, or skip tokens");
        return;
      }
      const out: Zone[] = [];
      for (const z of used) {
        const secrets: Partial<Record<SecretField, Encrypted>> = {};
        if (withTokens)
          for (const s of SECRETS) {
            const val = tok[z.key]?.[s.f]?.trim();
            if (val) secrets[s.f] = await v.enc(val);
          }
        out.push({ id: uid(), ...cleanZone(z, grouped), secrets });
      }
      const companies = grouped
        ? [...coList, ...newCompanies(used, coList)]
        : undefined;
      await add("clients", {
        ...(companies ? { companies } : {}),
        name: info.name.trim(),
        tenant: info.tenant.trim(),
        projectId: info.projectId || null,
        opLink: info.opLink.trim(),
        companyRegister: info.companyRegister,
        deployStatus: info.deployStatus,
        pinned: info.pinned,
        zones: out,
      } as Omit<Client, "id">);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      toast(
        `${info.name.trim()} added with ${out.length} ${out.length === 1 ? "zone" : "zones"}`,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };
  const discard = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    onClose();
  };

  const footer = (
    <>
      {at > 0 && (
        <button
          type="button"
          className={btnGhost}
          onClick={() => setAt(at - 1)}
        >
          ← Back
        </button>
      )}
      <span className="text-xs text-slate-400">{savedAt}</span>
      <span className="flex-1" />
      <button type="button" className={btnGhost} onClick={discard}>
        Cancel
      </button>
      {at === 2 && (
        <button
          type="button"
          className={btnOutline}
          disabled={busy}
          onClick={() => create(false)}
        >
          Skip tokens, create client
        </button>
      )}
      {at < 3 ? (
        <button type="button" className={btnMain} onClick={next}>
          Continue to {STEPS[at + 1]} →
        </button>
      ) : (
        <button
          type="button"
          className={btnMain}
          disabled={busy}
          onClick={() => create(true)}
        >
          {busy ? "Saving…" : "Create client ✓"}
        </button>
      )}
    </>
  );

  return (
    <Shell
      title="Add Client"
      sub="Fill in the details first. Tokens come last and can be added any time later."
      steps={STEPS}
      at={at}
      onClose={onClose}
      page={page}
      footer={footer}
    >
      <p className="mb-3 text-sm font-semibold lg:hidden">
        Step {at + 1} of 4 · {STEPS[at]}
      </p>
      {at === 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#4b4769]">
              Client name <span className="text-pink-600">*</span>
            </span>
            <input
              autoFocus
              className={`${field} ${errs && !info.name.trim() ? "border-red-500" : ""}`}
              value={info.name}
              onChange={(e) => setI("name", e.target.value)}
              placeholder="e.g. KNIGHT FORCE"
            />
            {errs && !info.name.trim() && (
              <span className="mt-1 block text-xs text-red-600">
                Enter the client name.
              </span>
            )}
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#4b4769]">
              Client code (tenant)
            </span>
            <input
              className={field}
              value={info.tenant}
              onChange={(e) => setI("tenant", e.target.value)}
              placeholder="e.g. 35_KF"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#4b4769]">
              Project
            </span>
            <select
              className={field}
              value={info.projectId}
              onChange={(e) => setI("projectId", e.target.value)}
            >
              <option value="">— None —</option>
              {db.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#4b4769]">
              OP link (optional)
            </span>
            <input
              type="url"
              className={field}
              value={info.opLink}
              onChange={(e) => setI("opLink", e.target.value)}
              placeholder="https://"
            />
          </label>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold text-[#4b4769]">
              Registration
            </legend>
            <div className="flex gap-2">
              {[
                ["DONE", "Registered"],
                ["PENDING", "Pending"],
              ].map(([k, l]) => (
                <label
                  key={k}
                  className={`flex min-h-[42px] flex-1 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${info.companyRegister === k ? "border-pink-400 bg-pink-50" : "border-[#e3dceb]"}`}
                >
                  <input
                    type="radio"
                    name="reg"
                    checked={info.companyRegister === k}
                    onChange={() => setI("companyRegister", k)}
                    className="accent-pink-600"
                  />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold text-[#4b4769]">
              Deployment
            </legend>
            <div className="flex gap-2">
              {[
                ["PENDING", "Pending"],
                ["DEPLOYED", "Deployed"],
                ["NOT DEPLOYED", "Not deployed"],
              ].map(([k, l]) => (
                <label
                  key={k}
                  className={`flex min-h-[42px] flex-1 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${info.deployStatus === k ? "border-pink-400 bg-pink-50" : "border-[#e3dceb]"}`}
                >
                  <input
                    type="radio"
                    name="dep"
                    checked={info.deployStatus === k}
                    onChange={() => setI("deployStatus", k)}
                    className="accent-pink-600"
                  />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="md:col-span-2">
            <legend className="mb-1 text-xs font-semibold text-[#4b4769]">
              How are the zones grouped?
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  [true, "Tenant with companies", "Tenant › Company › Zone"],
                  [
                    false,
                    "One company, no tenant",
                    "Company › Zone (as before)",
                  ],
                ] as const
              ).map(([g, l, sub]) => (
                <label
                  key={l}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 ${grouped === g ? "border-2 border-pink-500 bg-pink-50/60" : "border-[#e3dceb]"}`}
                >
                  <input
                    type="radio"
                    name="grouped"
                    checked={grouped === g}
                    onChange={() => setI("grouped", g)}
                    className="mt-1 accent-pink-600"
                  />
                  <span>
                    <b className="block text-sm">{l}</b>
                    <span className="text-xs text-slate-500">{sub}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {grouped && (
            <div className="md:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-[#4b4769]">
                Companies under this tenant{" "}
                <span className="text-pink-600">*</span>
              </span>
              <div className="grid gap-2 sm:grid-cols-2">
                {(info.companies ?? [""]).map((n, i, arr) => (
                  <span key={i} className="flex items-center gap-2">
                    <span aria-hidden="true">🏢</span>
                    <input
                      className={field}
                      value={n}
                      aria-label={`Company ${i + 1}`}
                      placeholder="Company name"
                      onChange={(e) =>
                        setInfo((s) => ({
                          ...s,
                          companies: arr.map((x, j) =>
                            j === i ? e.target.value : x,
                          ),
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          setInfo((s) => ({ ...s, companies: [...arr, ""] }));
                        }
                      }}
                    />
                    <button
                      type="button"
                      aria-label={`Remove company ${i + 1}`}
                      onClick={() =>
                        setInfo((s) => ({
                          ...s,
                          companies:
                            arr.length > 1
                              ? arr.filter((_, j) => j !== i)
                              : [""],
                        }))
                      }
                      className="h-10 w-10 flex-none rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setInfo((s) => ({
                    ...s,
                    companies: [...(s.companies ?? []), ""],
                  }))
                }
                className="mt-2 text-[13px] font-semibold text-pink-700 hover:underline"
              >
                + Add company
              </button>
              <p className="mt-1 text-xs text-slate-500">
                Just names. Zones hold the server, URL and tokens. You can add
                more companies later.
              </p>
              {errs && !coList.length && (
                <p className="mt-1 text-xs text-red-600">
                  Add at least one company, or pick &quot;One company, no
                  tenant&quot;.
                </p>
              )}
            </div>
          )}
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              type="checkbox"
              checked={info.pinned}
              onChange={(e) => setI("pinned", e.target.checked)}
              className="h-4 w-4 accent-pink-600"
            />
            Pin as a tab on Client Data (for clients with many zones)
          </label>
        </div>
      )}

      {at === 1 && (
        <div className="space-y-3">
          <div>
            <b className="block text-base">Zones &amp; details</b>
            <span className="text-[13px] text-slate-500">
              One row per zone. Enter on the last row adds a new row. Tokens are
              not asked here.
            </span>
          </div>
          <ZoneTable
            rows={zones}
            setRows={setZones}
            showErrors={errs}
            companies={grouped ? coList : undefined}
          />
          {errs && (
            <p className="text-sm text-red-600">
              {used.length
                ? grouped
                  ? "Every zone needs a company, zone name, server and URL."
                  : "Every zone needs a zone name, server and URL."
                : "Add at least one zone."}
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <p className="rounded-xl bg-pink-50 px-3.5 py-3 text-[12.5px] leading-relaxed text-pink-900">
              <b>Paste from Excel</b>
              <br />
              Copy the columns {grouped ? "Company, " : ""}Reference ID, Zone,
              Server, URL (and Telegram account, Bot name, Bot username if you
              have them), click the first box and paste. Each line becomes a
              zone.
              {grouped &&
                " A company that isn't in the list yet is added to it."}
            </p>
            <p className="rounded-xl bg-violet-50 px-3.5 py-3 text-[12.5px] leading-relaxed text-violet-900">
              <b>Same server or Telegram for all?</b>
              <br />
              Fill the first row, then press ⧉ to copy it into a new row. Only
              change the zone name and URL.
            </p>
          </div>
        </div>
      )}

      {at === 2 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="min-w-0 flex-1">
              <b className="block text-base">Tokens (optional)</b>
              <span className="text-[13px] text-slate-500">
                Paste what you have now and leave the rest empty. Tokens are
                encrypted in your browser before saving.
              </span>
            </div>
            <label className="flex items-center gap-2 text-[13px] text-slate-600">
              <input
                type="checkbox"
                checked={show}
                onChange={(e) => setShow(e.target.checked)}
                className="h-4 w-4 accent-pink-600"
              />
              Show tokens while typing
            </label>
            {used.length > 1 && (
              <button
                type="button"
                className={btnOutline}
                onClick={() => {
                  const first = tok[used[0]!.key] ?? {};
                  setTok(
                    Object.fromEntries(used.map((z) => [z.key, { ...first }])),
                  );
                  toast("Copied the first zone's tokens to every zone");
                }}
              >
                ⧉ Same tokens for all zones
              </button>
            )}
          </div>
          <div className="overflow-x-auto rounded-[14px] border border-[#ece4f0]">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="bg-[#faf5fc] text-xs font-bold text-[#4b4769]">
                  <th className="px-3.5 py-2.5">Zone</th>
                  <th className="px-1.5 py-2.5">Server</th>
                  {SECRETS.map((s) => (
                    <th key={s.f} className="px-1.5 py-2.5">
                      {s.label}
                    </th>
                  ))}
                  <th className="px-3 py-2.5">Filled</th>
                </tr>
              </thead>
              <tbody>
                {used.map((z) => {
                  const n = tCount(z.key);
                  return (
                    <tr key={z.key} className="border-t border-[#f4eef6]">
                      <td className="px-3.5 text-[13px] font-bold">
                        {z.zone}
                        {grouped && z.company && (
                          <span className="block text-[11px] font-medium text-violet-700">
                            🏢 {z.company}
                          </span>
                        )}
                      </td>
                      <td className="px-1.5 font-mono text-xs text-slate-500">
                        {z.server}
                      </td>
                      {SECRETS.map((s) => (
                        <td key={s.f} className="px-1.5 py-1.5">
                          <input
                            type={show ? "text" : "password"}
                            autoComplete="off"
                            aria-label={`${s.label} for ${z.zone}`}
                            value={tok[z.key]?.[s.f] ?? ""}
                            placeholder={
                              s.f === "eaduan"
                                ? "Paste token (optional)"
                                : "Paste token"
                            }
                            onChange={(e) =>
                              setTok((t) => ({
                                ...t,
                                [z.key]: { ...t[z.key], [s.f]: e.target.value },
                              }))
                            }
                            className="min-h-[38px] w-full rounded-[9px] border border-[#e3dceb] px-2.5 font-mono text-[12.5px] outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100"
                          />
                        </td>
                      ))}
                      <td className="px-3">
                        <span
                          className={`whitespace-nowrap rounded-lg px-2 py-1 text-[11.5px] font-bold ${chip(n >= 2 ? true : n ? "warn" : false)}`}
                        >
                          {n ? `${n} of 3` : "None yet"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <p className="rounded-xl bg-green-50 px-3.5 py-3 text-[12.5px] leading-relaxed text-green-900">
              <b>Like to add tokens later?</b>
              <br />
              Press &quot;Skip tokens, create client&quot;. The client and zones
              are saved now. Add tokens later from the client&apos;s ⚿
              Credentials panel.
            </p>
            <p className="rounded-xl bg-blue-50 px-3.5 py-3 text-[12.5px] leading-relaxed text-blue-900">
              <b>Everything stays editable</b>
              <br />
              After saving: Edit client for name, code, project and status. Edit
              zone for server, URL and Telegram. + Add zone any time.
            </p>
          </div>
        </div>
      )}

      {at === 3 && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#f1eaf3] p-4 text-[13px]">
            <b className="mb-2 block">Client</b>
            <dl className="grid grid-cols-[100px_1fr] gap-x-2 gap-y-1.5">
              <dt className="text-slate-500">Name</dt>
              <dd className="font-semibold">{info.name}</dd>
              <dt className="text-slate-500">Code</dt>
              <dd className="font-semibold">{info.tenant || "—"}</dd>
              <dt className="text-slate-500">Grouping</dt>
              <dd className="font-semibold">
                {grouped
                  ? `Tenant · ${coList.length} ${coList.length === 1 ? "company" : "companies"}`
                  : "No tenant"}
              </dd>
              <dt className="text-slate-500">Project</dt>
              <dd className="font-semibold">
                {db.projects.find((p) => p.id === info.projectId)?.name ?? "—"}
              </dd>
              <dt className="text-slate-500">Registration</dt>
              <dd className="font-semibold">
                {regLabel(info.companyRegister)}
              </dd>
              <dt className="text-slate-500">Deployment</dt>
              <dd className="font-semibold">{depLabel(info.deployStatus)}</dd>
            </dl>
          </div>
          <div className="rounded-xl border border-[#f1eaf3] p-4 text-[13px]">
            <b className="mb-2 block">Zones ({used.length})</b>
            <ul className="max-h-56 space-y-1 overflow-y-auto">
              {used.map((z) => (
                <li key={z.key}>
                  {grouped && z.company && (
                    <span className="text-violet-700">{z.company} › </span>
                  )}
                  ⌖ <b>{z.zone}</b> ·{" "}
                  <span className="font-mono text-xs">{z.server}</span>
                  {z.botUsername && (
                    <span className="text-slate-500"> · {z.botUsername}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-[#f1eaf3] p-4 text-[13px]">
            <b className="mb-2 block">Tokens</b>
            {SECRETS.map((s) => {
              const n = used.filter((z) => tok[z.key]?.[s.f]?.trim()).length;
              return (
                <p
                  key={s.f}
                  className={n ? "text-green-700" : "text-slate-500"}
                >
                  {n ? "✓" : "–"} {s.label}: {n} of {used.length} zones
                </p>
              );
            })}
            <p className="mt-2 text-xs text-slate-500">
              {anyTok
                ? "You'll be asked for the vault passphrase if it's locked."
                : "No tokens yet. Add them later from Credentials."}
            </p>
          </div>
        </div>
      )}
    </Shell>
  );
}

/* ------------------------------------------------- add zones to a client */
function AddZones({
  c,
  company,
  onClose,
}: {
  c: Client;
  /** Pre-filled company for every new row. */
  company?: string;
  onClose: () => void;
}) {
  const { patch } = useData();
  const { toast } = useUi();
  const withCo = !!c.companies?.length;
  const last =
    [...c.zones].reverse().find((z) => !company || z.company === company) ??
    c.zones.at(-1);
  const [rows, setRows] = useState<ZoneDraft[]>([
    blankZone({
      server: last?.server,
      telegram: last?.telegram,
      company: withCo ? (company ?? c.companies![0]) : "",
    }),
  ]);
  const [errs, setErrs] = useState(false);
  const used = rows.filter(filled);
  const save = async () => {
    if (!used.length || used.some((z) => !zoneOk(z, withCo)))
      return setErrs(true);
    const add = withCo ? newCompanies(used, c.companies!) : [];
    await patch("clients", c.id, {
      ...(add.length ? { companies: [...c.companies!, ...add] } : {}),
      zones: [
        ...c.zones,
        ...used.map((z) => ({
          id: uid(),
          ...cleanZone(z, withCo),
          secrets: {},
        })),
      ],
    });
    toast(
      `${used.length} ${used.length === 1 ? "zone" : "zones"} added to ${company ?? c.name}`,
    );
    onClose();
  };
  return (
    <Shell
      title={`Add zones · ${company ? `${c.name} › ${company}` : c.name}`}
      sub="One row per zone. Paste rows from Excel to add many at once. Tokens are added from Credentials afterwards."
      onClose={onClose}
      footer={
        <>
          <span className="flex-1" />
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={btnMain} onClick={save}>
            Add {used.length || ""} {used.length === 1 ? "zone" : "zones"}
          </button>
        </>
      }
    >
      <ZoneTable
        rows={rows}
        setRows={setRows}
        showErrors={errs}
        companies={withCo ? c.companies : undefined}
      />
      {errs && (
        <p className="mt-2 text-sm text-red-600">
          {used.length
            ? withCo
              ? "Every zone needs a company, zone name, server and URL."
              : "Every zone needs a zone name, server and URL."
            : "Add at least one zone."}
        </p>
      )}
    </Shell>
  );
}

/** Add, rename or remove a company on a client. */
function CompanyForm({
  c,
  from,
  onClose,
}: {
  c: Client;
  /** Company to rename; unset adds a new one. */
  from?: string;
  onClose: () => void;
}) {
  const { patch } = useData();
  const { toast, confirm } = useUi();
  const [name, setName] = useState(from ?? "");
  const [busy, setBusy] = useState(false);
  const list = c.companies ?? [];
  const n = name.trim();
  const clash = list.some(
    (x) => x !== from && x.toLowerCase() === n.toLowerCase(),
  );
  const inCo = from ? c.zones.filter((z) => z.company === from).length : 0;
  const save = async () => {
    if (!n || clash || busy) return;
    setBusy(true);
    try {
      if (from)
        await patch("clients", c.id, {
          companies: list.map((x) => (x === from ? n : x)),
          zones: c.zones.map((z) =>
            z.company === from ? { ...z, company: n } : z,
          ),
        });
      else await patch("clients", c.id, { companies: [...list, n] });
      toast(from ? "Company renamed" : `${n} added`);
      onClose();
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!from) return;
    if (
      !(await confirm(
        inCo ? (
          <>
            Remove <b>{from}</b>? Its {inCo}{" "}
            {inCo === 1 ? "zone stays" : "zones stay"} on the client under
            &quot;No company&quot;.
          </>
        ) : (
          <>
            Remove <b>{from}</b>?
          </>
        ),
      ))
    )
      return;
    const rest = list.filter((x) => x !== from);
    await patch("clients", c.id, {
      companies: rest,
      zones: c.zones.map((z) =>
        z.company === from ? { ...z, company: "" } : z,
      ),
    });
    toast("Company removed");
    onClose();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-3"
    >
      {!from && !list.length && (
        <p className="-mt-1 text-sm text-slate-500">
          {c.name} becomes a tenant. Its {c.zones.length} current{" "}
          {c.zones.length === 1 ? "zone shows" : "zones show"} under &quot;No
          company&quot; until you move them with ✎ Edit zone.
        </p>
      )}
      <label className="block text-sm font-semibold">
        Company name
        <input
          autoFocus
          required
          className={`${field} mt-1`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Warisan Guard Sdn Bhd"
        />
        {clash && (
          <span className="mt-1 block text-xs font-normal text-red-600">
            This company is already on {c.name}.
          </span>
        )}
      </label>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {from && (
          <button
            type="button"
            onClick={remove}
            className="min-h-[42px] rounded-[11px] px-2 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            Remove company
          </button>
        )}
        <span className="flex-1" />
        <button type="button" className={btnGhost} onClick={onClose}>
          Cancel
        </button>
        <button
          type="submit"
          className={btnMain}
          disabled={!n || clash || busy || n === from}
        >
          {from ? "Rename" : "Add company"}
        </button>
      </div>
    </form>
  );
}

/** The add-client wizard as its own page (/clients/new). */
export function AddClientPage({ defaultProject }: { defaultProject: string }) {
  const router = useRouter();
  return (
    <div className="space-y-3">
      <nav className="text-[13px] text-slate-500" aria-label="Breadcrumb">
        <Link href="/clients" className="text-pink-700 hover:underline">
          ‹ Client Data
        </Link>{" "}
        / <b className="text-[#1e1b3a]">Add client</b>
      </nav>
      <AddClientWizard
        page
        defaultProject={defaultProject}
        onClose={() => router.push("/clients")}
      />
    </div>
  );
}

export function useClientData() {
  const { openModal, closeModal } = useUi();
  const router = useRouter();
  return {
    addClient: (defaultProject = "") =>
      router.push(
        `/clients/new${defaultProject ? `?project=${encodeURIComponent(defaultProject)}` : ""}`,
      ),
    addZones: (c: Client, company?: string) =>
      openModal(<AddZones c={c} company={company} onClose={closeModal} />, {
        title: `Add zones to ${c.name}`,
        huge: true,
      }),
    editCompany: (c: Client, from?: string) =>
      openModal(<CompanyForm c={c} from={from} onClose={closeModal} />, {
        title: from ? `Rename ${from}` : `Add company · ${c.name}`,
      }),
  };
}

/** A reference ID with a one-tap copy button. */
function RefId({ v, big }: { v: string; big?: boolean }) {
  const { toast } = useUi();
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 font-mono ${big ? "text-[12.5px]" : "text-[11px] text-slate-500"}`}
    >
      {!big && <span className="font-sans">Ref</span>}
      <span className="truncate">{v}</span>
      <button
        type="button"
        aria-label={`Copy reference ID ${v}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(v);
            toast("Reference ID copied");
          } catch {
            toast("Couldn't copy. Select it and copy instead.");
          }
        }}
        className="flex h-6 min-w-[24px] items-center justify-center rounded-md font-sans text-pink-700 hover:bg-pink-50"
      >
        ⧉
      </button>
    </span>
  );
}

/* ------------------------------------------------------------ client list */
/** Zones grouped by company for a tenant; one headless group otherwise. */
function groupsOf(c: Client, zs: Zone[]) {
  const list = c.companies ?? [];
  if (!list.length)
    return [{ head: false, name: null as string | null, zs, all: c.zones }];
  const g = list.map((name) => ({
    head: true,
    name: name as string | null,
    zs: zs.filter((z) => z.company === name),
    all: c.zones.filter((z) => z.company === name),
  }));
  const loose = (z: Zone) => !z.company || !list.includes(z.company);
  const rest = c.zones.filter(loose);
  if (rest.length)
    g.push({ head: true, name: null, zs: zs.filter(loose), all: rest });
  const filtered = zs.length !== c.zones.length;
  return g.filter((x) => !filtered || x.zs.length > 0);
}
export function ClientList({
  rows,
  open,
  toggle,
  pick,
  picked,
}: {
  rows: { c: Client; zs: Zone[] }[];
  open: Set<string>;
  toggle: (id: string) => void;
  pick: (c: Client, z?: Zone) => void;
  picked: { cid: string; zid: string } | null;
}) {
  const { db } = useData();
  const { openClient } = useClientActions();
  const { addZones, editCompany } = useClientData();
  const [coOpen, setCoOpen] = useState<Set<string>>(new Set());
  const grid =
    "grid grid-cols-[28px_minmax(0,1.8fr)_minmax(0,0.9fr)_96px_110px_110px_76px] items-center gap-2";
  return (
    <div className="overflow-x-auto rounded-xl border border-[#f1eaf3]">
      <div className="min-w-[820px]">
        <div
          className={`${grid} h-10 bg-[#faf5fc] px-3 text-xs font-bold text-[#4b4769]`}
        >
          <span />
          <span>Client</span>
          <span>Project</span>
          <span>Zones</span>
          <span>Registration</span>
          <span>Deployment</span>
          <span className="text-right">Actions</span>
        </div>
        {rows.map(({ c, zs }) => {
          const isOpen = open.has(c.id);
          const proj =
            db.projects.find((p) => p.id === c.projectId)?.name ?? "—";
          return (
            <div
              key={c.id}
              className={`border-t border-[#f1eaf3] ${isOpen ? "bg-[#fff7fb]" : ""}`}
            >
              <div className={`${grid} min-h-[58px] px-3`}>
                <button
                  type="button"
                  onClick={() => toggle(c.id)}
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Hide" : "Show"} zones of ${c.name}`}
                  className="h-8 w-8 text-xs text-slate-500 hover:text-slate-800"
                >
                  {isOpen ? "▾" : "▸"}
                </button>
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[10px] bg-pink-100 text-[13px] font-bold text-pink-700">
                    {initials(c.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1">
                      <Link
                        href={`/clients/${c.id}`}
                        className="truncate text-[13.5px] font-bold hover:text-pink-700 hover:underline"
                      >
                        {c.name}
                      </Link>
                      {!!c.companies?.length && (
                        <span className="rounded-md bg-violet-100 px-1.5 text-[10px] font-bold text-violet-700">
                          TENANT
                        </span>
                      )}
                      <PinButton c={c} />
                    </span>
                    <span className="block text-[11.5px] text-slate-500">
                      {c.tenant || "—"}
                    </span>
                  </span>
                </span>
                <span className="truncate text-[12.5px]">{proj}</span>
                <span className="text-[12.5px]">
                  <b className="font-semibold">
                    {c.zones.length} {c.zones.length === 1 ? "zone" : "zones"}
                  </b>
                  <span className="block text-[11px] text-slate-400">
                    {c.companies?.length
                      ? `${c.companies.length} ${c.companies.length === 1 ? "company" : "companies"}`
                      : "No tenant"}
                  </span>
                </span>
                <span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${chip(c.companyRegister === "DONE" ? true : c.companyRegister === "PENDING" ? "warn" : false)}`}
                  >
                    {regLabel(c.companyRegister)}
                  </span>
                </span>
                <span>
                  <span
                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${chip(c.deployStatus === "DEPLOYED" ? true : c.deployStatus === "PENDING" ? "warn" : false)}`}
                  >
                    {depLabel(c.deployStatus)}
                  </span>
                </span>
                <span className="flex justify-end gap-0.5">
                  <button
                    type="button"
                    title="Credentials"
                    aria-label={`Credentials of ${c.name}`}
                    onClick={() => pick(c)}
                    className={`h-8 w-8 rounded-lg hover:bg-pink-50 ${picked?.cid === c.id ? "bg-pink-100 text-pink-700" : "text-slate-500"}`}
                  >
                    ⚿
                  </button>
                  <button
                    type="button"
                    title="Edit client"
                    aria-label={`Edit ${c.name}`}
                    onClick={() => openClient(c)}
                    className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100"
                  >
                    ✎
                  </button>
                </span>
              </div>
              {isOpen && (
                <div className="mb-3 ml-[42px] mr-3 space-y-2">
                  {groupsOf(c, zs).map((g, gi) => {
                    const key = `${c.id}::${g.name ?? ""}`;
                    const filtered = zs.length !== c.zones.length;
                    const gOpen =
                      !g.head ||
                      filtered ||
                      coOpen.has(key) !== (gi === 0 || g.name === null);
                    const missing = g.all.filter((z) => !hasToken(z)).length;
                    return (
                      <div
                        key={key}
                        className="overflow-hidden rounded-xl border border-[#f3e3ef] bg-white"
                      >
                        {g.head && (
                          <div
                            className={`flex min-h-[46px] flex-wrap items-center gap-2.5 bg-[#fbf7ff] px-3 py-1.5 ${gOpen ? "border-b border-[#efe5fa]" : ""}`}
                          >
                            <button
                              type="button"
                              aria-expanded={gOpen}
                              onClick={() =>
                                setCoOpen((o) => {
                                  const n = new Set(o);
                                  if (n.has(key)) n.delete(key);
                                  else n.add(key);
                                  return n;
                                })
                              }
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            >
                              <span className="w-3 text-[11px] text-slate-500">
                                {gOpen ? "▾" : "▸"}
                              </span>
                              <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-violet-100 text-sm">
                                🏢
                              </span>
                              <b
                                className={`truncate text-[13.5px] ${g.name ? "" : "italic text-slate-500"}`}
                              >
                                {g.name ?? "No company"}
                              </b>
                              <span className="rounded-full border border-[#e9ddf7] bg-white px-2 text-[11.5px] font-semibold">
                                {g.all.length}{" "}
                                {g.all.length === 1 ? "zone" : "zones"}
                              </span>
                              {g.all.length > 0 && (
                                <span
                                  className={`text-[11.5px] font-semibold ${missing ? "text-red-600" : "text-green-600"}`}
                                >
                                  ·{" "}
                                  {missing
                                    ? `${missing} without token`
                                    : "all tokens in"}
                                </span>
                              )}
                            </button>
                            {g.name && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => addZones(c, g.name!)}
                                  className="min-h-[32px] rounded-lg px-2 text-xs font-semibold text-pink-700 hover:bg-pink-50"
                                >
                                  + Add zone
                                </button>
                                <button
                                  type="button"
                                  onClick={() => editCompany(c, g.name!)}
                                  aria-label={`Rename ${g.name}`}
                                  className="min-h-[32px] rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100"
                                >
                                  ✎ Rename
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        {gOpen && (
                          <>
                            {g.zs.length > 0 && (
                              <div className="grid h-[34px] grid-cols-[minmax(0,0.6fr)_minmax(0,1.1fr)_minmax(0,0.5fr)_minmax(0,1.3fr)_200px_110px] items-center gap-2 bg-[#fdf6fa] px-3 text-[11.5px] font-bold text-[#4b4769]">
                                <span>Ref ID</span>
                                <span>Zone</span>
                                <span>Server</span>
                                <span>URL</span>
                                <span>Tokens</span>
                                <span />
                              </div>
                            )}
                            {g.zs.map((z) => (
                              <div
                                key={z.id}
                                className={`grid min-h-[44px] grid-cols-[minmax(0,0.6fr)_minmax(0,1.1fr)_minmax(0,0.5fr)_minmax(0,1.3fr)_200px_110px] items-center gap-2 border-t border-[#f6eef4] px-3 text-[12.5px] ${picked?.zid === z.id ? "bg-pink-50" : ""}`}
                              >
                                <span className="min-w-0">
                                  {z.refId ? (
                                    <RefId v={z.refId} big />
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </span>
                                <b className="truncate">⌖ {z.zone}</b>
                                <span className="truncate font-mono text-[11.5px]">
                                  {z.server || "—"}
                                </span>
                                {z.url ? (
                                  <a
                                    href={z.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="truncate text-pink-700 hover:underline"
                                  >
                                    {z.url.replace(/^https?:\/\//, "")} ↗
                                  </a>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                                <span className="flex gap-1 whitespace-nowrap">
                                  {SECRETS.map((sc) => (
                                    <span
                                      key={sc.f}
                                      className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${chip(!!z.secrets?.[sc.f])}`}
                                    >
                                      {z.secrets?.[sc.f] ? "✓" : "–"} {sc.short}
                                    </span>
                                  ))}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => pick(c, z)}
                                  className="min-h-[30px] rounded-lg border border-pink-300 bg-white text-[11.5px] font-semibold text-pink-700 hover:bg-pink-50"
                                >
                                  ⚿ Credentials
                                </button>
                              </div>
                            ))}
                            {!g.zs.length && (
                              <p className="px-3 py-2.5 text-xs text-slate-500">
                                {g.all.length
                                  ? "No zones match these filters."
                                  : "No zones yet."}
                              </p>
                            )}
                            {!g.head && (
                              <div className="border-t border-[#f6eef4] px-3 py-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => addZones(c)}
                                  className="font-semibold text-pink-700 hover:underline"
                                >
                                  + Add zone
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap items-center gap-3 px-1 text-[12.5px]">
                    <button
                      type="button"
                      onClick={() => editCompany(c)}
                      className="font-semibold text-pink-700 hover:underline"
                    >
                      + Add company
                    </button>
                    <span className="text-slate-400">
                      {c.companies?.length
                        ? "Move a zone to another company from ✎ Edit zone."
                        : "Group this client's zones by company (makes it a tenant)."}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------ credentials panel */
function SecretBox({
  c,
  z,
  f,
  label,
  sub,
  children,
}: {
  c: Client;
  z: Zone;
  f: SecretField;
  label: string;
  sub: string;
  children?: ReactNode;
}) {
  const v = useVault();
  const { setZone } = useClientActions();
  const { toast, openModal, closeModal } = useUi();
  const [shown, setShown] = useState<string | null>(null);
  const value = z.secrets?.[f];
  const ck = `${z.id}:${f}`;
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
  const copy = async () => {
    const p = await read();
    if (p === null) return;
    try {
      await navigator.clipboard.writeText(p);
      toast(`${label} copied`);
    } catch {
      setShown(p);
    }
  };
  const edit = async () => {
    if (!(await v.ensureUnlocked())) return;
    openModal(
      <TokenForm
        label={label}
        hasValue={!!value}
        onCancel={closeModal}
        onSave={async (text) => {
          await setZone(c, z.id, {
            secrets: { ...z.secrets, [f]: await v.enc(text) },
          });
          v.forget(ck);
          setShown(null);
          closeModal();
          toast(`${label} ${value ? "updated" : "added"}`);
        }}
      />,
      { title: `${value ? "Update" : "Add"} ${label} · ${z.zone}` },
    );
  };
  const vis = v.unlocked ? shown : null;
  return (
    <div className="rounded-[14px] border border-[#efe7f1] p-3">
      <b className="block text-[13.5px]">{label}</b>
      <span className="text-[11.5px] text-slate-500">{sub}</span>
      <div className="mt-2 flex items-center gap-1.5">
        <span
          className={`flex min-h-[36px] min-w-0 flex-1 items-center truncate rounded-[10px] border border-[#efe7f1] bg-[#faf9fc] px-2.5 text-xs ${value ? "font-mono" : "text-slate-400"}`}
          title={vis ?? undefined}
        >
          {value ? (vis ?? "••••••••••••••••••••") : "Not added yet"}
        </span>
        {value && (
          <>
            <button
              type="button"
              aria-label={vis ? `Hide ${label}` : `Show ${label}`}
              onClick={async () => setShown(vis ? null : await read())}
              className="h-9 w-9 flex-none rounded-[9px] border border-[#efe7f1] text-sm hover:bg-slate-50"
            >
              {vis ? "🙈" : "👁"}
            </button>
            <button
              type="button"
              aria-label={`Copy ${label}`}
              onClick={copy}
              className="h-9 w-9 flex-none rounded-[9px] border border-[#efe7f1] text-sm hover:bg-slate-50"
            >
              ⧉
            </button>
          </>
        )}
        <button
          type="button"
          onClick={edit}
          className="min-h-[36px] flex-none rounded-[9px] border border-pink-300 bg-white px-2.5 text-xs font-semibold text-pink-700 hover:bg-pink-50"
        >
          {value ? "Update" : "+ Add"}
        </button>
      </div>
      {children}
      {value?.updatedAt && (
        <p className="mt-1.5 text-[11px] text-slate-400">
          Updated {ago(value.updatedAt)}
        </p>
      )}
    </div>
  );
}

function TokenForm({
  label,
  hasValue,
  onSave,
  onCancel,
}: {
  label: string;
  hasValue: boolean;
  onSave: (t: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [vis, setVis] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setBusy(true);
        try {
          await onSave(text.trim());
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-3"
    >
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-[#4b4769]">
          {hasValue ? `New ${label}` : label}
        </span>
        <input
          type={vis ? "text" : "password"}
          autoFocus
          required
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${field} font-mono`}
          placeholder="Paste the token here"
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-slate-500">
        <input
          type="checkbox"
          checked={vis}
          onChange={(e) => setVis(e.target.checked)}
          className="h-3.5 w-3.5 accent-pink-600"
        />
        Show while typing
      </label>
      {hasValue && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          The current token is replaced. The new one is encrypted before saving.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={btnGhost} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={btnMain} disabled={busy}>
          {busy ? "Saving…" : hasValue ? "Update token" : "Add token"}
        </button>
      </div>
    </form>
  );
}

export function CredentialsPanel({
  c,
  zid,
  setZid,
  onClose,
}: {
  c: Client;
  zid: string;
  setZid: (id: string) => void;
  onClose: () => void;
}) {
  const { db } = useData();
  const v = useVault();
  const { toast } = useUi();
  const { openZone } = useClientActions();
  const { addZones } = useClientData();
  const z = c.zones.find((x) => x.id === zid) ?? c.zones[0];
  const proj = db.projects.find((p) => p.id === c.projectId)?.name;
  useEffect(() => {
    // Esc closes the panel, unless a popup (token form, vault) is open on top
    const k = (e: KeyboardEvent) =>
      e.key === "Escape" &&
      !document.querySelector('[role="dialog"]') &&
      onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const copyAll = async () => {
    if (!z) return;
    if (hasToken(z) && !(await v.ensureUnlocked())) return;
    const lines = [
      `Client: ${c.name}${c.tenant ? ` (${c.tenant})` : ""}`,
      ...(z.company ? [`Company: ${z.company}`] : []),
      ...(z.refId ? [`Reference ID: ${z.refId}`] : []),
      `Zone: ${z.zone}`,
      `Server: ${z.server}`,
      `URL: ${z.url}`,
    ];
    for (const s of SECRETS) {
      const e = z.secrets?.[s.f];
      if (e)
        try {
          lines.push(`${s.label}: ${await v.dec(`${z.id}:${s.f}`, e)}`);
        } catch {}
    }
    if (z.telegram) lines.push(`Telegram account: ${z.telegram}`);
    if (z.botName) lines.push(`Bot name: ${z.botName}`);
    if (z.botUsername) lines.push(`Bot username: ${z.botUsername}`);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast("Copied everything for this zone");
    } catch {
      toast("Browser blocked copy");
    }
  };
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-[#1e1b3a]/15"
      />
      <aside
        className="fade fixed inset-y-3 right-3 z-40 flex w-[min(440px,calc(100vw-24px))] flex-col gap-3 overflow-y-auto rounded-[20px] border border-[#efe7f1] bg-white p-4 shadow-[0_20px_50px_rgba(30,27,58,0.25)]"
        aria-label={`Credentials of ${c.name}`}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-pink-100 text-xl text-pink-700">
            ⚿
          </span>
          <div className="min-w-0 flex-1">
            <b className="block text-[17px]">Client Credentials</b>
            <span className="text-[12.5px] text-slate-500">
              {c.name}
              {c.tenant ? ` (${c.tenant})` : ""}
              {proj ? ` · ${proj}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close credentials"
            className="h-9 w-9 text-lg text-slate-400 hover:text-slate-700"
          >
            ✕
          </button>
        </div>
        {!c.zones.length ? (
          <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            No zones yet.{" "}
            <button
              type="button"
              onClick={() => addZones(c)}
              className="font-semibold text-pink-700 hover:underline"
            >
              + Add zone
            </button>
          </div>
        ) : (
          <>
            {c.zones.length > 1 && (
              <div
                className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto"
                role="group"
                aria-label="Zones"
              >
                {c.zones.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    aria-pressed={x.id === z?.id}
                    onClick={() => setZid(x.id)}
                    className={`rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold ${x.id === z?.id ? "border-pink-300 bg-pink-100 text-pink-700" : "border-[#efe7f1] bg-white text-[#4b4769] hover:bg-slate-50"}`}
                  >
                    ⌖ {x.zone}
                  </button>
                ))}
              </div>
            )}
            {z && (
              <>
                <div className="rounded-[14px] border border-[#f3e3ef] bg-[#fffafd] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[15px]">
                      {z.company && (
                        <span className="block text-[11.5px] font-semibold text-violet-700">
                          🏢 {z.company}
                        </span>
                      )}
                      {z.zone}
                    </b>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${chip(c.deployStatus === "DEPLOYED" ? true : "warn")}`}
                    >
                      {depLabel(c.deployStatus)}
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-[84px_1fr] gap-x-2 gap-y-1 text-[12.5px]">
                    <dt className="text-slate-500">Reference ID</dt>
                    <dd>{z.refId ? <RefId v={z.refId} big /> : "—"}</dd>
                    <dt className="text-slate-500">Server</dt>
                    <dd className="font-mono">{z.server || "—"}</dd>
                    <dt className="text-slate-500">Access URL</dt>
                    <dd className="min-w-0 truncate">
                      {z.url ? (
                        <a
                          href={z.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-pink-700 hover:underline"
                        >
                          {z.url.replace(/^https?:\/\//, "")} ↗
                        </a>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </dl>
                </div>
                <SecretBox
                  c={c}
                  z={z}
                  f="access"
                  label="Access Token (CMS GEP)"
                  sub="Zone access and CMS integration"
                />
                <SecretBox
                  c={c}
                  z={z}
                  f="eaduan"
                  label="E-Aduan Access Token"
                  sub="Only if the client uses E-Aduan"
                />
                <SecretBox
                  c={c}
                  z={z}
                  f="bot"
                  label="Telegram"
                  sub="Bot token, plus the account and bot that send alerts"
                >
                  <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-slate-500">Telegram account</dt>
                      <dd className="font-semibold">{z.telegram || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Bot name</dt>
                      <dd className="font-semibold">{z.botName || "—"}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-500">Bot username</dt>
                      <dd className="flex flex-wrap items-center gap-2">
                        <b>{z.botUsername || "—"}</b>
                        {z.botUsername && (
                          <>
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-pink-700 hover:underline"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    z.botUsername,
                                  );
                                  toast("Bot username copied");
                                } catch {}
                              }}
                            >
                              ⧉ Copy
                            </button>
                            <a
                              href={`https://t.me/${z.botUsername.replace(/^@/, "")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-pink-700 hover:underline"
                            >
                              ↗ Open in Telegram
                            </a>
                          </>
                        )}
                      </dd>
                    </div>
                  </dl>
                </SecretBox>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openZone(c, z)}
                    className="min-h-[40px] flex-1 rounded-[11px] border border-[#efe7f1] bg-white text-[13px] font-semibold hover:bg-slate-50"
                  >
                    ✎ Edit zone
                  </button>
                  <button
                    type="button"
                    onClick={copyAll}
                    className="min-h-[40px] flex-1 rounded-[11px] bg-pink-600 text-[13px] font-semibold text-white hover:bg-pink-700"
                  >
                    ⧉ Copy all for this zone
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </aside>
    </>
  );
}

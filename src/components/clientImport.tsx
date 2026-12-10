"use client";

import { useMemo, useState } from "react";
import { normHeader, parseCsv } from "@/lib/csv";
import { plural, uid } from "@/lib/format";
import type { Client, Encrypted, SecretField, Zone } from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { useVault } from "./providers/VaultProvider";
import { Btn, Field, inputCls } from "./ui";

/* ------------------------------- parsing ------------------------------- */
type Col = "clientName" | "zone" | "url" | "server" | "access" | "eaduan" | "telegram" | "bot" | "botName" | "botUsername" | "tenant" | "deployStatus" | "companyRegister" | "opLink";
const HEADERS: Record<Col, string[]> = {
  clientName: ["CLIENTNAME", "CLIENT"],
  zone: ["ZONENAME", "ZONE"],
  url: ["URL", "LINK"],
  server: ["SERVER"],
  access: ["ACCESSTOKEN"],
  eaduan: ["EADUANACCESSTOKEN", "EADUANTOKEN"],
  telegram: ["TELEGRAMACCOUNT", "TELEGRAM"],
  bot: ["BOTTOKEN"],
  botName: ["BOTNAME"],
  botUsername: ["USERNAMEBOT", "BOTUSERNAME"],
  tenant: ["TENANTIDCODE", "TENANTID", "TENANTCODE", "TENANT"],
  deployStatus: ["DEPLOYEDSTATUS", "DEPLOYSTATUS", "STATUS"],
  companyRegister: ["COMPANYREGISTER", "COMPANYREGISTERED"],
  opLink: ["OPLINK"],
};
const LABEL: Record<Col, string> = {
  clientName: "Client Name", zone: "Zone Name", url: "URL", server: "Server", access: "Access Token", eaduan: "E-Aduan Access Token", telegram: "Telegram Account",
  bot: "Bot Token", botName: "Bot Name", botUsername: "Username Bot", tenant: "Tenant ID / Code", deployStatus: "Deployed Status", companyRegister: "Company Register", opLink: "OP Link",
};
const SECRET_COLS: SecretField[] = ["access", "eaduan", "bot"];

interface ParsedZone { zone: string; url: string; server: string; telegram: string; botName: string; botUsername: string; tokens: Partial<Record<SecretField, string>> }
interface ParsedClient { name: string; tenant: string; deployStatus: string; companyRegister: string; opLink: string; zones: ParsedZone[]; /** status cells were filled on this client's own row (not inherited) */ explicit: { status: boolean; register: boolean } }
interface Skip { row: number; client: string; zone: string; reason: string }
interface Parsed { clients: ParsedClient[]; found: Col[]; missing: Col[]; skipped: number; skips: Skip[]; usedFallback: number; error?: string }

const clean = (v?: string) => {
  const t = (v ?? "").trim();
  return t === "-" || t === "—" || /^n\/?a$/i.test(t) ? "" : t;
};
const toUrl = (v: string) => (!v ? "" : /^https?:\/\//i.test(v) ? v : /^[\w-]+(\.[\w-]+)+/.test(v) ? `https://${v}` : v);
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** `fallback` is used as the client name for rows with no client (e.g. a tab kept for a single client). */
function parseSheet(text: string, fallback = ""): Parsed {
  const rows = parseCsv(text);
  // The header row is the first row that has both a client and a zone column (sheets often start with blank rows).
  const hIdx = rows.findIndex((r) => {
    const n = r.map(normHeader);
    return HEADERS.clientName.some((h) => n.includes(h)) && HEADERS.zone.some((h) => n.includes(h));
  });
  if (hIdx < 0) return { clients: [], found: [], missing: ["clientName", "zone"], skipped: 0, skips: [], usedFallback: 0, error: 'Could not find a header row with "CLIENT NAME" and "ZONE NAME".' };
  const head = rows[hIdx].map(normHeader);
  const idx = {} as Record<Col, number>;
  (Object.keys(HEADERS) as Col[]).forEach((c) => {
    idx[c] = head.findIndex((h) => HEADERS[c].includes(h));
  });
  const found = (Object.keys(idx) as Col[]).filter((c) => idx[c] >= 0);
  const missing = (Object.keys(idx) as Col[]).filter((c) => idx[c] < 0);
  const get = (r: string[], c: Col) => (idx[c] >= 0 ? clean(r[idx[c]]) : "");

  const clients: ParsedClient[] = [];
  let cur: ParsedClient | null = null;
  let lastStatus = "", lastRegister = "";
  let skipped = 0, usedFallback = 0;
  const skips: Skip[] = [];
  const fb = fallback.trim();
  for (const [i, r] of rows.slice(hIdx + 1).entries()) {
    if (!r.some((x) => x.trim())) continue;
    let name = get(r, "clientName");
    if (!name && !cur && fb && get(r, "zone")) name = fb;
    if (name === fb && fb) usedFallback++;
    // Merged cells only carry a value on their first row, so blank cells inherit from the rows above.
    const st = get(r, "deployStatus").toUpperCase(), rg = get(r, "companyRegister").toUpperCase();
    lastStatus = st || lastStatus;
    lastRegister = rg || lastRegister;
    if (name) {
      cur = clients.find((c) => key(c.name) === key(name)) ?? null;
      if (!cur) {
        cur = { name, tenant: get(r, "tenant"), deployStatus: lastStatus, companyRegister: lastRegister, opLink: toUrl(get(r, "opLink")), zones: [], explicit: { status: !!st, register: !!rg } };
        clients.push(cur);
      }
    }
    const zone = get(r, "zone");
    if (!cur || !zone) {
      skipped++;
      if (skips.length < 8) skips.push({ row: hIdx + 2 + i, client: get(r, "clientName"), zone, reason: !zone ? "No zone name" : "No client name" });
      continue;
    }
    if (!cur.tenant) cur.tenant = get(r, "tenant");
    if (!cur.opLink) cur.opLink = toUrl(get(r, "opLink"));
    const tokens: ParsedZone["tokens"] = {};
    SECRET_COLS.forEach((f) => {
      const v = get(r, f);
      if (v) tokens[f] = v;
    });
    cur.zones.push({ zone, url: toUrl(get(r, "url")), server: get(r, "server"), telegram: get(r, "telegram"), botName: get(r, "botName"), botUsername: get(r, "botUsername"), tokens });
  }
  return { clients: clients.filter((c) => c.zones.length), found, missing, skipped, skips, usedFallback };
}

/* --------------------------------- UI --------------------------------- */
export function useClientImport() {
  const { openModal, closeModal } = useUi();
  return (defaultProject = "") => openModal(<ImportForm defaultProject={defaultProject} onClose={closeModal} />, { title: "Import clients from CSV", wide: true });
}

function ImportForm({ defaultProject, onClose }: { defaultProject: string; onClose: () => void }) {
  const { db, add, patch } = useData();
  const vault = useVault();
  const { toast } = useUi();
  const [proj, setProj] = useState(defaultProject || db.projects.find((p) => p.name.toUpperCase().includes("CMS"))?.id || "");
  const [file, setFile] = useState("");
  const [text, setText] = useState<string | null>(null);
  const [fallback, setFallback] = useState("");
  const parsed = useMemo(() => (text === null ? null : parseSheet(text, fallback)), [text, fallback]);
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const existingClient = (name: string) => db.clients.find((c) => key(c.name) === key(name));
  const plan = parsed?.clients.map((pc) => {
    const ex = existingClient(pc.name);
    const newZones = pc.zones.filter((z) => !ex?.zones.some((e) => key(e.zone) === key(z.zone))).length;
    return { pc, ex, newZones, updZones: pc.zones.length - newZones, tokens: pc.zones.reduce((n, z) => n + Object.keys(z.tokens).length, 0) };
  });
  const totals = plan && {
    newClients: plan.filter((p) => !p.ex).length,
    updClients: plan.filter((p) => p.ex).length,
    zones: plan.reduce((n, p) => n + p.pc.zones.length, 0),
    newZones: plan.reduce((n, p) => n + p.newZones, 0),
    updZones: plan.reduce((n, p) => n + p.updZones, 0),
    tokens: plan.reduce((n, p) => n + p.tokens, 0),
  };

  const read = async (f: File) => {
    setFile(f.name);
    setDone(null);
    // "DATA CLIENT FOR BACKEND V2 - WARISAN.csv" → "WARISAN" (Google Sheets names exports "<file> - <tab>.csv")
    const base = f.name.replace(/\.csv$/i, "");
    setFallback(base.includes(" - ") ? base.split(" - ").pop()!.trim() : "");
    setText(await f.text());
  };

  const run = async () => {
    if (!plan || !totals) return;
    if (totals.tokens && !(await vault.ensureUnlocked())) return;
    let n = 0;
    for (const { pc, ex } of plan) {
      setBusy(`Importing ${++n} of ${plan.length}: ${pc.name}…`);
      const zones: Zone[] = ex ? ex.zones.map((z) => ({ ...z, secrets: { ...z.secrets } })) : [];
      for (const z of pc.zones) {
        let target = zones.find((e) => key(e.zone) === key(z.zone));
        if (!target) {
          target = { id: uid(), zone: z.zone, url: "", server: "", telegram: "", botName: "", botUsername: "", secrets: {} };
          zones.push(target);
        }
        // CSV values win when present; blanks keep what is already saved.
        (["url", "server", "telegram", "botName", "botUsername"] as const).forEach((k) => {
          if (z[k]) target![k] = z[k];
        });
        for (const f of SECRET_COLS) {
          const v = z.tokens[f];
          if (!v) continue;
          const cur: Encrypted | undefined = target.secrets[f];
          let same = false;
          if (cur) {
            try {
              same = (await vault.dec(`import:${target.id}:${f}`, cur)) === v;
            } catch {}
          }
          if (!same) target.secrets[f] = await vault.enc(v);
        }
      }
      const fields: Partial<Client> = {
        ...(pc.tenant ? { tenant: pc.tenant } : {}),
        ...(pc.deployStatus ? { deployStatus: pc.deployStatus } : {}),
        ...(pc.companyRegister ? { companyRegister: pc.companyRegister } : {}),
        ...(pc.opLink ? { opLink: pc.opLink } : {}),
      };
      // for existing clients, only overwrite status values written on the client's own row (not inherited from merged cells above)
      if (ex && !pc.explicit.status) delete fields.deployStatus;
      if (ex && !pc.explicit.register) delete fields.companyRegister;
      if (ex) await patch("clients", ex.id, { ...fields, zones, ...(!ex.projectId && proj ? { projectId: proj } : {}) });
      else await add("clients", { name: pc.name, projectId: proj || null, tenant: "", opLink: "", companyRegister: "PENDING", deployStatus: "PENDING", ...fields, zones });
    }
    setBusy("");
    setDone(`${plan.length} ${plural(plan.length, "client")} and ${totals.zones} ${plural(totals.zones, "zone")} imported${totals.tokens ? `, ${totals.tokens} ${plural(totals.tokens, "token")} encrypted` : ""}.`);
    setText(null);
    toast("Import complete");
  };

  if (done)
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{done}</p>
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>Delete the CSV file</b> from your Downloads folder now: it contains the tokens in plain text. You may also want to clear the token columns in the Google Sheet.
        </p>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => { setDone(null); setFile(""); }}>Import another file</Btn>
          <Btn onClick={onClose}>Done</Btn>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>In Google Sheets, open the tab to import → <b>File → Download → Comma-separated values (.csv)</b>. Each tab is a separate file.</li>
        <li>Pick the project and the file below. Nothing is saved until you press Import.</li>
      </ol>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Project">
          <select className={inputCls} value={proj} onChange={(e) => setProj(e.target.value)}>
            <option value="">— None —</option>
            {db.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="CSV file">
          <input type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ""; }} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-pink-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-pink-700 hover:file:bg-pink-100" />
        </Field>
      </div>
      {file && <p className="text-xs text-slate-500">File: {file} · read in your browser only, never uploaded.</p>}
      {parsed && !parsed.error && (
        <Field label="Client name for rows without one">
          <input className={inputCls} value={fallback} onChange={(e) => setFallback(e.target.value)} placeholder="e.g. WARISAN" />
          <span className="mt-1 block text-xs text-slate-400">
            For a tab kept for a single client where the CLIENT NAME column is empty. Filled from the tab name; leave blank if every row has a client name.
            {parsed.usedFallback > 0 && <b className="text-pink-700"> Used for {parsed.usedFallback} {plural(parsed.usedFallback, "row")}.</b>}
          </span>
        </Field>
      )}

      {parsed?.error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{parsed.error}</p>}

      {parsed && !parsed.error && plan && totals && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["Clients", `${plan.length}`, `${totals.newClients} new · ${totals.updClients} existing`], ["Zones", `${totals.zones}`, `${totals.newZones} new · ${totals.updZones} update`], ["Tokens", `${totals.tokens}`, "encrypted on import"], ["Rows skipped", `${parsed.skipped}`, "blank or no zone name"]].map(([l, v, s]) => (
              <div key={l} className="rounded-lg border border-pink-100 p-3">
                <p className="text-xs text-slate-500">{l}</p>
                <p className="text-xl font-bold">{v}</p>
                <p className="text-[11px] text-slate-400">{s}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Columns found: {parsed.found.map((c) => LABEL[c]).join(", ")}.
            {parsed.missing.length > 0 && <span className="text-amber-700"> Not found (left blank): {parsed.missing.map((c) => LABEL[c]).join(", ")}.</span>}
          </p>
          <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-pink-50 text-left text-xs font-semibold text-slate-700">
                <tr><th className="px-3 py-2">Client</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Zones</th><th className="px-3 py-2 text-right">Tokens</th><th className="px-3 py-2">Action</th></tr>
              </thead>
              <tbody>
                {plan.map(({ pc, ex, newZones, updZones, tokens }) => (
                  <tr key={pc.name} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 font-medium">{pc.name}<span className="ml-2 font-mono text-xs font-normal text-slate-400">{pc.tenant}</span></td>
                    <td className="px-3 py-1.5 text-xs">{pc.deployStatus || "—"}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{pc.zones.length}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{tokens}</td>
                    <td className="px-3 py-1.5 text-xs">{ex ? <span className="text-blue-700">Update · {newZones} new, {updZones} existing zones</span> : <span className="text-green-700">New client</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsed.skips.length > 0 && (
            <details className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <summary className="cursor-pointer font-medium">Why were {parsed.skipped} {plural(parsed.skipped, "row")} skipped? (first {parsed.skips.length})</summary>
              <ul className="mt-2 space-y-0.5">
                {parsed.skips.map((k) => <li key={k.row}>Sheet row {k.row}: {k.reason}{k.zone ? ` (zone "${k.zone}")` : ""}{k.client ? ` (client "${k.client}")` : ""}</li>)}
              </ul>
            </details>
          )}
          <p className="text-xs text-slate-400">Existing clients and zones are matched by name. Filled CSV cells replace saved values; blank cells keep what is already saved. Nothing is deleted.</p>
        </div>
      )}

      {busy && <p className="text-sm text-pink-700">{busy}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="ghost" onClick={onClose} disabled={!!busy}>Cancel</Btn>
        <Btn onClick={run} disabled={!plan?.length || !!busy}>{busy ? "Importing…" : totals ? `Import ${plan!.length} ${plural(plan!.length, "client")}` : "Import"}</Btn>
      </div>
    </div>
  );
}

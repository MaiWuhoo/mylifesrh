"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { SecretCell, VaultBar } from "@/components/secrets";
import { FormActions } from "@/components/tasks";
import { Badge, Btn, Card, Empty, Field, inputCls, PageHead, Select, UrlText } from "@/components/ui";
import { plural, safeUrl, uid } from "@/lib/format";
import { deployCls } from "@/lib/styles";
import { COMPANY_REGISTER, DEPLOY_STATUSES, type Client, type Encrypted, type SecretField, type Zone } from "@/lib/types";

const SECRETS: [SecretField, string][] = [["access", "Access Token"], ["eaduan", "E-Aduan Access Token"], ["bot", "Bot Token"]];

export default function ClientsPage() {
  return (
    <Suspense>
      <ClientData />
    </Suspense>
  );
}

function ClientData() {
  const params = useSearchParams();
  const { db, add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();
  const [q, setQ] = useState("");
  const [proj, setProj] = useState(params.get("project") ?? "");
  const [srv, setSrv] = useState("");
  const [stat, setStat] = useState("");
  const [tok, setTok] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const scope = db.clients.filter((c) => !proj || c.projectId === proj);
  const servers = [...new Set(scope.flatMap((c) => c.zones.map((z) => z.server)).filter(Boolean))].sort();
  const zAll = scope.flatMap((c) => c.zones);
  const hasTok = (z: Zone) => Object.keys(z.secrets || {}).length > 0;
  const noTok = zAll.filter((z) => !hasTok(z)).length;
  const pName = (id: string | null) => db.projects.find((p) => p.id === id)?.name ?? "";

  const setZone = (c: Client, zid: string, d: Partial<Zone>) => patch("clients", c.id, { zones: c.zones.map((z) => (z.id === zid ? { ...z, ...d } : z)) });

  const openClient = (c?: Client) =>
    openModal(
      <ClientForm
        c={c}
        defaultProject={proj}
        onCancel={closeModal}
        onDelete={c ? async () => { if (await confirm(<>Delete <b>{c.name}</b> with all its zones and tokens?</>)) { await del("clients", c.id); closeModal(); toast("Deleted"); } } : undefined}
        onSave={async (d) => { if (c) await patch("clients", c.id, d); else await add("clients", { ...d, zones: [] }); closeModal(); toast(c ? "Saved" : "Client added"); }}
      />,
      { title: c ? "Edit client" : "New client" },
    );
  const openZone = (c: Client, z?: Zone) =>
    openModal(
      <ZoneForm
        z={z}
        onCancel={closeModal}
        onDelete={z ? async () => { if (await confirm(<>Delete zone <b>{z.zone}</b> and its tokens?</>)) { await patch("clients", c.id, { zones: c.zones.filter((x) => x.id !== z.id) }); closeModal(); } } : undefined}
        onSave={async (d) => {
          await patch("clients", c.id, { zones: z ? c.zones.map((x) => (x.id === z.id ? { ...x, ...d } : x)) : [...c.zones, { id: uid(), secrets: {}, ...d }] });
          closeModal();
          toast(z ? "Saved" : "Zone added");
        }}
      />,
      { title: z ? "Edit zone" : `New zone · ${c.name}` },
    );

  const ql = q.toLowerCase();
  const visible = scope
    .filter((c) => !stat || (stat === "DEPLOYED" ? c.deployStatus === "DEPLOYED" : c.deployStatus !== "DEPLOYED"))
    .map((c) => {
      const cm = `${c.name} ${c.tenant}`.toLowerCase().includes(ql);
      const zs = c.zones.filter((z) => (!srv || z.server === srv) && (!tok || (tok === "has" ? hasTok(z) : !hasTok(z))) && (!ql || cm || `${z.zone} ${z.url} ${z.server} ${z.botName} ${z.botUsername} ${z.telegram}`.toLowerCase().includes(ql)));
      return { c, zs, keep: zs.length > 0 || !(srv || tok || (ql && !cm)) };
    })
    .filter((x) => x.keep);
  const shown = visible.reduce((n, x) => n + x.zs.length, 0);
  const rows = visible.flatMap(({ c, zs }) => {
      const col = collapsed.has(c.id);
      const list: (Zone | null)[] = col || !zs.length ? [null] : zs;
      return list.map((z, i) => (
        <tr key={c.id + (z?.id ?? "x")} className="border-t border-slate-200 align-top hover:bg-pink-50/40">
          {i === 0 && (
            <>
              <td rowSpan={list.length} className="z-[1] w-[120px] min-w-[120px] bg-slate-50 px-3 py-2 sm:sticky sm:left-0">
                <div className="flex flex-col items-start gap-1">
                  <Badge className={deployCls(c.deployStatus)}>{c.deployStatus || "—"}</Badge>
                  <Badge className={deployCls(c.companyRegister)}>Register: {c.companyRegister || "—"}</Badge>
                </div>
              </td>
              <td rowSpan={list.length} className="z-[1] w-[220px] min-w-[220px] bg-slate-50 px-3 py-2 sm:sticky sm:left-[120px]">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-start gap-1">
                    <button aria-label="Expand/collapse" onClick={() => setCollapsed((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} className="mt-0.5 h-5 w-5 flex-none rounded text-xs text-slate-500 hover:bg-slate-200">{col ? "▸" : "▾"}</button>
                    <button onClick={() => openClient(c)} className="text-left font-medium hover:underline">{c.name}</button>
                  </div>
                  <span className="pl-6 font-mono text-xs text-slate-500">{c.tenant || "—"}{!proj && pName(c.projectId) ? ` · ${pName(c.projectId)}` : ""}</span>
                  <div className="flex gap-3 pl-6">
                    {safeUrl(c.opLink) && <a href={c.opLink} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline">OP link ↗</a>}
                    <button onClick={() => openZone(c)} className="text-xs text-slate-500 hover:text-slate-900">+ zone</button>
                  </div>
                </div>
              </td>
            </>
          )}
          {col ? (
            <td colSpan={9} className="border-l border-slate-200 px-3 py-2 text-xs text-slate-400">{c.zones.length} {plural(c.zones.length, "zone")} hidden · click ▸ to expand</td>
          ) : z ? (
            <>
              <td className="z-[1] w-[180px] min-w-[180px] border-r border-slate-200 bg-white px-3 py-2 shadow-[4px_0_6px_-4px_rgba(15,23,42,0.15)] sm:sticky sm:left-[340px]">
                <button onClick={() => openZone(c, z)} className="text-left font-medium hover:underline">{z.zone}</button>
              </td>
              <td className="px-3 py-2"><UrlText href={z.url} /></td>
              <td className="px-3 py-2 font-mono text-xs">{z.server || "—"}</td>
              {(["access", "eaduan"] as SecretField[]).map((f) => (
                <td key={f} className="px-3 py-2"><SecretCell owner={z.id} field={f} label={SECRETS.find((s) => s[0] === f)![1]} value={z.secrets?.[f]} onSave={(e: Encrypted) => setZone(c, z.id, { secrets: { ...z.secrets, [f]: e } })} /></td>
              ))}
              <td className="px-3 py-2 text-xs">{z.telegram || "—"}</td>
              <td className="px-3 py-2"><SecretCell owner={z.id} field="bot" label="Bot Token" value={z.secrets?.bot} onSave={(e: Encrypted) => setZone(c, z.id, { secrets: { ...z.secrets, bot: e } })} /></td>
              <td className="px-3 py-2 text-xs text-slate-600">{z.botUsername || "—"}</td>
              <td className="px-3 py-2 text-xs">{z.botName || "—"}</td>
            </>
          ) : (
            <td colSpan={9} className="px-3 py-2 text-xs text-slate-400">No zones yet</td>
          )}
        </tr>
      ));
    });

  const tiles: [string, number, string][] = [
    ["Clients", scope.length, ""],
    ["Zones", zAll.length, ""],
    ["Deployed", scope.filter((c) => c.deployStatus === "DEPLOYED").length, "text-green-700"],
    ["Pending", scope.filter((c) => c.deployStatus !== "DEPLOYED").length, "text-amber-700"],
    ["Zones without token", noTok, noTok ? "text-red-600" : ""],
  ];
  const sticky = "bg-pink-50 px-3 py-2 sm:sticky z-[3]";

  return (
    <div className="space-y-4">
      <PageHead title="Client Data" sub="Client deployment data and credentials. Tokens are encrypted in the browser (AES-256-GCM).">
        <Btn variant="ghost" onClick={() => setCollapsed(collapsed.size ? new Set() : new Set(db.clients.map((c) => c.id)))}>{collapsed.size ? "Expand all" : "Collapse all"}</Btn>
        <Btn onClick={() => openClient()}>+ Client</Btn>
      </PageHead>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tiles.map(([l, v, c]) => <Card key={l}><p className="text-xs text-slate-500">{l}</p><p className={`mt-1 text-2xl font-bold ${c}`}>{v}</p></Card>)}
      </div>
      <VaultBar />
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, zone, server, bot…" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs" />
        <Select aria-label="Project" value={proj} onChange={setProj} options={[["", "All projects"], ...db.projects.filter((p) => db.clients.some((c) => c.projectId === p.id)).map((p) => [p.id, p.name] as [string, string])]} />
        <Select aria-label="Server" value={srv} onChange={setSrv} options={[["", "All servers"], ...servers.map((s) => [s, s] as [string, string])]} />
        <Select aria-label="Status" value={stat} onChange={setStat} options={[["", "All statuses"], ["DEPLOYED", "Deployed"], ["PENDING", "Not deployed"]]} />
        <Select aria-label="Token" value={tok} onChange={setTok} options={[["", "Token: all"], ["has", "Has token"], ["none", "No token"]]} />
      </div>
      <Card className="overflow-hidden p-0">
        {rows.length ? (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1440px] border-collapse text-sm">
              <thead className="sticky top-0 z-[2]">
                <tr className="bg-pink-50 text-left text-xs font-semibold text-slate-700">
                  <th className={`${sticky} w-[120px] min-w-[120px] sm:left-0`}>Status</th>
                  <th className={`${sticky} w-[220px] min-w-[220px] sm:left-[120px]`}>Client Name</th>
                  <th className={`${sticky} w-[180px] min-w-[180px] border-r border-slate-200 sm:left-[340px]`}>Zone</th>
                  {["URL", "Server", "Access Token", "E-Aduan Access Token", "Telegram Account", "Bot Token", "Username Bot", "Bot Name"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2">{h}</th>)}
                </tr>
              </thead>
              <tbody>{rows}</tbody>
            </table>
          </div>
        ) : (
          <Empty>{db.clients.length ? "No matches for these filters." : 'No clients yet. Click "+ Client" to start.'}</Empty>
        )}
      </Card>
      <p className="text-xs text-slate-400">Showing {shown} {plural(shown, "zone")}. Status, Client Name and Zone stay pinned on the left as you scroll right. Click a client or zone name to edit; press &quot;Update&quot; on a token to replace it.</p>
    </div>
  );
}

function ClientForm({ c, defaultProject, onSave, onCancel, onDelete }: { c?: Client; defaultProject: string; onSave: (d: Omit<Client, "id" | "zones">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const { db } = useData();
  const [f, setF] = useState({ name: c?.name ?? "", projectId: c?.projectId ?? defaultProject ?? "", tenant: c?.tenant ?? "", opLink: c?.opLink ?? "", companyRegister: c?.companyRegister ?? "PENDING", deployStatus: c?.deployStatus ?? "PENDING" });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => { e.preventDefault(); await onSave({ ...f, name: f.name.trim(), projectId: f.projectId || null }); };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Client name"><input autoFocus required className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
      <Field label="Project"><select className={inputCls} value={f.projectId} onChange={(e) => set("projectId", e.target.value)}><option value="">— None —</option>{db.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tenant ID / Code"><input className={inputCls} placeholder="33/ALPHA" value={f.tenant} onChange={(e) => set("tenant", e.target.value)} /></Field>
        <Field label="OP Link"><input type="url" className={inputCls} placeholder="https://" value={f.opLink} onChange={(e) => set("opLink", e.target.value)} /></Field>
        <Field label="Company Register"><select className={inputCls} value={f.companyRegister} onChange={(e) => set("companyRegister", e.target.value)}>{COMPANY_REGISTER.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Deployed Status"><select className={inputCls} value={f.deployStatus} onChange={(e) => set("deployStatus", e.target.value)}>{DEPLOY_STATUSES.map((x) => <option key={x}>{x}</option>)}</select></Field>
      </div>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function ZoneForm({ z, onSave, onCancel, onDelete }: { z?: Zone; onSave: (d: Omit<Zone, "id" | "secrets">) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const [f, setF] = useState({ zone: z?.zone ?? "", url: z?.url ?? "", server: z?.server ?? "", telegram: z?.telegram ?? "", botName: z?.botName ?? "", botUsername: z?.botUsername ?? "" });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => { e.preventDefault(); await onSave(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as typeof f); };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Zone name"><input autoFocus required className={inputCls} value={f.zone} onChange={(e) => set("zone", e.target.value)} /></Field>
        <Field label="Server"><input className={inputCls} placeholder="SRV17" value={f.server} onChange={(e) => set("server", e.target.value)} /></Field>
      </div>
      <Field label="URL"><input type="url" className={inputCls} placeholder="https://" value={f.url} onChange={(e) => set("url", e.target.value)} /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Telegram account"><input className={inputCls} value={f.telegram} onChange={(e) => set("telegram", e.target.value)} /></Field>
        <Field label="Bot name"><input className={inputCls} value={f.botName} onChange={(e) => set("botName", e.target.value)} /></Field>
        <Field label="Username bot"><input className={inputCls} placeholder="@..._bot" value={f.botUsername} onChange={(e) => set("botUsername", e.target.value)} /></Field>
      </div>
      <p className="text-xs text-slate-400">Tokens are added and updated straight from the table (encrypted with your vault).</p>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

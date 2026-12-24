"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  ClientList,
  CredentialsPanel,
  useClientData,
} from "@/components/clientData";
import { hasToken, zoneMatches } from "@/components/clients";
import { useClientImport } from "@/components/clientImport";
import { useData } from "@/components/providers/DataProvider";
import { VaultBar } from "@/components/secrets";
import { Select } from "@/components/ui";

/** Number at the start of the client code ("35/KF" → 35), or Infinity. */
const codeNo = (c: { tenant: string }) => {
  const m = c.tenant.match(/\d+/);
  return m ? Number(m[0]) : Infinity;
};
/** Client code number, low first; clients with no number go last by name. */
const byCode = (
  a: { tenant: string; name: string },
  b: { tenant: string; name: string },
) => codeNo(a) - codeNo(b) || a.name.localeCompare(b.name);

export default function ClientsPage() {
  return (
    <Suspense>
      <ClientData />
    </Suspense>
  );
}

function ClientData() {
  const params = useSearchParams();
  const router = useRouter();
  const { db } = useData();
  const { addClient } = useClientData();
  const openImport = useClientImport();
  const [q, setQ] = useState("");
  const [proj, setProj] = useState(params.get("project") ?? "");
  const [srv, setSrv] = useState("");
  const [stat, setStat] = useState("");
  const [tok, setTok] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<{ cid: string; zid: string } | null>(
    null,
  );
  const tab = params.get("client") ?? "";

  const pinned = db.clients
    .filter((c) => c.pinned)
    .sort((a, b) => a.name.localeCompare(b.name));
  const tabClient = pinned.find((c) => c.id === tab);
  const scope = tabClient
    ? [tabClient]
    : db.clients.filter((c) => !proj || c.projectId === proj);
  const servers = [
    ...new Set(
      scope.flatMap((c) => c.zones.map((z) => z.server)).filter(Boolean),
    ),
  ].sort();
  const zAll = scope.flatMap((c) => c.zones);
  const noTok = zAll.filter((z) => !hasToken(z)).length;

  const ql = q.toLowerCase();
  const filtering = !!(ql || srv || tok);
  const rows = scope
    .filter(
      (c) =>
        !stat ||
        (stat === "DEPLOYED"
          ? c.deployStatus === "DEPLOYED"
          : c.deployStatus !== "DEPLOYED"),
    )
    .map((c) => {
      const cm = `${c.name} ${c.tenant}`.toLowerCase().includes(ql);
      const zs = c.zones.filter((z) => zoneMatches(z, cm ? "" : ql, srv, tok));
      return { c, zs, keep: zs.length > 0 || !(srv || tok || (ql && !cm)) };
    })
    .filter((x) => x.keep)
    .sort((a, b) => byCode(a.c, b.c));
  // a pinned tab or a filter shows the zones straight away
  const openSet =
    tabClient || filtering ? new Set(rows.map((r) => r.c.id)) : open;
  const pickedClient = picked
    ? db.clients.find((c) => c.id === picked.cid)
    : undefined;

  const goTab = (id: string) => {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("client", id);
    else sp.delete("client");
    router.replace(`/clients${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const tiles: [string, string, number, string, string][] = [
    [
      "◉",
      tabClient ? "Client" : "Clients",
      scope.length,
      "bg-pink-100 text-pink-700",
      "",
    ],
    ["⌖", "Zones", zAll.length, "bg-violet-100 text-violet-700", ""],
    [
      "✓",
      "Deployed",
      scope.filter((c) => c.deployStatus === "DEPLOYED").length,
      "bg-green-100 text-green-700",
      "text-green-700",
    ],
    [
      "⌛",
      "Pending",
      scope.filter((c) => c.deployStatus !== "DEPLOYED").length,
      "bg-amber-100 text-amber-700",
      "text-amber-700",
    ],
    [
      "!",
      "Zones without token",
      noTok,
      "bg-red-100 text-red-600",
      noTok ? "text-red-600" : "",
    ],
  ];
  const tabCls = (on: boolean) =>
    `-mb-px flex min-h-[42px] items-center gap-1.5 whitespace-nowrap px-3 text-sm font-semibold ${on ? "text-pink-700 shadow-[inset_0_-2px_0_#db2777]" : "text-slate-600 hover:text-slate-900"}`;

  return (
    <div className="grid items-start gap-4">
      <div className="min-w-0 space-y-3.5">
        <section className="flex flex-wrap items-center gap-4 rounded-[20px] border border-[#fbd5e8] bg-[linear-gradient(100deg,#fdf2f8,#fce7f3_60%,#fbcfe8)] px-5 py-4">
          <span className="flex h-[54px] w-[54px] flex-none items-center justify-center rounded-2xl border border-pink-200 bg-white text-pink-600">
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <ellipse cx="12" cy="5" rx="8" ry="3" />
              <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-bold leading-tight">Client Data</h1>
            <p className="text-[13.5px] text-[#4b4769]">
              {db.clients.length} clients ·{" "}
              {db.clients.some((c) => c.companies?.length)
                ? `${db.clients.reduce((n, c) => n + (c.companies?.length ?? 0), 0)} companies · `
                : ""}
              {db.clients.reduce((n, c) => n + c.zones.length, 0)} zones ·
              tokens encrypted in your browser
            </p>
          </div>
          <button
            type="button"
            onClick={() => openImport(proj)}
            className="min-h-[42px] rounded-xl border border-pink-300 bg-white px-3.5 text-[13.5px] font-semibold text-pink-700 hover:bg-pink-50"
          >
            ⇪ Import CSV
          </button>
          <button
            type="button"
            onClick={() => addClient(proj)}
            className="min-h-[42px] rounded-xl bg-pink-600 px-4 text-[13.5px] font-semibold text-white hover:bg-pink-700"
          >
            + Add Client
          </button>
        </section>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {tiles.map(([i, l, n, tone, numCls]) => (
            <div
              key={l}
              className="flex items-center gap-2.5 rounded-2xl border border-[#efe7f1] bg-white px-3.5 py-3"
            >
              <span
                className={`flex h-[38px] w-[38px] flex-none items-center justify-center rounded-[11px] font-bold ${tone}`}
              >
                {i}
              </span>
              <span className="min-w-0">
                <b className={`block text-[21px] leading-tight ${numCls}`}>
                  {n}
                </b>
                <span className="text-xs text-slate-500">{l}</span>
              </span>
            </div>
          ))}
        </div>

        <VaultBar />

        <section className="space-y-3 rounded-[18px] border border-[#efe7f1] bg-white p-4">
          <div className="flex items-end gap-1 overflow-x-auto border-b border-[#f1eaf3]">
            <button
              type="button"
              onClick={() => goTab("")}
              className={tabCls(!tabClient)}
            >
              All{" "}
              <span className="rounded-full bg-pink-100 px-1.5 text-[11px] text-pink-700">
                {db.clients.length}
              </span>
            </button>
            {pinned.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => goTab(c.id)}
                className={tabCls(tabClient?.id === c.id)}
              >
                ★ {c.name}{" "}
                <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">
                  {c.zones.length}
                </span>
              </button>
            ))}
            <span className="ml-auto whitespace-nowrap px-2 pb-2 text-xs text-slate-400">
              Pin a client with ☆ to give it its own tab
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search"
              placeholder={
                tabClient
                  ? `Search ${tabClient.name} zones…`
                  : "Search client, company, zone, server, bot…"
              }
              className="min-h-[40px] min-w-[200px] flex-1 rounded-[10px] border border-[#efe7f1] bg-white px-3 text-sm sm:max-w-xs"
            />
            {!tabClient && (
              <Select
                aria-label="Project"
                value={proj}
                onChange={setProj}
                options={[
                  ["", "All projects"],
                  ...db.projects
                    .filter((p) => db.clients.some((c) => c.projectId === p.id))
                    .map((p) => [p.id, p.name] as [string, string]),
                ]}
              />
            )}
            <Select
              aria-label="Server"
              value={srv}
              onChange={setSrv}
              options={[
                ["", "All servers"],
                ...servers.map((s) => [s, s] as [string, string]),
              ]}
            />
            {!tabClient && (
              <Select
                aria-label="Status"
                value={stat}
                onChange={setStat}
                options={[
                  ["", "All statuses"],
                  ["DEPLOYED", "Deployed"],
                  ["PENDING", "Not deployed"],
                ]}
              />
            )}
            <Select
              aria-label="Token"
              value={tok}
              onChange={setTok}
              options={[
                ["", "Token: all"],
                ["has", "Has token"],
                ["none", "No token"],
              ]}
            />
            {!tabClient && !filtering && (
              <button
                type="button"
                onClick={() =>
                  setOpen(
                    open.size ? new Set() : new Set(rows.map((r) => r.c.id)),
                  )
                }
                className="ml-auto text-[13px] font-semibold text-pink-700 hover:underline"
              >
                {open.size ? "Collapse all" : "Expand all"}
              </button>
            )}
            {tabClient && (
              <Link
                href={`/clients/${tabClient.id}`}
                className="ml-auto text-sm font-medium text-pink-700 hover:underline"
              >
                Open {tabClient.name} page →
              </Link>
            )}
          </div>
          {rows.length ? (
            <ClientList
              rows={rows}
              open={openSet}
              toggle={toggle}
              picked={picked}
              pick={(c, z) => {
                setPicked({ cid: c.id, zid: z?.id ?? c.zones[0]?.id ?? "" });
                setOpen((s) => new Set(s).add(c.id));
              }}
            />
          ) : (
            <p className="rounded-xl bg-[#faf6fb] px-4 py-8 text-center text-sm text-slate-500">
              {db.clients.length
                ? "No matches for these filters."
                : 'No clients yet. Click "+ Add Client" to start.'}
            </p>
          )}
        </section>
      </div>

      {pickedClient && (
        <CredentialsPanel
          c={pickedClient}
          zid={picked!.zid}
          setZid={(zid) => setPicked({ cid: pickedClient.id, zid })}
          onClose={() => setPicked(null)}
        />
      )}
    </div>
  );
}

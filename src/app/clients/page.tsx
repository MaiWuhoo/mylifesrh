"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { useData } from "@/components/providers/DataProvider";
import { VaultBar } from "@/components/secrets";
import { Btn, Card, Empty, PageHead, Select } from "@/components/ui";
import { plural } from "@/lib/format";
import {
  useClientActions,
  hasToken,
  zoneMatches,
  ClientsTable,
} from "@/components/client";
import { useClientImport } from "@/components/clientImport";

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
  const { openClient } = useClientActions();
  const openImport = useClientImport();
  const [q, setQ] = useState("");
  const [proj, setProj] = useState(params.get("project") ?? "");
  const [srv, setSrv] = useState("");
  const [stat, setStat] = useState("");
  const [tok, setTok] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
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
  const pName = (id: string | null) =>
    proj || tabClient ? "" : (db.projects.find((p) => p.id === id)?.name ?? "");

  const ql = q.toLowerCase();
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
    .sort((a, b) => a.c.name.localeCompare(b.c.name));
  const shown = rows.reduce((n, x) => n + x.zs.length, 0);

  const goTab = (id: string) => {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("client", id);
    else sp.delete("client");
    router.replace(`/clients${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };
  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const tiles: [string, number, string][] = [
    [tabClient ? "Client" : "Clients", scope.length, ""],
    ["Zones", zAll.length, ""],
    [
      "Deployed",
      scope.filter((c) => c.deployStatus === "DEPLOYED").length,
      "text-green-700",
    ],
    [
      "Pending",
      scope.filter((c) => c.deployStatus !== "DEPLOYED").length,
      "text-amber-700",
    ],
    ["Zones without token", noTok, noTok ? "text-red-600" : ""],
  ];
  const tabCls = (on: boolean) =>
    `-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${on ? "border-pink-600 text-pink-700" : "border-transparent text-slate-500 hover:text-slate-900"}`;

  return (
    <div className="space-y-4">
      <PageHead
        title="Client Data"
        sub="Client deployment data and credentials. Tokens are encrypted in the browser (AES-256-GCM)."
      >
        <Btn
          variant="ghost"
          onClick={() =>
            setCollapsed(
              collapsed.size ? new Set() : new Set(db.clients.map((c) => c.id)),
            )
          }
        >
          {collapsed.size ? "Expand all" : "Collapse all"}
        </Btn>
        <Btn variant="outline" onClick={() => openImport(proj)}>
          Import CSV
        </Btn>
        <Btn onClick={() => openClient(undefined, proj)}>+ Client</Btn>
      </PageHead>

      {/* Sheet-style tabs: All + pinned clients */}
      <div className="flex items-end gap-1 overflow-x-auto border-b border-slate-200">
        <button onClick={() => goTab("")} className={tabCls(!tabClient)}>
          All{" "}
          <span className="rounded-full bg-pink-50 px-1.5 text-xs tabular-nums text-pink-700">
            {db.clients.length}
          </span>
        </button>
        {pinned.map((c) => (
          <button
            key={c.id}
            onClick={() => goTab(c.id)}
            className={tabCls(tabClient?.id === c.id)}
          >
            {c.name}{" "}
            <span className="rounded-full bg-pink-50 px-1.5 text-xs tabular-nums text-pink-700">
              {c.zones.length}
            </span>
          </button>
        ))}
        {!pinned.length && (
          <span className="px-3 py-2 text-xs text-slate-400">
            Tip: press ☆ next to a client to give it its own tab.
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {tiles.map(([l, v, c]) => (
          <Card key={l}>
            <p className="text-xs text-slate-500">{l}</p>
            <p className={`mt-1 text-2xl font-bold ${c}`}>{v}</p>
          </Card>
        ))}
      </div>
      <VaultBar />
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            tabClient
              ? `Search ${tabClient.name} zones…`
              : "Search client, zone, server, bot…"
          }
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs"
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
        {tabClient && (
          <Link
            href={`/clients/${tabClient.id}`}
            className="ml-auto text-sm font-medium text-pink-700 hover:underline"
          >
            Open {tabClient.name} page →
          </Link>
        )}
      </div>
      <Card className="overflow-hidden p-0">
        {rows.length ? (
          <ClientsTable
            rows={rows}
            collapsed={collapsed}
            toggle={toggle}
            showProject={pName}
          />
        ) : (
          <Empty>
            {db.clients.length
              ? "No matches for these filters."
              : 'No clients yet. Click "+ Client" to start.'}
          </Empty>
        )}
      </Card>
      <p className="text-xs text-slate-400">
        Showing {shown} {plural(shown, "zone")}. Click a client name to open its
        own page, ☆ to pin it as a tab, or a zone name to edit. Press
        &quot;Update&quot; on a token to replace it.
      </p>
    </div>
  );
}

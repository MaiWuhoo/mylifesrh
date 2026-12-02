"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { useData } from "@/components/providers/DataProvider";
import { VaultBar } from "@/components/secrets";
import { Badge, Btn, Card, Empty, Select } from "@/components/ui";
import { plural, safeUrl } from "@/lib/format";
import { deployCls } from "@/lib/styles";
import {
  useClientActions,
  hasToken,
  zoneMatches,
  PinButton,
  ZonesTable,
} from "@/components/client";

export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { db } = useData();
  const { openClient, openZone } = useClientActions();
  const [q, setQ] = useState("");
  const [srv, setSrv] = useState("");
  const [tok, setTok] = useState("");
  const c = db.clients.find((x) => x.id === id);

  if (!c)
    return (
      <Card>
        <Empty>
          Client not found.{" "}
          <Link href="/clients" className="underline">
            Back
          </Link>
        </Empty>
      </Card>
    );

  const project = db.projects.find((p) => p.id === c.projectId);
  const servers = [
    ...new Set(c.zones.map((z) => z.server).filter(Boolean)),
  ].sort();
  const withTok = c.zones.filter(hasToken).length;
  const zones = c.zones
    .filter((z) => zoneMatches(z, q.toLowerCase(), srv, tok))
    .sort((a, b) => a.zone.localeCompare(b.zone));
  const tiles: [string, number, string][] = [
    ["Zones", c.zones.length, ""],
    ["With token", withTok, "text-green-700"],
    [
      "Without token",
      c.zones.length - withTok,
      c.zones.length - withTok ? "text-red-600" : "",
    ],
    ["Servers", servers.length, ""],
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/clients"
          className="text-sm text-slate-500 hover:text-slate-900"
        >
          ← Client Data
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1">
              <h1 className="text-2xl font-bold">{c.name}</h1>
              <PinButton c={c} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <Badge className={deployCls(c.deployStatus)}>
                {c.deployStatus || "—"}
              </Badge>
              <Badge className={deployCls(c.companyRegister)}>
                Register: {c.companyRegister || "—"}
              </Badge>
              <span className="font-mono text-xs text-slate-500">
                {c.tenant || "—"}
              </span>
              {project && (
                <Link
                  href={`/projects/${project.id}`}
                  className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:underline"
                >
                  Project: {project.name}
                </Link>
              )}
              {safeUrl(c.opLink) && (
                <a
                  href={c.opLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:underline"
                >
                  OP link ↗
                </a>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Btn
              variant="outline"
              onClick={() => openClient(c, "", () => router.push("/clients"))}
            >
              Edit client
            </Btn>
            <Btn onClick={() => openZone(c)}>+ Zone</Btn>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([l, v, cls]) => (
          <Card key={l}>
            <p className="text-xs text-slate-500">{l}</p>
            <p className={`mt-1 text-2xl font-bold ${cls}`}>{v}</p>
          </Card>
        ))}
      </div>
      <VaultBar />
      <div className="flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search zone, URL, server, bot…"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs"
        />
        <Select
          aria-label="Server"
          value={srv}
          onChange={setSrv}
          options={[
            ["", "All servers"],
            ...servers.map((s) => [s, s] as [string, string]),
          ]}
        />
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
      </div>
      <Card className="overflow-hidden p-0">
        {zones.length ? (
          <ZonesTable c={c} zones={zones} />
        ) : (
          <Empty>
            {c.zones.length
              ? "No zones match these filters."
              : 'No zones yet. Click "+ Zone" to add one.'}
          </Empty>
        )}
      </Card>
      <p className="text-xs text-slate-400">
        Showing {zones.length} of {c.zones.length}{" "}
        {plural(c.zones.length, "zone")}. The Zone column stays pinned on the
        left as you scroll right. Click a zone name to edit it.
      </p>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { plural, safeUrl, uid } from "@/lib/format";
import { deployCls } from "@/lib/styles";
import {
  COMPANY_REGISTER,
  DEPLOY_STATUSES,
  type Client,
  type Encrypted,
  type SecretField,
  type Zone,
} from "@/lib/types";
import { useData } from "./providers/DataProvider";
import { useUi } from "./providers/UiProvider";
import { SecretCell } from "./secrets";
import { FormActions } from "./tasks";
import { Badge, Field, inputCls, UrlText } from "./ui";

export const hasToken = (z: Zone) => Object.keys(z.secrets || {}).length > 0;

export function zoneMatches(z: Zone, q: string, srv: string, tok: string) {
  return (
    (!srv || z.server === srv) &&
    (!tok || (tok === "has" ? hasToken(z) : !hasToken(z))) &&
    (!q ||
      `${z.zone} ${z.refId ?? ""} ${z.company ?? ""} ${z.url} ${z.server} ${z.botName} ${z.botUsername} ${z.telegram}`
        .toLowerCase()
        .includes(q))
  );
}

export function useClientActions() {
  const { add, patch, del } = useData();
  const { openModal, closeModal, toast, confirm } = useUi();

  const setZone = (c: Client, zid: string, d: Partial<Zone>) =>
    patch("clients", c.id, {
      zones: c.zones.map((z) => (z.id === zid ? { ...z, ...d } : z)),
    });
  const togglePin = async (c: Client) => {
    await patch("clients", c.id, { pinned: !c.pinned });
    toast(c.pinned ? "Removed from tabs" : "Pinned as a tab");
  };

  const openClient = (
    c?: Client,
    defaultProject = "",
    afterDelete?: () => void,
  ) =>
    openModal(
      <ClientForm
        c={c}
        defaultProject={defaultProject}
        onCancel={closeModal}
        onDelete={
          c
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete <b>{c.name}</b> with all its zones and tokens?
                    </>,
                  )
                ) {
                  await del("clients", c.id);
                  closeModal();
                  toast("Deleted");
                  afterDelete?.();
                }
              }
            : undefined
        }
        onSave={async (d) => {
          if (c) await patch("clients", c.id, d);
          else await add("clients", { ...d, zones: [] });
          closeModal();
          toast(c ? "Saved" : "Client added");
        }}
      />,
      { title: c ? "Edit client" : "New client" },
    );

  const openZone = (c: Client, z?: Zone) =>
    openModal(
      <ZoneForm
        z={z}
        companies={c.companies}
        onCancel={closeModal}
        onDelete={
          z
            ? async () => {
                if (
                  await confirm(
                    <>
                      Delete zone <b>{z.zone}</b> and its tokens?
                    </>,
                  )
                ) {
                  await patch("clients", c.id, {
                    zones: c.zones.filter((x) => x.id !== z.id),
                  });
                  closeModal();
                }
              }
            : undefined
        }
        onSave={async (d) => {
          await patch("clients", c.id, {
            zones: z
              ? c.zones.map((x) => (x.id === z.id ? { ...x, ...d } : x))
              : [...c.zones, { id: uid(), secrets: {}, ...d }],
          });
          closeModal();
          toast(z ? "Saved" : "Zone added");
        }}
      />,
      { title: z ? "Edit zone" : `New zone · ${c.name}`, wide: true },
    );

  return { setZone, togglePin, openClient, openZone };
}

const SECRET_LABEL: Record<SecretField, string> = {
  access: "Access Token",
  eaduan: "E-Aduan Access Token",
  bot: "Bot Token",
};

/** Zone cells after the Zone column (URL … Bot Name), in the sheet's order. */
function ZoneCells({ c, z }: { c: Client; z: Zone }) {
  const { setZone } = useClientActions();
  const sec = (f: SecretField) => (
    <td className="px-3 py-2">
      <SecretCell
        owner={z.id}
        field={f}
        label={SECRET_LABEL[f]}
        value={z.secrets?.[f]}
        onSave={(e: Encrypted) =>
          setZone(c, z.id, { secrets: { ...z.secrets, [f]: e } })
        }
      />
    </td>
  );
  return (
    <>
      <td className="px-3 py-2">
        <UrlText href={z.url} />
      </td>
      <td className="px-3 py-2 font-mono text-xs">{z.server || "—"}</td>
      {sec("access")}
      {sec("eaduan")}
      <td className="px-3 py-2 text-xs">{z.telegram || "—"}</td>
      {sec("bot")}
      <td className="px-3 py-2 text-xs text-slate-600">
        {z.botUsername || "—"}
      </td>
      <td className="px-3 py-2 text-xs">{z.botName || "—"}</td>
    </>
  );
}
const ZONE_HEADS = [
  "URL",
  "Server",
  "Access Token",
  "E-Aduan Access Token",
  "Telegram Account",
  "Bot Token",
  "Username Bot",
  "Bot Name",
];
const zoneTd =
  "z-[1] w-[180px] min-w-[180px] border-r border-slate-200 bg-white px-3 py-2 shadow-[4px_0_6px_-4px_rgba(15,23,42,0.15)] sm:sticky";

export function PinButton({ c }: { c: Client }) {
  const { togglePin } = useClientActions();
  return (
    <button
      onClick={() => togglePin(c)}
      title={c.pinned ? "Unpin tab" : "Pin as a tab"}
      aria-label={c.pinned ? "Unpin tab" : "Pin as a tab"}
      className={`flex h-6 w-6 flex-none items-center justify-center rounded text-sm ${c.pinned ? "text-pink-600 hover:bg-pink-50" : "text-slate-300 hover:bg-slate-100 hover:text-slate-500"}`}
    >
      {c.pinned ? "★" : "☆"}
    </button>
  );
}

/** Full table used on the Client Data page: Status · Client Name · Zone · … */
export function ClientsTable({
  rows,
  collapsed,
  toggle,
  showProject,
}: {
  rows: { c: Client; zs: Zone[] }[];
  collapsed: Set<string>;
  toggle: (id: string) => void;
  showProject: (id: string | null) => string;
}) {
  const { openZone } = useClientActions();
  const sticky = "bg-pink-50 px-3 py-2 sm:sticky z-[3]";
  return (
    <div className="max-h-[70vh] overflow-auto">
      <table className="w-full min-w-[1440px] border-collapse text-sm">
        <thead className="sticky top-0 z-[2]">
          <tr className="bg-pink-50 text-left text-xs font-semibold text-slate-700">
            <th className={`${sticky} w-[120px] min-w-[120px] sm:left-0`}>
              Status
            </th>
            <th className={`${sticky} w-[220px] min-w-[220px] sm:left-[120px]`}>
              Client Name
            </th>
            <th
              className={`${sticky} w-[180px] min-w-[180px] border-r border-slate-200 sm:left-[340px]`}
            >
              Zone
            </th>
            {ZONE_HEADS.map((h) => (
              <th key={h} className="whitespace-nowrap px-3 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.flatMap(({ c, zs }) => {
            const col = collapsed.has(c.id);
            const list: (Zone | null)[] = col || !zs.length ? [null] : zs;
            return list.map((z, i) => (
              <tr
                key={c.id + (z?.id ?? "x")}
                className="border-t border-slate-200 align-top hover:bg-pink-50/40"
              >
                {i === 0 && (
                  <>
                    <td
                      rowSpan={list.length}
                      className="z-[1] w-[120px] min-w-[120px] bg-slate-50 px-3 py-2 sm:sticky sm:left-0"
                    >
                      <div className="flex flex-col items-start gap-1">
                        <Badge className={deployCls(c.deployStatus)}>
                          {c.deployStatus || "—"}
                        </Badge>
                        <Badge className={deployCls(c.companyRegister)}>
                          Register: {c.companyRegister || "—"}
                        </Badge>
                      </div>
                    </td>
                    <td
                      rowSpan={list.length}
                      className="z-[1] w-[220px] min-w-[220px] bg-slate-50 px-3 py-2 sm:sticky sm:left-[120px]"
                    >
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-start gap-1">
                          <button
                            aria-label="Expand/collapse"
                            onClick={() => toggle(c.id)}
                            className="mt-0.5 h-5 w-5 flex-none rounded text-xs text-slate-500 hover:bg-slate-200"
                          >
                            {col ? "▸" : "▾"}
                          </button>
                          <Link
                            href={`/clients/${c.id}`}
                            className="min-w-0 flex-1 text-left font-medium hover:underline"
                          >
                            {c.name}
                          </Link>
                          <PinButton c={c} />
                        </div>
                        <span className="pl-6 font-mono text-xs text-slate-500">
                          {c.tenant || "—"}
                          {showProject(c.projectId)
                            ? ` · ${showProject(c.projectId)}`
                            : ""}
                        </span>
                        <div className="flex gap-3 pl-6">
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
                          <button
                            onClick={() => openZone(c)}
                            className="text-xs text-slate-500 hover:text-slate-900"
                          >
                            + zone
                          </button>
                        </div>
                      </div>
                    </td>
                  </>
                )}
                {col ? (
                  <td
                    colSpan={9}
                    className="border-l border-slate-200 px-3 py-2 text-xs text-slate-400"
                  >
                    {c.zones.length} {plural(c.zones.length, "zone")} hidden ·
                    click ▸ to expand
                  </td>
                ) : z ? (
                  <>
                    <td className={`${zoneTd} sm:left-[340px]`}>
                      <button
                        onClick={() => openZone(c, z)}
                        className="text-left font-medium hover:underline"
                      >
                        {z.zone}
                      </button>
                    </td>
                    <ZoneCells c={c} z={z} />
                  </>
                ) : (
                  <td colSpan={9} className="px-3 py-2 text-xs text-slate-400">
                    No zones yet
                  </td>
                )}
              </tr>
            ));
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Zones-only table used on a client's own page: Zone · URL · … */
export function ZonesTable({ c, zones }: { c: Client; zones: Zone[] }) {
  const { openZone } = useClientActions();
  return (
    <div className="max-h-[75vh] overflow-auto">
      <table className="w-full min-w-[1220px] border-collapse text-sm">
        <thead className="sticky top-0 z-[2]">
          <tr className="bg-pink-50 text-left text-xs font-semibold text-slate-700">
            <th className="z-[3] w-[180px] min-w-[180px] border-r border-slate-200 bg-pink-50 px-3 py-2 sm:sticky sm:left-0">
              Zone
            </th>
            {ZONE_HEADS.map((h) => (
              <th key={h} className="whitespace-nowrap px-3 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {zones.map((z) => (
            <tr
              key={z.id}
              className="border-t border-slate-200 align-top hover:bg-pink-50/40"
            >
              <td className={`${zoneTd} sm:left-0`}>
                <button
                  onClick={() => openZone(c, z)}
                  className="text-left font-medium hover:underline"
                >
                  {z.zone}
                </button>
              </td>
              <ZoneCells c={c} z={z} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* --------------------------------- forms --------------------------------- */
function ClientForm({
  c,
  defaultProject,
  onSave,
  onCancel,
  onDelete,
}: {
  c?: Client;
  defaultProject: string;
  onSave: (d: Omit<Client, "id" | "zones">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { db } = useData();
  const [f, setF] = useState({
    name: c?.name ?? "",
    projectId: c?.projectId ?? defaultProject ?? "",
    tenant: c?.tenant ?? "",
    opLink: c?.opLink ?? "",
    companyRegister: c?.companyRegister ?? "PENDING",
    deployStatus: c?.deployStatus ?? "PENDING",
  });
  const [pinned, setPinned] = useState(!!c?.pinned);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave({
      ...f,
      name: f.name.trim(),
      projectId: f.projectId || null,
      pinned,
    });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Client name">
        <input
          autoFocus
          required
          className={inputCls}
          value={f.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>
      <Field label="Project">
        <select
          className={inputCls}
          value={f.projectId}
          onChange={(e) => set("projectId", e.target.value)}
        >
          <option value="">— None —</option>
          {db.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tenant ID / Code">
          <input
            className={inputCls}
            placeholder="33/ALPHA"
            value={f.tenant}
            onChange={(e) => set("tenant", e.target.value)}
          />
        </Field>
        <Field label="OP Link">
          <input
            type="url"
            className={inputCls}
            placeholder="https://"
            value={f.opLink}
            onChange={(e) => set("opLink", e.target.value)}
          />
        </Field>
        <Field label="Company Register">
          <select
            className={inputCls}
            value={f.companyRegister}
            onChange={(e) => set("companyRegister", e.target.value)}
          >
            {COMPANY_REGISTER.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <Field label="Deployed Status">
          <select
            className={inputCls}
            value={f.deployStatus}
            onChange={(e) => set("deployStatus", e.target.value)}
          >
            {DEPLOY_STATUSES.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={pinned}
          onChange={(e) => setPinned(e.target.checked)}
          className="h-4 w-4 accent-pink-600"
        />{" "}
        Pin as a tab on Client Data (for clients with many zones)
      </label>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

function ZoneForm({
  z,
  companies,
  onSave,
  onCancel,
  onDelete,
}: {
  z?: Zone;
  /** The client's companies: shows a Company box when set. */
  companies?: string[];
  onSave: (d: Omit<Zone, "id" | "secrets">) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [f, setF] = useState({
    zone: z?.zone ?? "",
    url: z?.url ?? "",
    server: z?.server ?? "",
    telegram: z?.telegram ?? "",
    botName: z?.botName ?? "",
    botUsername: z?.botUsername ?? "",
    refId: z?.refId ?? "",
    company: z?.company ?? companies?.[0] ?? "",
  });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const out = Object.fromEntries(
      Object.entries(f).map(([k, v]) => [k, v.trim()]),
    ) as typeof f;
    if (!companies?.length) {
      const { company: _drop, ...rest } = out;
      void _drop;
      await onSave(rest);
    } else await onSave(out);
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {!!companies?.length && (
        <Field label="Company">
          <select
            className={inputCls}
            value={f.company}
            onChange={(e) => set("company", e.target.value)}
          >
            {companies.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            {f.company && !companies.includes(f.company) && (
              <option value={f.company}>{f.company}</option>
            )}
            <option value="">No company</option>
          </select>
        </Field>
      )}
      <Field label="Reference ID">
        <input
          className={`${inputCls} font-mono`}
          placeholder="ID in the client's system"
          value={f.refId}
          onChange={(e) => set("refId", e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Zone name">
          <input
            autoFocus
            required
            className={inputCls}
            value={f.zone}
            onChange={(e) => set("zone", e.target.value)}
          />
        </Field>
        <Field label="Server">
          <input
            className={inputCls}
            placeholder="SRV17"
            value={f.server}
            onChange={(e) => set("server", e.target.value)}
          />
        </Field>
      </div>
      <Field label="URL">
        <input
          type="url"
          className={inputCls}
          placeholder="https://"
          value={f.url}
          onChange={(e) => set("url", e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Telegram account">
          <input
            className={inputCls}
            value={f.telegram}
            onChange={(e) => set("telegram", e.target.value)}
          />
        </Field>
        <Field label="Bot name">
          <input
            className={inputCls}
            value={f.botName}
            onChange={(e) => set("botName", e.target.value)}
          />
        </Field>
        <Field label="Username bot">
          <input
            className={inputCls}
            placeholder="@..._bot"
            value={f.botUsername}
            onChange={(e) => set("botUsername", e.target.value)}
          />
        </Field>
      </div>
      <p className="text-xs text-slate-400">
        Tokens are added and updated straight from the table (encrypted with
        your vault).
      </p>
      <FormActions onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

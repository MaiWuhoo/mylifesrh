"use client";

import Link from "next/link";
import { useState } from "react";
import { InternTabs, useOnboardingForm } from "@/components/interns";
import { useData } from "@/components/providers/DataProvider";
import { safeUrl } from "@/lib/format";
import { ONB_ROLES, ONB_STAGES } from "@/lib/types";

const Svg = ({
  d,
  className = "h-5 w-5",
}: {
  d: string;
  className?: string;
}) => (
  <svg
    viewBox="0 0 24 24"
    className={`flex-none ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
const ICON: Record<string, string> = {
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  upload: "M6 3h9l4 4v14H6zM9 13l3-3 3 3M12 10v7",
  note: "M6 3h9l4 4v14H6zM9 12h6M9 16h6",
};
const STAGE_CLS = [
  "bg-pink-100 text-pink-700",
  "bg-violet-100 text-violet-700",
  "bg-sky-100 text-sky-700",
  "bg-amber-100 text-amber-800",
  "bg-slate-100 text-slate-700",
];

export default function OnboardingPage() {
  const { db } = useData();
  const openDoc = useOnboardingForm();
  const [role, setRole] = useState("all");
  const [q, setQ] = useState("");
  const ql = q.trim().toLowerCase();
  const docs = db.onboarding.filter((o) => {
    const rs = (o.roles ?? []).filter((x) => x !== "All");
    const roleOk = role === "all" || !rs.length || rs.includes(role);
    return (
      roleOk &&
      (!ql ||
        `${o.title} ${o.description} ${o.category ?? ""}`
          .toLowerCase()
          .includes(ql))
    );
  });
  const groups = ONB_STAGES.map((st, k) => ({
    st,
    k,
    items: docs.filter((o) => o.stage === st),
  })).filter((g) => g.items.length);
  const req = db.onboarding.filter((o) => o.required && !o.draft).length;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            Interns<span className="text-pink-600">_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Manage your interns and their internship journey.
          </p>
        </div>
      </header>
      <InternTabs active="onboarding" />

      <section className="rounded-2xl border border-[#efe9f3] bg-white p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold">Onboarding Docs</h2>
            <p className="text-sm text-[#4b4769]">
              What every new intern reads, set up once. Required items go into
              each new intern&apos;s onboarding checklist ({req} required now).
              Drafts stay hidden.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openDoc()}
            className="min-h-[44px] rounded-xl bg-pink-600 px-4 text-sm font-semibold text-white hover:bg-pink-700"
          >
            + Document
          </button>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {[["all", "All roles"], ...ONB_ROLES.map((r) => [r, r])].map(
            ([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={role === k}
                onClick={() => setRole(k)}
                className={`min-h-[36px] rounded-full px-3.5 text-[13px] ${role === k ? "bg-pink-600 font-semibold text-white" : "border border-[#e7e1ee] bg-white hover:bg-pink-50"}`}
              >
                {l}
              </button>
            ),
          )}
          <span className="flex-1" />
          <label className="flex min-h-[40px] min-w-[200px] items-center gap-2 rounded-xl border border-[#e7e1ee] px-3">
            <Svg
              d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5"
              className="h-4 w-4 text-slate-400"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search documents…"
              aria-label="Search documents"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
        </div>

        {groups.length ? (
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.st}>
                <div className="mb-2 flex items-center gap-2">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-sm font-bold ${STAGE_CLS[g.k % STAGE_CLS.length]}`}
                  >
                    {g.st}
                  </span>
                  <span className="text-xs text-slate-500">
                    {g.items.length}{" "}
                    {g.items.length === 1 ? "document" : "documents"}
                  </span>
                </div>
                <ul className="divide-y divide-[#f3eff6] rounded-xl border border-[#efe9f3]">
                  {g.items.map((o) => {
                    const res =
                      o.resource ?? (o.learningId && !o.url ? "note" : "link");
                    const ln = o.learningId
                      ? db.learnings.find((l) => l.id === o.learningId)
                      : undefined;
                    const rs = (o.roles ?? []).filter((x) => x !== "All");
                    return (
                      <li
                        key={o.id}
                        className={`flex flex-wrap items-center gap-3 px-3 py-3 ${o.draft ? "bg-slate-50" : ""}`}
                      >
                        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-pink-50 text-pink-600">
                          <Svg d={ICON[res]} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <b className="text-[15px]">{o.title}</b>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${o.required ? "bg-pink-100 text-pink-700" : "bg-slate-100 text-slate-600"}`}
                            >
                              {o.required ? "Required" : "Optional"}
                            </span>
                            {o.draft && (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">
                                Draft
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                            {res === "note" && ln ? (
                              <Link
                                href={`/learning?note=${ln.id}`}
                                className="font-medium text-pink-700 hover:underline"
                              >
                                Open note ↗
                              </Link>
                            ) : safeUrl(o.url) ? (
                              <a
                                href={safeUrl(o.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-pink-700 hover:underline"
                              >
                                {res === "upload"
                                  ? `Open ${o.fileName || "file"}`
                                  : "Open document"}{" "}
                                ↗
                              </a>
                            ) : (
                              <span>No link</span>
                            )}
                            {o.category && <span>· {o.category}</span>}
                            <span>· {o.type}</span>
                          </div>
                          {o.description && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                              {o.description}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(rs.length ? rs : ["All interns"]).map((r) => (
                            <span
                              key={r}
                              className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => openDoc(o)}
                          className="min-h-[36px] rounded-lg border border-[#e7e1ee] px-3 text-[13px] font-semibold hover:bg-slate-50"
                        >
                          Edit
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="p-6 text-center text-sm text-slate-500">
            {db.onboarding.length
              ? "No documents match."
              : "No onboarding documents yet. Add the first one with + Document."}
          </p>
        )}
      </section>
    </div>
  );
}

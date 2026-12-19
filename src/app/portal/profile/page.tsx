"use client";

import { useState } from "react";
import {
  initials,
  PA,
  PCard,
  PI,
  ProfileHero,
  PRow,
  PSvg,
  PTile,
} from "@/components/profile";
import { usePortal } from "@/components/portal/PortalProvider";
import { useAuth } from "@/components/providers/AuthProvider";
import { useUi } from "@/components/providers/UiProvider";
import { today } from "@/lib/format";

const fmt = (s: string) =>
  s
    ? new Date(s + "T00:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
const days = (a: string, b: string) =>
  Math.round(
    (+new Date(b + "T00:00:00") - +new Date(a + "T00:00:00")) / 86400000,
  );

export default function PortalProfile() {
  const { view, progress, setProgress, readOnly, preview } = usePortal();
  const { signOut, mode } = useAuth();
  const { toast } = useUi();
  const [f, setF] = useState<{ phone: string; location: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!view) return null;
  const a = PA.teal;
  const me = progress.profile ?? {};
  const edit = !!f;
  const t0 = today();

  const total = Math.max(1, days(view.startDate, view.endDate) + 1);
  const gone = Math.min(total, Math.max(0, days(view.startDate, t0) + 1));
  const pct = Math.round((gone / total) * 100);
  const weeks = Math.max(1, Math.ceil(total / 7));
  const week = Math.min(weeks, Math.max(1, Math.ceil(gone / 7)));
  const left = Math.max(0, days(t0, view.endDate));
  const ended = t0 > view.endDate;
  const notStarted = t0 < view.startDate;

  const save = async () => {
    if (!f) return;
    if (readOnly)
      return toast("Preview only: the intern's own buttons are off.");
    setBusy(true);
    try {
      await setProgress({
        ...progress,
        profile: {
          phone: f.phone.trim().slice(0, 40),
          location: f.location.trim().slice(0, 80),
        },
      });
      setF(null);
      toast("Profile saved");
    } catch {
      toast("Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const projects = view.projects.map((p) => p.name).join(", ");
  const m = view.mentor;
  const mail = m?.email ? `mailto:${m.email}` : undefined;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            My Profile<span className={a.text}>_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Your profile, internship details and supervisor.
          </p>
        </div>
      </header>

      <ProfileHero
        accent="teal"
        name={view.name}
        title={view.role ? `${view.role} Intern` : "Intern"}
        badges={
          <span
            className={`rounded-full px-3 py-1 text-sm font-semibold ${ended ? "bg-slate-200 text-slate-700" : "bg-teal-100 text-teal-800"}`}
          >
            {ended
              ? "Internship completed"
              : notStarted
                ? "Starting soon"
                : "● Active Internship"}
          </span>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <PCard
            accent="teal"
            icon={PI.user}
            title="Contact Information"
            sub="Your contact details. Your mentor can see these."
            right={
              edit ? (
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setF(null)}
                    className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={save}
                    className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold disabled:opacity-60 ${a.btn}`}
                  >
                    {busy ? "Saving…" : "Save"}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setF({ phone: me.phone ?? "", location: me.location ?? "" })
                  }
                  className={`min-h-[40px] rounded-xl border bg-white px-3.5 text-sm font-semibold ${a.outline}`}
                >
                  ✎ Edit
                </button>
              )
            }
          >
            <div className="grid gap-2.5 sm:grid-cols-3">
              <PTile
                accent="teal"
                icon={PI.mail}
                label="Work Email"
                value={view.email ?? ""}
                edit={edit}
                locked="From your sign-in"
              />
              <PTile
                accent="teal"
                icon={PI.phone}
                label="Phone Number"
                value={f ? f.phone : (me.phone ?? "")}
                edit={edit}
                onChange={(x) => setF((s) => (s ? { ...s, phone: x } : s))}
                placeholder="+60 …"
              />
              <PTile
                accent="teal"
                icon={PI.pin}
                label="Location"
                value={f ? f.location : (me.location ?? "")}
                edit={edit}
                onChange={(x) => setF((s) => (s ? { ...s, location: x } : s))}
                placeholder="City, State"
              />
            </div>
          </PCard>

          <PCard
            accent="teal"
            icon={PI.brief}
            title="Internship Information"
            sub={`Set by ${view.mentorName}. Ask them if something is wrong.`}
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              <PTile
                accent="teal"
                icon={PI.uni}
                label="University"
                value={view.university}
              />
              <PTile
                accent="teal"
                icon={PI.grad}
                label="Programme"
                value={view.course}
              />
              <PTile
                accent="teal"
                icon={PI.cal}
                label="Start date"
                value={fmt(view.startDate)}
              />
              <PTile
                accent="teal"
                icon={PI.cal}
                label="End date"
                value={fmt(view.endDate)}
              />
              <PTile
                accent="teal"
                icon={PI.layers}
                label="Assigned project"
                value={projects}
                placeholder="None yet"
              />
              <PTile
                accent="teal"
                icon={PI.user}
                label="Supervisor"
                value={view.mentorName}
              />
            </div>
          </PCard>

          <PCard
            accent="teal"
            icon={PI.chart}
            title="Internship Journey"
            sub="Your overall internship progress."
            right={<b className="text-2xl text-teal-700">{pct}%</b>}
          >
            <div className="h-3 rounded-full bg-slate-100">
              <div
                className="h-3 rounded-full bg-teal-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-sm">
              <span>
                {notStarted ? (
                  <>Starts {fmt(view.startDate)}</>
                ) : (
                  <>
                    <b>Week {week}</b> of {weeks}
                  </>
                )}
              </span>
              <span>
                {ended ? (
                  "Finished"
                ) : (
                  <>
                    <b>{left}</b> {left === 1 ? "day" : "days"} remaining
                  </>
                )}
              </span>
              <span className="text-slate-500">Ends {fmt(view.endDate)}</span>
            </div>
          </PCard>
        </div>

        <div className="space-y-4">
          <PCard
            accent="teal"
            icon={PI.users}
            title="My Supervisor"
            sub="The person who guides and supervises your internship."
          >
            <div className="flex items-center gap-3 rounded-xl bg-[#e9f8f5] p-3.5">
              <span className="flex h-14 w-14 flex-none items-center justify-center rounded-full border-2 border-white bg-pink-100 text-lg font-bold text-pink-700">
                {initials(view.mentorName)}
              </span>
              <div className="min-w-0">
                <b className="block text-base">{view.mentorName}</b>
                {m?.title && (
                  <span className="block text-sm text-[#4b4769]">
                    {m.title}
                  </span>
                )}
                <span className="mt-1 inline-block rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                  Internship Supervisor
                </span>
              </div>
            </div>
            <p className="mb-1 mt-3 text-sm font-semibold">
              Supervision &amp; Guidance
            </p>
            <ul className="space-y-2">
              {[
                [
                  PI.code,
                  "Task assignment & review",
                  "Assigns tasks, reviews your work and checks the quality.",
                ],
                [
                  PI.info,
                  "Technical guidance",
                  "Helps when you're stuck and shares good practice.",
                ],
                [
                  PI.chat,
                  "Feedback & development",
                  "Gives feedback to help you grow.",
                ],
              ].map(([d, t, s]) => (
                <li key={t} className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    <PSvg d={d} className="h-4 w-4" />
                  </span>
                  <span>
                    <b className="block text-sm">{t}</b>
                    <span className="text-xs text-slate-500">{s}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#eef2f1] pt-3">
              <span className="min-w-0 flex-1 text-sm">
                {m?.email && <span className="block truncate">{m.email}</span>}
                {m?.phone && (
                  <span className="block text-slate-500">{m.phone}</span>
                )}
                {!m?.email && !m?.phone && (
                  <span className="text-slate-500">
                    Ask your mentor on Discord.
                  </span>
                )}
              </span>
              {mail && (
                <a
                  href={mail}
                  className={`min-h-[40px] rounded-xl border bg-white px-3.5 py-2 text-sm font-semibold ${a.outline}`}
                >
                  Contact Supervisor
                </a>
              )}
            </div>
          </PCard>

          {!preview && (
            <PCard accent="teal" icon={PI.gear} title="Preferences">
              <PRow
                icon={PI.out}
                title={mode === "demo" ? "Leave demo" : "Sign out"}
                onClick={signOut}
                right={<span />}
              />
            </PCard>
          )}
        </div>
      </div>
    </div>
  );
}

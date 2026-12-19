"use client";

import Link from "next/link";
import { useState } from "react";
import {
  PA,
  PCard,
  PI,
  ProfileHero,
  PRow,
  PSvg,
  PTile,
} from "@/components/profile";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import type { MentorProfile } from "@/lib/types";

type Form = Omit<
  MentorProfile,
  "id" | "responsibilities" | "skills" | "tools"
> & { responsibilities: string; skills: string; tools: string };
const NAME_KEY = "OrvexaPath-mentor-name";

export default function ProfilePage() {
  const { db, add, patch } = useData();
  const { user, mode, signOut } = useAuth();
  const { toast } = useUi();
  const p = db.profile[0];
  const blank: MentorProfile = {
    id: "",
    name: user?.name ?? "",
    title: "",
    email: "",
    phone: "",
    location: "",
    role: "Internship Supervisor",
    joined: "",
    department: "",
    about: "",
    responsibilities: [],
    skills: [],
    tools: [],
  };
  const cur: MentorProfile = { ...blank, ...p };
  const toForm = (x: MentorProfile): Form => ({
    ...x,
    responsibilities: x.responsibilities.join("\n"),
    skills: x.skills.join(", "),
    tools: x.tools.join(", "),
  });
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const edit = !!f;
  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setF((s) => (s ? { ...s, [k]: v } : s));
  const v = f ?? toForm(cur);
  const a = PA.pink;

  const save = async () => {
    if (!f) return;
    if (!f.name.trim()) return toast("Your name can't be empty.");
    const lines = (s: string, sep: RegExp) =>
      s
        .split(sep)
        .map((x) => x.trim())
        .filter(Boolean);
    const t = (x: string) => x.trim();
    const data: Omit<MentorProfile, "id"> = {
      name: t(f.name),
      title: t(f.title),
      email: t(f.email),
      phone: t(f.phone),
      location: t(f.location),
      role: t(f.role),
      joined: t(f.joined),
      department: t(f.department),
      about: t(f.about),
      responsibilities: lines(f.responsibilities, /\n/),
      skills: lines(f.skills, /,|\n/),
      tools: lines(f.tools, /,|\n/),
    };
    setBusy(true);
    try {
      if (p) await patch("profile", p.id, data);
      else await add("profile", data);
      try {
        localStorage.setItem(NAME_KEY, data.name);
      } catch {}
      setF(null);
      toast("Profile saved");
    } catch {
      toast("Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const pic = db.projects.filter((x) => x.role === "PIC");
  const active = db.interns.filter((i) => i.status !== "Completed");
  const signIn = user?.email && user.email !== "demo@local" ? user.email : "";
  const inp = `w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base focus:outline-none focus:ring-2 sm:text-sm ${a.focus}`;
  const chip = (t: string, i: number) => (
    <span
      key={t + i}
      className={`rounded-lg px-2.5 py-1 text-[13px] font-medium ${i === 0 ? "bg-pink-50 text-pink-700" : "bg-slate-100 text-[#1e1b3a]"}`}
    >
      {t}
    </span>
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#1e1b3a] sm:text-3xl">
            My Profile<span className={a.text}>_</span>
          </h1>
          <p className="mt-1 text-[15px] text-[#4b4769]">
            Your personal information, role, and workspace preferences. Interns
            see your name, title, email and phone.
          </p>
        </div>
        {edit ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setF(null)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={save}
              className={`min-h-[44px] rounded-xl px-5 text-sm font-semibold disabled:opacity-60 ${a.btn}`}
            >
              {busy ? "Saving…" : "Save profile"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setF(toForm(cur))}
            className={`min-h-[44px] rounded-xl border bg-white px-4 text-sm font-semibold ${a.outline}`}
          >
            ✎ Edit profile
          </button>
        )}
      </header>

      <ProfileHero
        accent="pink"
        name={v.name}
        title={v.title || "Add your job title"}
        badges={
          <>
            {v.role && (
              <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-pink-700">
                {v.role}
              </span>
            )}
            <span className="px-1 text-sm font-semibold">
              &lt;/&gt; OrvexaPath
            </span>
          </>
        }
      >
        {edit && (
          <div className="mt-3 grid max-w-xl gap-2 sm:grid-cols-2">
            <input
              aria-label="Name"
              className={inp}
              value={v.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Your name"
            />
            <input
              aria-label="Job title"
              className={inp}
              value={v.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Software Developer"
            />
          </div>
        )}
      </ProfileHero>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <PCard
            accent="pink"
            icon={PI.user}
            title="Personal Information"
            sub="Your basic and contact information."
          >
            <div className="grid gap-2.5 sm:grid-cols-3">
              <PTile
                accent="pink"
                icon={PI.mail}
                label="Work Email"
                value={edit ? v.email : v.email || signIn}
                edit={edit}
                onChange={(x) => set("email", x)}
                placeholder={signIn || "you@company.com"}
              />
              <PTile
                accent="pink"
                icon={PI.phone}
                label="Phone Number"
                value={v.phone}
                edit={edit}
                onChange={(x) => set("phone", x)}
                placeholder="+60 …"
              />
              <PTile
                accent="pink"
                icon={PI.pin}
                label="Location"
                value={v.location}
                edit={edit}
                onChange={(x) => set("location", x)}
                placeholder="City, State"
              />
            </div>
            {edit && (
              <p className="mt-2 text-xs text-slate-500">
                Leave Work Email empty to use your sign-in email
                {signIn ? ` (${signIn})` : ""}. Changing it here doesn&apos;t
                change how you sign in.
              </p>
            )}
          </PCard>

          <PCard
            accent="pink"
            icon={PI.brief}
            title="Professional Information"
            sub="Your role and position in the team."
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              <PTile
                accent="pink"
                icon={PI.code}
                label="Designation"
                value={v.title}
                edit={edit}
                onChange={(x) => set("title", x)}
              />
              <PTile
                accent="pink"
                icon={PI.shield}
                label="Role"
                value={v.role}
                edit={edit}
                onChange={(x) => set("role", x)}
                placeholder="e.g. Internship Supervisor (SV)"
              />
              <PTile
                accent="pink"
                icon={PI.cal}
                label="Joined"
                value={v.joined}
                edit={edit}
                onChange={(x) => set("joined", x)}
                placeholder="e.g. Feb 2026"
              />
              <PTile
                accent="pink"
                icon={PI.dept}
                label="Department"
                value={v.department}
                edit={edit}
                onChange={(x) => set("department", x)}
                placeholder="e.g. Product & Development"
              />
              <PTile
                accent="pink"
                icon={PI.layers}
                label="Projects (PIC)"
                value={pic.map((x) => x.name).join(", ") || "None yet"}
                edit={edit}
                locked="From your Projects"
              />
              <PTile
                accent="pink"
                icon={PI.users}
                label="Interns supervised"
                value={`${active.length} active`}
                edit={edit}
                locked="From your Interns"
              />
            </div>
          </PCard>

          <PCard
            accent="pink"
            icon={PI.info}
            title="About Me"
            sub="A short introduction."
          >
            {edit ? (
              <textarea
                aria-label="About me"
                rows={4}
                maxLength={600}
                className={inp}
                value={v.about}
                onChange={(e) => set("about", e.target.value)}
                placeholder="What you do and what you focus on."
              />
            ) : (
              <p
                className={`rounded-xl p-3.5 text-[15px] leading-relaxed ${a.tile}`}
              >
                {v.about || (
                  <span className="text-slate-400">
                    Not written yet. Use Edit profile to add a few lines.
                  </span>
                )}
              </p>
            )}
          </PCard>
        </div>

        <div className="space-y-4">
          <PCard
            accent="pink"
            icon={PI.list}
            title="Roles & Responsibilities"
            sub="What you do at OrvexaPath."
          >
            {edit ? (
              <>
                <textarea
                  aria-label="Responsibilities, one per line"
                  rows={5}
                  className={inp}
                  value={v.responsibilities}
                  onChange={(e) => set("responsibilities", e.target.value)}
                  placeholder={
                    "One per line, e.g.\nSupervise and mentor interns"
                  }
                />
                <p className="mt-1 text-xs text-slate-500">One per line.</p>
              </>
            ) : cur.responsibilities.length ? (
              <ul className="space-y-2">
                {cur.responsibilities.map((r, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-[15px]">
                    <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-pink-100 text-[11px] font-bold text-pink-700">
                      ✓
                    </span>
                    {r}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">Nothing yet.</p>
            )}
          </PCard>

          <PCard
            accent="pink"
            icon={PI.star}
            title="Core Skills"
            sub="Your key technical and working skills."
          >
            {edit ? (
              <>
                <input
                  aria-label="Skills, separated by commas"
                  className={inp}
                  value={v.skills}
                  onChange={(e) => set("skills", e.target.value)}
                  placeholder="Backend Development, API Development…"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Separate with commas.
                </p>
              </>
            ) : cur.skills.length ? (
              <div className="flex flex-wrap gap-2">{cur.skills.map(chip)}</div>
            ) : (
              <p className="text-sm text-slate-400">Nothing yet.</p>
            )}
          </PCard>

          <PCard
            accent="pink"
            icon={PI.tool}
            title="Tools & Platforms"
            sub="Tools you use often."
          >
            {edit ? (
              <>
                <input
                  aria-label="Tools, separated by commas"
                  className={inp}
                  value={v.tools}
                  onChange={(e) => set("tools", e.target.value)}
                  placeholder="VS Code, GitLab, Postman…"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Separate with commas.
                </p>
              </>
            ) : cur.tools.length ? (
              <div className="flex flex-wrap gap-2">
                {cur.tools.map((t, i) => (
                  <span
                    key={t + i}
                    className="rounded-lg border border-[#ece6f1] bg-white px-2.5 py-1 text-[13px] font-medium"
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Nothing yet.</p>
            )}
          </PCard>

          <PCard
            accent="pink"
            icon={PI.gear}
            title="Preferences"
            sub="Your account and workspace settings."
          >
            <div>
              <Link
                href="/interns"
                className="flex min-h-[52px] items-center gap-3 py-2 hover:bg-slate-50/60"
              >
                <PSvg d={PI.mail} className="h-5 w-5 text-slate-500" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px]">Email notifications</span>
                  <span className="block text-xs text-slate-500">
                    Set per intern under Interns › Portal access
                  </span>
                </span>
                <span className="text-slate-400">›</span>
              </Link>
              {mode !== "demo" && (
                <PRow
                  icon={PI.move}
                  title="Move to another account"
                  sub="Copy your data to a new work email"
                  href="/move"
                />
              )}
              <PRow
                icon={PI.out}
                title={mode === "demo" ? "Leave demo" : "Sign out"}
                onClick={signOut}
                right={<span />}
              />
            </div>
          </PCard>
        </div>
      </div>
    </div>
  );
}

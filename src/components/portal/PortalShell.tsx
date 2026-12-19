"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Logo, Wordmark } from "../AppShell";
import { useAuth } from "../providers/AuthProvider";
import { Icon, type IconName } from "../ui";
import { usePortal } from "./PortalProvider";

const NAV: [string, [IconName, string, string][]][] = [
  [
    "My space",
    [
      ["home", "/portal", "Home"],
      ["tasks", "/portal/tasks", "My Tasks"],
      ["layers", "/portal/project", "My Project"],
      ["calendar", "/portal/calendar", "Calendar"],
    ],
  ],
  [
    "Learn",
    [
      ["check", "/portal/onboarding", "Onboarding"],
      ["learning", "/portal/learning", "Learning"],
    ],
  ],
  ["References", [["links", "/portal/links", "Links"]]],
];

export function PortalFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { ready, error, view, preview } = usePortal();
  const [drawer, setDrawer] = useState(false);
  const intern = user?.role === "intern";
  const offPortal = intern && !pathname.startsWith("/portal");

  useEffect(() => {
    if (offPortal) router.replace("/portal");
  }, [offPortal, router]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
  }, [pathname]);

  let body: ReactNode = children;
  if (offPortal) body = null;
  else if (error)
    body = (
      <Notice
        title="Can't load your portal"
        text={
          /permission/i.test(error)
            ? "Your access may have ended, or your mentor's setup isn't finished. Ask your mentor to check Portal access."
            : error
        }
      />
    );
  else if (!ready)
    body = <p className="py-16 text-center text-sm text-slate-400">Loading…</p>;
  else if (!view)
    body = preview ? (
      <Notice
        title="No intern to preview"
        text="Add an intern first, then open their Portal access tab."
      />
    ) : (
      <Notice
        title="Your portal is almost ready"
        text="Your mentor needs to open OrvexaPath once to finish setting it up. Try again in a little while."
      />
    );

  return (
    <div className="min-h-screen bg-[#f5faf9]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-[#1e1b3a] lg:block print:!hidden">
        <SideNav />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 bg-[#1e1b3a] px-3 lg:hidden print:hidden">
        <button
          onClick={() => setDrawer(true)}
          aria-label="Open menu"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10"
        >
          <Icon name="menu" />
        </button>
        <span className="flex items-center gap-2">
          <Logo className="h-7 w-7" color="#2dd4bf" />
          <Wordmark dark accent="text-teal-300" className="text-lg" />
        </span>
      </header>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setDrawer(false)}
          />
          <aside className="fade absolute inset-y-0 left-0 w-64 bg-[#1e1b3a] shadow-xl">
            <button
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
              className="absolute right-2 top-4 flex h-8 w-8 items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
            <SideNav />
          </aside>
        </div>
      )}
      <div className="lg:pl-64 print:!pl-0">
        {preview && view && <PreviewBar />}
        <main className="fade mx-auto max-w-[1680px] px-4 py-6 lg:px-8 2xl:px-10">
          {body}
        </main>
      </div>
    </div>
  );
}

function PreviewBar() {
  const { view, readOnly } = usePortal();
  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 bg-[#134e4a] px-4 py-2 text-sm text-teal-50 lg:px-8">
      <span>
        <b>Preview:</b> this is what <b>{view?.short}</b> sees
        {readOnly
          ? ". Buttons are turned off here."
          : " (demo data, buttons work)."}
      </span>
      <Link
        href={`/interns/${view?.internId}?tab=access`}
        className="ml-auto rounded-lg bg-white/15 px-3 py-1 font-medium hover:bg-white/25"
      >
        ← Back to OrvexaPath
      </Link>
    </div>
  );
}

function SideNav() {
  const pathname = usePathname();
  const { signOut, mode } = useAuth();
  const { tasks, href, preview, view } = usePortal();
  const todo = tasks.filter(
    (t) => t.status === "Active" || t.status === "Backlog",
  ).length;
  const onbLeft = view?.onboarding.filter((o) => !o.done).length ?? 0;
  const active = (h: string) =>
    h === "/portal" ? pathname === "/portal" : pathname.startsWith(h);
  return (
    <div className="relative flex h-full flex-col overflow-hidden text-[#e7e5f4]">
      <svg
        viewBox="0 0 250 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-14 left-0 h-28 w-full"
        aria-hidden="true"
      >
        <path
          d="M0 90 C60 60 90 110 150 70 S230 40 250 50"
          fill="none"
          stroke="#14b8a6"
          strokeOpacity=".55"
          strokeWidth="2"
        />
        <path
          d="M0 100 C70 70 100 115 160 82 S230 60 250 64"
          fill="none"
          stroke="#a855f7"
          strokeOpacity=".4"
          strokeWidth="2"
        />
      </svg>
      <Link
        href={href("/portal")}
        className="flex h-16 items-center gap-2.5 px-4"
        title="OrvexaPath Intern Portal"
      >
        <Logo className="h-9 w-9" color="#2dd4bf" />
        <span className="flex flex-col leading-tight">
          <Wordmark dark accent="text-teal-300" className="text-xl" />
          <span className="text-[11px] text-[#b8b3d6]">Intern Portal</span>
        </span>
      </Link>
      <nav className="relative flex-1 overflow-y-auto border-t border-[#34305a] px-3 py-3">
        {NAV.map(([group, items]) => (
          <div
            key={group}
            className="mb-2 border-t border-[#34305a] pt-2 first:border-t-0 first:pt-0"
          >
            <p className="mb-1 px-3 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[#c4bfe3]">
              {group}
            </p>
            {items
              .filter(
                ([icon]) =>
                  icon !== "check" || (view?.onboarding.length ?? 0) > 0,
              )
              .map(([icon, h, label]) => {
                const on = active(h);
                const count =
                  icon === "tasks" ? todo : icon === "check" ? onbLeft : 0;
                return (
                  <Link
                    key={h}
                    href={href(h)}
                    className={`relative mb-0.5 flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[15px] ${on ? "bg-teal-600 font-medium text-white shadow-lg shadow-teal-600/20" : "text-[#e7e5f4] hover:bg-white/10 hover:text-white"}`}
                  >
                    <Icon name={icon} />
                    <span className="flex-1 truncate">{label}</span>
                    {count > 0 && (
                      <span
                        className={`rounded-full px-2 text-xs font-semibold tabular-nums ${on ? "bg-white/25 text-white" : "bg-teal-700 text-white"}`}
                      >
                        {count}
                      </span>
                    )}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
      <div className="relative border-t border-[#34305a] p-2">
        {view && (
          <Link
            href={href("/portal/profile")}
            title="My Profile"
            className={`mb-1 flex min-h-[48px] items-center gap-2.5 rounded-xl px-2 ${active("/portal/profile") ? "bg-teal-600 text-white" : "text-[#e7e5f4] hover:bg-white/10"}`}
          >
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-700">
              {view.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w.charAt(0).toUpperCase())
                .join("")}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {view.short}
              </span>
              <span
                className={`block truncate text-[11px] ${active("/portal/profile") ? "text-white/80" : "text-[#b8b3d6]"}`}
              >
                {view.role ? `${view.role} Intern` : "My Profile"}
              </span>
            </span>
          </Link>
        )}
        {mode === "demo" && !preview && (
          <p className="mb-1 rounded-lg bg-amber-100 px-3 py-2 text-[11px] leading-snug text-amber-900">
            Demo: sample data in this browser.
          </p>
        )}
        {!preview && (
          <button
            onClick={signOut}
            className="flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 text-[15px] text-[#e7e5f4] hover:bg-white/10 hover:text-white"
          >
            <Icon name="logout" />
            {mode === "demo" ? "Leave demo" : "Sign out"}
          </button>
        )}
      </div>
    </div>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-[#d6ece7] bg-white p-8 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{text}</p>
    </div>
  );
}

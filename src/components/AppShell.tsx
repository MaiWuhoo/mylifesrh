"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { isFirebaseConfigured } from "@/lib/firebase";
import { overdue } from "@/lib/format";
import { useAuth } from "./providers/AuthProvider";
import { DataProvider, useData } from "./providers/DataProvider";
import { UiOutlet, UiProvider } from "./providers/UiProvider";
import { VaultProvider } from "./providers/VaultProvider";
import { Icon, type IconName } from "./ui";
import { transferFor } from "@/lib/transfer";
import {
  LocalPortalProvider,
  RemotePortalProvider,
} from "./portal/PortalProvider";
import { PortalFrame } from "./portal/PortalShell";
import { usePortalSync } from "./portal/usePortalSync";
import { useAutoReport } from "./useAutoReport";
import { useOpAutoSync, useOpMissing } from "./openproject";

const NAV: [string, [IconName, string, string][]][] = [
  [
    "Workspace",
    [
      ["home", "/", "Home"],
      ["tasks", "/tasks", "Tasks"],
      ["projects", "/projects", "Projects"],
      ["docs", "/docs", "Docs tracker"],
      ["op", "/openproject", "OpenProject"],
      ["timeline", "/timeline", "Timeline"],
      ["reports", "/reports", "Reports"],
      ["clients", "/clients", "Client Data"],
      ["calendar", "/calendar", "Calendar"],
    ],
  ],
  [
    "Growth",
    [
      ["learning", "/learning", "Learning"],
      ["interns", "/interns", "Interns"],
      ["analytics", "/analytics", "Performance Analytics"],
    ],
  ],
  ["Productivity", [["notes", "/notes", "Quick Notes"]]],
  ["References", [["links", "/links", "Links"]]],
];

/** The OrvexaPath mark: a </> in pink (teal in the intern portal). */
export function Logo({
  className = "h-8 w-8",
  color = "#ec4899",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      fill="none"
      stroke={color}
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13 12 5 20l8 8M27 12l8 8-8 8M23 8l-6 24" />
    </svg>
  );
}
export function Wordmark({
  dark = false,
  className = "",
  accent = "text-pink-500",
}: {
  dark?: boolean;
  className?: string;
  accent?: string;
}) {
  return (
    <span
      className={`font-bold tracking-tight ${dark ? "text-white" : "text-slate-900"} ${className}`}
    >
      Orvexa<span className={accent}>Path</span>
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { mode, user, loading, error, signIn, startDemo } = useAuth();

  if (loading)
    return (
      <Centered>
        <p className="text-sm text-slate-500">Loading…</p>
      </Centered>
    );

  if (!user) {
    return (
      <Centered>
        <Logo className="mx-auto mb-2 h-12 w-12" />
        <h1 className="text-3xl">
          <Wordmark />
        </h1>
        {/* <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Mentor workspace · Intern portal
        </p> */}
        {mode === "firebase" ? (
          <>
            <p className="mt-1 text-sm text-slate-500">Sign in to continue.</p>
            <button
              onClick={signIn}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-pink-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-pink-200 hover:bg-pink-700"
            >
              <GoogleG /> Sign in with Google
            </button>
          </>
        ) : (
          <p className="mt-3 text-left text-sm text-slate-600">
            Firebase isn&apos;t configured yet. Copy{" "}
            <code className="rounded bg-slate-100 px-1">.env.example</code> to{" "}
            <code className="rounded bg-slate-100 px-1">.env.local</code>, fill
            in your Firebase values and restart the dev server.
          </p>
        )}
        {/* <button
          onClick={() => startDemo("mentor")}
          className="mt-3 w-full rounded-lg px-4 py-2.5 text-sm font-medium text-pink-700 ring-1 ring-pink-200 hover:bg-pink-50"
        >
          Try demo mode
        </button> */}
        {/* <button
          onClick={() => startDemo("intern")}
          className="mt-2 w-full rounded-lg px-4 py-2.5 text-sm font-medium text-teal-700 ring-1 ring-teal-200 hover:bg-teal-50"
        >
          Try the intern portal (demo)
        </button> */}
        {/* <p className="mt-2 text-xs text-slate-400">
          Demo mode uses sample data stored only in this browser.
        </p> */}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </Centered>
    );
  }

  return <Signed>{children}</Signed>;
}

/** After sign-in: interns get the portal, you get OrvexaPath (or a portal preview at /portal). */
function Signed({ children }: { children: ReactNode }) {
  const { mode, user } = useAuth();
  const pathname = usePathname();
  // Interns only ever see the portal.
  if (user?.role === "intern") {
    const frame = <PortalFrame>{children}</PortalFrame>;
    return mode === "demo" ? (
      <DataProvider>
        <UiProvider>
          <LocalPortalProvider>{frame}</LocalPortalProvider>
          <UiOutlet />
        </UiProvider>
      </DataProvider>
    ) : (
      <UiProvider>
        <RemotePortalProvider>{frame}</RemotePortalProvider>
        <UiOutlet />
      </UiProvider>
    );
  }
  // You opening /portal: a preview of what an intern sees.
  if (pathname.startsWith("/portal")) {
    return (
      <DataProvider>
        <UiProvider>
          <PreviewPortal>{children}</PreviewPortal>
          <UiOutlet />
        </UiProvider>
      </DataProvider>
    );
  }

  return (
    <DataProvider>
      <UiProvider>
        <VaultProvider>
          <Frame>{children}</Frame>
          <UiOutlet />
        </VaultProvider>
      </UiProvider>
    </DataProvider>
  );
}

function PreviewPortal({ children }: { children: ReactNode }) {
  const as = useSearchParams().get("as") ?? "";
  const { db } = useData();
  const id =
    as ||
    db.interns.find((i) => i.portal?.status === "active")?.id ||
    db.interns.find((i) => i.status === "Active")?.id ||
    "";
  return (
    <LocalPortalProvider internId={id} preview>
      <PortalFrame>{children}</PortalFrame>
    </LocalPortalProvider>
  );
}

/** Shown on your new account when your old account has allowed it to copy the workspace. */
function TransferBanner() {
  const { mode, user } = useAuth();
  const pathname = usePathname();
  const [from, setFrom] = useState("");
  useEffect(() => {
    if (mode !== "firebase" || !user) return;
    let live = true;
    transferFor(user.email)
      .then((t) => {
        if (live) setFrom(t?.fromEmail ?? "");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode, user, pathname]);
  if (!from || pathname === "/move") return null;
  return (
    <Link
      href="/move"
      className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900 hover:bg-teal-100"
    >
      <b>Your data from {from} is ready to copy into this account.</b>
      <span className="ml-auto font-semibold">Copy it now →</span>
    </Link>
  );
}

function Frame({ children }: { children: ReactNode }) {
  usePortalSync();
  useAutoReport();
  useOpAutoSync();
  const [col, setCol] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  const { error, ready } = useData();

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCol(localStorage.getItem("mylifesrh-side") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    // close the mobile drawer whenever the route changes
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
  }, [pathname]);
  const toggle = () => {
    setCol((c) => {
      try {
        localStorage.setItem("mylifesrh-side", c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden bg-[#1e1b3a] lg:block print:!hidden ${col ? "w-16" : "w-64"}`}
      >
        <SideNav col={col} onToggle={toggle} />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 bg-[#1e1b3a] px-3 lg:hidden print:hidden">
        <button
          onClick={() => setDrawer(true)}
          aria-label="Open menu"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10"
        >
          <Icon name="menu" />
        </button>
        <Link href="/" className="flex items-center gap-2">
          <Logo className="h-7 w-7" />
          <Wordmark dark className="text-lg" />
        </Link>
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
            <SideNav col={false} />
          </aside>
        </div>
      )}
      <div className={`${col ? "lg:pl-16" : "lg:pl-64"} print:!pl-0`}>
        <main className="fade mx-auto max-w-[1680px] px-4 py-6 lg:px-8 2xl:px-10 print:max-w-none print:!p-0">
          <TransferBanner />
          {error && (
            <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              Database error: {error}. Check firestore.rules and the allowed
              email.
            </p>
          )}
          {ready ? (
            children
          ) : (
            <p className="py-16 text-center text-sm text-slate-400">
              Loading your data…
            </p>
          )}
        </main>
      </div>
    </>
  );
}

function SideNav({ col, onToggle }: { col: boolean; onToggle?: () => void }) {
  const pathname = usePathname();
  const { signOut, mode, user } = useAuth();
  const { db, demo, resetDemo } = useData();
  const notDone = db.tasks.filter(
    (t) => t.status !== "Complete" && t.status !== "Backlog",
  ).length;
  const od = db.tasks.filter(overdue).length;
  const toReview = db.tasks.filter(
    (t) => t.status === "In Review" && !!t.internId,
  ).length;
  const opMissing = useOpMissing();
  const active = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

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
          stroke="#ec4899"
          strokeOpacity=".5"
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
      <div
        className={`flex h-16 items-center ${col ? "justify-center" : "justify-between px-4"}`}
      >
        <Link href="/" className="flex items-center gap-2.5" title="OrvexaPath">
          <Logo className={col ? "h-8 w-8" : "h-9 w-9"} />
          {!col && (
            <span className="flex flex-col leading-tight">
              <Wordmark dark className="text-xl" />
              <span className="text-[11px] text-[#b8b3d6]">
                Mentor Workspace
              </span>
            </span>
          )}
        </Link>
        {!col && onToggle && (
          <button
            onClick={onToggle}
            aria-label="Collapse sidebar"
            className="hidden h-8 w-8 items-center justify-center rounded-md text-[#b8b3d6] hover:bg-white/10 hover:text-white lg:flex"
          >
            <Icon name="left" className="h-4 w-4" />
          </button>
        )}
      </div>
      <nav className="relative flex-1 overflow-y-auto px-3 py-2">
        {NAV.map(([group, items]) => (
          <div
            key={group}
            className="mb-2 border-t border-[#34305a] pt-2 first:border-t-0 first:pt-0"
          >
            {col ? (
              <div className="h-1" />
            ) : (
              <p className="mb-1 px-3 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[#c4bfe3]">
                {group}
              </p>
            )}
            {items.map(([icon, href, label]) => {
              const on = active(href);
              const count =
                icon === "tasks"
                  ? notDone
                  : icon === "interns"
                    ? toReview
                    : icon === "op"
                      ? opMissing
                      : 0;
              return (
                <Link
                  key={href}
                  href={href}
                  title={label}
                  className={`relative mb-0.5 flex min-h-[42px] items-center gap-3 rounded-xl text-[15px] ${col ? "justify-center px-0" : "px-3"} ${on ? "bg-pink-500 font-medium text-white shadow-lg shadow-pink-500/20" : "text-[#e7e5f4] hover:bg-white/10 hover:text-white"}`}
                >
                  <Icon name={icon} />
                  {!col && <span className="flex-1 truncate">{label}</span>}
                  {count > 0 &&
                    (col ? (
                      <span
                        className={`absolute right-2 top-2 h-2 w-2 rounded-full ${od ? "bg-red-500" : "bg-blue-500"}`}
                      />
                    ) : (
                      <span
                        title={
                          icon === "interns"
                            ? "Waiting for your review"
                            : icon === "op"
                              ? "Work packages without a description"
                              : undefined
                        }
                        className={`rounded-full px-2 text-xs font-semibold tabular-nums ${on ? "bg-white/25 text-white" : icon === "interns" ? "bg-pink-500 text-white" : icon === "op" ? "bg-red-500 text-white" : od ? "bg-red-500 text-white" : "bg-[#7c3a8c] text-white"}`}
                      >
                        {count}
                      </span>
                    ))}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="relative border-t border-[#34305a] p-2">
        <ProfileLink
          col={col}
          name={db.profile[0]?.name || user?.name || "My Profile"}
          sub={db.profile[0]?.title || "Mentor"}
          on={pathname.startsWith("/profile")}
        />
        {demo && !col && (
          <p className="mb-1 rounded-lg bg-amber-100 px-3 py-2 text-[11px] leading-snug text-amber-900">
            Demo mode, sample data in this browser.{" "}
            <button onClick={resetDemo} className="underline">
              Reset
            </button>
          </p>
        )}
        {col && onToggle && (
          <button
            onClick={onToggle}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="mb-1 hidden min-h-[40px] w-full items-center justify-center rounded-lg text-[#b8b3d6] hover:bg-white/10 lg:flex"
          >
            <Icon name="right" />
          </button>
        )}
        {!col && mode !== "demo" && (
          <Link
            href="/move"
            className="mb-0.5 flex min-h-[36px] items-center px-3 text-[13px] text-[#b8b3d6] hover:text-white"
          >
            Move to another account
          </Link>
        )}
        <button
          onClick={signOut}
          title={mode === "demo" ? "Leave demo" : "Sign out"}
          className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg text-[15px] text-[#e7e5f4] hover:bg-white/10 hover:text-white ${col ? "justify-center" : "px-3"}`}
        >
          <Icon name="logout" />
          {!col && (mode === "demo" ? "Leave demo" : "Sign out")}
        </button>
      </div>
    </div>
  );
}

/** Your name at the bottom of the sidebar: opens My Profile. */
function ProfileLink({
  col,
  name,
  sub,
  on,
}: {
  col: boolean;
  name: string;
  sub: string;
  on: boolean;
}) {
  const ini =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?";
  return (
    <Link
      href="/profile"
      title="My Profile"
      className={`mb-1 flex min-h-[48px] items-center gap-2.5 rounded-xl ${col ? "justify-center" : "px-2"} ${on ? "bg-pink-500 text-white" : "text-[#e7e5f4] hover:bg-white/10"}`}
    >
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-pink-200 text-sm font-bold text-pink-700">
        {ini}
      </span>
      {!col && (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name}</span>
          <span
            className={`block truncate text-[11px] ${on ? "text-white/80" : "text-[#b8b3d6]"}`}
          >
            {sub}
          </span>
        </span>
      )}
    </Link>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="fade w-full max-w-sm rounded-2xl border border-pink-100 bg-white p-8 text-center shadow-sm">
        {children}
      </div>
    </div>
  );
}

const GoogleG = () => (
  <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
    />
  </svg>
);

export { isFirebaseConfigured };

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { Btn, Card, inputCls, PageHead } from "@/components/ui";
import {
  cancelTransfer,
  countWorkspace,
  importWorkspace,
  offerTransfer,
  offeredBy,
  transferFor,
  type Transfer,
} from "@/lib/transfer";
import { COLLECTIONS } from "@/lib/types";

const LABEL: Record<string, string> = {
  tasks: "Tasks",
  projects: "Projects",
  clients: "Clients",
  events: "Calendar events",
  learnings: "Learning notes",
  learningFolders: "Learning folders",
  onboarding: "Onboarding docs",
  interns: "Interns",
  links: "Links",
  notes: "Quick notes",
  portalProgress: "Intern portal progress",
  profile: "Profile",
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function MovePage() {
  const { mode, user } = useAuth();
  const { db } = useData();
  const { toast, confirm } = useUi();
  const [incoming, setIncoming] = useState<Transfer | null | "loading">(
    "loading",
  );
  const [theirs, setTheirs] = useState<Record<string, number> | null>(null);
  const [offers, setOffers] = useState<Transfer[]>([]);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [err, setErr] = useState("");

  const demo = mode === "demo" || !user;
  useEffect(() => {
    if (demo || !user) return;
    let live = true;
    (async () => {
      try {
        const t = await transferFor(user.email);
        if (!live) return;
        setIncoming(t);
        if (t) setTheirs(await countWorkspace(t.fromUid));
        const o = await offeredBy(user.uid);
        if (live) setOffers(o);
      } catch (e) {
        if (live) {
          setIncoming(null);
          setErr(
            /permission/i.test(String(e))
              ? "Firestore said no. Publish the new firestore.rules (with both your emails) first."
              : String(e),
          );
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [demo, user]);

  if (demo)
    return (
      <div className="space-y-5">
        <PageHead title="Move workspace" />
        <Card>
          <p className="text-sm text-slate-600">
            Not available in demo mode. Sign in with Google to move your data.
          </p>
        </Card>
      </div>
    );

  const mine = COLLECTIONS.reduce((n, c) => n + db[c].length, 0);
  const offer = async () => {
    const e = to.trim().toLowerCase();
    if (!EMAIL.test(e) || e === user!.email) return;
    setBusy("offer");
    try {
      const t = await offerTransfer(user!.uid, user!.email, e);
      setOffers((o) => [...o.filter((x) => x.toEmail !== e), t]);
      setTo("");
      toast(`Ready. Now sign in as ${e}`);
    } catch (x) {
      setErr(
        /permission/i.test(String(x))
          ? "Firestore said no. Publish the new firestore.rules (with both your emails) first."
          : String(x),
      );
    }
    setBusy("");
  };
  const runImport = async () => {
    if (!incoming || incoming === "loading") return;
    if (
      mine &&
      !(await confirm(
        <>
          This account already has {mine} items. Items from{" "}
          <b>{incoming.fromEmail}</b> will be added, and items with the same id
          replaced. Nothing is deleted. Continue?
        </>,
      ))
    )
      return;
    setErr("");
    try {
      const n = await importWorkspace(incoming.fromUid, user!.uid, (c) =>
        setBusy(LABEL[c] ?? c),
      );
      await cancelTransfer(user!.email);
      setDone(n);
      setIncoming(null);
      toast(`${n} items copied`);
    } catch (x) {
      setErr(
        /permission/i.test(String(x))
          ? "Firestore said no. Check that firestore.rules has both emails and was published."
          : String(x),
      );
    }
    setBusy("");
  };

  return (
    <div className="space-y-5">
      <PageHead title="Move workspace" sub={`Signed in as ${user!.email}`} />
      {err && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {err}
        </p>
      )}

      {done !== null && (
        <Card className="border-green-200 bg-green-50 p-5">
          <b className="block text-green-900">
            Done: {done} items copied into this account.
          </b>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-green-900">
            <li>
              Interns keep their portal access. It now points to this account a
              few seconds after you open any page.
            </li>
            <li>
              Unlock the vault with your <b>old vault passphrase</b>.
            </li>
            <li>
              <b>Last step:</b> remove the old email from{" "}
              <code>NEXT_PUBLIC_ALLOWED_EMAILS</code> (Vercel and .env.local)
              and from <code>firestore.rules</code>, then redeploy and Publish.
              Don&apos;t sign in with the old account again, or the
              interns&apos; portal would point back to it.
            </li>
            <li>
              The old account&apos;s copy stays in Firestore. You can delete it
              later in the Firebase console.
            </li>
          </ul>
        </Card>
      )}

      {incoming !== "loading" && incoming && (
        <Card className="p-5">
          <h2 className="text-lg font-semibold">
            Bring your data into this account
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            <b>{incoming.fromEmail}</b> allowed this account to copy its
            workspace.
          </p>
          {theirs && (
            <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {COLLECTIONS.filter((c) => theirs[c]).map((c) => (
                <li
                  key={c}
                  className="flex justify-between border-b border-[#f4eef3] py-1"
                >
                  <span>{LABEL[c] ?? c}</span>
                  <b className="tabular-nums">{theirs[c]}</b>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Btn disabled={!!busy} onClick={runImport}>
              {busy
                ? `Copying ${busy}…`
                : `Copy data from ${incoming.fromEmail}`}
            </Btn>
            <span className="text-xs text-slate-500">
              Copies only. Nothing is deleted from the old account.
            </span>
          </div>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="text-lg font-semibold">
          Move this workspace to another account
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Step 1 here, on the account that has your data. Step 2 is signing in
          with the new account and pressing <b>Copy data</b>.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>
            Both emails must be in <code>NEXT_PUBLIC_ALLOWED_EMAILS</code> and
            in <code>firestore.rules</code> (then Publish and redeploy).
          </li>
          <li>
            Type the new email below and press <b>Allow</b>.
          </li>
          <li>
            Sign out, sign in with the new email, open <b>Move workspace</b> (or
            the banner) and press <b>Copy data</b>.
          </li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            type="email"
            aria-label="New account email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="your.work@company.com"
            className={`${inputCls} min-w-[240px] flex-1 sm:max-w-sm`}
          />
          <Btn
            disabled={
              !!busy ||
              !EMAIL.test(to.trim()) ||
              to.trim().toLowerCase() === user!.email
            }
            onClick={offer}
          >
            Allow this account
          </Btn>
        </div>
        {offers.length > 0 && (
          <ul className="mt-4 space-y-2">
            {offers.map((o) => (
              <li
                key={o.toEmail}
                className="flex flex-wrap items-center gap-3 rounded-xl bg-[#faf8fc] px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <b>{o.toEmail}</b> can copy this workspace until it does it
                  once.
                </span>
                <button
                  onClick={async () => {
                    await cancelTransfer(o.toEmail);
                    setOffers((x) => x.filter((y) => y.toEmail !== o.toEmail));
                    toast("Cancelled");
                  }}
                  className="min-h-[36px] rounded-lg px-3 text-red-700 hover:bg-red-50"
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

"use client";

import { pcard, PHead, PHero, PI } from "@/components/portal/layout";
import { usePortal } from "@/components/portal/PortalProvider";
import { useUi } from "@/components/providers/UiProvider";
import { safeUrl } from "@/lib/format";
import { ONB_STAGES } from "@/lib/types";

const TYPE_CHIP: Record<string, string> = { Docmost: "bg-pink-100 text-pink-800", "Google Doc": "bg-sky-100 text-sky-800", Video: "bg-orange-100 text-orange-800", Repo: "bg-slate-200 text-slate-800", "Learning Note": "bg-violet-100 text-violet-800" };

export default function PortalOnboarding() {
  const { view, progress, setProgress, readOnly } = usePortal();
  const { toast } = useUi();
  if (!view) return null;
  const items = view.onboarding;
  if (!items.length)
    return (
      <div className="space-y-5">
        <PHero title="Onboarding" sub="Your first weeks, step by step" />
        <div className={pcard}><p className="text-sm text-slate-500">Nothing here yet. {view.mentorName} hasn&apos;t shared an onboarding checklist.</p></div>
      </div>
    );
  const done = items.filter((o) => o.done).length;
  const stages = ONB_STAGES.filter((s) => items.some((o) => o.stage === s));
  const others = [...new Set(items.map((o) => o.stage))].filter((s) => !(ONB_STAGES as readonly string[]).includes(s));
  const order = [...stages, ...others];
  const now = order.find((s) => items.some((o) => o.stage === s && !o.done));
  const tick = async (id: string, on: boolean) => {
    const o = { ...progress.onboarding };
    if (on) o[id] = true;
    else delete o[id];
    try {
      await setProgress({ ...progress, onboarding: o });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save");
    }
  };

  return (
    <div className="space-y-5">
      <PHero
        title="Onboarding"
        sub="Your first weeks, step by step"
        right={
          <div className="min-w-[240px] rounded-2xl bg-white px-4 py-3">
            <span className="flex justify-between text-sm"><span>Progress</span><b>{done} of {items.length}</b></span>
            <span className="mt-2 block h-2 overflow-hidden rounded-full bg-[#eef2f1]"><span className="block h-full rounded-full bg-green-600" style={{ width: `${Math.round((done / items.length) * 100)}%` }} /></span>
          </div>
        }
      />
      <section aria-label="Stages" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {order.map((s) => {
          const its = items.filter((o) => o.stage === s);
          const d = its.filter((o) => o.done).length;
          const state = d === its.length ? "Done" : s === now ? "Now" : "Next";
          return (
            <div key={s} className={`flex flex-col gap-1 rounded-2xl border px-4 py-3 ${state === "Now" ? "border-teal-300 bg-[#f0fbf8]" : "border-[#e3efec] bg-white"}`}>
              <span className="text-sm text-[#4b4769]">{s}</span>
              <b className="text-xl">{d} / {its.length}</b>
              <span className={`self-start rounded-full px-2 py-0.5 text-[11px] font-semibold ${state === "Done" ? "bg-green-100 text-green-800" : state === "Now" ? "bg-teal-600 text-white" : "bg-[#f1eef6] text-[#4b4769]"}`}>{state}</span>
            </div>
          );
        })}
      </section>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className={`${pcard} min-w-0`}>
          <PHead icon={PI.check} title="Checklist" sub="Tick each item when you finish it. Your mentor sees your ticks." />
          {order.map((s) => {
            const its = items.filter((o) => o.stage === s);
            return (
              <div key={s} className="mt-3 first:mt-0">
                <p className="flex items-center gap-2 border-b border-[#eef2f1] pb-1.5 text-xs font-bold tracking-wider text-[#4b4769]">{s.toUpperCase()}<span className="font-normal text-slate-400">{its.filter((o) => o.done).length} / {its.length}</span></p>
                <ul>
                  {its.map((o) => {
                    const mine = !!progress.onboarding[o.id];
                    const byMentor = o.done && !mine;
                    return (
                      <li key={o.id}>
                        <label className="flex min-h-[46px] items-center gap-3 rounded-lg px-1 hover:bg-[#f6f9f8]">
                          <input type="checkbox" checked={o.done} disabled={readOnly || byMentor} onChange={(e) => tick(o.id, e.target.checked)} className="h-[18px] w-[18px] flex-none accent-teal-600" />
                          <span className={`min-w-0 flex-1 text-sm ${o.done ? "text-slate-400 line-through" : ""}`}>{o.title}</span>
                          {byMentor && <span className="text-[11px] text-slate-400">ticked by mentor</span>}
                          {safeUrl(o.url) && <a href={safeUrl(o.url)} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-xs font-semibold text-teal-700 hover:underline">{o.type || "Open"} ↗</a>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
        <aside className={`${pcard} min-w-0`}>
          <PHead icon={PI.doc} title="Onboarding documents" sub="Read these in order" />
          <ul className="space-y-1.5">
            {items.filter((o) => safeUrl(o.url)).map((o) => (
              <li key={o.id}>
                <a href={safeUrl(o.url)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-[#f6f9f8]">
                  <span className={`w-[76px] flex-none rounded-md py-0.5 text-center text-[11px] font-semibold ${TYPE_CHIP[o.type] ?? "bg-[#f1eef6] text-[#4b4769]"}`}>{o.type || "Link"}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{o.title}</span><span className="text-xs text-slate-500">{o.stage}</span></span>
                  {o.done ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">Done</span> : <span className="text-teal-700">↗</span>}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

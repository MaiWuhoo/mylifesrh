"use client";

import Link from "next/link";

import { usePortal } from "@/components/portal/PortalProvider";
import { useUi } from "@/components/providers/UiProvider";
import { safeUrl, uid } from "@/lib/format";
import type { OwnLink } from "@/lib/types";
import { LinkRow, LinkFormValue, LinkForm, LinksView } from "@/components/links";

export default function PortalLinks() {
  const { view, href, progress, setProgress, readOnly } = usePortal();
  const { openModal, closeModal, toast, confirm } = useUi();
  if (!view) return null;
  const favs = progress.favLinks ?? {};
  const mine = progress.myLinks ?? [];
  const pName = (id: string | null) =>
    id ? view.projects.find((p) => p.id === id)?.name : undefined;

  const rows: LinkRow[] = [
    ...view.links
      .filter((l) => safeUrl(l.url))
      .map((l) => ({
        id: l.id,
        name: l.name,
        url: l.url,
        notes: l.notes,
        group: l.category,
        platform: l.platform || "Website",
        vis: l.selected
          ? { label: "Shared with you", kind: "some" as const }
          : { label: `From ${view.mentorName}`, kind: "shared" as const },
        fav: !!favs[l.id],
        pinned: !!l.pinned,
        canEdit: false,
        tag: pName(l.projectId),
      })),
    ...mine
      .filter((l) => safeUrl(l.url))
      .map((l) => ({
        id: l.id,
        name: l.name,
        url: l.url,
        notes: l.notes,
        group: l.category || "Tools & Workspaces",
        platform: l.platform || "Website",
        vis: { label: "Only me", kind: "private" as const },
        fav: !!favs[l.id],
        pinned: false,
        canEdit: true,
      })),
  ];

  const save = async (p: Partial<typeof progress>, msg?: string) => {
    if (readOnly)
      return toast("Preview only: the intern's own buttons are off.");
    try {
      await setProgress({ ...progress, ...p });
      if (msg) toast(msg);
    } catch {
      toast("Couldn't save. Check your connection and try again.");
    }
  };
  const toOwn = (v: LinkFormValue, id: string): OwnLink => ({
    id,
    name: v.name,
    url: v.url,
    category: v.group,
    platform: v.platform,
    notes: v.notes,
  });
  const remove = async (l: OwnLink) => {
    if (
      !(await confirm(
        <>
          Delete <b>{l.name}</b>?
        </>,
      ))
    )
      return;
    const f = { ...favs };
    delete f[l.id];
    await save(
      { myLinks: mine.filter((x) => x.id !== l.id), favLinks: f },
      "Link deleted",
    );
    closeModal();
  };
  const open = (l?: OwnLink) =>
    openModal(
      <LinkForm
        accent="teal"
        editing={!!l}
        mentorMode={false}
        groups={rows.map((r) => r.group)}
        initial={
          l
            ? {
                name: l.name,
                url: l.url,
                group: l.category,
                platform: l.platform,
                notes: l.notes,
              }
            : { group: "Tools & Workspaces" }
        }
        onCancel={closeModal}
        onDelete={l ? () => remove(l) : undefined}
        onSave={async (v) => {
          if (!l && mine.length >= 100)
            return toast("You can keep up to 100 links.");
          const next = l
            ? mine.map((x) => (x.id === l.id ? toOwn(v, l.id) : x))
            : [...mine, toOwn(v, `own_${uid()}`)];
          await save({ myLinks: next }, l ? "Saved" : "Link added to My Links");
          closeModal();
        }}
      />,
      { title: l ? "Edit Link" : "Add New Link", wide: true },
    );
  const own = (id: string) => mine.find((x) => x.id === id);

  return (
    <LinksView
      accent="teal"
      title="Links"
      sub={
        <>
          Links {view.mentorName} shared with you, plus your own. Project links
          are on{" "}
          <Link
            href={href("/portal/project")}
            className="font-medium text-teal-700 hover:underline"
          >
            My Project
          </Link>
          .
        </>
      }
      pinSub={`Pinned by ${view.mentorName} for quick access.`}
      rows={rows}
      scopes={[
        { key: "all", label: "All Links", test: () => true },
        {
          key: "mine",
          label: "My Links",
          test: (r) => r.vis.kind === "private" || r.fav,
        },
      ]}
      filters={[
        { key: "all", label: "All links", test: () => true },
        {
          key: "shared",
          label: "Shared with me",
          test: (r) => r.vis.kind !== "private",
        },
        {
          key: "private",
          label: "Private",
          test: (r) => r.vis.kind === "private",
        },
        { key: "fav", label: "★ Favorites", test: (r) => r.fav },
      ]}
      emptyText={`No links yet. ${view.mentorName} hasn't shared any, and you can add your own with + New link.`}
      onNew={() => open()}
      onEdit={(r) => {
        const l = own(r.id);
        if (l) open(l);
      }}
      onFav={(r) => save({ favLinks: { ...favs, [r.id]: !r.fav } })}
      onDelete={(r) => {
        const l = own(r.id);
        if (l) remove(l);
      }}
    />
  );
}

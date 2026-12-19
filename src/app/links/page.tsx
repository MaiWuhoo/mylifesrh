"use client";


import { LinkRow, LinkFormValue, LinkForm, LinksView } from "@/components/links";
import { useAuth } from "@/components/providers/AuthProvider";
import { useData } from "@/components/providers/DataProvider";
import { useUi } from "@/components/providers/UiProvider";
import { shortName } from "@/lib/format";
import { normLink } from "@/lib/links";
import { internEmail, mentorDisplayName, sendNotify } from "@/lib/notify";
import type { LinkItem } from "@/lib/types";

export default function LinksPage() {
  const { db, add, patch, del } = useData();
  const { user } = useAuth();
  const { openModal, closeModal, toast, confirm } = useUi();
  const active = db.interns.filter((i) => i.status !== "Completed");
  const internName = (id: string) => {
    const i = db.interns.find((x) => x.id === id);
    return i ? shortName(i) : "";
  };
  const pName = (id: string | null) =>
    id ? db.projects.find((p) => p.id === id)?.name : undefined;

  const rows: LinkRow[] = db.links.map((l) => {
    const n = normLink(l);
    const some = n.internIds.map(internName).filter(Boolean);
    return {
      id: l.id,
      name: l.name,
      url: l.url,
      notes: l.notes ?? "",
      group: n.group,
      platform: n.platform,
      vis:
        n.visibility === "all"
          ? { label: "Shared with interns", kind: "shared" }
          : n.visibility === "selected"
            ? {
                label:
                  some.length === 1
                    ? `Only ${some[0]}`
                    : `${some.length} interns`,
                kind: "some",
              }
            : { label: "Only me", kind: "private" },
      fav: !!l.favorite,
      pinned: !!l.pinned,
      canEdit: true,
      tag: pName(l.projectId),
    };
  });
  const byId = (id: string) => db.links.find((l) => l.id === id);

  const toDoc = (v: LinkFormValue) => ({
    name: v.name,
    url: v.url,
    category: v.group,
    platform: v.platform,
    notes: v.notes,
    visibility: v.visibility,
    internIds: v.visibility === "selected" ? v.internIds : [],
    forInterns: v.visibility !== "private",
    pinned: v.pinned,
  });

  const tell = async (v: LinkFormValue) => {
    const who =
      v.visibility === "all"
        ? active
        : active.filter((i) => v.internIds.includes(i.id));
    const list = who
      .map((i) => ({ i, to: internEmail(i) }))
      .filter((x) => x.to);
    if (!list.length) return "No intern email to send to.";
    let sent = 0,
      note = "";
    for (const { i, to } of list) {
      const r = await sendNotify({
        kind: "link",
        to,
        internName: shortName(i),
        mentorName: mentorDisplayName(user?.name),
        title: v.name,
        description: v.notes,
      });
      if (r.ok) sent++;
      else note = r.message;
    }
    return sent ? `Emailed ${sent} intern${sent === 1 ? "" : "s"}` : note;
  };

  const remove = async (l: LinkItem) => {
    if (
      await confirm(
        <>
          Delete <b>{l.name}</b>?
        </>,
      )
    ) {
      await del("links", l.id);
      closeModal();
      toast("Link deleted");
    }
  };

  const open = (l?: LinkItem) => {
    const n = l ? normLink(l) : null;
    openModal(
      <LinkForm
        accent="pink"
        editing={!!l}
        mentorMode
        interns={active.map((i) => ({ id: i.id, name: shortName(i) }))}
        groups={rows.map((r) => r.group)}
        initial={
          n
            ? {
                name: n.name,
                url: n.url,
                group: n.group,
                platform: n.platform,
                notes: n.notes,
                visibility: n.visibility,
                internIds: n.internIds,
                pinned: !!n.pinned,
              }
            : undefined
        }
        onCancel={closeModal}
        onDelete={l ? () => remove(l) : undefined}
        onSave={async (v, notify) => {
          if (l) await patch("links", l.id, toDoc(v));
          else
            await add("links", {
              ...toDoc(v),
              projectId: null,
              favorite: false,
            });
          closeModal();
          const msg = l ? "Saved" : "Link added";
          toast(notify ? `${msg}. Sending email…` : msg);
          if (notify) toast(await tell(v));
        }}
      />,
      { title: l ? "Edit Link" : "Add New Link", wide: true },
    );
  };

  return (
    <LinksView
      accent="pink"
      title="Links"
      sub="A central place for important resources, documentation, templates and project links."
      pinSub="Quick access to your most used links."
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
          label: "Shared with interns",
          test: (r) => r.vis.kind !== "private",
        },
        {
          key: "private",
          label: "Private",
          test: (r) => r.vis.kind === "private",
        },
        { key: "fav", label: "★ Favorites", test: (r) => r.fav },
      ]}
      emptyText="No links yet. Add your first one with + New link."
      onNew={() => open()}
      onEdit={(r) => {
        const l = byId(r.id);
        if (l) open(l);
      }}
      onFav={(r) => patch("links", r.id, { favorite: !r.fav })}
      onPin={async (r) => {
        await patch("links", r.id, { pinned: !r.pinned });
        toast(r.pinned ? "Unpinned" : "Pinned to quick access");
      }}
      onDelete={(r) => {
        const l = byId(r.id);
        if (l) remove(l);
      }}
    />
  );
}

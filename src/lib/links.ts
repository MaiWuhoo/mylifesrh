import type { LinkItem } from "./types";

/** Default groups on the Links page. You can type a new one in the form. */
export const LINK_GROUPS = [
  "Documentation",
  "Templates",
  "Design Resources",
  "Tools & Workspaces",
  "Environments",
] as const;

export const GROUP_INFO: Record<
  string,
  { desc: string; d: string; cls: string }
> = {
  Documentation: {
    desc: "Project documentation, SOP, and development guidelines.",
    d: "M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z",
    cls: "bg-violet-100 text-violet-700",
  },
  Templates: {
    desc: "Standard templates for documentation and project management.",
    d: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
    cls: "bg-indigo-100 text-indigo-700",
  },
  "Design Resources": {
    desc: "UI/UX resources, design references and project assets.",
    d: "M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-.9-.7-1.2-.7-2 0-.8.7-1.5 1.5-1.5H17a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.5 11.5h.01M10.5 7.5h.01M15.5 8.5h.01",
    cls: "bg-pink-100 text-pink-700",
  },
  "Tools & Workspaces": {
    desc: "Where the team works: code, boards, chat and API collections.",
    d: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z",
    cls: "bg-teal-100 text-teal-700",
  },
  Environments: {
    desc: "Staging and live sites.",
    d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",
    cls: "bg-orange-100 text-orange-700",
  },
};
export const OTHER_GROUP = {
  desc: "",
  d: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  cls: "bg-slate-100 text-slate-700",
};

export const PLATFORMS = [
  "Docmost",
  "Figma",
  "GitLab",
  "GitHub",
  "OpenProject",
  "Postman",
  "Discord",
  "Google Drive",
  "Website",
] as const;
export const PLATFORM_STYLE: Record<string, { short: string; cls: string }> = {
  Docmost: { short: "D", cls: "bg-violet-100 text-violet-700" },
  Figma: { short: "F", cls: "bg-pink-100 text-pink-700" },
  GitLab: { short: "GL", cls: "bg-orange-100 text-orange-700" },
  GitHub: { short: "GH", cls: "bg-slate-200 text-slate-800" },
  OpenProject: { short: "OP", cls: "bg-sky-100 text-sky-700" },
  Postman: { short: "PM", cls: "bg-orange-100 text-orange-700" },
  Discord: { short: "DC", cls: "bg-indigo-100 text-indigo-700" },
  "Google Drive": { short: "G", cls: "bg-blue-100 text-blue-700" },
  Website: { short: "↗", cls: "bg-slate-100 text-slate-700" },
};

/** Works out the platform from the address, or "" when it can't tell. */
export function detectPlatform(url: string) {
  const u = url.toLowerCase();
  if (u.includes("docmost")) return "Docmost";
  if (u.includes("figma.com")) return "Figma";
  if (u.includes("gitlab")) return "GitLab";
  if (u.includes("github.com")) return "GitHub";
  if (u.includes("openproject")) return "OpenProject";
  if (u.includes("postman")) return "Postman";
  if (u.includes("discord")) return "Discord";
  if (u.includes("docs.google") || u.includes("drive.google"))
    return "Google Drive";
  return "";
}

/** Old categories (before the redesign) → group and platform. */
const LEGACY: Record<string, [string, string]> = {
  Docmost: ["Documentation", "Docmost"],
  Discord: ["Tools & Workspaces", "Discord"],
  Repo: ["Tools & Workspaces", ""],
  Staging: ["Environments", "Website"],
  Production: ["Environments", "Website"],
  Other: ["Tools & Workspaces", ""],
};

export type Visibility = "private" | "all" | "selected";

/** Fills in the new fields for links saved before the redesign. */
export function normLink(l: LinkItem) {
  const old = LEGACY[l.category];
  const group = old ? old[0] : l.category || "Tools & Workspaces";
  const platform =
    l.platform || (old && old[1]) || detectPlatform(l.url) || "Website";
  const visibility: Visibility =
    l.visibility ?? (l.forInterns ? "all" : "private");
  return { ...l, group, platform, visibility, internIds: l.internIds ?? [] };
}
export type NormLink = ReturnType<typeof normLink>;

/** Can this intern see the link? */
export function sharedWith(l: LinkItem, internId: string) {
  const n = normLink(l);
  return (
    n.visibility === "all" ||
    (n.visibility === "selected" && n.internIds.includes(internId))
  );
}

/** Groups in the usual order, then any you added. */
export function orderGroups(names: string[]) {
  const set = new Set(names);
  const known = LINK_GROUPS.filter((g) => set.has(g));
  const extra = [...set]
    .filter((g) => !(LINK_GROUPS as readonly string[]).includes(g))
    .sort();
  return [...known, ...extra];
}

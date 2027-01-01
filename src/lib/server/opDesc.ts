/** How much of an OpenProject description is your own words, not the template. */
const ENT: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
  "#39": "'",
};
/** A line as plain words: no markdown, HTML, checkboxes or <placeholders>. */
const norm = (l: string) =>
  l
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENT[e])
    .replace(/\\([<>[\]()*_#-])/g, "$1")
    .replace(/<[^<>\n]{1,120}>/g, " ") // tags and <placeholders>
    .replace(/\[[ xX]?\]|[✅☑✔️☐⬜]/gu, " ")
    .replace(/!?\[([^\]]*)\]\(([^)]*)\)/g, "$1 $2")
    .replace(/^\s*(#{1,6}|[-*+>]|\d+[.)])\s+/, "")
    .replace(/[*_`~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const isHeading = (l: string) =>
  /^\s*#{1,6}\s+\S/.test(l) ||
  /^\s*(\*\*|__)[^*_]{2,60}(\*\*|__)\s*:?\s*$/.test(l);

type Parsed = { lines: { h: string; t: string }[]; heads: string[] };
/** Splits a description into lines under their heading. Table cells become lines. */
function parse(raw: string): Parsed {
  const lines: Parsed["lines"] = [];
  const heads: string[] = [];
  let h = "";
  const src = raw.replace(/<\/(td|th|p|li|tr|div|h\d)>|<br\s*\/?>/gi, "\n");
  for (const l of src.split(/\r?\n/)) {
    if (isHeading(l)) {
      h = norm(l).replace(/:$/, "").slice(0, 60);
      if (h) heads.push(h);
      continue;
    }
    const t = norm(l);
    if (t.length >= 2) lines.push({ h, t });
  }
  return { lines, heads };
}

/**
 * Your own words in each description, not counting the template: a line that
 * shows up in many of your work packages (a heading, "Purpose:", "Task done",
 * the Progress table's header) is the template; the rest is what you wrote.
 */
export function describe(all: { id: number; raw: string }[]) {
  const parsed = new Map(all.map((w) => [w.id, parse(w.raw)]));
  const withText = [...parsed.values()].filter((p) => p.lines.length);
  const seen = new Map<string, number>();
  for (const p of withText)
    for (const t of new Set(p.lines.map((l) => l.t)))
      seen.set(t, (seen.get(t) ?? 0) + 1);
  const min = Math.max(3, Math.ceil(withText.length * 0.2));
  const tpl = new Set([...seen].filter(([, n]) => n >= min).map(([t]) => t));
  return (id: number) => {
    const p = parsed.get(id)!;
    const own = p.lines.filter((l) => !tpl.has(l.t));
    const text = own.map((l) => l.t).join(" ");
    const template = p.lines.length > 0 && own.length < p.lines.length;
    const sections =
      p.heads.length >= 2
        ? [...new Set(p.heads)].map((h) => ({
            h,
            filled: own.some(
              (l) => l.h === h && l.t.replace(/[^a-z0-9]/g, "").length >= 3,
            ),
          }))
        : undefined;
    return {
      descLen: text.length,
      descPreview: text.slice(0, 40),
      template,
      sections,
    };
  };
}

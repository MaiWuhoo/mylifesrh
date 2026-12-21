// Tiny, safe markdown subset: ### headings, - lists, **bold**, `code`, ```blocks```, [text](https://...).
// Everything is HTML-escaped first, so user text can never inject markup.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const inline = (s: string) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    // bare links become clickable too (not the ones already inside a link above)
    .replace(/(^|[\s(])(https?:\/\/[^\s<]+?)(?=[.,;:!?)]*(?:\s|$|<))/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');

export function renderMarkdown(src: string) {
  return String(src || "")
    .split("```")
    .map((part, i) => {
      if (i % 2) return `<pre><code>${esc(part.replace(/^[a-z]*\n/, ""))}</code></pre>`;
      let out = "";
      let list = false;
      for (const line of part.split("\n")) {
        if (/^- /.test(line)) {
          if (!list) { out += "<ul>"; list = true; }
          out += `<li>${inline(line.slice(2))}</li>`;
          continue;
        }
        if (list) { out += "</ul>"; list = false; }
        if (/^#{1,3} /.test(line)) out += `<h3>${inline(line.replace(/^#+ /, ""))}</h3>`;
        else if (line.trim()) out += `<p>${inline(line)}</p>`;
      }
      return out + (list ? "</ul>" : "");
    })
    .join("");
}

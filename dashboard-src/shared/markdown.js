// The subset of Markdown a page formats (docs/specs/story-window-checks.md, value 4; #1186): headings, lists, tables, bold, code and
// https: links. Pure: plain data, never an HTML string, so any HTML in the text stays text. Template comments are left out.
const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
const divider = (line) => line.includes("|") && cells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
const ITEM = /^\s*(?:[-*+] |\d+[.)] )/;
const fence = (line) => /^\s*(`{3,}|~{3,})/.exec(line);
/** A GitHub address the page may link to, else null. No address stands in the built script */
export const githubLink = (url) => { try { const at = new URL(url); return at.protocol === "https:" && at.host === "github.com" ? url : null; } catch { return null; } };

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>()`]*[^\s<>()`.,;:!?'"])/;

/** A line's parts: a string, { code }, { bold: parts } or { href, text } */
export function inline(text) {
  return String(text).split(INLINE).map((part, at) => {
    if (at % 2 === 0) return part;
    if (part[0] === "`") return { code: part.slice(1, -1) };
    if (part[0] === "*") return { bold: inline(part.slice(2, -2)) };
    const link = /^\[([^\]]+)\]\((.+)\)$/.exec(part);
    return link ? { text: link[1], href: link[2] } : { text: part, href: part };
  }).filter((part) => part !== "");
}

export function blocks(text) {
  const lines = String(text ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/\r\n?/g, "\n").split("\n"), out = [];
  for (let at = 0; at < lines.length;) {
    const line = lines[at], code = fence(line), heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (!line.trim()) { at++; continue; }
    if (code) {
      const body = [];
      for (at++; at < lines.length && !(fence(lines[at])?.[1][0] === code[1][0] && fence(lines[at])[1].length >= code[1].length); at++) body.push(lines[at]);
      at++;
      out.push({ type: "code", text: body.join("\n") });
    } else if (heading) {
      out.push({ type: "h", level: heading[1].length, text: heading[2] });
      at++;
    } else if (at + 1 < lines.length && divider(lines[at + 1])) {
      const rows = [];
      for (at += 2; at < lines.length && lines[at].trim() && lines[at].includes("|"); at++) rows.push(cells(lines[at]));
      out.push({ type: "table", head: cells(line), rows });
    } else if (ITEM.test(line)) {
      const tag = /^\s*\d/.test(line) ? "ol" : "ul", items = [];
      while (at < lines.length && ITEM.test(lines[at]) && (/^\s*\d/.test(lines[at]) ? "ol" : "ul") === tag) items.push(lines[at++].replace(ITEM, ""));
      out.push({ type: tag, items });
    } else {
      const body = [line];
      for (at++; at < lines.length && lines[at].trim() && !fence(lines[at]) && !/^#{1,6}\s/.test(lines[at]) && !ITEM.test(lines[at]) && !divider(lines[at + 1] || ""); at++) body.push(lines[at]);
      out.push({ type: "p", text: body.join("\n") });
    }
  }
  return out;
}

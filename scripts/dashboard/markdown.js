// Minimal block Markdown for local reports. No raw HTML, links or images; every text passes through esc.
const { esc } = require("./html");
const inline = (text) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
const divider = (line) => line.includes("|") && cells(line).every((cell) => /^:?-{3,}:?$/.test(cell));
const listRow = (line) => /^\s*(?:[-*+] |\d+[.)] )/.test(line);
const fence = (line) => /^\s*(`{3,}|~{3,})/.exec(line);

function renderMarkdown(text) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n"), out = [];
  for (let at = 0; at < lines.length;) {
    const line = lines[at];
    if (!line.trim()) { at++; continue; }
    const code = fence(line), heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (code) {
      const body = [];
      at++;
      while (at < lines.length && !(fence(lines[at])?.[1][0] === code[1][0] && fence(lines[at])[1].length >= code[1].length)) body.push(lines[at++]);
      if (at < lines.length) at++;
      out.push(`<pre><code>${esc(body.join("\n"))}</code></pre>`);
    } else if (heading) {
      out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
      at++;
    } else if (at + 1 < lines.length && divider(lines[at + 1])) {
      const head = cells(line).map((cell) => `<th>${inline(cell)}</th>`).join("");
      const rows = [];
      at += 2;
      while (at < lines.length && lines[at].trim() && lines[at].includes("|")) rows.push(`<tr>${cells(lines[at++]).map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`);
      out.push(`<table><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table>`);
    } else if (listRow(line)) {
      const tag = /^\s*\d/.test(line) ? "ol" : "ul", rows = [];
      while (at < lines.length && listRow(lines[at]) && (/^\s*\d/.test(lines[at]) ? "ol" : "ul") === tag)
        rows.push(`<li>${inline(lines[at++].replace(/^\s*(?:[-*+] |\d+[.)] )/, ""))}</li>`);
      out.push(`<${tag}>${rows.join("")}</${tag}>`);
    } else {
      const body = [line];
      at++;
      while (at < lines.length && lines[at].trim() && !fence(lines[at]) && !/^#{1,6}\s/.test(lines[at]) && !listRow(lines[at]) && !divider(lines[at + 1] || "")) body.push(lines[at++]);
      out.push(`<p>${inline(body.join("\n"))}</p>`);
    }
  }
  return out.join("\n");
}

module.exports = { renderMarkdown };

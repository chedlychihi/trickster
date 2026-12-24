// Formatted text as page nodes (markdown.js): details, long history texts, documents.
import { blocks, inline } from "./markdown.js";

/** "#<id>" of a known story opens it */
const linked = (text, known) => !known?.length ? text : text.split(/(#\d+\b)/).map((part, n) => n % 2 && known.includes(Number(part.slice(1)))
  ? <a key={n} class="lk" href={`/story/${part.slice(1)}`}>{part}</a> : part);
const nodes = (parts, known) => parts.map((part, n) => typeof part === "string" ? linked(part, known)
  : part.code !== undefined ? <code key={n}>{part.code}</code>
  : part.bold ? <strong key={n}>{nodes(part.bold, known)}</strong>
  : <a key={n} class="lk" href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>);

export function Markdown({ text, known }) {
  const line = (one) => nodes(inline(one), known);
  return <div class="md">{blocks(text).map((block, n) => {
    if (block.type === "h") { const H = `h${Math.min(6, block.level + 2)}`; return <H key={n}>{line(block.text)}</H>; }
    if (block.type === "code") return <pre key={n}><code>{block.text}</code></pre>;
    if (block.type === "table") return <div class="md-table" key={n}><table>
      <thead><tr>{block.head.map((cell, i) => <th key={i}>{line(cell)}</th>)}</tr></thead>
      <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, i) => <td key={i}>{line(cell)}</td>)}</tr>)}</tbody></table></div>;
    if (block.type === "ul" || block.type === "ol") { const List = block.type; return <List key={n}>{block.items.map((item, i) => <li key={i}>{line(item)}</li>)}</List>; }
    return <p key={n}>{line(block.text)}</p>;
  })}</div>;
}

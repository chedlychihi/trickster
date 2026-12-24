// Formatted text as page nodes (markdown.js): details, long history texts, documents.
import { blocks, inline } from "./markdown.js";

const nodes = (parts) => parts.map((part, n) => typeof part === "string" ? part
  : part.code !== undefined ? <code key={n}>{part.code}</code>
  : part.bold ? <strong key={n}>{nodes(part.bold)}</strong>
  : <a key={n} class="lk" href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>);
const line = (text) => nodes(inline(text));

export function Markdown({ text }) {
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

// The one job card shape (docs/specs/job-cards-good-enough-for-agents.md, "Card shape"): three brief lines, then the
// steps table, `Know this` and the risk table. It fails closed: a line, row or table it cannot read is named, never
// read shifted or skipped. Fenced text is not read. Tests: test/unit/card-shape.test.js.
const BRIEF = ["Goal", "Why now", "Done when"];
const KNOW = ["Spec", "Reuse", "Traps", "Don't touch", "Work in", "Also run", "Targets", "Probe"];
const RISKS = ["crash halfway", "stale state", "two at once", "a resumed agent", "a manual change", "First real run"];
const TABLES = [
  { kind: "steps", header: ["#", "change", "file", "test"], label: "steps" },
  { kind: "know", header: ["know this", ""], label: "Know this", rows: KNOW },
  { kind: "risk", header: ["can fail", "test"], label: "risk", rows: RISKS },
];

const plain = (name) => name.replace(/[’‘]/g, "'").toLowerCase();
const cellsOf = (line) => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
/** Every backticked span of a File cell is a path, folder or glob; a span of more words (a command, a note) gives each of
 *  its path words, so a guarded file in it is never missed */
const fileCell = (cell) => [...cell.matchAll(/`([^`]+)`/g)].flatMap((one) => {
  const words = one[1].replace(/\(new\)/g, " ").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.filter((word) => /[\\/]|[\w-]\.[a-z0-9]{1,6}$/i.test(word) && !word.startsWith("-")) : words)
    .map((word) => word.replace(/\\/g, "/").replace(/^\.\//, ""));
});

/** The card's lines with fenced blocks blanked */
function unfenced(text) {
  let fence = null;
  return String(text ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n").map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) { if (mark?.startsWith(fence) && line.trim() === mark) fence = null; return ""; }
    if (mark) { fence = mark; return ""; }
    return line;
  });
}

/** → { brief, steps, know, risk, problems }; a table the card lacks is null */
function parse(text) {
  const lines = unfenced(text);
  const card = { brief: {}, steps: null, know: null, risk: null, problems: [] };
  const tables = [];
  let open = false, after = null;
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      if (!open) tables.push([]);
      tables.at(-1).push(line);
      open = true;
      continue;
    }
    open = false;
    if (tables.length) continue; // the brief comes before the first table
    if (after && /^\s+\S/.test(line)) { card.problems.push(`a continued "${after}" line: "${line.trim()}"`); continue; }
    const found = /^(Goal|Why now|Done when)(?![\w-])[ \t]*(.*)$/.exec(line);
    after = found ? found[1] : null;
    if (!found) continue;
    if (found[1] in card.brief) card.problems.push(`a second "${found[1]}" line`);
    card.brief[found[1]] = found[2].trim();
  }
  for (const [head, separator, ...rows] of tables) {
    const header = cellsOf(head).map(plain);
    const table = TABLES.find((one) => one.header.length === header.length && one.header.every((cell, at) => cell === header[at]));
    if (!table) { card.problems.push(`unknown table "${cellsOf(head).join(" | ")}"`); continue; }
    if (card[table.kind]) { card.problems.push(`a second ${table.label} table`); continue; }
    if (!/^\s*\|?[\s:|-]*-[\s:|-]*$/.test(separator || "")) card.problems.push(`${table.label} table without its |---| line`);
    card[table.kind] = table.rows ? {} : [];
    for (const row of rows) {
      const cells = cellsOf(row);
      if (cells.length !== table.header.length) { card.problems.push(`${table.label} row with ${cells.length} cells: "${row.trim()}"`); continue; }
      if (!table.rows) {
        const [n, change, file, test] = cells;
        card.steps.push({ n, change, file, test, files: fileCell(file) });
        continue;
      }
      const name = table.rows.find((one) => plain(one) === plain(cells[0]));
      if (!name) card.problems.push(`unknown ${table.label} row "${cells[0]}"`);
      else if (name in card[table.kind]) card.problems.push(`a second ${table.label} row "${name}"`);
      else card[table.kind][name] = cells[1];
    }
  }
  return card;
}

/** A Test cell that says something: not empty, and `none` only with its reason */
const answered = (cell) => Boolean(cell) && (!/^none\b/i.test(cell) || /^none:\s*\S/i.test(cell));

/** The names of what the card lacks or cannot be read; a Codex card needs no `Work in` */
function gaps(card, who) {
  const missing = [...BRIEF.filter((name) => !card.brief[name]), ...card.problems];
  if (!card.steps) missing.push("the steps table (| # | Change | File | Test |)");
  else if (!card.steps.length) missing.push("a step row");
  (card.steps || []).forEach((step, at) => {
    if (!step.files.length) missing.push(`step ${at + 1} File (a backticked path)`);
    if (!answered(step.test)) missing.push(`step ${at + 1} Test (a test, or "none: <why>")`);
  });
  if (who !== "codex" && !card.know?.["Work in"]) missing.push("Work in");
  return missing;
}

module.exports = { parse, gaps, answered };

// The one job card shape (docs/specs/job-cards-good-enough-for-agents.md, "Card shape"): three brief lines, then the
// steps table, `Know this` and the risk table. It fails closed: a line, row or table it cannot read is named, never
// read shifted or skipped. Fenced text is not read. Tests: test/unit/card-shape.test.js.
const path = require("node:path");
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
// The one path cleaner, for this parser and cards.js
const cleanPath = (word) => word.replace(/^["'(]+|["'),:;]+$/g, "").replace(/^[[<]["']?(.*?)["']?[\]>]$/, "$1").replace(/(?<=\w)\.+$/, "").replace(/\\/g, "/").replace(/^\.\//, "");
// A file name in a card line: a word with a slash or an extension (not a flag, not a URL)
const looksLikePath = (word) => !word.startsWith("-") && (word.includes("/") || /[\w-]\.[a-z0-9]{1,6}$/i.test(word)) && !/^https?:/.test(word);
// `a.js:102`, `:12-20`: a line suffix is no part of the path (#1172); a File cell still names it
const unlined = (word) => cleanPath(word).replace(/:\d+(?:-\d+)?$/, "");
const pathWords = (text) => String(text).split(/[\s,;]+/).map(unlined)
  .filter((word) => word && looksLikePath(word) && !/^[<{]/.test(word));
const fileLike = (word) => looksLikePath(word) || /^\.[\w-]|^(Docker|Make|Jenkins|Proc|Gem|Rake|Vagrant|Brew)file$/.test(word); // a File cell also names dot files and bare root files
const bareFile = (word) => fileLike(unlined(word));

// The characters of a File word: letters of any language, digits, what paths hold and trickster's globs (`*`, `**`)
const PLAIN = /^[\p{L}\p{M}\p{N}_.\-/*@+~$]*$/u;
const CLASS = /[\p{L}\p{N}_*]\[|\][\p{L}\p{N}_*]/u; // `[r]oute.js`: brackets inside a name, no `[id]` part

/** Every backticked span of a File cell is a path, folder, glob or a list of them; a span of more words (a command, a note)
 *  gives each of its path words. What cannot be read is named, and still counts as a file, so no guarded one is missed. */
function fileCell(cell, step, problems) {
  const say = (what) => problems.push(`step ${step} File ${what}: "${cell}"`);
  const seen = cell.replace(/\p{Cf}/gu, "");
  if (seen !== cell) say("holds an invisible character");
  const bare = seen.replace(/\(new\)/g, " ");
  const spans = [...bare.matchAll(/`([^`]+)`/g)].map((one) => one[1]);
  if (spans.some((span) => /[{}]/.test(span))) say("holds a brace (name each file)");
  const inside = spans.flatMap((span) => span.replace(/\{[^{}]*\}/g, "*").split(/[,;]+/).flatMap((item) => {
    const words = item.split(/\s+/).map(cleanPath).filter(Boolean);
    if (words.length < 2) return words;
    const left = words.filter((word) => !word.startsWith("-") && !bareFile(word));
    if (left.length) say(`leaves out ${left.join(" ")}`);
    return words.filter((word) => !word.startsWith("-") && bareFile(word));
  }));
  // outside backticks only list words and a note in brackets without a path are read past; anything else is named
  const prose = /^(v?[\d.]+(\/v?[\d.]+)*|and\/or|e\.g|i\.e)$/i; // looks like a path, is none
  const outside = bare.replace(/`[^`]+`/g, " ")
    .replace(/\([^()`]*\)/g, (note) => (note.slice(1, -1).split(/[\s,;]+/).map(unlined).some((word) => !prose.test(word) && fileLike(word)) ? note : " "))
    .split(/[\s,;+&]+/).filter((word) => word && word !== "and");
  if (outside.length) say(`has text outside backticks (${outside.join(" ")})`);
  return [...inside, ...outside.map((word) => unlined(word.replace(/^[`*]+|[`*.]+$/g, ""))).filter(fileLike)].flatMap((word) => {
    let plain = word;
    if (!PLAIN.test(word.replace(/\([^()/]+\)|\[\[?[^[\]/]+\]?\]/g, "")) || CLASS.test(word)) { // (group) and [id] folders are part of a name
      say(`holds "${word}", not a plain path or glob`);
      plain = word.split(/[:#?(]/)[0];
    }
    if (!plain) return [];
    const file = path.posix.normalize(plain);
    if (file === ".") { say("holds a lone dot (name each file or folder)"); return []; }
    if (/^(\/|[a-z]:|\.\.(\/|$))/i.test(file)) say("leaves the repository");
    return [file.replace(/^\/+/, "")];
  });
}

/** The card's lines with fenced blocks blanked; `unclosed`: a fence hides the rest of the card */
function unfenced(text) {
  let fence = null;
  const lines = String(text ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n").map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) { if (mark?.startsWith(fence) && line.trim() === mark) fence = null; return ""; }
    if (mark) { fence = mark; return ""; }
    return line;
  });
  return { lines, unclosed: Boolean(fence) };
}

/** → { brief, steps, know, risk, problems }; a table the card lacks is null */
function parse(text) {
  const { lines, unclosed } = unfenced(text);
  const card = { brief: {}, steps: null, know: null, risk: null, problems: unclosed ? ["a code fence that is never closed"] : [] };
  const tables = [];
  let open = false, after = null;
  const stray = [];
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      if (!open) tables.push([]);
      tables.at(-1).push(line);
      open = true;
      continue;
    }
    if (tables.length) { // the brief comes before the first table; after it, only tables
      if (!line.trim()) { open = false; continue; }
      card.problems.push(`a line after the first table that is not a table row: "${line.trim()}"`);
      if (open && /(?<!\\)\|/.test(line)) tables.at(-1).push(line); // a row without its leading "|" is still read
      else open = false;
      continue;
    }
    open = false;
    if (after && /^\s+\S/.test(line)) { card.problems.push(`a continued "${after}" line: "${line.trim()}"`); continue; }
    const found = /^(Goal|Why now|Done when)(?![\w-])[ \t]*(.*)$/.exec(line);
    after = found ? found[1] : null;
    if (!found) { if (line.trim() && !/^\s*#/.test(line)) stray.push(`a line before the first table that is no brief line: "${line.trim()}"`); continue; }
    if (found[1] in card.brief) card.problems.push(`a second "${found[1]}" line`);
    card.brief[found[1]] = found[2].trim();
  }
  if (tables.length) card.problems.push(...stray); // a card with no table is an old one, not one stray line each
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
        card.steps.push({ n, change, file, test, files: fileCell(file, card.steps.length + 1, card.problems) });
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

module.exports = { parse, gaps, answered, pathWords };

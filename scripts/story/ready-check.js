// The ready check (values 3 and 4, story #987): what would stop a build, listed at once for a spec
// not agreed yet: its `## Parts` sheet against `partItems`, a screen spec's confirmed Targets, its `States:` line and what its
// `Way:` asks for (#1181, rule component-sheet); lane approval and Codex as warnings. spec-ready.js calls it. Tests: test/story/ready-check.test.js.
const { spawnSync } = require("node:child_process");
const Cards = require("./cards");

/** The folder of the worktree that has `branch` checked out, or null */
function worktreeOf(root, branch) {
  const listed = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout || "";
  return [...listed.replace(/\r/g, "").matchAll(/^worktree (.+)\n(?:HEAD .+\n)?branch refs\/heads\/(.+)$/gm)].find((one) => one[2] === branch)?.[1] ?? null;
}

/** The first table of the section as [{ line, cells }]; a later table is no part of the sheet */
function firstTable(body) {
  const table = /(?:^[^\S\n]*\|.*(?:\n|$))+/m.exec(String(body ?? "").replace(/\r/g, ""))?.[0].trim().split("\n") ?? [];
  return table.map(rowOf);
}
const rowOf = (text) => ({ line: text.trim(), cells: text.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim()) });
const fits = ({ cells }) => cells.length === 3 && /^\d+$/.test(cells[2]);

/** The rows of `| Part | One concern | Build items |` as [{ part, concern, items }]; null when there is no such table or a row is unreadable */
function partsOf(body) {
  const [head, rule, ...parts] = firstTable(body);
  if (head?.cells.join("|").toLowerCase() !== "part|one concern|build items" || !rule?.cells.every((cell) => /^:?-+:?$/.test(cell)) || !parts.length) return null;
  if (!parts.every(fits)) return null;
  return parts.map(({ cells: [part, concern, items] }) => ({ part, concern, items: Number(items) }));
}

const SPLIT_ITEMS = 8; // story #1164 R4: over this many build items in all, a split into parts is suggested

/** The suggestion to split into parts (never a refusal): over SPLIT_ITEMS build items under 2 part rows, or a `Split: suggested, <why>` line; else null */
function splitLine({ text }) {
  const body = require("./spec-ready").sectionOf(text, "Parts");
  const why = /^Split: suggested, (.+)$/m.exec(body ?? "")?.[1].trim();
  const rows = partsOf(body) || [];
  const total = rows.reduce((sum, row) => sum + row.items, 0);
  return why ? `suggest: split into parts (${why})` : rows.length < 2 && total > SPLIT_ITEMS ? `suggest: split into parts (${total} build items, over ${SPLIT_ITEMS})` : null;
}

/** The clone's `partItems` or `partLines`; a config with no readable work table: the default */
function limitOf(store, key) {
  const fallback = require("../lib/config-work").DEFAULTS.profiles.normal[key];
  try { return require("../lib/workflow-mode").profileOf(store.root, store.config)[key] ?? fallback; } catch { return fallback; }
}

/** #1181: what a screen spec with Targets still lacks: the bad days its drawing shows, and the parts its way asks for */
function designStops(config, text) {
  const targets = config.ui ? require("./draft-read").targetPictures(text) : [];
  if (!targets.length) return [];
  const stops = [];
  const line = /^States:([^\n]*(?:\n[ \t]+[^\n]+)*)/m.exec(text)?.[1].replace(/`/g, "") ?? "";
  const states = /^\s*full\s+(.+?\.png)\s*;\s*empty\s+(.+?\.png|none:\s*[^;\s][^;]*?)\s*;\s*narrow\s+(.+?\.png|none:\s*\S[\s\S]*?)\s*$/.exec(line);
  const known = (name) => name.startsWith("none:") || targets.some((one) => one === name || (/^-\d+\.png$/.test(name) && one.endsWith(name)));
  const sheets = (part) => (part.startsWith("none:") ? [part] : part.split(",").map((one) => one.trim()));
  if (!states || !states.slice(1).flatMap(sheets).every(known)) stops.push('a screen spec needs a "States: full <pictures>; empty <pictures>|none: <reason>; narrow <picture>|none: <reason>" line, several sheets separated by commas, each one of "Targets:"');
  const way = config.ui.uxReviewer === false ? null : /^Way:\s*(long|short)\b/m.exec(text)?.[1];
  if (!way) return stops;
  const { sectionOf } = require("./spec-ready");
  if (way === "long") for (const name of ["Screen brief", "Content"]) if (!sectionOf(text, name)?.trim()) stops.push(`Way: long needs a "## ${name}" section`);
  // #1187: the list of parts, one word before each (rule screen-look); the layout note says what no section sheet shows
  if (way === "long" && !sectionOf(text, "Layout note")?.trim()) stops.push('Way: long needs a "## Layout note" section (order, width, scrolls, folds, space; or "the accepted page")');
  const listed = /^Components:([^\n]*(?:\n[ \t]+[^\n]+)*)/m.exec(text)?.[1].replace(/`/g, "").trim();
  if (!listed) stops.push(`Way: ${way} needs a "Components:" line (same|variant|new <name> <picture>@<sha7>; …, or none: <reason>)`);
  else if (!/^none:/.test(listed)) {
    const wordless = listed.split(";").map((one) => one.trim()).filter((one) => one && !/^(same|variant|new)\s/.test(one));
    if (wordless.length) stops.push(`"Components:" entries start with same, variant or new: ${wordless.map((one) => one.split(/\s/)[0]).join(", ")}`);
  }
  return stops;
}

/** #1345: the audit's template problems of this spec, told before the yes instead of at the ship; own templates from its branch */
function templateLines(store, text, branch, file) {
  const { templateProblems, templatesOf } = require("../audit/doc-templates");
  let specCases;
  try { specCases = require("../lib/workflow-mode").profileOf(store.root, store.config).specCases; } catch { specCases = undefined; } // unreadable work table: block
  return templateProblems({ [file]: text }, templatesOf(worktreeOf(store.root, branch) || store.root), { specCases });
}

/** → { stops, warns } as lines without the story; `text` is the spec on `branch` */
function check(store, { text, parts, touches, branch, ref, file, fetch = false }) {
  const { config } = store;
  const limit = limitOf(store, "partItems");
  const stops = [], warns = [];
  for (const problem of templateLines(store, text, branch, file)) (problem.level === "warning" ? warns : stops).push(problem.text);
  if (limit) {
    const rows = partsOf(parts);
    const bad = !rows && firstTable(parts).slice(2).find((row) => !fits(row));
    if (!rows) stops.push(`no readable "## Parts" table (| Part | One concern | Build items |, a whole number of items per row)${bad ? `: the row "${bad.line.slice(0, 80)}" does not fit` : ""}`);
    // a row after a blank line, a text line or in a second table is not counted: named, never dropped
    const loose = rows && String(parts).split("\n").filter((line) => /^\s*\|/.test(line)).slice(rows.length + 2).map(rowOf).find(({ cells }) => cells.length >= 3 && /\d/.test(cells.at(-1)));
    if (loose) stops.push(`"## Parts": the row "${loose.line.slice(0, 80)}" is outside the first table, so it is not counted: move it into that table`);
    if (rows) for (const one of rows) if (one.items > limit) stops.push(`Part ${one.part} has ${one.items} build items, over partItems ${limit}: split it`);
  }
  // #1427: a big estimate with under two part rows; read from the Build items line only
  const max = limitOf(store, "partLines");
  const lines = Number(/^\*\*Build items\*\*:.*\babout (\d+) code lines/m.exec(text)?.[1] ?? 0);
  if (max && lines > max && (partsOf(parts)?.length ?? 0) < 2) warns.push(`about ${lines} code lines, over ${max}: propose parts, one "## Parts" row per part`);
  const files = Cards.pathsIn(touches);
  const { isScreenChange, readTargets } = require("../lib/ui-targets");
  if (isScreenChange(files, config)) {
    const { reason } = readTargets(text, worktreeOf(store.root, branch) || store.root, { spec: file, fetch }); // the pictures are on the story's branch
    if (reason) stops.push(`a screen change needs an owner-confirmed "Targets:" line: ${reason}`);
  }
  const probe = require("./probe-section").bodyOf(text, require("./probe-section").HEADING);
  if (probe.starts && !probe.body.some((line) => line.startsWith("Loop:"))) stops.push('the "## Design probe" section needs a "Loop: <what opens it, what closes it, who notices when it stays open>" row, or "Loop: none: <reason>"');
  stops.push(...designStops(config, text));
  // #1208: the old tests the spec's "Gone or changed" entries hit, at the spec branch's commit
  const items = (partsOf(parts) || []).reduce((sum, row) => sum + row.items, 0);
  stops.push(...require("../checks/old-tests").specStops(store.root, { text, ref, file, items }));
  if (!files.length) return { stops, warns };
  const { refusal } = require("../lanes/approval");
  const trust = require("../lib/main-checkout").trustDir(store.root);
  const unapproved = require("../lanes/plan").makePlan(config, files, { baseConfig: config }).lanes.filter((lane) => refusal(trust, lane.command, config.env?.pass, store.root, lane.testGlob) !== null);
  if (unapproved.length) warns.push(`lanes not approved in this clone: ${unapproved.map((lane) => lane.name).join(", ")}`);
  const kind = require("../codex/kinds").kindOf(files, config, store.root);
  if (kind.never) warns.push(`Codex will not take this ${kind.kind} job (${kind.setting})`);
  return { stops, warns };
}

module.exports = { check, partsOf, worktreeOf, splitLine, SPLIT_ITEMS };

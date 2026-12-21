// The ready check (values 3 and 4, story #987): what would stop a build, listed at once for a spec
// not agreed yet: its `## Parts` sheet against `partItems`, a screen spec's confirmed Targets; lane approval and Codex as
// warnings. spec-ready.js calls it. Tests: test/journeys/ready-check.test.js.
const { spawnSync } = require("node:child_process");
const Cards = require("./cards");

/** The folder of the worktree that has `branch` checked out, or null */
function worktreeOf(root, branch) {
  const listed = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout || "";
  return [...listed.replace(/\r/g, "").matchAll(/^worktree (.+)\n(?:HEAD .+\n)?branch refs\/heads\/(.+)$/gm)].find((one) => one[2] === branch)?.[1] ?? null;
}

/** The rows of `| Part | One concern | Build items |` as [{ part, concern, items }]; null when there is no such table or a row is unreadable */
function partsOf(body) {
  const rows = String(body ?? "").split("\n").map((line) => line.trim()).filter((line) => line.startsWith("|"))
    .map((line) => line.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim()));
  const [head, rule, ...parts] = rows;
  if (head?.join("|").toLowerCase() !== "part|one concern|build items" || !rule?.every((cell) => /^:?-+:?$/.test(cell)) || !parts.length) return null;
  if (!parts.every((row) => row.length === 3 && /^\d+$/.test(row[2]))) return null;
  return parts.map(([part, concern, items]) => ({ part, concern, items: Number(items) }));
}

const SPLIT_ITEMS = 8; // story #1164 R4: over this many build items in all, a split into part PRs is suggested

/** The suggestion to split into part PRs (never a refusal): over SPLIT_ITEMS build items in total, or a `Split: suggested, <why>` line; else null */
function splitLine({ text }) {
  const body = require("./spec-ready").sectionOf(text, "Parts");
  const why = /^Split: suggested, (.+)$/m.exec(body ?? "")?.[1].trim();
  const total = (partsOf(body) || []).reduce((sum, row) => sum + row.items, 0);
  return why ? `suggest: split into part PRs (${why})` : total > SPLIT_ITEMS ? `suggest: split into part PRs (${total} build items, over ${SPLIT_ITEMS})` : null;
}

/** The clone's partItems; a config with no readable work table: the default */
function limitOf(store) {
  const fallback = require("../lib/config-work").DEFAULTS.profiles.normal.partItems;
  try { return require("../lib/workflow-mode").profileOf(store.root, store.config).partItems ?? fallback; } catch { return fallback; }
}

/** → { stops, warns } as lines without the story; `text` is the spec on `branch` */
function check(store, { text, parts, touches, branch }) {
  const { config } = store;
  const limit = limitOf(store);
  const stops = [], warns = [];
  if (limit) {
    const rows = partsOf(parts);
    if (!rows) stops.push('no readable "## Parts" table (| Part | One concern | Build items |, a whole number of items per row)');
    else for (const one of rows) if (one.items > limit) stops.push(`Part ${one.part} has ${one.items} build items, over partItems ${limit}: split it`);
  }
  const files = Cards.pathsIn(touches);
  const { isScreenChange, readTargets } = require("../lib/ui-targets");
  if (isScreenChange(files, config)) {
    const { reason } = readTargets(text, worktreeOf(store.root, branch) || store.root); // the pictures are on the story's branch
    if (reason) stops.push(`a screen change needs an owner-confirmed "Targets:" line: ${reason}`);
  }
  if (!files.length) return { stops, warns };
  const { refusal } = require("../lanes/approval");
  const trust = require("../lib/main-checkout").trustDir(store.root);
  const unapproved = require("../lanes/plan").makePlan(config, files).lanes.filter((lane) => refusal(trust, lane.command, config.env?.pass, store.root, lane.testGlob) !== null);
  if (unapproved.length) warns.push(`lanes not approved in this clone: ${unapproved.map((lane) => lane.name).join(", ")}`);
  const kind = require("../codex/kinds").kindOf(`## Files\n${touches}`, config, store.root);
  if (kind.never) warns.push(`Codex will not take this ${kind.kind} job (${kind.setting})`);
  return { stops, warns };
}

module.exports = { check, partsOf, worktreeOf, splitLine, SPLIT_ITEMS };

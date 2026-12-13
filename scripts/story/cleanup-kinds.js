// The kinds of the sweep that are no story's worktree or branch (values 4 and 5 of docs/specs/own-cleanup.md): saved versions,
// listed agents, old runs. Each takes `dry` (nothing removed) and returns { removed: n, kept: [[what, why]] }.
// Tests: test/journeys/own-cleanup-sweep-keeps.test.js, test/unit/own-cleanup.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("../lib/artifacts");
const { trimVersions } = require("../install/update-parts");
const { first, local } = require("./worktree-rule");

const SAVED = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const STALE_MS = 12 * 3600000;

/** A JSON file read without moving it aside (a dry run writes nothing): `fallback` when it is missing, throws when it does not parse */
const readPlain = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")) : fallback);

/** Saved versions: `trees` the folders git lists (the first is the main one), `base` the base branch's name */
function versions(ctx, trees, { dry }) {
  const pkg = path.join(ctx.state, "pkg"), out = { removed: 0, kept: [] };
  if (!fs.existsSync(pkg)) return out;
  const saved = fs.readdirSync(pkg, { withFileTypes: true }).filter((one) => one.isDirectory() && SAVED.test(one.name)).map((one) => SAVED.exec(one.name)[1]);
  const configs = {}, unread = [];
  const add = (where, read) => { try { const raw = read(); if (raw !== null) configs[where] = JSON.parse(raw); } catch (error) { unread.push(where); } };
  const at = (dir) => () => (fs.existsSync(path.join(dir, "trickster.config.json")) ? fs.readFileSync(path.join(dir, "trickster.config.json"), "utf8") : null);
  trees.forEach((tree, index) => add(index === 0 ? "base" : `worktree ${path.basename(tree.path)}`, at(tree.path)));
  const ref = `refs/remotes/origin/${ctx.config.branches.base}`; // only a config file that is not there means no config; any other failed read keeps every version
  add(`origin/${ctx.config.branches.base}`, () => (local(ctx.root, "ls-tree", "--name-only", ref, "--", "trickster.config.json") ? local(ctx.root, "show", `${ref}:trickster.config.json`) : null));
  if (unread.length) { out.kept.push(["saved versions", `the config of ${unread.join(", ")} cannot be read: no version goes`]); return out; }
  const now = readPlain(path.join(pkg, "current.json"), {});
  const { keep, remove } = trimVersions({ saved, current: now.version, previous: now.previous, configs });
  for (const [version, why] of Object.entries(keep)) out.kept.push([`saved version ${version}`, why]);
  for (const version of remove) {
    try {
      if (!dry) { fs.rmSync(path.join(pkg, `v${version}`), { recursive: true, force: true }); fs.rmSync(path.join(pkg, `v${version}.json`), { force: true }); }
      out.removed += 1;
    } catch (error) { out.kept.push([`saved version ${version}`, `not removed: ${first(error)}`]); }
  }
  return out;
}

/** The agents' list <state>/agents-active.json: an entry goes after 12 hours, at once when its story (`#<id>` of its job) is in `merged` */
function agents(ctx, merged, { dry, list: read, now = Date.now() }) {
  const file = path.join(ctx.state, "agents-active.json"), out = { removed: 0, kept: [] };
  if (!fs.existsSync(file)) return out;
  const decide = (entries) => entries.map((entry) => {
    const id = Number(/^#(\d+)/.exec(entry.job || "")?.[1]);
    const why = now - Date.parse(entry.since || 0) >= STALE_MS ? "older than 12 hours" : merged.has(id) ? `story #${id} is merged` : null;
    return { entry, why };
  });
  try {
    (dry ? (run) => run() : (run) => withLock(file, run, { timeoutMs: 3000 }))(() => {
      const list = dry ? read : readPlain(file, []); // a real sweep reads it again under the lock
      if (!Array.isArray(list)) throw new Error("the list is no list");
      const rows = decide(list);
      out.removed = rows.filter((one) => one.why).length;
      for (const { entry } of rows.filter((one) => !one.why)) out.kept.push([`agent ${entry.role} ${entry.job || ""}`.trim(), "listed less than 12 hours, or its story's folder stands"]);
      if (!dry && out.removed) writeJson(file, rows.filter((one) => !one.why).map((one) => one.entry));
    });
  } catch (error) { out.removed = 0; out.kept = [["agents", `the list cannot be read (${first(error)})`]]; }
  return out;
}

/** Old check runs, screenshots and logs (`state.retentionDays`, scripts/lib/retention.js); what is younger is not counted as kept */
function runs(ctx, { dry }) {
  const done = require("../lib/retention").cleanState(ctx.state, { retentionDays: ctx.config.state?.retentionDays ?? 30, dryRun: dry });
  return { removed: done.removed.length, kept: done.failed.map((one) => [`run ${one.path}`, `not removed: ${one.error}`]) };
}

module.exports = { readPlain, versions, agents, runs };

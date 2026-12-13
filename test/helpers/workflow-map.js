// Shared by test/journeys/workflow-map.test.js, test/unit/workflow-map.test.js and the rewritten panel test of
// test/dashboard-part4.test.js (#874, docs/specs/workflow-map.md): `trickster next` run in a project, and the map read
// lazily (a missing map file is one clear failure, never a stack of "cannot find module").
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const MAP_FILE = path.join(ROOT, "scripts", "story", "workflow-map.js");

/** The map's entries (the interface in the header of test/journeys/workflow-map.test.js) */
function entries() {
  assert.ok(fs.existsSync(MAP_FILE), "scripts/story/workflow-map.js is missing (the workflow map)");
  return require(MAP_FILE).ENTRIES;
}
const stepOf = (id) => entries().find((one) => one.kind === "step" && one.id === id);

/** `trickster next <args>` from the project's worktree; { status, stdout, stderr } */
function next(p, ...args) {
  return spawnSync(process.execPath, [CLI, "next", ...args], { cwd: p.wt || p.main, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, ...(p.env || {}) } });
}
/** the command must succeed; its stdout */
function nextOk(p, ...args) {
  const done = next(p, ...args);
  assert.equal(done.status, 0, `trickster next ${args.join(" ")}: exit ${done.status}: ${done.stderr || done.stdout}`);
  return done.stdout;
}
/** the stories of `next <id> --json` (one) or `next --json` (every story in flight) */
const stories = (p, ...id) => JSON.parse(nextOk(p, ...id, "--json")).stories;
/** the one-line form of one story: the text the status line and the panel say too */
const lineOf = (p, id) => stories(p, `#${id}`)[0].line;

module.exports = { CLI, MAP_FILE, entries, stepOf, next, nextOk, stories, lineOf };

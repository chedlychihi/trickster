// #901: `trickster work --away 5` run in the owner's own terminal is not refused because some agent once logged a call.
// Spec (owner 12-12): an agent may only print profile and away; the owner's terminal sets them.
// The cause: scripts/work/cli.js asks the call log for any agent with an unlimited window, so any old agent line refuses the owner.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const T = { timeout: 120000 };
const CLI = path.join(ROOT, "bin", "trickster.js");
const REFUSED = /a subagent may only print: the owner chooses the profile and away/;
const owned = (t) => { const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) }); p.state = path.join(p.main, ".trickster"); fs.mkdirSync(p.state, { recursive: true }); return p; };
const { guard, loggedCmd } = require("../helpers/story-facts-setup");
const work = (p, args, extra = {}) => spawnSync(process.execPath, [CLI, "work", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
  env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "", ...extra } });
const awayOn = (p) => /away: on/.test(work(p, []).stdout); // a plain print, as the owner sees it

test("the owner's terminal sets away although the call log holds other agents' calls and none for this command", T, (t) => {
  const p = owned(t);
  loggedCmd(p, "card-reviewer", 2000, null);
  loggedCmd(p, "card-reviewer", 1000, "story fact 7 review");
  const run = work(p, ["--away", "5"], { CLAUDECODE: "" });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.doesNotMatch(run.stderr, REFUSED);
  assert.ok(awayOn(p));
});

test("an agent's own logged `trickster work --away 5` call is refused and writes nothing", T, (t) => {
  const p = owned(t);
  // the hook refuses an agent's real work call before logging; an echo of it passes the refusal and is logged with its words and the agent
  guard(p, "echo trickster work --away 5", { agent_id: "builder-1", agent_type: "trickster:builder" });
  const run = work(p, ["--away", "5"]);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, REFUSED);
  assert.ok(!awayOn(p));
});

test("TRICKSTER_AGENT set: refused whatever the call log holds", T, (t) => {
  const p = owned(t);
  const run = work(p, ["--away", "5"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, REFUSED);
  assert.ok(!awayOn(p));
});

test("inside Claude Code (CLAUDECODE=1) an unmatched call falls back to the window rule: an agent line in the window refuses", T, (t) => {
  const p = owned(t);
  loggedCmd(p, "builder", 1000, null);
  const run = work(p, ["--away", "5"], { CLAUDECODE: "1" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, REFUSED);
  assert.ok(!awayOn(p));
});

test("a plain terminal (CLAUDECODE empty) is the owner although an agent line is in the window", T, (t) => {
  const p = owned(t);
  loggedCmd(p, "builder", 1000, null);
  const run = work(p, ["--away", "5"], { CLAUDECODE: "" });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.ok(awayOn(p));
});

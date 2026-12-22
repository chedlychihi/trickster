// Story #748: on the GitHub CI route `ship` runs the new-doc-problems audit too, before the push (it first showed at
// merge, after CI and review). The local route's twin: test/ship/ship-gates.test.js "audit first".
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { gating } = require("../helpers/merge-gate");
const { NAMES } = require("../helpers/ci-clock");
const { seed } = require("../helpers/lanes");
const { minimalConfig } = require("../helpers/project");

const SLEEP = "setTimeout(() => {}, 500);\n"; // a literal delay: test-quality finding literal-delay
const github = (t) => gating(t, { prGate: { ci: "github", requiredChecks: NAMES } });
const onRemote = (p) => spawnSync("git", ["--git-dir", p.remote, "rev-parse", "--verify", "--quiet", "refs/heads/feature/x"], { windowsHide: true, timeout: 30000 }).status === 0;
const created = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "create");

test("github ship refuses a branch that adds an audit finding in a changed file and pushes nothing", { timeout: 180000 }, (t) => {
  const p = github(t);
  p.commit("test/slow.test.js", SLEEP);

  const run = p.run("ship", p.args);

  assert.equal(run.status, 4, p.say(run));
  assert.match(p.say(run), /Audit red:[\s\S]*test\/slow\.test\.js:literal-delay/);
  assert.equal(onRemote(p), false, "nothing pushed");
  assert.equal(created(p).length, 0);
});

test("github ship opens the PR of a branch with no new audit finding", { timeout: 180000 }, (t) => {
  const p = github(t);
  p.commit("A/input.txt", "two");

  const run = p.run("ship", p.args);

  assert.equal(run.status, 0, p.say(run));
  assert.ok(onRemote(p), "the branch was pushed");
  assert.equal(created(p).length, 1);
});

// The merge judges with the base's config and credits a head lane only when approved (#311): ship does the same.
const BARE = "const test = require('node:test');\ntest('runs', () => {});\n"; // a test( call without its own timeout
function editedLane(t, approved) {
  const p = github(t);
  const lane = p.lane("T", "test", ["test/**"]);
  lane.command += " --test-timeout=60000 test/new.test.js"; // gate-lane ignores the extra arguments
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes: [...p.config.lanes, lane] }));
  p.commit("test/new.test.js", BARE);
  seed(p, [...p.config.lanes.map((one) => one.command), ...(approved ? [lane.command] : [])]);
  return p;
}

test("github ship refuses a test file with no timeout whose only credit is an unapproved head lane", { timeout: 180000 }, (t) => {
  const p = editedLane(t, false);

  const run = p.run("ship", p.args);

  assert.equal(run.status, 4, p.say(run));
  assert.match(p.say(run), /Audit red:[\s\S]*test\/new\.test\.js:no-timeout/);
  assert.equal(onRemote(p), false, "nothing pushed");
});

test("github ship credits the timeout of an approved head lane and opens the PR", { timeout: 180000 }, (t) => {
  const p = editedLane(t, true);

  const run = p.run("ship", p.args);

  assert.equal(run.status, 0, p.say(run));
  assert.equal(created(p).length, 1);
});

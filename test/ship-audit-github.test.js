// Story #748: on the GitHub CI route `ship` runs the new-doc-problems audit too, before the push (it first showed at
// merge, after CI and review). The local route's twin: test/ship-gates.test.js "audit first".
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { gating } = require("./helpers/merge-gate");
const { NAMES } = require("./helpers/ci-clock");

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

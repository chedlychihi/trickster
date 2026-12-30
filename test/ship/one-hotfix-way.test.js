// #1467 (docs/features/ship-and-merge.md): a fix with no story ships and merges, its story made by ship, and git
// alone shows that the test came first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { gating } = require("../helpers/merge-gate");
const { openStore } = require("../../scripts/story/store");
const { inFlight } = require("../../scripts/story/one-list");

const T = { timeout: 300000 };
const template = templateSet();
test.after(() => { try { template.check(); } finally { template.dispose(); } });

/** a project on a fix/ branch with no story; `p.ship()`, `p.gate(...roles)` puts those approvals on the head and merges */
function scene(t, more = {}) {
  const p = gating(t, { prGate: { router: { riskyPaths: ["A/pay.js"] }, profiles: { standard: { review: "one" } } }, ...more, template: more.branches ? undefined : template });
  put(p.main, "A/input.js", "const v = 1;\n");
  p.git("add", "-A"); p.git("commit", "-qm", "base code"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  gitIn(p.wt, "switch", "-qc", "fix/input");
  p.tests = (file = "A/input.test.js") => p.commit(file, "// failing\n", "Tests first: input (failing)");
  p.code = (file = "A/input.js") => p.commit(file, "const w = 2;\n", `Change ${file}`);
  p.ship = () => p.run("ship", p.args);
  p.gate = (...roles) => {
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", sha);
    for (const role of roles) fs.appendFileSync(path.join(p.state, "facts.jsonl"),
      `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "verdict", by: "hook", data: { role, verdict: "APPROVED", sha } })}\n`);
    return p.merge();
  };
  return p;
}

test("small fix: with no story, ship makes a fix story that holds no start, and the merge passes after the review", T, (t) => {
  const p = scene(t);
  p.tests();
  for (const file of ["A/input.js", "A/other.js", "A/more.js"]) p.code(file);
  const ship = p.ship();
  assert.equal(ship.status, 0, p.say(ship));
  assert.ok(ship.stdout.includes("Job card on story #1, branch fix/input"), p.say(ship));
  const list = openStore(p.main).read();
  assert.deepEqual(list.items.map((one) => [one.id, one.kind, one.by, one.link?.branch, one.link?.pr]), [[1, "fix", "ship", "fix/input", 1]]);
  assert.deepEqual(inFlight(list), []);
  const merge = p.gate("card-reviewer");
  assert.equal(merge.status, 0, p.say(merge));
  assert.equal(p.merged(), true);
});

for (const [name, commits] of [
  ["code before the test", (p) => { p.code(); p.tests(); }],
  ["a test known only by a lane pattern", (p) => { p.tests("A/notes.md"); p.code(); }],
]) test(`refused: ${name}`, T, (t) => {
  const p = scene(t);
  commits(p);
  const ship = p.ship();
  const run = ship.status === 0 ? p.gate("card-reviewer") : ship;
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /before its first code commit/);
  assert.doesNotMatch(p.say(run), /tests-written/);
  assert.equal(p.merged(), false);
});

test("small fix: in Light mode the story ship made is asked for no spec", T, (t) => {
  const p = scene(t);
  p.git("config", "trickster.mode", "Light");
  p.tests();
  p.code();
  const ship = p.ship();
  assert.equal(ship.status, 0, p.say(ship));
  assert.doesNotMatch(p.say(ship), /spec is not ready/);
});

test("refused: a risky file without the security approval", T, (t) => {
  const p = scene(t);
  p.tests();
  p.code("A/pay.js");
  const ship = p.ship();
  assert.equal(ship.status, 0, p.say(ship));
  const run = p.gate("card-reviewer");
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /#1 touches A\/pay\.js.*run the security-reviewer/);
  assert.doesNotMatch(p.say(run), /tests-written/);
  assert.equal(p.merged(), false);
});

// #1490: a hotfix of a live branch that is not the base
test("hotfix: ship --base <live> opens the PR into it, and the merge passes after the review", T, (t) => {
  const p = scene(t, { branches: { base: "main", live: "live" } });
  p.git("push", "-q", "origin", "main:live");
  p.tests();
  p.code();
  const ship = p.run("ship", [...p.args, "--base", "live"]);
  assert.equal(ship.status, 0, p.say(ship));
  const merge = p.gate("card-reviewer");
  assert.equal(merge.status, 0, p.say(merge));
  assert.equal(p.merged(), true);
});

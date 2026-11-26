// Phase 5b part 2: the PR's remote checks (`gh pr checks --repo`) reported by ship and merge, the merge gate refusing a
// required check that is not green (`prGate.requiredChecks`, from the base's config), and the release run
// (`check --all` honours `releaseRunsAll`).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./helpers/project");
const { fixture, seed, check, count } = require("./helpers/lanes");
const { shipping, put, read } = require("./helpers/ship");
const { validateConfig } = require("../scripts/lib/config");

/** An open PR #1 of feature/x at HEAD with a green local status, and its remote checks */
function openPr(p, checks) {
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", sha); // GitHub's PR ref, which the merge gate fetches (the tests pushed HEAD)
  put(p.dir, "github.json", JSON.stringify([{ number: 1, state: "OPEN", title: "A change", body: fs.readFileSync(p.body, "utf8"),
    headRefName: "feature/x", headRefOid: sha, baseRefName: "main", url: "https://example.test/pr/1" }]));
  put(p.dir, "github.json.statuses", JSON.stringify({ [sha]: [{ context: "local checks", state: "success" }] }));
  if (checks) put(p.dir, "github.json.checks", JSON.stringify({ 1: checks }));
}
/** A base whose committed config requires `names` (the PR's own config cannot drop them) */
function requiring(t, names) {
  const p = shipping(t, { prGate: { requiredChecks: names } });
  p.commit("A/input.txt", "two"); p.push();
  return p;
}
const ci = (name, bucket) => ({ name, state: bucket === "pass" ? "SUCCESS" : bucket === "fail" ? "FAILURE" : "PENDING", bucket });

test("config: prGate.requiredChecks is an optional list of check names", () => {
  assert.deepEqual(validateConfig({ trickster: "1.0.0", prGate: { requiredChecks: ["ci/test"] } }), []);
  assert.match(validateConfig({ trickster: "1.0.0", prGate: { requiredChecks: "ci/test" } }).join(), /requiredChecks/);
  assert.match(validateConfig({ trickster: "1.0.0", prGate: { requiredChecks: [""] } }).join(), /requiredChecks\[0\]/);
});

test("merge reports the PR's checks; a red, pending or missing required check is refused, a green one merges", (t) => {
  const p = requiring(t, ["ci/test"]);
  const tries = [
    [[ci("ci/test", "fail"), ci("lint", "pass")], /ci\/test.*fail/],
    [[ci("ci/test", "pending")], /ci\/test.*pending/],
    [[ci("lint", "pass")], /ci\/test.*missing/],
  ];
  for (const [checks, says] of tries) {
    openPr(p, checks);
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, JSON.stringify(checks)); assert.match(run.stderr, says);
    assert.equal(read(p.file)[0].state, "OPEN");
  }
  openPr(p, [ci("ci/test", "pass"), ci("lint", "fail")]);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /lint: fail/); assert.match(run.stdout, /ci\/test: pass/);
  const call = p.calls().find((args) => args[1] === "checks");
  assert.deepEqual(call.slice(0, 5), ["pr", "checks", "1", "--repo", p.repo]);
  assert.ok(p.allRepo(), JSON.stringify(p.calls()));
});

test("merge: a branch that drops requiredChecks from its own config is still gated by the base's", (t) => {
  const p = requiring(t, ["ci/test"]);
  put(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), prGate: {} }));
  p.commit("B/input.txt", "x"); p.push();
  openPr(p, [ci("ci/test", "fail")]);
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /ci\/test/);
});

test("merge without required checks: no checks or unreadable checks are reported, never a refusal", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two"); p.push();
  openPr(p);
  let run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /PR checks: none/);
  const q = shipping(t); q.commit("A/input.txt", "two"); q.push();
  openPr(q); put(q.dir, "github.json.checks", "not json");
  run = q.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /PR checks: not read/);
});

test("required checks that cannot be read refuse the merge", (t) => {
  const p = requiring(t, ["ci/test"]);
  openPr(p); put(p.dir, "github.json.checks", "not json");
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /PR checks/);
});

test("ship reports the new PR's checks", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [ci("ci/test", "pending")] }));
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /ci\/test: pending/);
});

test("release run: check --all runs every lane without cache; releaseRunsAll false lets a cached green lane skip", (t) => {
  const p = fixture(t); seed(p);
  for (let n = 0; n < 2; n += 1) assert.equal(check(p, ["--all"]).status, 0);
  assert.equal(count(p, "A"), 2); assert.equal(count(p, "B"), 2);
  const q = fixture(t, { releaseRunsAll: false }); seed(q);
  let run = check(q, ["--all"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /A: green/); assert.match(run.stdout, /B: green/);
  run = check(q, ["--all"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /A: skipped cached/); assert.match(run.stdout, /B: skipped cached/);
  assert.equal(count(q, "A"), 1); assert.equal(count(q, "B"), 1);
});

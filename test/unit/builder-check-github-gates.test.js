// #956 review: the GitHub path owes ship's cheap gates before pushing, including after a base merge.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { count, put } = require("../helpers/lanes");
const { ROOT, gitIn } = require("../helpers/project");
const { NAMES, both } = require("../helpers/ci-clock");

const T = { timeout: 180000 };
const ARGS = ["--no-post", "--story", "1"];
const synthetic = () => ["gh", "p_", "S".repeat(24)].join("");
function fixture(t, { on = "github", amount = "touched" } = {}) {
  const p = parallel(t, { prGate: { ci: "github", requiredChecks: NAMES }, lint: { maxLines: 5 },
    work: { profiles: { normal: { builderCheck: amount, builderCheckOn: on } } } });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.commit("B/only.txt", "story work\n");
  p.env.TRICKSTER_GH = path.join(ROOT, "test/helpers/fake-gh-draft.js");
  p.env.TRICKSTER_CHECK_GITHUB_TIMES = JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 });
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  return p;
}
function stopped(p) {
  const result = p.run("check", ARGS);
  assert.equal(result.status, 1, p.say(result));
  assert.match(p.say(result), /github-token/);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", "--format=%(objectname)", "refs/heads/feature/x").trim(), "", "no push");
  assert.equal(p.calls().filter((args) => args[0] === "pr" && args[1] === "create").length, 0, "no draft");
  assert.equal(count(p, "B"), 0);
  const rows = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  assert.ok(!rows.some((row) => row.status === "green"), "no green proof");
}

test("a committed planted secret stops the GitHub check before its push", T, (t) => {
  const p = fixture(t);
  p.commit("B/only.txt", `${synthetic()}\n`);
  stopped(p);
});

test("a secret brought in by the base merge stops the push after the initial cheap gates passed", T, (t) => {
  const p = fixture(t);
  const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));
  config.project = { ...config.project, owner: synthetic() };
  const base = p.land({ "trickster.config.json": JSON.stringify(config, null, 2) });
  stopped(p);
  assert.equal(gitIn(p.wt, "merge-base", "HEAD", base).trim(), base, "the base was merged before the second scan");
});

test("related on the PC starts no lane; explicit --all and --here keep the larger check (#1306 value 4)", T, (t) => {
  const p = fixture(t, { on: "pc", amount: "related" });
  const green = p.run("check", ARGS);
  assert.equal(green.status, 0, p.say(green));
  assert.equal(count(p, "B"), 0, "related starts no lane on the PC route");
  p.commit("B/big.js", Array.from({ length: 6 }, () => "// line\n").join(""));
  const ordinary = p.run("check", ARGS);
  assert.equal(ordinary.status, 0, p.say(ordinary));
  assert.equal(count(p, "B"), 0);
  for (const flag of ["--all", "--here"]) {
    const red = p.run("check", [...ARGS, flag]);
    assert.equal(red.status, 1, p.say(red));
    assert.match(p.say(red), /B\/big\.js: 6 lines/);
  }
});

test("builderCheck related on GitHub starts no larger check", T, (t) => {
  const p = fixture(t, { amount: "related" });
  const green = p.run("check", ARGS);
  assert.equal(green.status, 0, p.say(green));
  assert.equal(count(p, "B"), 0);
  assert.equal(p.calls().length, 0);
});

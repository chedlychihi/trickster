// The merge train's journeys (#291, docs/specs/merge-train.md, Test plan 1, 3-8): `trickster merge --train` on a project
// with N open PRs (test/helpers/merge-train.js: fake gh making real merge commits on a bare remote, gate-lane.js lanes;
// PRs change A/ so one gate run is one run of lane A). Effects are checked: PR states, the remote's merge commits, tags,
// facts, gate runs, comments, what is left behind; wording only where the spec fixes it.
// Here: ready, build, green, red. Races: test/merge/merge-train-races.test.js; lock, Away, tag: test/merge/merge-train-lock.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { train, say } = require("../helpers/merge-train");

const TIMEOUT = { timeout: 300000 };

test("ready: a PR without its approved fact, Look OK, green local status or tests-written is not picked", TIMEOUT, (t) => {
  const p = train(t, [
    { story: { look: true } },
    { story: { look: true, approved: false } },
    { story: { look: true }, status: false },
    { story: { look: true, kind: "feature" } }, // a feature story with no tests-written fact
    {}, // no Look OK
  ], { ui: { lookStep: true } });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "OPEN", 4: "OPEN", 5: "OPEN" });
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0]]);
});

test("ready: with ui.files set, only the PR that touches a screen file waits for a Look OK (#797)", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "web/page.css": "a {}\n" } }], { ui: { lookStep: true, files: ["web/**"] } });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
});

test("build: a PR conflicting with an earlier one leaves with red naming it; the rest merge; no checkout touched", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/input.txt": "one from PR 1\n" } }, {}, { files: { "A/input.txt": "one from PR 3\n" } }]);
  const before = { main: p.git("rev-parse", "HEAD"), mainStatus: p.git("status", "--porcelain"), wt: gitIn(p.wt, "rev-parse", "HEAD"), wtStatus: gitIn(p.wt, "status", "--porcelain") };
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED", 3: "OPEN" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[1]]);
  const red = p.facts("red").filter((one) => String(one.story) === "3");
  assert.equal(red.length, 1, JSON.stringify(p.facts("red")));
  assert.equal(red[0].data.pr, 3);
  assert.equal(red[0].data.reason, "conflicts with PR #1");
  const runs = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "train");
  assert.deepEqual(runs.map((one) => one.status), ["red"], "a PR left for conflicts makes the run red (#312)");
  assert.equal(p.gates(), 1, "PR 3 left before the gate: one run for 1 and 2");
  assert.deepEqual({ main: p.git("rev-parse", "HEAD"), mainStatus: p.git("status", "--porcelain"), wt: gitIn(p.wt, "rev-parse", "HEAD"), wtStatus: gitIn(p.wt, "status", "--porcelain") }, before, "the tip is built without a checkout");
  assert.deepEqual(p.left().refs, []);
});

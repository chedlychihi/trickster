// The merge train on the GitHub CI route, rows 6-9 of docs/specs/github-merge-train-tests.md: a red or refused train PR.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gtrain, T, NAMES, say, needs, merged, gone } = require("../helpers/github-train");

test("6. a red check on the train PR: halves each their own branch and PR; the red PR gets the red fact, a needs-you line and a comment naming the check; the green halves merge", T, async (t) => {
  for (const marker of ["red", "cancel"]) await t.test(marker, T, (t) => {
    const p = gtrain(t, [{}, { files: { [`A/ci-${marker}`]: "x\n" } }, {}, {}], { dev: true });
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [1, 3, 4]);
    assert.deepEqual(p.facts("merged").map((one) => one.data.train).sort(), [1, 2, 2]);
    assert.equal(p.states()[2], "OPEN");
    const red = p.facts("red");
    assert.deepEqual(red.map((one) => String(one.story)), ["2"]);
    assert.ok(NAMES.includes(red[0].data.lane), `lane is a check name: ${red[0].data.lane}`);
    assert.ok(p.comments().some((one) => one.pr === 2 && NAMES.some((name) => one.body.includes(name))), JSON.stringify(p.comments()));
    assert.ok(needs(run).some((line) => /#2\b/.test(line)), say(run));
    assert.match(say(run), /red: split #1, #2 \| #3, #4/);
    assert.ok(p.created().length >= 3 && p.created().length <= 7, `train PRs ${p.created().length} (at most 2N-1)`);
    assert.ok(p.trainPrs().every((one) => ["MERGED", "CLOSED"].includes(one.state)), "no train PR left open");
    assert.equal(p.merges().length, 2, "one merge per green half");
    assert.deepEqual(p.tags().sort(), ["v0.1.2", "v0.1.2-dev.1", "v0.1.3-dev.1", "v0.1.3-dev.2"], "one Version commit and tag per merged half");
    gone(p);
  });
});

test("7. the tip audit red: split before any push, the red tip never reaches the remote", T, (t) => {
  const p = gtrain(t, [{}, { files: { "test/slow.test.js": "setTimeout(() => {}, 500);\n" } }]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.created().length, 1, "only the half without PR 2 is ever pushed");
  assert.match(p.created()[0].join(" "), /#1\b/);
  assert.doesNotMatch(p.created()[0].join(" "), /#2\b/);
  assert.deepEqual(merged(p), [1]);
  assert.deepEqual(p.facts("red").map((one) => String(one.story)), ["2"]);
});

test("8. every other waitChecks throw: no split, no pr merge, the train PR closed, branch deleted, file removed, exit 1, none reported red", T, async (t) => {
  const moveHead = (n, tools) => { // runs in the CLI process (test/helpers/ci-clock.js): the train PR's head moves while CI waits
    const prs = JSON.parse(fs.readFileSync(file, "utf8")), pr = prs.filter((one) => one.headRefName.startsWith("trickster-train/")).at(-1);
    pr.headRefOid = "b".repeat(40); pr.stale = true; fs.writeFileSync(file, JSON.stringify(prs));
  };
  const cases = {
    "pending until the timeout": [{ files: { "A/ci-pending": "x\n" } }, {}, /CI still running after 3 min/],
    "no run": [{ files: { "A/ci-none": "x\n" } }, {}, /no CI run started/],
    "a run of another workflow": [{ files: { "A/ci-otherflow": "x\n" } }, {}],
    "a run of another repository": [{ files: { "A/ci-otherrepo": "x\n" } }, {}],
    "the head moved after the check": [{ files: { "A/ci-pending": "x\n" } }, { on: moveHead }, /head moved/i],
    "CONFLICTING": [{}, { env: { FAKE_GH_MERGE_REFUSE: "3" } }, /conflict/i],
  };
  for (const [name, [member, { on, env }, line]] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, [{}, member], { on });
    const run = p.train([], env);
    assert.equal(run.status, 1, say(run));
    if (line) assert.match(say(run), line);
    assert.equal(p.created().length, 1, "no split: one train PR");
    assert.equal(p.mergeCalls().length, 0);
    assert.equal(p.trainPrs()[0].state, "CLOSED");
    assert.deepEqual(p.facts().filter((one) => ["red", "merged"].includes(one.kind)), []);
    assert.doesNotMatch(say(run), /split/);
    gone(p);
  });
});

test("9. the run's headSha is not the tip (gh run view): refused as in 8", T, (t) => {
  const p = gtrain(t, [{}, { files: { "A/ci-badsha": "x\n" } }]);
  const run = p.train();
  assert.equal(run.status, 1, say(run));
  assert.ok(p.calledGh("run", "view").length >= 1, "the run was asked for its head sha");
  assert.equal(p.created().length, 1);
  assert.equal(p.mergeCalls().length, 0);
  assert.equal(p.trainPrs()[0].state, "CLOSED");
  gone(p);
});

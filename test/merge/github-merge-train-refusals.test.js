// The merge train on the GitHub CI route, Part 1, tip diff, races and the open window (story #702,
// docs/specs/github-merge-train.md steps 4, 7-9; rows 10-18 of github-merge-train-tests.md). Same fixture as
// github-merge-train.test.js (test/helpers/github-train.js); the gh hooks are FAKE_GH_* env keys (test/helpers/fake-gh-train.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gtrain, T, ZERO, say, needs } = require("../helpers/github-train");

const merged = (p) => p.facts("merged").map((one) => one.data.pr).sort();
const gone = (p) => { assert.deepEqual(p.trainRefs(), [], "no train branch left"); assert.ok(!fs.existsSync(p.stateFile), "the state file is gone"); };
const untested = (run) => needs(run).filter((line) => /main holds an untested merge [0-9a-f]{7}/.test(line));

test("10. a directory rename on the base carries a member's file into .github: the tip diff holds it: nothing pushed, a needs-you line, exit 1", T, async (t) => {
  const renamed = (p, from, to) => {
    fs.mkdirSync(path.join(p.main, path.dirname(to)), { recursive: true });
    p.git("mv", from, to); p.git("commit", "-qm", "base: rename"); p.git("push", "-q", "origin", "main");
  };
  const cases = {
    "ci/ becomes .github/workflows/": [{ "ci/keep.yml": "a\n", "ci/two.yml": "b\n" }, { "ci/evil.yml": "e\n" }, (p) => { renamed(p, "ci/keep.yml", ".github/workflows/keep.yml"); renamed(p, "ci/two.yml", ".github/workflows/two.yml"); }, /\.github\/workflows\/evil\.yml/],
    // only the .github half is built here: a rename to the repository root (the trickster.config.json half of FORBIDDEN) is a conflict for git (2.54), not a rename,
    // so it cannot be set up; a PR that renames the config itself is left out by `screen` (github-merge-train-review.test.js row 45), the conflict is row 44 there
  };
  for (const [name, [base, files, move, file]] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, [{ files }], { base });
    move(p);
    const before = p.pushes().length; // the setup's own pushes are in the log
    const run = p.train();
    assert.equal(run.status, 1, say(run));
    assert.ok(needs(run).some((line) => file.test(line) && /#1\b/.test(line)), `a needs-you line naming file and member:\n${say(run)}`);
    assert.deepEqual(p.pushes().slice(before), [], "nothing pushed");
    assert.equal(p.created().length, 0);
    assert.ok(!p.baseFiles().some((one) => one.endsWith("evil.yml")));
  });
});

test("11. the base moves after the push: rebuilt on the new base (new branch, new PR, new CI), the old PR closed and its branch deleted; no push to an existing train ref; a member pushed meanwhile leaves", T, async (t) => {
  await t.test("the base moved", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_PUSH: "base" });
    assert.equal(run.status, 0, say(run));
    assert.equal(p.created().length, 2, "one rebuild");
    assert.deepEqual(p.trainPrs().map((one) => one.state), ["CLOSED", "MERGED"]);
    assert.deepEqual(merged(p), [1, 2]);
    assert.ok(p.baseFiles().includes("foreign.txt") && p.baseFiles().includes("A/pr1.txt"), "the new base and the members");
    assert.equal(p.trainPushes().filter((one) => one.old !== ZERO && one.new !== ZERO).length, 0, `a train ref was updated: ${JSON.stringify(p.trainPushes())}`);
    assert.equal(p.trainPushes().filter((one) => one.old === ZERO).length, 2, "two new branches");
    gone(p);
  });
  await t.test("a member pushed", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_PUSH: "member:2" });
    assert.equal(run.status, 0, say(run));
    assert.match(say(run), /PR #2\b/);
    assert.deepEqual(merged(p), [1]);
    assert.ok(!p.ancestor(p.heads[1]), "PR 2's old head never merges");
    assert.ok(!p.baseFiles().includes("A/pr2.txt"));
    gone(p);
  });
});

test("12. the base moves 3 times: after 2 rebuilds exit 1 `base keeps moving: run again`, nothing left", T, (t) => {
  const p = gtrain(t, [{}, {}]);
  const run = p.train([], { FAKE_GH_AFTER_PUSH: "base", FAKE_GH_AFTER_PUSH_N: "3" });
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /base keeps moving: run again/);
  assert.equal(p.created().length, 3);
  assert.ok(p.trainPrs().every((one) => one.state === "CLOSED"));
  assert.equal(p.merges().length, 0);
  assert.deepEqual(p.facts("merged"), []);
  gone(p);
});

test("13. a member merged by hand and one closed by hand during the wait are dropped, no fact; every member dropped: one line, exit 0", T, async (t) => {
  await t.test("some dropped", T, (t) => {
    const p = gtrain(t, [{}, {}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_PUSH: "merged:2,closed:1" });
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [3]);
    assert.deepEqual(p.facts("merged").map((one) => one.data.train), [1]);
    assert.deepEqual(p.facts().filter((one) => ["1", "2"].includes(String(one.story)) && one.kind === "merged"), []);
    assert.deepEqual(p.baseFiles().filter((file) => /^A\/pr\d/.test(file)), ["A/pr3.txt"]);
    gone(p);
  });
  await t.test("all dropped", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_PUSH: "merged:1,closed:2" });
    assert.equal(run.status, 0, say(run));
    assert.equal(p.mergeCalls().length, 0);
    assert.deepEqual(p.facts("merged"), []);
    gone(p);
  });
});

test("14. the base moves between pr ready and pr merge: the merge happens, the tree differs: exit 1, an untested-merge line, no tag, no fact, no split, no rebuild, no green line", T, (t) => {
  const p = gtrain(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_AFTER_READY: "base" });
  assert.equal(run.status, 1, say(run));
  assert.equal(untested(run).length, 1, say(run));
  assert.equal(p.merges().length, 1, "GitHub did merge");
  assert.deepEqual(p.tags(), ["v0.1.2", "v0.1.2-dev.1"], "no tag");
  assert.deepEqual(p.facts("merged"), []);
  assert.equal(p.created().length, 1, "no split, no rebuild");
  assert.doesNotMatch(say(run), /green, merged/);
  gone(p);
});

test("15. gh pr merge refused: the error names the train PR; the train PR closed, branch deleted, file removed; no fact, no tag", T, (t) => {
  const p = gtrain(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MOVED_HEAD: "b".repeat(40) });
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /#3\b/, "the error names the train PR");
  assert.equal(p.trainPrs()[0].state, "CLOSED");
  assert.equal(p.merges().length, 0);
  assert.deepEqual(p.tags(), ["v0.1.2", "v0.1.2-dev.1"]);
  assert.deepEqual(p.facts("merged"), []);
  gone(p);
});

test("16. pr merge errors after GitHub merged: the PR is read again; green proof: facts and tag once, exit 0; unreadable: file and branch kept; another tree or a red check: no tag, no fact", T, async (t) => {
  const fail = { FAKE_GH_MERGE_FAIL_AFTER: "1" };
  await t.test("merged and proven", T, (t) => {
    const p = gtrain(t, [{}, {}], { dev: true });
    const run = p.train([], fail);
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [1, 2], "each fact once");
    assert.deepEqual(p.tags().sort(), ["v0.1.2", "v0.1.2-dev.1", "v0.1.3-dev.1"]);
    gone(p);
  });
  await t.test("the PR is unreadable", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { ...fail, FAKE_GH_UNREADABLE: "1" });
    assert.equal(run.status, 1, say(run));
    assert.ok(fs.existsSync(p.stateFile), "the file is kept for recover");
    assert.equal(p.trainRefs().length, 1, "the branch is kept");
    assert.equal(p.calledGh("pr", "close").length, 0, "nothing closed");
    assert.deepEqual(p.facts("merged"), []);
  });
  await t.test("merged with another tree", T, (t) => {
    const p = gtrain(t, [{}, {}], { dev: true });
    const run = p.train([], { ...fail, FAKE_GH_AFTER_READY: "base" });
    assert.equal(run.status, 1, say(run));
    assert.equal(needs(run).length, 1, say(run));
    assert.deepEqual(p.tags(), ["v0.1.2", "v0.1.2-dev.1"]);
    assert.deepEqual(p.facts("merged"), []);
    gone(p);
  });
  for (const kind of ["red", "cancel"]) await t.test(`an equal tree and a ${kind} check at the tip`, T, (t) => {
    const p = gtrain(t, [{}, {}], { dev: true });
    const run = p.train([], { ...fail, FAKE_GH_AFTER_READY: `checks:${kind}` });
    assert.equal(run.status, 1, say(run));
    assert.deepEqual(p.tags(), ["v0.1.2", "v0.1.2-dev.1"], "no tag");
    assert.deepEqual(p.facts("merged"), []);
    assert.equal(needs(run).length, 1, say(run));
    gone(p);
  });
});

test("17. after the merge a member still open with its head in it is closed with the fixed comment; a merged one is left alone; one pushed after the re-read: comment only, left open, no fact", T, async (t) => {
  await t.test("open and merged members", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_READY: "merged:1" });
    assert.equal(run.status, 0, say(run));
    assert.equal(p.states()[2], "CLOSED");
    assert.ok(p.notes(2).some((text) => /#3\b/.test(text)), `the comment names the train PR: ${JSON.stringify(p.notes(2))}`);
    assert.equal(p.states()[1], "MERGED");
    assert.equal(p.calledGh("pr", "close").filter((args) => args[2] === "1").length, 0, "PR 1 left alone");
  });
  await t.test("a member pushed after the re-read", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_READY: "member:2" });
    assert.equal(run.status, 0, say(run));
    assert.equal(p.states()[2], "OPEN");
    assert.ok(p.comments().some((one) => one.pr === 2), "a comment on PR 2");
    assert.equal(p.calledGh("pr", "close").filter((args) => args[2] === "2").length, 0);
    assert.deepEqual(merged(p), [1]);
    assert.ok(needs(run).some((line) => /#2\b/.test(line)), say(run));
    assert.ok(!p.ancestor(p.remoteGit("rev-parse", "refs/heads/feature/pr2")), "its new head is not merged");
  });
});

test("18. the tag POST refused (422): the merge and the facts are kept, no second tag, the tag line, exit 1", T, (t) => {
  const p = gtrain(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_TAG_TAKEN: "1" });
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /merged, but tag v0\.1\.3-dev\.1 was not created/);
  assert.equal(p.merges().length, 1);
  assert.deepEqual(merged(p), [1, 2]);
  assert.deepEqual(p.tags(), ["v0.1.2", "v0.1.2-dev.1"]);
  assert.equal(p.calledGh("api").filter((args) => args.includes("--method")).length, 1, "one POST, no retry");
});

// Retro intake (#395, docs/features/how-trickster-learns.md, tests plan 4, 5, 6, 15): the check, ship, merge gate and merge train
// leave a `retro` entry on the story of the run (else the session's retro story) for each red lane, sync conflict
// and refused PR; a recording failure changes neither the exit code nor the output. Fake gh and fake lanes only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { shipping, put } = require("../helpers/ship");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { notRecorded } = require("../helpers/retro-intake");

const RED = "console.log('not ok 1 - cart refuses an empty basket'); process.exitCode = 1;\n"; // a lane that prints a failing test
const TIMEOUT = { timeout: 300000 };
const entriesOf = (p) => {
  const file = path.join(p.state, "stories.json");
  const items = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).items : [];
  return items.flatMap((item) => (item.log || []).filter((entry) => entry.type === "retro").map((entry) => ({ ...entry, story: item.id, storyTitle: item.title })));
};
/** a shipping project with story #1 ("other": no tests-first, also with code, #973) linked to its branch */
function withStory(t) {
  const p = shipping(t);
  const added = p.run("story", ["add", "Cart é", "--kind", "other", "--branch", "feature/x"], { cwd: p.main });
  assert.equal(added.status, 0, added.stderr);
  return p;
}

// ---- 4: the check

test("a red lane with --story leaves red-check on that story: the lane, the failing test", (t) => {
  const p = withStory(t);
  put(p.wt, "A/input.txt", "two"); put(p.wt, "A.js", RED);
  const run = p.run("check", ["--lane", "A", "--story", "1"]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  const found = entriesOf(p).filter((entry) => entry.signal === "red-check");
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.deepEqual([found[0].story, found[0].subject], [1, "A"]);
  assert.match(found[0].evidence, /cart refuses an empty basket/);
});

test("a green check leaves no entry", (t) => {
  const p = withStory(t);
  put(p.wt, "A/input.txt", "two");
  const run = p.run("check", ["--lane", "A", "--story", "1"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(entriesOf(p), []);
});

test("check --light records a red lane too", (t) => {
  const p = withStory(t);
  p.commit("A/input.txt", "two"); p.commit("A.js", RED);
  const run = p.run("check", ["--light", "--story", "1"]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.deepEqual(entriesOf(p).filter((entry) => entry.signal === "red-check").map((entry) => [entry.story, entry.subject]), [[1, "A"]]);
});

// ---- 5: ship

test("a ship stopped by a sync conflict leaves merge-conflict on the session story: the base, the files", (t) => {
  const p = shipping(t);
  p.commit("A/input.txt", "branch");
  put(p.main, "A/input.txt", "base"); p.git("add", "-A"); p.git("commit", "-qm", "conflict"); p.git("push", "-q", "origin", "main");
  assert.equal(p.run("ship", p.args).status, 3);
  const found = entriesOf(p).filter((entry) => entry.signal === "merge-conflict");
  assert.equal(found.length, 1, JSON.stringify(entriesOf(p)));
  assert.equal(found[0].subject, "main");
  assert.match(found[0].evidence, /A\/input\.txt/);
  assert.match(found[0].storyTitle, /^\[Retro\] Session problems /);
});

test("a ship whose check is red leaves red-ship naming the lane and its reason, beside the check's red-check", (t) => {
  const p = shipping(t);
  p.commit("A/input.txt", "branch"); p.commit("A.js", RED);
  const run = p.run("ship", p.args);
  assert.equal(run.status, 4, run.stderr);
  const found = entriesOf(p).filter((entry) => entry.signal === "red-ship");
  assert.equal(found.length, 1, JSON.stringify(entriesOf(p)));
  assert.equal(found[0].subject, "A");
  assert.match(found[0].evidence, /Light check red/);
  assert.ok(entriesOf(p).some((entry) => entry.signal === "red-check" && entry.subject === "A"));
});

// ---- 6: merge train and merge <pr>

test("the merge train leaves merge-gate on the story of the red PR: PR #2, the lane", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "A/pr2.txt": "BROKEN\n" } }, {}]);
  p.train();
  const found = entriesOf(p).filter((entry) => entry.signal === "merge-gate");
  assert.equal(found.length, 1, JSON.stringify(entriesOf(p)));
  assert.deepEqual([found[0].story, found[0].subject], [2, "PR #2"]);
  assert.match(found[0].evidence, /\bA\b/);
});

test("merge <pr> refused by the gate leaves merge-gate for that PR with the lane", TIMEOUT, (t) => {
  const p = gating(t, { work: { profiles: { normal: { shortLines: 0 } } } }); // #973: this docs PR has no story; the gate is under test
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  assert.equal(p.merge().status, 1);
  const found = entriesOf(p).filter((entry) => entry.signal === "merge-gate");
  assert.equal(found.length, 1, JSON.stringify(entriesOf(p)));
  assert.equal(found[0].subject, "PR #1");
  assert.match(found[0].evidence, /docs/);
});

// ---- 15: a recording failure changes nothing else

test("a store the writer cannot change leaves the check's exit code and output as they were, with one stderr line", (t) => {
  const p = shipping(t);
  put(p.wt, "A/input.txt", "two"); put(p.wt, "A.js", RED);
  const newer = JSON.stringify({ version: 999, items: [], next: 1 });
  put(p.state, "stories.json", newer);
  const run = p.run("check", ["--lane", "A"]);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /A: red/);
  assert.equal(notRecorded(run.stderr).length, 1, run.stderr);
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"), newer, "the newer store is left as it is");
});

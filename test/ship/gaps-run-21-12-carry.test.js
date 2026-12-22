// #1142 Part C (docs/specs/workflow-gaps-run-21-12-hook-caller-iden.md, Spec values 5 and 6): approvals over a clean merge of main on a PR
// that edits the approval gate (here scripts/ship/approval-carry.js, a file the risky list flags). The fixture is the merge train's
// (test/helpers/carry-merge.js); the merge is the real CLI. GUARD marks a test that passes today; the others are red today.
// C1 reproduction (first test): the clean merge-in of a gate PR carries today already, so it is a guard and the red test is the new gate-file hash rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { say } = require("../helpers/merge-train");
const { carrying } = require("../helpers/carry-merge");

const GATE = "scripts/ship/approval-carry.js";
const ANY = /approval carried from [0-9a-f]{9} to [0-9a-f]{9}/g;
/** a risky gate PR (#1 edits the approval gate's own file) with the gate's two other files on the base */
const gatePr = (t, extra = {}) => carrying(t, { risky: [1], base: { "scripts/ship/merge-gate.js": "// gate v1\n", "scripts/story/route.js": "// route v1\n" }, files: { 1: { [GATE]: "// the PR's edit\n" } }, ...extra });

test("C1: reproduction: a gate PR with a clean merge-in of main: the merge carries the card and the security approval (GUARD: carries today)", { timeout: 300000 }, (t) => {
  const p = gatePr(t);
  p.advance("B/base.txt", "base moved\n");
  const head = p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.equal(run.stdout.match(ANY)?.length, 2, say(run));
  assert.equal(p.carried()[0].data.sha, head);
  assert.equal(p.states()[1], "MERGED");
});

test("C2: the carry line names the merged-in files: all of them up to 5, then `+n more`", { timeout: 300000 }, (t) => {
  const p = gatePr(t);
  for (const name of ["b1", "b2", "b3", "b4", "b5", "b6", "b7"]) p.advance(`B/${name}.txt`, `${name} moved\n`);
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  const carried = run.stdout.split("\n").filter((one) => /approval carried from/.test(one));
  assert.equal(carried.length, 2, say(run));
  for (const one of carried) {
    assert.equal(one.match(/B\/b\d\.txt/g)?.length, 5, one);
    assert.ok(one.includes("+2 more"), one);
  }
});

test("C2: with two merged-in files both are named and there is no `+n more`", { timeout: 300000 }, (t) => {
  const p = gatePr(t);
  p.advance("B/b1.txt", "one\n");
  p.advance("B/b2.txt", "two\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  const carried = run.stdout.split("\n").filter((one) => /approval carried from/.test(one));
  assert.equal(carried.length, 2, say(run));
  for (const one of carried) { assert.ok(one.includes("B/b1.txt") && one.includes("B/b2.txt"), one); assert.ok(!/\+\d+ more/.test(one), one); }
});

for (const file of ["scripts/ship/merge-gate.js", "scripts/story/route.js"]) {
  test(`C3: a gate PR whose clean merge-in brings a changed ${file} (a gate file the PR leaves alone): not carried, nothing merges (red: today only the PR's own paths are compared)`, { timeout: 300000 }, (t) => {
    const p = gatePr(t);
    p.advance(file, "// gate v2 from main\n");
    p.mergeIn();
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), /not carried: \w+: /);
    assert.doesNotMatch(say(run), /approval carried/);
    assert.equal(p.states()[1], "OPEN");
    assert.deepEqual(p.carried(), []);
  });
}

test("C3: the same gate-file change in main leaves an ordinary risky PR's carry alone (GUARD)", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1], base: { "scripts/ship/merge-gate.js": "// gate v1\n" } });
  p.advance("scripts/ship/merge-gate.js", "// gate v2 from main\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.equal(run.stdout.match(ANY)?.length, 2, say(run));
});

test("C4: a gate PR edited by hand after the approval, even by a docs-style change: not carried, naming its rule (GUARD)", { timeout: 300000 }, (t) => {
  const p = gatePr(t);
  p.onBranch(1, () => { put(p.wt, GATE, "// the PR's edit\n// a comment\n"); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "edit after the approval"); });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /not carried: 2[bd]: /);
  assert.deepEqual(p.carried(), []);
  assert.equal(p.states()[1], "OPEN");
});

test("C4: a merge resolved by hand on a gate PR: not carried (GUARD)", { timeout: 300000 }, (t) => {
  const p = gatePr(t);
  p.advance("B/base.txt", "base moved\n");
  p.onBranch(1, () => {
    gitIn(p.wt, "merge", "-q", "--no-edit", "--no-commit", "origin/main");
    put(p.wt, "B/by-hand.txt", "added while resolving\n");
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Merge origin/main, edited by hand");
  });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /not carried: 2c: /);
  assert.deepEqual(p.carried(), []);
});

test("C4: approvalCarry off: a gate PR carries nothing and says so (GUARD)", { timeout: 300000 }, (t) => {
  const p = gatePr(t);
  put(p.trust, "switches.json", JSON.stringify({ approvalCarry: { value: "off", at: new Date().toISOString(), by: "owner" } }));
  p.advance("B/base.txt", "base moved\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(run.stdout, /approval carry: off/);
  assert.doesNotMatch(say(run), /approval carried/);
  assert.ok(fs.existsSync(path.join(p.trust, "switches.json")));
});

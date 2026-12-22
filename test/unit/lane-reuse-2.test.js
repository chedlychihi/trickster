// #651 (docs/specs/ci-route-reuse.md values 10 and 11, local greens only), part 2 (#708): see lane-reuse.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { three, commit, redOnB, fixB, green, red, counts } = require("../helpers/lane-reuse");


test("never reuses on a dirty tree or with --lane or --all", { timeout: 240000 }, (t) => {
  const p = redOnB(t);
  fixB(p);
  put(p.wt, "untracked.txt", "dirty");
  green(p);
  assert.deepEqual(counts(p), [2, 2, 2], "dirty: every lane runs");
  fs.rmSync(path.join(p.wt, "untracked.txt"));
  green(p, ["--lane", "A"]);
  assert.deepEqual(counts(p), [3, 2, 2], "--lane runs the named lane");
  green(p);
  assert.deepEqual(counts(p), [3, 3, 2], "the clean check reuses A and C and runs B");
  green(p, ["--all"]);
  assert.deepEqual(counts(p), [4, 4, 3], "--all runs every lane");
});

test("a red run voids that lane's older green of the same key and no other", { timeout: 240000 }, (t) => {
  const p = three(t);
  green(p);
  put(p.wt, ".trickster-count-failA", "x");
  red(p, ["--all"]);
  fs.rmSync(path.join(p.wt, ".trickster-count-failA"));
  const before = counts(p);
  commit(p, { "notes/A.txt": "unrelated" });
  green(p);
  // B is the fallback lane and notes/ matches no lane, so B runs as well
  assert.deepEqual(counts(p), [before[0] + 1, before[1] + 1, before[2]]);
});

test("never reuses a fallback-selected lane, though its own files did not change", { timeout: 240000 }, (t) => {
  const p = three(t);
  commit(p, { "notes.txt": "one" });
  green(p);
  commit(p, { "notes.txt": "two" });
  green(p);
  assert.deepEqual(counts(p), [1, 2, 1]);
});

test("never saves a lane whose files changed while it ran", { timeout: 240000 }, (t) => {
  const p = three(t, { b: "BROKEN" });
  put(p.wt, ".trickster-count-editC", "x");
  red(p);
  fs.rmSync(path.join(p.wt, ".trickster-count-editC"));
  gitIn(p.wt, "checkout", "--", "C/input.txt");
  fixB(p);
  green(p);
  assert.deepEqual(counts(p), [1, 2, 2], "C runs again, A is reused");
});


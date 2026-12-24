// #1256 Part B, journey overdue (Spec value 9): a step left alone for quietMinutes is one line with its reason at the next
// session start and in doctor. Helper: test/helpers/next-step.js; times are older facts, never a wait.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world } = require("../helpers/next-step");

const T = { timeout: 240000 };
const dirty = (p) => fs.writeFileSync(path.join(p.wt, "A", "input.txt"), "dirty");
const stale = (p, id, branch = "feature/x", min = 40) => p.fact(id, "built", { branch, commit: p.head() }, min);
const LINE = /A change: built 4\d min ago, not shipped: .*uncommitted/;

test("a built head not shipped for 40 minutes is one line, with the reason, at session start and in doctor", T, (t) => {
  const p = world(t);
  p.work("two"); p.handoff(); dirty(p); stale(p, 1);
  assert.match(p.welcome(), LINE);
  assert.match(p.doctor(), LINE);
});

test("a step at work, a parked story and a done one are silent; only the forgotten story speaks", T, (t) => {
  const p = world(t);
  p.work("two"); p.handoff(); dirty(p); stale(p, 1);
  p.add("At work"); p.add("Parked"); p.add("Finished");
  for (const id of [2, 3, 4]) stale(p, id, `feature/o${id}`);
  assert.equal(p.agent("builder", { id: 2 }).start().status, 0);
  p.story("hold", "3", "later", "--until", "2099-01-01");
  p.fact(4, "resolved", { kind: "done" }, 5);
  const said = p.doctor();
  assert.match(said, LINE);
  assert.doesNotMatch(said, /(At work|Parked|Finished): built/);
});

test("more than five overdue steps are five lines and +N more", T, (t) => {
  const p = world(t);
  p.work("two");
  for (let id = 2; id <= 7; id++) p.add(`Story ${id}`);
  for (let id = 1; id <= 7; id++) stale(p, id, `feature/o${id}`);
  const said = p.doctor();
  assert.equal((said.match(/: built \d+ min ago, not shipped:/g) || []).length, 5, said);
  assert.match(said, /\+2 more/);
});

test("a run that never comes is one line; GitHub not reached says `runs not read` and guesses nothing", T, (t) => {
  const p = world(t);
  p.work("two"); p.push(); stale(p, 1);
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" }, 39);
  p.fact(1, "pr", { pr: 1, branch: "feature/x" }, 39, "ship");
  p.pull([]);
  assert.match(p.doctor(), /A change: .*no run/i);
  p.env.FAKE_GH_DOWN = "1";
  const down = p.doctor();
  assert.match(down, /runs not read/);
  assert.doesNotMatch(down, /A change: .*no run/i);
});

test("a step before the build from long before the start mark is no call and no overdue line", T, (t) => {
  const p = world(t);
  p.fact(1, "tests-written", { branch: "feature/x", commit: p.head() }, 30000);
  assert.doesNotMatch(p.next(), /tests written/);
  assert.doesNotMatch(p.doctor(), /A change: tests written/);
  p.fact(1, "tests-written", { branch: "feature/x", commit: p.head() }, 40);
  assert.match(p.next(), /"A change" \(#1\).*tests written/);
});

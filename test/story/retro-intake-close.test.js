// Retro intake (#395, docs/features/how-trickster-learns.md, tests plan 11, 12, 12b, 12c): `retro gather` lists the open entries,
// `retro report` copies them, `retro close --report` closes the ones the report covered and moves the emptied session
// retro stories to done. The CLI runs in a throwaway project with a fake gh; the entries are written by `story retro log`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { intake } = require("../helpers/retro-intake");

const idOf = (ref) => Number(String(ref).replace(/^\D+/, ""));
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const DATE = "2026-12-01";

test("gather: the open entries with count and lastAt, the numbers, the line's count; closed ones and entries-less old stories as asked", (t) => {
  const p = intake(t);
  p.problem(1, "correction", "rule:closed");
  p.ok("retro", "close", "--report", p.report("2026-11-30", ["1.r1"]));
  p.problem(1, "correction", "docs");
  p.problem(1, "correction", "docs");
  p.problem(1, "correction", "rule:once");
  p.problem(1, "red-check", "tests"); // a record, counted and never open (#689)
  const old = p.ok("add", "[Retro] Session problems 2026-11-20", "--done-when", "problems handled").match(/#(\d+)/)?.[1];
  p.ok("step", "add", old, "task", "an idea filed by hand", "--serves", "1");
  p.ok("step", "add", old, "task", "another one", "--serves", "1");
  const said = p.ok("retro", "gather");
  assert.match(said, /, 2 open problems\s*$/m);
  const gathered = p.gathered();
  assert.ok(Number.isFinite(Date.parse(gathered.gatheredAt)), `gatheredAt ${gathered.gatheredAt}`);
  assert.deepEqual(gathered.problems.map((one) => [idOf(one.story), one.signal, one.subject, one.count]), [[1, "correction", "docs", 2], [1, "correction", "rule:once", 1]]);
  for (const one of gathered.problems) for (const key of ["cause", "evidence", "at", "lastAt"]) assert.ok(one[key], `${one.subject} has ${key}`);
  assert.deepEqual(gathered.automatic, [{ signal: "red-check", subject: "tests", count: 1 }]);
  assert.deepEqual([gathered.numbers.problems, gathered.numbers.problemRepeats], [2, 3]);
  assert.deepEqual(gathered.oldProblemStories.map((one) => [String(one.id), one.title, one.openSteps]), [[old, "[Retro] Session problems 2026-11-20", 2]]);
});

test("close: the entries the report covered are closed, one recorded after the gather stays open, the line counts both", (t) => {
  const p = intake(t);
  p.problem(1, "correction", "docs");
  p.problem(1, "correction", "rule:b");
  const report = p.report(DATE, ["1.r1", "1.r2"]);
  p.problem(1, "correction", "rule:late");
  const said = p.ok("retro", "close", "--report", report);
  assert.match(said, new RegExp(`Retro ${DATE}: 2 problems closed, \\d+ left open`));
  const by = Object.fromEntries(p.entries().map((entry) => [entry.subject, entry]));
  for (const subject of ["docs", "rule:b"]) assert.deepEqual([by[subject].closed?.by, Boolean(by[subject].closed?.at)], [`retro ${DATE}`, true], subject);
  assert.equal(by["rule:late"].closed ?? null, null, "recorded after the gather: still open");
});

test("close: an entry that repeated after the gather stays open; the report copies gatheredAt, count and lastAt", (t) => {
  const p = intake(t);
  p.problem(1, "correction", "docs");
  const report = p.report(DATE, ["1.r1"]);
  const saved = read(report);
  assert.equal(saved.gatheredAt, p.gathered().gatheredAt);
  assert.deepEqual(saved.problems.map((one) => [idOf(one.story), one.signal, one.subject, one.count]), [[1, "correction", "docs", 1]]);
  assert.ok(saved.problems[0].lastAt && saved.problems[0].at);
  p.problem(1, "correction", "docs");
  const said = p.ok("retro", "close", "--report", report);
  assert.match(said, /: 0 problems closed, 1 left open/);
  const [entry] = p.entries();
  assert.deepEqual([entry.count, entry.closed ?? null], [2, null]);
});

test("close: a session retro story with every entry closed and no open step goes to done; one with an open entry, and an old problems story, stay", (t) => {
  const p = intake(t, { story: false });
  const old = p.ok("add", "[Retro] Session problems 2026-11-20").match(/#(\d+)/)?.[1];
  p.handoff("first");
  p.problem(null, "correction", "rule:a");
  p.handoff("second");
  p.problem(null, "correction", "rule:b");
  const report = p.report(DATE, p.sessionStories().map((one) => `${one.id}.r1`));
  p.problem(null, "correction", "rule:c"); // joins the second session's story after the gather
  p.ok("retro", "close", "--report", report);
  const [first, second] = p.sessionStories();
  assert.equal(p.item(first.id).stage, "done");
  assert.match(JSON.stringify(p.item(first.id)), new RegExp(`closed by retro ${DATE}`));
  assert.notEqual(p.item(second.id).stage, "done", "its rule:c entry is open");
  assert.notEqual(p.item(old).stage, "done", "an old problems story is never moved by close");
});

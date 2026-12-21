// A broken main shows red (docs/specs/main-red-shows.md, #952, Test plan 1 to 7): when the merge base is the checked commit itself
// and the tree is clean, a red lane is compared with nothing: it stays red, no replay, no `redOnBase`, never saved as green.
// Choices of this test (the spec leaves them open): the lines are `unit: red on main itself` and
// `unit: red, the full check compares with nothing` (spec values 1 and 3); "the base branch itself" is the fixture's main checkout.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { replayFixture, runsRows, testFile, PASSES } = require("../helpers/replay-red");
const { check, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");

const out = (run) => run.stdout + run.stderr;
const ON_MAIN = /^unit: red on main itself$/m;
const NOTE = /^unit: already red on main/m;
const onMain = (p, args) => check(p, args, { cwd: p.main, timeout: 90000 });
const laneRuns = (p) => p.ran().filter((one) => one.name === "a.test.js");
/** the common red-on-main verdict: exit 1, the failing test named, the line printed, no replay, no redOnBase */
function assertRed(p, run) {
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, ON_MAIN, out(run));
  assert.match(out(run), /fails/, "the failing test is named");
  assert.doesNotMatch(out(run), NOTE);
  assert.equal(laneRuns(p).length, 1, "the lane ran once, no replay");
  const rows = runsRows(p);
  assert.equal(rows.pop().redOnBase?.length || 0, 0, "no redOnBase entry");
}

test("on main itself, clean: a plain check stays red, prints the line, no replay", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  assertRed(p, onMain(p, []));
});

test("on main itself, clean: --lane unit --no-post (GitHub's form) stays red the same way", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  assertRed(p, onMain(p, ["--lane", "unit", "--no-post"]));
});

test("main with an uncommitted change and a file that fails without it too: the replay passes it as before", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  put(p.main, "T/b.test.js", testFile(p.log, `${PASSES} // uncommitted edit`));
  const run = onMain(p, ["--all", "--no-post"]);
  assert.equal(run.status, 0, out(run));
  assert.match(run.stdout, NOTE);
});

test("a commit behind a base branch that moved on, clean: red as on main, no replay", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  put(p.main, "docs/later.md", "later");
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-qm", "main moved on");
  const run = check(p, ["--lane", "unit", "--no-post"], { timeout: 90000 });
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, ON_MAIN, out(run));
  assert.doesNotMatch(out(run), NOTE);
  assert.equal(laneRuns(p).length, 1, "no replay");
});

test("a branch with no commit yet, clean, is red like main", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  const run = check(p, ["--lane", "unit", "--no-post"], { timeout: 90000 });
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, ON_MAIN, out(run));
  assert.equal(laneRuns(p).length, 1, "no replay");
});

test("a branch one commit ahead: check --all never replays, check --all --no-post replays as before", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.editB();
  const full = check(p, ["--all"], { timeout: 90000 });
  assert.equal(full.status, 1, out(full));
  assert.match(full.stdout, /^unit: red, the full check compares with nothing$/m, out(full));
  assert.doesNotMatch(out(full), NOTE);
  assert.equal(laneRuns(p).length, 1, "no replay in the full check");
  const quiet = check(p, ["--all", "--no-post"], { timeout: 90000 });
  assert.equal(quiet.status, 0, out(quiet));
  assert.match(quiet.stdout, NOTE);
});

test("an untracked file that git ignores beside a clean main still leaves the lane red", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "scratch.out\n");
  put(p.main, "scratch.out", "ignored");
  assertRed(p, onMain(p, []));
});

test("after a red on main the lane has no saved green: the next check runs it again", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  assert.equal(onMain(p, []).status, 1);
  const again = onMain(p, []);
  assert.equal(again.status, 1, out(again));
  assert.equal(laneRuns(p).length, 2, "the lane ran again, nothing was reused");
});

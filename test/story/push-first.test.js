// #1273 value 7 (docs/specs/first-try.md, journey push-first, Test plan 8): with a pull request open on GitHub, a reviewer
// is told to push first at its start and at its verdict, also when only docs changed. Real hook and CLI, the fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn, twoAtOnce } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { command } = require("../helpers/verdict-command");

test("a docs-only commit that is not on the pull request holds the reviewer's start and verdict until it is pushed", { timeout: 240000 }, (t) => {
  const p = gating(t);
  twoAtOnce([p.main, p.wt], "card-reviewer");
  p.baseGate();
  const push = () => gitIn(p.wt, "push", "-q", "origin", "feature/x");
  p.commit("docs/notes.md", "one é\n");
  push();
  p.openPr();
  assert.equal(p.start("card-reviewer").status, 0);
  p.commit("docs/notes.md", "two é\n");
  const late = p.start("card-reviewer");
  assert.equal(late.status, 2, late.stderr);
  assert.match(late.stderr, /not on (origin|PR #1)/);
  // the verdict of the reviewer started above: a new start at this head is refused
  command(p, "card-reviewer", "card-reviewer-1", ["APPROVED", "--sha", p.head()]);
  assert.match(`${p.verdictRun.stdout}${p.verdictRun.stderr}`, /push first: [0-9a-f]+ is not on PR #1 yet/);
  assert.deepEqual(p.verdicts(), []);
  push();
  const again = p.start("card-reviewer");
  assert.equal(again.status, 0, again.stderr);
});

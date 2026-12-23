// #1092 (docs/specs/path-by-risk.md, part B; was #878): on the risky route `merge <pr>` needs the security-reviewer's APPROVED at
// the PR head and no isolation verdict; an old isolation CHANGES blocks, on any route, until a security APPROVED at the head.
// Reviewers report through the real agents-status hook (test/helpers/review-hook.js); fake gh (test/helpers/merge-train.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { train } = require("../helpers/merge-train");
const { reviewing, routeOf } = require("../helpers/review-hook");

const T = { timeout: 300000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const NEEDS = "risky route needs the security-reviewer's APPROVED at";

/** PR #1's story on `route` (PR #2's normal), both green and approved */
function pr(t, route) {
  const p = reviewing(train(t, [{}, {}]));
  routeOf(p, 1, route);
  p.say = (role, verdict, sha = p.heads[0]) => p.review(role, { story: 1, branch: "feature/pr1", verdict, sha });
  return p;
}
const refused = (p) => {
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.ok(say(run).includes(NEEDS), say(run));
  assert.ok(!say(run).includes("isolation-reviewer"), say(run));
  assert.equal(p.states()[1], "OPEN");
};
const merges = (p) => {
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.equal(p.states()[1], "MERGED");
};

test("merge <pr>: a risky PR with no security verdict is refused; the security APPROVED then merges it with no isolation verdict", T, (t) => {
  const p = pr(t, "risky");
  refused(p);
  p.say("security-reviewer", "APPROVED");
  merges(p);
});

test("merge <pr>: a risky PR whose latest security verdict at its head is CHANGES is refused, never merged", T, (t) => {
  const p = pr(t, "risky");
  p.say("security-reviewer", "APPROVED");
  p.again("security-reviewer", { verdict: "CHANGES", sha: p.heads[0] });
  refused(p);
});

test("merge <pr>: a risky PR whose security APPROVED sits on an older sha is refused (a stale sha counts for nothing)", T, (t) => {
  const p = pr(t, "risky");
  p.say("security-reviewer", "APPROVED", p.base);
  refused(p);
});

test("merge <pr>: a normal-route PR with an isolation CHANGES is refused naming the security-reviewer, whose APPROVED merges it", T, (t) => {
  const p = pr(t, "normal");
  p.say("isolation-reviewer", "CHANGES");
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /security-reviewer/);
  assert.equal(p.states()[1], "OPEN");
  p.say("security-reviewer", "APPROVED");
  merges(p);
});

test("merge --train: a risky PR with no security verdict at its head is not merged by the train (it names the security-reviewer only); the normal PR merges", T, (t) => {
  const p = pr(t, "risky");
  const run = p.train();
  assert.ok(say(run).includes(NEEDS), say(run));
  assert.ok(!say(run).includes("isolation-reviewer"), say(run));
  assert.equal(p.states()[1], "OPEN");
  assert.equal(p.states()[2], "MERGED");
});

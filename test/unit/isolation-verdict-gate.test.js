// #878 (docs/specs/isolation-verdict-gate.md, Test plan): on the risky route `merge <pr>` also needs the isolation-reviewer's
// APPROVED at the PR head, next to the security-reviewer's; its CHANGES blocks; another route is unaffected; an older sha counts for nothing.
// Reviewers report through the real agents-status hook (test/helpers/review-hook.js); fake gh (test/helpers/merge-train.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { train } = require("../helpers/merge-train");
const { reviewing, routeOf } = require("../helpers/review-hook");

const T = { timeout: 300000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const NEEDS = "risky route needs the isolation-reviewer's APPROVED at";

/** PR #1's story on `route` (PR #2's normal), both green and approved; the security-reviewer approved PR #1's head when `secured` */
function pr(t, route, secured = true) {
  const p = reviewing(train(t, [{}, {}]));
  routeOf(p, 1, route);
  p.say = (role, verdict, sha = p.heads[0]) => p.review(role, { story: 1, branch: "feature/pr1", verdict, sha });
  if (secured) p.say("security-reviewer", "APPROVED");
  return p;
}
const refused = (p) => {
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.ok(say(run).includes(NEEDS), say(run));
  assert.equal(p.states()[1], "OPEN");
};

test("merge <pr>: a risky PR with the security APPROVED and no isolation verdict at its head is refused; the isolation APPROVED then merges it", T, (t) => {
  const p = pr(t, "risky");
  refused(p);
  p.say("isolation-reviewer", "APPROVED");
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED");
});

test("merge <pr>: a risky PR whose latest isolation verdict at its head is CHANGES is refused, never merged", T, (t) => {
  const p = pr(t, "risky");
  p.say("isolation-reviewer", "APPROVED");
  p.say("isolation-reviewer", "CHANGES");
  refused(p);
});

test("merge <pr>: a risky PR whose isolation APPROVED sits on an older sha is refused (a stale sha counts for nothing)", T, (t) => {
  const p = pr(t, "risky");
  p.say("isolation-reviewer", "APPROVED", p.base);
  refused(p);
});

test("merge <pr>: a normal-route PR merges with no isolation verdict at all (guard)", T, (t) => {
  const p = pr(t, "normal", false);
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED");
});

test("merge --train: a risky PR with no isolation verdict at its head is not merged by the train (it names the missing reviewer); the normal PR merges", T, (t) => {
  const p = pr(t, "risky");
  const run = p.train();
  assert.ok(say(run).includes(NEEDS), say(run));
  assert.equal(p.states()[1], "OPEN");
  assert.equal(p.states()[2], "MERGED");
});

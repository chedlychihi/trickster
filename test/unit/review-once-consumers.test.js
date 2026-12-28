// #1089 A: check settlement and agent stop use the merge gate's verified subject rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn, templateSet } = require("../helpers/project");
const { train } = require("../helpers/merge-train");
const { routeOf, reviewing } = require("../helpers/review-hook");
const { put } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { settle } = require("../../scripts/hooks/review-settle");
const T = { timeout: 300000 };
// the git fixture built once per file and copied per test (#711)
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

function project(t, file) {
  // #1265: a security approval stays over ordinary files only where the branch holds a risky one
  const p = train(t, [{ files: { "A/pr1.txt": "change 1\n", "app/hooks/g.txt": "g\n" }, story: { approved: false } }], { template: tpls });
  routeOf(p, 1, "risky");
  for (const role of ["card-reviewer", "security-reviewer"]) p.fact(1, "verdict", "hook", { role, verdict: "APPROVED", sha: p.heads[0] });
  gitIn(p.wt, "checkout", "-q", "feature/pr1");
  put(p.wt, file, "follow-up\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "follow-up");
  p.head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  return p;
}

for (const [file, expected] of [["CHANGELOG.md", true], ["test/plain.test.js", false], ["A/code.js", false]]) {
  test(`check settles by the carry table: ${file}`, T, (t) => {
    const p = project(t, file), store = openStore(p.wt);
    settle({ root: p.wt, store, now: Date.now() }, 1, p.head, "check", { green: true });
    assert.equal(p.facts("approved").some((one) => one.data.sha === p.head), expected);
  });
}

test("check carries nothing if the trusted base is unreadable", T, (t) => {
  const p = project(t, "CHANGELOG.md"), store = openStore(p.wt);
  gitIn(p.wt, "update-ref", "-d", "refs/remotes/origin/main");
  settle({ root: p.wt, store, now: Date.now() }, 1, p.head, "check", { green: true });
  assert.equal(p.facts("approved").length, 0);
});

test("check cannot carry an unread delta", T, (t) => {
  const p = project(t, "CHANGELOG.md"), store = openStore(p.wt);
  const tree = gitIn(p.wt, "rev-parse", `${p.head}^{tree}`).trim();
  require("node:fs").unlinkSync(require("node:path").join(p.main, ".git", "objects", tree.slice(0, 2), tree.slice(2)));
  settle({ root: p.wt, store, now: Date.now() }, 1, p.head, "check", { green: true });
  assert.equal(p.facts("approved").length, 0);
});

test("open isolation CHANGES blocks check until the security-reviewer approves the new head", T, (t) => {
  const p = project(t, "CHANGELOG.md"), store = openStore(p.wt);
  p.fact(1, "verdict", "hook", { role: "isolation-reviewer", verdict: "CHANGES", sha: p.heads[0] });
  settle({ root: p.wt, store, now: Date.now() }, 1, p.head, "check", { green: true });
  assert.equal(p.facts("approved").length, 0);
  p.fact(1, "verdict", "hook", { role: "security-reviewer", verdict: "APPROVED", sha: p.head });
  settle({ root: p.wt, store, now: Date.now() }, 1, p.head, "check", { green: true });
  assert.ok(p.facts("approved").some((one) => one.data.sha === p.head));
});

test("agent stop settles a fresh card verdict with security carried over a test fix", T, (t) => {
  const p = reviewing(project(t, "test/plain.test.js"));
  put(p.trust, "checks.json", JSON.stringify({ sha: p.head, greens: { [p.head]: { lanes: [] } } }));
  // No hand-off: auto-ship must return its explanation without starting a detached process.
  p.review("card-reviewer", { branch: "feature/pr1", verdict: "APPROVED", sha: p.head });
  assert.ok(p.facts("approved").some((one) => one.data.sha === p.head));
});

// #997 Part A (docs/features/reviews-and-building.md, Test plan): a `built` or `tests-written` fact line is judged against the branch it
// names (not the story's link), by one validator `factProblem` (scripts/story/fact-check.js), and a refusal states its one cause,
// for the builder and the test-writer alike. The real agents-status hook is run as Claude Code runs it (test/helpers/review-gate.js:
// story #1 linked to feature/x). Choices of these tests (the spec leaves the wording of hashes open): a cause names a commit by
// its first 7 digits or more; the cause is in the story's `finding` log entries (the stop records, it never refuses). The
// builderCheck profiles, tiny, light, no link and Codex collect keep their results: test/unit/builder-end-check-hook*.test.js stay as they are.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { onBase } = require("../helpers/builder-profile");

const H = "[0-9a-f]{7,40}";

/** a branch from main in the build worktree with `commits` ([file, subject]); the worktree goes back to feature/x → their shas */
function branchOf(p, name, commits) {
  gitIn(p.wt, "switch", "-q", "-c", name, "main");
  const shas = commits.map(([file, subject]) => p.commit(file, `${subject} é`, subject));
  gitIn(p.wt, "switch", "-q", "feature/x");
  return shas;
}
const texts = (p) => p.findings().map((one) => String(one.text)).join("\n");
const short = (sha) => sha.slice(0, 7);

/** a builder's start on `branch` and its stop with the built line `line` */
function built(p, branch, line) {
  assert.equal(p.start("builder", { branch }).status, 0);
  const stop = p.stop("builder", `DONE: built é\nProcesses left: none\nfact: built ${line}`);
  assert.equal(stop.status, 0, stop.stderr);
}
/** a test-writer's start on `branch` and its stop with `line` */
function written(p, branch, line) {
  assert.equal(p.start("test-writer", { branch }).status, 0);
  const stop = p.stop("test-writer", `DONE: tests é\nProcesses left: none\nfact: tests-written ${line}`);
  assert.equal(stop.status, 0, stop.stderr);
}

test("built is judged against the line's branch: the story linked to feature/x, the builder on feature/y with a green check there", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [sha] = branchOf(p, "feature/y", [["A/y.js", "Y change"]]);
  p.addRuns([p.checkRow({ branch: "feature/y", sha })]);
  built(p, "feature/y", `branch=feature/y commit=${sha}`);
  assert.equal(p.factsOf("built").length, 1, `no built fact; findings: ${texts(p)}`);
});

test("a built line naming another branch than the brief's is refused with both names", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [sha] = branchOf(p, "feature/y", [["A/y.js", "Y change"]]);
  p.addRuns([p.checkRow({ branch: "feature/y", sha })]);
  built(p, "feature/x", `branch=feature/y commit=${sha}`);
  assert.equal(p.factsOf("built").length, 0);
  assert.match(texts(p), /feature\/y[\s\S]*feature\/x|feature\/x[\s\S]*feature\/y/);
});

test("a built commit that is not the head of the line's branch: the cause names the commit, the head and the branch", { timeout: 180000 }, (t) => {
  const p = gating(t);
  onBase(p, "new"); // the head is judged under none and new; touched and all keep an older commit with a green row
  const [old, head] = branchOf(p, "feature/y", [["A/y.js", "Y change"], ["A/y2.js", "Y more"]]);
  p.addRuns([p.checkRow({ branch: "feature/y", sha: old })]);
  built(p, "feature/y", `branch=feature/y commit=${old}`);
  assert.equal(p.factsOf("built").length, 0);
  assert.match(texts(p), new RegExp(`commit ${short(old)}\\w* is not the head ${short(head)}\\w* of feature/y`));
});

test("a built head with no green check: the cause says no green check at the commit", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [sha] = branchOf(p, "feature/y", [["A/y.js", "Y change"]]);
  built(p, "feature/y", `branch=feature/y commit=${sha}`);
  assert.equal(p.factsOf("built").length, 0);
  assert.match(texts(p), new RegExp(`no green check at ${short(sha)}`));
});

test("a test-writer's line naming a branch that does not exist: the cause says branch <b> not found", { timeout: 180000 }, (t) => {
  const p = gating(t);
  written(p, "feature/gone", "branch=feature/gone commit=abc1234 failing=2");
  assert.equal(p.factsOf("tests-written").length, 0);
  assert.match(texts(p), /branch feature\/gone not found/);
});

test("a test-writer's line naming the second qualifying Tests first commit is recorded too (#1307)", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [, second] = branchOf(p, "feature/t", [["A/first.test.js", "Tests first: first (failing)"], ["A/second.test.js", "Tests first: second (failing)"]]);
  written(p, "feature/t", `branch=feature/t commit=${second} failing=2`);
  assert.equal(p.factsOf("tests-written").length, 1, texts(p));
});

test("a test-writer's commit whose body holds the Tests first: line is recorded (#1307)", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [sha] = branchOf(p, "feature/t", [["A/first.test.js", "test: cart\n\nWhy it fails today.\n\nTests first: cart (failing)"]]);
  written(p, "feature/t", `branch=feature/t commit=${sha} failing=2`);
  assert.equal(p.factsOf("tests-written").length, 1, texts(p));
});

test("a test-writer's first commit that is not Tests first: names its subject", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [sha] = branchOf(p, "feature/t", [["A/first.test.js", "Add cart tests"]]);
  written(p, "feature/t", `branch=feature/t commit=${sha} failing=2`);
  assert.equal(p.factsOf("tests-written").length, 0);
  assert.match(texts(p), /Add cart tests[\s\S]*Tests first:|Tests first:[\s\S]*Add cart tests/); // #1307: the words are free
});

test("a test-writer's line with failing=0 is refused and says failing=0", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [sha] = branchOf(p, "feature/t", [["A/first.test.js", "Tests first: cart (failing)"]]);
  written(p, "feature/t", `branch=feature/t commit=${sha} failing=0`);
  assert.equal(p.factsOf("tests-written").length, 0);
  assert.match(texts(p), /failing=0/);
});

test("a spec commit before the Tests first commit is fine: the fact names the Tests first commit and is recorded (#1012)", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [, sha] = branchOf(p, "feature/t", [["docs/specs/cart.md", "Spec: cart"], ["A/first.test.js", "Tests first: cart (failing)"]]);
  written(p, "feature/t", `branch=feature/t commit=${sha} failing=2`);
  assert.equal(p.factsOf("tests-written").length, 1, texts(p));
});

test("a Tests first commit after the first code commit is still refused (#1012 guard)", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const [, sha] = branchOf(p, "feature/t", [["src/cart.js", "Cart code"], ["A/first.test.js", "Tests first: cart (failing)"]]);
  written(p, "feature/t", `branch=feature/t commit=${sha} failing=2`);
  assert.equal(p.factsOf("tests-written").length, 0);
});

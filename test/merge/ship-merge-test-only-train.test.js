// #401: `merge --train` picks a fact-less test-only PR and leaves a fact-less PR with code out (ready() is shared with `merge <pr>`).
const test = require("node:test");
const assert = require("node:assert/strict");
const { train } = require("../helpers/merge-train");

test("train: a test-only PR with no tests-written fact merges, a code PR with no fact stays open", { timeout: 300000 }, (t) => {
  const p = train(t, [
    { files: { "test/gate.test.js": "// t\n" }, story: { kind: "fix" } },
    { files: { "src/gate.js": "// code\n" }, story: { kind: "fix" } },
  ]);
  const run = p.train();
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
});

// #353 (docs/features/reviews-and-building.md): ready() reads the fact of the PR's own branch; a docs-only PR is exempt
test("train: a docs-only PR with no tests-written fact merges (#353)", { timeout: 300000 }, (t) => {
  const p = train(t, [
    { files: { "docs/specs/x.md": "<!-- template: spec -->\n# spec\n\n## Spec values\n\nx\n\n## Test plan\n\nx\n\n## Status\n\nx\n" }, story: { kind: "feature" } },
    { files: { "src/gate.js": "// code\n" }, story: { kind: "feature" } },
  ]);
  const run = p.train();
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
});

test("train: a code PR whose story has a tests-written fact only of another branch stays open (#353)", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: { "src/gate.js": "// code\n" }, story: { kind: "feature" } }]);
  p.fact(1, "tests-written", "test-writer", { branch: "feature/older-part", commit: "abc1234", failing: 1 });
  const run = p.train();
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

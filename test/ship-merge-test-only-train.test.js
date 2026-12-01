// #401: `merge --train` picks a fact-less test-only PR and leaves a fact-less PR with code out (ready() is shared with `merge <pr>`).
const test = require("node:test");
const assert = require("node:assert/strict");
const { train } = require("./helpers/merge-train");

test("train: a test-only PR with no tests-written fact merges, a code PR with no fact stays open", { timeout: 300000 }, (t) => {
  const p = train(t, [
    { files: { "test/gate.test.js": "// t\n" }, story: { kind: "fix" } },
    { files: { "src/gate.js": "// code\n" }, story: { kind: "fix" } },
  ]);
  const run = p.train();
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
});

// Fact-line parsing (#313 part 3, spec "Rules (unit)"): scripts/story/fact-lines.js, a pure function; the hook that
// uses it is covered by test/journeys/story-facts-by-tool.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseReport } = require("../scripts/story/fact-lines");

test("a tests-written line of the test-writer parses to its data, failing as a number", () => {
  const done = parseReport("DONE: 3 tests\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3\n", "test-writer");
  assert.deepEqual(done, { facts: [{ kind: "tests-written", data: { branch: "feature/a-1-cart", commit: "abc1234", failing: 3 } }], verdict: null, bad: [] });
});

test("a line with a missing or wrong key is bad and gives no fact", () => {
  const done = parseReport("fact: tests-written branch=feature/x failing=three", "test-writer");
  assert.equal(done.facts.length, 0);
  assert.equal(done.bad.length, 1);
  assert.match(done.bad[0].why, /commit, failing/);
});

test("a role writes only its own kinds: a reviewer's built line is bad", () => {
  const done = parseReport("fact: built branch=feature/x commit=abc1234", "card-reviewer");
  assert.deepEqual([done.facts.length, done.bad.length], [0, 1]);
  assert.match(done.bad[0].why, /card-reviewer/);
});

test("an unknown fact kind is bad, naming the kinds", () => {
  const done = parseReport("fact: merged pr=5", "builder");
  assert.match(done.bad[0].why, /unknown fact kind "merged"/);
});

test("a verdict line gives the verdict and sha; a malformed one is bad", () => {
  assert.deepEqual(parseReport("verdict: approved sha=abc1234", "card-reviewer").verdict, { verdict: "APPROVED", sha: "abc1234" });
  const done = parseReport("verdict: APPROVED", "card-reviewer");
  assert.equal(done.verdict, null);
  assert.equal(done.bad.length, 1);
});

test("the last line of a kind wins; text without fact lines parses to nothing", () => {
  const two = parseReport("fact: built branch=a commit=abc1234\nfact: built branch=b commit=def5678", "builder");
  assert.deepEqual(two.facts.map((one) => one.data.branch), ["b"]);
  assert.deepEqual(parseReport("DONE: all green, no lines", "builder"), { facts: [], verdict: null, bad: [] });
});

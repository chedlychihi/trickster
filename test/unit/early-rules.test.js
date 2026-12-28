// #1208 part G (docs/features/reviews-and-building.md value 5, Test plan "Rules"): a builder's and a test-writer's report says what
// it did not run; the hand-back asks for the line once. The word matching of part C and the spellings of part E are run
// through their commands, in test/story/old-tests.test.js and test/install/wide-run.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gating } = require("../helpers/review-gate");

const T = { timeout: 180000 };
const handBack = (p, role, message, id = `${role}-1`) => p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: `trickster:${role}`, agent_id: id, tool_input: { message } });
const report = (line = null) => ["PARTIAL: half of it é", line, "Processes left: none"].filter(Boolean).join("\n");

for (const role of ["builder", "test-writer"]) {
  test(`a ${role}'s hand-back without a Not run line is asked for it once`, T, (t) => {
    const p = gating(t);
    assert.equal(p.start(role).status, 0);
    const first = handBack(p, role, report());
    assert.equal(first.status, 2, `${first.stdout}${first.stderr}`);
    assert.match(first.stderr, /Not run: <test files or lanes>: <why>|Not run: none/);
    assert.equal(handBack(p, role, report()).status, 0, "asked once");
  });
}

test("a report with `Not run:` passes at once, and a reviewer is never asked", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, "builder", report()).status, 2, "the gate is there");
  for (const line of ["Not run: none", "Not run: test/a.test.js: no time left"]) assert.equal(handBack(p, "builder", report(line), `builder ${line.length}`).status, 0, line);
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(handBack(p, "card-reviewer", report()).status, 0);
});

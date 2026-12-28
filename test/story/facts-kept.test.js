// An agent's fact lines are never lost (#984, docs/features/reviews-and-building.md): the start hook was killed, so no PreToolUse
// ever reaches agents-status; the agent's own brief (the first user entry of its transcript) ties it to its story.
const test = require("node:test");
const assert = require("node:assert/strict");
const { CARD, world, written } = require("../helpers/facts-kept");
const { testsLine } = require("../helpers/tests-first-line");

test("a test-writer whose start was lost: its stop records tests-written on the story of its brief", { timeout: 60000 }, (t) => {
  const p = world(t, { kind: "feature" });
  require("../helpers/spec-ready").readySpec(p, 1); // the start's gate runs again and passes
  const agent = p.agent("test-writer", "tw-1");
  // SubagentStart comes before the transcript has the brief: the agent is listed with no story
  assert.equal(agent.begin().status, 0);
  agent.brief(CARD(1));
  const stop = agent.stop(`DONE: 3 tests failing.\nProcesses left: none\n${testsLine(p)}`);
  assert.equal(stop.status, 0, stop.stderr);
  assert.deepEqual(written(p, "tests-written"), [["1", "hook"]], stop.stdout + stop.stderr);
  assert.equal(p.factsOf("agent-stopped", 1).length, 1);
  assert.doesNotMatch(stop.stdout, /story fact/, "a recorded line is not told");
});

test("a reviewer whose start was lost gets story, branch and lens on resume, before its verdict command", { timeout: 60000 }, (t) => {
  const p = world(t);
  const agent = p.agent("card-reviewer", "rev-1");
  agent.brief(`${CARD(1)}\nLens: data`);
  const used = agent.tool("Bash", { command: "git log é" });
  assert.equal(used.status, 0, used.stderr);
  const [entry] = p.listed();
  assert.match(entry?.job ?? "", /^#1 /, JSON.stringify(p.listed()));
  assert.equal(entry.lens, "data");
  assert.equal(p.factsOf("agent-resumed", 1).length, 1);
  const done = agent.verdict("CHANGES");
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual(p.factsOf("verdict", 1).map((one) => [one.data.role, one.data.sha]), [["card-reviewer/data", p.head()]]);
});

// An agent's fact lines are never lost (#984, docs/features/reviews-and-building.md): the start hook was killed, so no PreToolUse
// ever reaches agents-status; the agent's own brief (the first user entry of its transcript) ties it to its story.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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

test("a reviewer whose start was lost gets story and branch on resume, before its verdict command", { timeout: 60000 }, (t) => {
  const p = world(t);
  const agent = p.agent("card-reviewer", "rev-1");
  agent.brief(CARD(1));
  const used = agent.tool("Bash", { command: "git log é" });
  assert.equal(used.status, 0, used.stderr);
  const [entry] = p.listed();
  assert.match(entry?.job ?? "", /^#1 /, JSON.stringify(p.listed()));
  assert.equal(Object.hasOwn(entry, "lens"), false);
  assert.equal(p.factsOf("agent-resumed", 1).length, 1);
  const done = agent.verdict("CHANGES");
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual(p.factsOf("verdict", 1).map((one) => [one.data.role, one.data.sha]), [["card-reviewer", p.head()]]);
});

test("old lensed entries and own facts resume as a plain reviewer without borrowing another story's start", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  assert.equal(p.start("card-reviewer", CARD(1)).status, 0);
  const file = path.join(p.state, "agents-active.json");
  fs.writeFileSync(file, JSON.stringify([{ role: "card-reviewer", job: "#1 old", since: new Date().toISOString(), agentId: "old", lens: "data", lensUnknown: true }]));
  const agent = p.agent("card-reviewer", "old");
  const first = agent.verdict("APPROVED");
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(p.factsOf("verdict", 1).map((one) => one.data.role), ["card-reviewer"]);
  assert.equal(agent.stop("DONE: read\nProcesses left: none").status, 0);
  require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "agent-stopped", by: "hook", data: { role: "card-reviewer", agentId: "old", lens: "data" } });
  assert.equal(p.start("card-reviewer", CARD(2)).status, 0);
  assert.equal(agent.tool("Bash", { command: "git log" }).status, 0);
  const resumed = p.listed().find((one) => one.agentId === "old");
  assert.match(resumed.job, /^#1 /);
  assert.equal(Object.hasOwn(resumed, "lens"), false);
  assert.equal(Object.hasOwn(resumed, "lensUnknown"), false);
  const last = agent.verdict("APPROVED");
  assert.equal(last.status, 0, last.stderr);
  assert.deepEqual(p.factsOf("verdict", 2), []);
  assert.ok(p.factsOf("agent-resumed", 1).every((one) => !Object.hasOwn(one.data, "lens")));
});

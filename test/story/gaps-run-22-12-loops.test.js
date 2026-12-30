// Workflow gaps run 22-12, loops that close by themselves, the agents (workflow-gaps-run-22-12 spec, folded, values 21 and 23,
// story #1172): a finished agent leaves its story free, and agents of one role that start together each get their own story.
// The events are sent as Claude Code sends them; a hand-back: its PreToolUse, the stop, then its late PostToolUse.
// The stale spec check and the reopened story: test/story/gaps-run-22-12-loops-stale.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { CARD, world, agentOf, running, contextOf } = require("../helpers/facts-kept");
const { testsLine } = require("../helpers/tests-first-line");
const { twoAtOnce } = require("../helpers/project");

const T = { timeout: 120000 };
const SHIPPED = "DONE: shipped é\nProcesses left: none";

const ok = (run) => { assert.equal(run.status, 0, run.stderr); return run; };

const ids = (p) => p.listed().map((one) => one.agentId).filter(Boolean);
const claims = (p) => Object.fromEntries(p.listed().map((one) => [one.agentId || "unclaimed", one.job.split(" ")[0]]));
const resumed = (p) => p.facts().filter((one) => one.kind === "agent-resumed").length;

test("value 21: a hand-back's late PostToolUse event leaves no agent on the story", T, (t) => {
  const p = world(t);
  const agent = running(p, "pr-shipper", "ship-1");
  ok(agent.pre(SHIPPED));
  ok(agent.stop(""));
  ok(agent.post(SHIPPED));
  assert.deepEqual(p.listed(), [], "the agent ended: nothing marks the story");
  assert.equal(resumed(p), 0, "a late event is no resume");
});

test("value 21: a late PostToolUse event leaves a new agent of the same role untouched", T, (t) => {
  const p = world(t);
  const old = running(p, "pr-shipper", "ship-1");
  ok(old.pre(SHIPPED));
  ok(old.stop(""));
  ok(p.start("pr-shipper", CARD(1)));
  const before = p.listed();
  ok(old.post(SHIPPED));
  assert.deepEqual(p.listed(), before);
});

test("value 21: a hand-back's PreToolUse event keeps the report: the stop records its fact with no PostToolUse event", T, (t) => {
  const p = world(t, { kind: "feature" });
  require("../helpers/spec-ready").readySpec(p, 1);
  const agent = running(p, "test-writer", "tw-1");
  ok(agent.pre(`DONE: 3 tests failing.\nNot run: none\nProcesses left: none\n${testsLine(p)}`));
  ok(agent.stop(""));
  assert.equal(p.factsOf("tests-written", 1).length, 1);
});

test("value 21: a hand-back's PreToolUse event restores a missing entry", T, (t) => {
  const p = world(t);
  const agent = running(p, "pr-shipper", "ship-1");
  ok(agent.stop("waiting é"));
  assert.deepEqual(ids(p), []);
  ok(agent.pre(SHIPPED));
  assert.deepEqual(claims(p), { "ship-1": "#1" });
});

// guard: passes today; it fails when the report is kept at PreToolUse and a later tool use does not drop it
test("value 21 (guard): a blocked hand-back leaves no fact: a later tool use drops the kept report", T, (t) => {
  const p = world(t, { kind: "feature" });
  require("../helpers/spec-ready").readySpec(p, 1);
  const agent = running(p, "test-writer", "tw-1");
  ok(agent.pre(`DONE: 3 tests failing.\nNot run: none\nProcesses left: none\n${testsLine(p)}`));
  ok(agent.tool("Bash", { command: "git status é" }));
  ok(agent.stop("PARTIAL: the hand-back was blocked é"));
  assert.equal(p.factsOf("tests-written", 1).length, 0);
});

test("value 21 (guard): a message brings a finished agent back on its story", T, (t) => {
  const p = world(t);
  const agent = running(p, "pr-shipper", "ship-1");
  ok(agent.stop(SHIPPED));
  ok(agent.tool("Bash", { command: "git log é" }));
  assert.deepEqual(claims(p), { "ship-1": "#1" });
  assert.equal(resumed(p), 1);
});

/** Two agents of one role, started on stories 1 and 2 in that order; neither brief on disk yet */
function pair(p) {
  twoAtOnce([p.main, p.wt], "pr-shipper");
  ok(p.start("pr-shipper", CARD(1)));
  ok(p.start("pr-shipper", CARD(2)));
  return { one: agentOf(p, "pr-shipper", "ship-1"), two: agentOf(p, "pr-shipper", "ship-2") };
}

test("value 23: two agents of one role that begin in reverse order each take their own story's entry", T, (t) => {
  const p = world(t, { n: 2 });
  const { one, two } = pair(p);
  one.brief(CARD(1));
  two.brief(CARD(2));
  ok(two.begin());
  ok(one.begin());
  assert.deepEqual(claims(p), { "ship-1": "#1", "ship-2": "#2" });
  assert.equal(p.listed().length, 2);
  assert.equal(resumed(p), 0);
});

test("value 23: with no brief on disk and two stories waiting, no entry changes and no resume is recorded", T, (t) => {
  const p = world(t, { n: 2 });
  const { one, two } = pair(p);
  const before = p.listed();
  ok(two.begin());
  ok(two.tool("Bash", { command: "git log é" }));
  assert.deepEqual(p.listed(), before);
  assert.equal(resumed(p), 0);
  two.brief(CARD(2));
  ok(two.tool("Bash", { command: "git log é" }));
  one.brief(CARD(1));
  ok(one.tool("Bash", { command: "git log é" }));
  assert.deepEqual(claims(p), { "ship-1": "#1", "ship-2": "#2" });
  assert.equal(resumed(p), 0);
});

test("value 21: with the transcript unreadable the kept report records no fact and the main conversation is told its lines", T, (t) => {
  const p = world(t, { kind: "feature" });
  require("../helpers/spec-ready").readySpec(p, 1);
  const agent = running(p, "test-writer", "tw-1");
  const line = testsLine(p);
  ok(agent.pre(`DONE: 3 tests failing.\nNot run: none\nProcesses left: none\n${line}`));
  fs.rmSync(path.join(p.env.CLAUDE_CONFIG_DIR, "projects", "a folder é", "session-1", "subagents", "agent-tw-1.jsonl"));
  ok(agent.stop(""));
  assert.equal(p.factsOf("tests-written", 1).length, 0);
  assert.ok(contextOf(p.nextUse()).includes(line));
});

test("value 23: two plain reviewers on one story claim the oldest unclaimed entries", T, (t) => {
  const p = world(t);
  twoAtOnce([p.main, p.wt], "card-reviewer");
  ok(p.start("card-reviewer", CARD(1)));
  ok(p.start("card-reviewer", CARD(1)));
  const two = agentOf(p, "card-reviewer", "rev-2");
  ok(two.begin());
  assert.deepEqual(p.listed().map((one) => one.agentId || "unclaimed"), ["rev-2", "unclaimed"]);
  assert.equal(resumed(p), 0);
  two.brief(CARD(1));
  ok(two.tool("Bash", { command: "git log é" }));
  const one = agentOf(p, "card-reviewer", "rev-1");
  one.brief(CARD(1));
  ok(one.begin());
  assert.deepEqual(p.listed().map((entry) => entry.agentId), ["rev-2", "rev-1"]);
});

// value 23, security fix round: `trickster verdict` takes the agent's own entry too
const reviewStart = (t) => {
  const p = world(t, { n: 2 });
  ok(p.start("card-reviewer", CARD(1)));
  ok(p.start("card-reviewer", CARD(2)));
  return p;
};
const verdictRoles = (p) => p.factsOf("verdict", 1).map((one) => one.data.role);

test("value 23: a late reviewer never takes the unclaimed entry of another story", T, (t) => {
  const p = world(t, { n: 2 });
  const brief = CARD(1);
  ok(p.start("card-reviewer", brief));
  const reviewer = p.agent("card-reviewer", "rev-2");
  reviewer.brief(brief);
  ok(reviewer.begin());
  ok(reviewer.stop("DONE é\nProcesses left: none"));
  ok(p.start("card-reviewer", CARD(2)));
  ok(reviewer.verdict("APPROVED"));
  assert.deepEqual(verdictRoles(p), ["card-reviewer"]);
  assert.deepEqual(p.factsOf("verdict", 2), []);
  assert.equal(p.listed()[0].agentId, undefined, "the other story's entry is still unclaimed");
});

for (const [name, clear] of [["two unclaimed entries of its role differ", () => {}], ["no entry is left and two starts of its role differ", (p) => fs.writeFileSync(path.join(p.state, "agents-active.json"), "[]")]]) {
  test(`value 23: a verdict is refused when ${name}`, T, (t) => {
    const p = reviewStart(t);
    clear(p);
    assert.notEqual(p.agent("card-reviewer", "rev-9").verdict("APPROVED").status, 0);
    assert.deepEqual(verdictRoles(p), []);
  });
}

// An agent's own story facts survive a lost entry or unreadable brief.
/** a card-reviewer that ran and stopped without its verdict command; `brief`: its brief is on disk */
function stopped(p, prompt, { brief = true } = {}) {
  ok(p.start("card-reviewer", prompt));
  const agent = p.agent("card-reviewer", "r1");
  if (brief) agent.brief(prompt);
  ok(agent.begin());
  ok(agent.tool("Bash", { command: "git log" }));
  ok(agent.stop("DONE é\nProcesses left: none"));
  return agent;
}
const resumedVerdict = (agent) => { ok(agent.tool("Bash", { command: "git log" })); return agent.verdict("APPROVED"); };

test("value 23: with no brief on disk a resumed reviewer takes no entry of another story", T, (t) => {
  const p = world(t, { n: 2 });
  const agent = stopped(p, CARD(1), { brief: false });
  ok(p.start("card-reviewer", CARD(2)));
  ok(agent.begin());
  resumedVerdict(agent);
  assert.deepEqual(p.factsOf("verdict", 2), []);
  assert.deepEqual(verdictRoles(p), ["card-reviewer"]);
});

for (const brief of [true, false]) {
  test(`value 23: a resumed plain reviewer's verdict is recorded, its brief ${brief ? "on disk" : "not on disk"}`, T, (t) => {
    const p = world(t);
    ok(resumedVerdict(stopped(p, CARD(1), { brief })));
    assert.deepEqual(verdictRoles(p), ["card-reviewer"]);
  });
}

test("a reviewer with no entry, own story facts or running start cannot record a verdict", { timeout: 120000 }, (t) => {
  const p = world(t);
  const run = p.agent("card-reviewer", "unknown").verdict("APPROVED");
  assert.notEqual(run.status, 0);
  assert.deepEqual(verdictRoles(p), []);
});

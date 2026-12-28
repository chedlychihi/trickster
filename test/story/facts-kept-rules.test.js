// Rules of #984 (docs/features/reviews-and-building.md): the brief comes before any guess by role, the start's gates run again, and
// a fact line that is not recorded is told to the main conversation.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { LINE, CARD, world, written, contextOf } = require("../helpers/facts-kept");
const { testsLine } = require("../helpers/tests-first-line");

const REPORT = (...lines) => `DONE: reported é.\nProcesses left: none\n${lines.join("\n")}`;
/** The stop prints nothing (its context would reach the subagent); the main conversation gets the lines once */
const told = (p, stop, id, ...lines) => {
  assert.equal(stop.stdout, "", "SubagentStop says nothing: its context goes to the subagent");
  const text = contextOf(p.nextUse());
  for (const line of lines) assert.ok(text.includes(line), text);
  assert.match(text, new RegExp(`trickster story fact ${id}[^\\n]* --force "`), text);
  assert.equal(p.nextUse().stdout, "", "told once");
  return text;
};

for (const [name, claimed] of [["running", true], ["not yet claimed", false]]) {
  test(`another open story of the same role (${name}) is not guessed: the brief decides`, { timeout: 60000 }, (t) => {
    const p = world(t, { n: 2 });
    assert.equal(p.start("test-writer", CARD(2)).status, 0);
    if (claimed) assert.equal(p.agent("test-writer", "tw-other").begin().status, 0);
    const agent = p.agent("test-writer", "tw-lost");
    agent.brief(CARD(1));
    const stop = agent.stop(REPORT(testsLine(p)));
    assert.equal(stop.status, 0, stop.stderr);
    assert.deepEqual(written(p, "tests-written"), [["1", "hook"]]);
  });
}

test("a start the gates would refuse records nothing and is told", { timeout: 60000 }, (t) => {
  const p = world(t, { kind: "feature" }); // no ready spec: a test-writer start is refused
  assert.equal(p.start("test-writer", CARD(1)).status, 2);
  const agent = p.agent("test-writer", "tw-1");
  agent.brief(CARD(1));
  const stop = agent.stop(REPORT(LINE));
  assert.equal(stop.status, 0, stop.stderr);
  assert.deepEqual(written(p, "tests-written"), []);
  assert.match(told(p, stop, "1 tests-written", LINE), /spec/i, "the refusing gate is named");
});

test("a reviewer whose brief names the base branch of a built story is not tied to it; one naming the story's branch is", { timeout: 60000 }, (t) => {
  const p = world(t);
  assert.equal(p.start("builder", CARD(1)).status, 0);
  assert.equal(p.agent("builder", "b-1").stop("DONE: built é.").status, 0);
  const wrong = p.agent("card-reviewer", "rev-main");
  wrong.brief(CARD(1, "main"));
  assert.equal(wrong.tool("Read", { file_path: "a é" }).status, 0);
  assert.equal(p.factsOf("agent-resumed", 1).length, 0);
  const right = p.agent("card-reviewer", "rev-good");
  right.brief(CARD(1));
  assert.equal(right.tool("Read", { file_path: "a é" }).status, 0);
  assert.equal(p.factsOf("agent-resumed", 1).length, 1);
});

test("two story ids in a brief record nothing and every fact line is told", { timeout: 60000 }, (t) => {
  const p = world(t, { n: 2 });
  const agent = p.agent("builder", "b-1");
  agent.brief("Build #1 and #2 é.");
  const built = "fact: built branch=feature/x commit=abc1234";
  const stop = agent.stop(REPORT(LINE, built));
  assert.equal(stop.status, 0, stop.stderr);
  assert.deepEqual([...written(p, "tests-written"), ...written(p, "built")], []);
  told(p, stop, "", LINE, built);
});

test("a transcript outside Claude's projects folder is not read: nothing recorded, the line told", { timeout: 60000 }, (t) => {
  const p = world(t);
  const agent = p.agent("test-writer", "tw-1", path.join(p.dir, "elsewhere é"));
  agent.brief(CARD(1));
  const stop = agent.stop(REPORT(LINE));
  assert.equal(stop.status, 0, stop.stderr);
  assert.deepEqual(written(p, "tests-written"), []);
  told(p, stop, "", LINE);
});

test("the lines wait for the session that started the agent, and a repeated stop tells them once", { timeout: 60000 }, (t) => {
  const p = world(t, { n: 2 });
  const agent = p.agent("test-writer", "tw-1");
  agent.brief("Build #1 and #2 é.");
  agent.stop(REPORT(LINE));
  agent.stop(REPORT(LINE));
  assert.equal(p.nextUse("session-2").stdout, "");
  assert.equal(contextOf(p.nextUse()).split(LINE).length, 2);
});

test("a main conversation in a linked worktree gets the lines", { timeout: 60000 }, (t) => {
  const p = world(t, { n: 2 });
  const agent = p.agent("test-writer", "tw-1");
  agent.brief("Build #1 and #2 é.");
  agent.stop(REPORT(LINE));
  assert.ok(contextOf(p.nextUse(undefined, p.wt)).includes(LINE));
});

test("a hand-back's fact lines are told although the last message is other text", { timeout: 60000 }, (t) => {
  const p = world(t, { n: 2 });
  const agent = p.agent("test-writer", "tw-1");
  agent.brief("Build #1 and #2 é.");
  assert.equal(agent.handBack("call-1", REPORT(LINE)).status, 0); // #1172 value 21: the report waits from the PreToolUse event on
  told(p, agent.stop("Report delivered."), "", LINE);
});

test("no record command for a line that does not parse or that the role does not write", { timeout: 60000 }, (t) => {
  const p = world(t, { n: 2 });
  const agent = p.agent("builder", "b-1");
  agent.brief("Build #1 and #2 é.");
  const bad = ["fact: built branch=x';echo${IFS}INJECTED;' commit=abc1234", "fact: approved sha=abc1234"];
  agent.stop(REPORT(...bad));
  const text = contextOf(p.nextUse());
  for (const line of bad) assert.ok(text.includes(line), text);
  assert.doesNotMatch(text, /trickster story fact/);
});

test("a start hook's step times are saved once it runs over the limit, not before", { timeout: 60000 }, (t) => {
  const { stepTimer } = require("../../scripts/hooks/agents-status-recover");
  const dir = require("node:fs").mkdtempSync(path.join(require("node:os").tmpdir(), "facts é "));
  t.after(() => { try { require("node:fs").rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const file = path.join(dir, "hook-times.jsonl");
  let clock = 0;
  const mark = stepTimer(file, { limit: 20000, now: () => clock, from: 0 });
  clock = 5000;
  mark("story list");
  assert.equal(require("node:fs").existsSync(file), false);
  clock = 47500;
  mark("card gate");
  assert.deepEqual(JSON.parse(require("node:fs").readFileSync(file, "utf8")).steps, [["story list", 5000], ["card gate", 42500]]);
});

test("(guard) two card-reviewers started in reverse and resumed together: every fact lands on its own story", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  const pair = [1, 2].map((id) => {
    assert.equal(p.start("card-reviewer", CARD(id)).status, 0);
    const agent = p.agent("card-reviewer", `rev-${id}`);
    agent.brief(CARD(id));
    return agent;
  });
  const each = (run) => pair.forEach((agent) => { const done = run(agent); assert.equal(done.status, 0, done.stderr); });
  [...pair].reverse().forEach((agent) => assert.equal(agent.begin().status, 0));
  each((agent) => agent.stop("BLOCKED: paused é."));
  each((agent) => agent.tool("Read", { file_path: "a é" }));
  each((agent) => agent.verdict("APPROVED"));
  each((agent) => agent.stop(REPORT()));
  for (const id of [1, 2]) {
    for (const kind of ["agent-resumed", "verdict", "agent-stopped"]) {
      const agents = p.factsOf(kind, id).map((one) => one.data.agentId);
      assert.ok(agents.length && agents.every((one) => one === `rev-${id}`), `${kind} of #${id}: ${agents}`);
    }
  }
});

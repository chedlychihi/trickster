// Rules of #984 (docs/specs/agent-facts-kept.md): the brief comes before any guess by role, the start's gates run again, and
// a fact line that is not recorded is told to the main conversation.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { LINE, CARD, world, written, contextOf } = require("./helpers/facts-kept");

const REPORT = (...lines) => `DONE: reported é.\nProcesses left: none\n${lines.join("\n")}`;
const told = (run, id, ...lines) => {
  const text = contextOf(run);
  for (const line of lines) assert.ok(text.includes(line), text);
  assert.match(text, new RegExp(`trickster story fact ${id}`), text);
};

for (const [name, claimed] of [["running", true], ["not yet claimed", false]]) {
  test(`another open story of the same role (${name}) is not guessed: the brief decides`, { timeout: 60000 }, (t) => {
    const p = world(t, { n: 2 });
    assert.equal(p.start("test-writer", CARD(2)).status, 0);
    if (claimed) assert.equal(p.agent("test-writer", "tw-other").begin().status, 0);
    const agent = p.agent("test-writer", "tw-lost");
    agent.brief(CARD(1));
    const stop = agent.stop(REPORT(LINE));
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
  told(stop, "1 tests-written", LINE);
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
  told(stop, "", LINE, built);
});

test("a transcript outside Claude's projects folder is not read: nothing recorded, the line told", { timeout: 60000 }, (t) => {
  const p = world(t);
  const agent = p.agent("test-writer", "tw-1", path.join(p.dir, "elsewhere é"));
  agent.brief(CARD(1));
  const stop = agent.stop(REPORT(LINE));
  assert.equal(stop.status, 0, stop.stderr);
  assert.deepEqual(written(p, "tests-written"), []);
  told(stop, "", LINE);
});

test("a start hook's step times are saved once it runs over the limit, not before", { timeout: 60000 }, (t) => {
  const { stepTimer } = require("../scripts/hooks/agents-status-recover");
  const dir = require("node:fs").mkdtempSync(path.join(require("node:os").tmpdir(), "facts é "));
  t.after(() => require("node:fs").rmSync(dir, { recursive: true, force: true }));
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

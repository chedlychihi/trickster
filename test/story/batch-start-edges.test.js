// story-list-line.md value 6 (#1191; before it plan-upkeep.md part B): the line is read for the brief's story, each new start
// reads it again, and moving the line never discards an already running agent's stop facts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, CARD, written } = require("../helpers/facts-kept");
const { testsLine } = require("../helpers/tests-first-line");
const { CARD: JOB_CARD } = require("../helpers/codex");
const { openStore } = require("../../scripts/story/store");
const { saveCard } = require("../../scripts/story/cards");
const { appendFact } = require("../../scripts/story/facts");

const carded = (p, id) => saveCard(p.state, id, JOB_CARD.replace("`value.js`", `\`docs/x${id}.md\``));
const view = (p, prs) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ prs, branches: {} }));
const held = (result, id) => {
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, new RegExp(`#${id} is below the line: trickster story move ${id} above --why`));
};

test("a part above the line starts while its main story stands below it, even when the brief mentions the main story", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("set", "2", "--parent", "1");
  p.ok("move", "2", "first");
  p.ok("line", "after", "2");
  for (const role of ["builder", "test-writer", "codex"]) {
    const result = p.start(role, `${CARD(2)}\nParent story #1.`);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(p.factsOf("agent-started", 2).at(-1)?.data.role, role);
  }
  assert.equal(p.factsOf("agent-started", 1).length, 0);
});

test("a main story moved above the line brings its part along, and the part starts", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 3 });
  p.ok("set", "3", "--parent", "2");
  p.ok("line", "after", "1");
  held(p.start("builder", `${CARD(3)}\nParent story #2.`), 3);
  p.ok("move", "2", "above", "--why", "owner");
  const result = p.start("builder", `${CARD(3)}\nParent story #2.`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(p.factsOf("agent-started", 3).length, 1);
});

test("a resumed builder start is held after a manual edit moves its story below the line", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("line", "after", "2");
  assert.equal(p.start("builder", CARD(2)).status, 0);
  const file = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.line.order = 1.5;
  fs.writeFileSync(file, JSON.stringify(list));
  held(p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "builder", resume: "b-1", prompt: CARD(2) } }), 2);
  assert.equal(p.factsOf("agent-started", 2).length, 1);
});

test("recovering a lost test-writer start keeps its stop facts after the line moves past its story", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("line", "after", "1");
  const agent = p.agent("test-writer", "tw-lost");
  agent.brief(CARD(1));
  p.ok("move", "2", "first");
  p.ok("line", "after", "2");
  const result = agent.stop(`DONE: tests written.\nProcesses left: none\n${testsLine(p)}`);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(written(p, "tests-written"), [["1", "hook"]]);
  assert.equal(p.factsOf("agent-stopped", 1).length, 1);
});

test("a brief grants no start below the line, refused for a missing card or printed", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("line", "after", "1");
  const result = p.run("card", "brief", "2", "--outside", "--why", "owner choice");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No job card/);
  carded(p, 2);
  held(p.start("builder", CARD(2)), 2);
  p.ok("card", "brief", "2", "--outside", "--why", "owner choice");
  held(p.start("builder", CARD(2)), 2);
});

test("forced and foreign PR facts cannot grant the open-PR exception", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 3 }), store = openStore(p.main);
  store.setClone("a");
  p.ok("set", "2", "--pr", "7", "--branch", "feature/x");
  p.ok("set", "3", "--pr", "8", "--branch", "feature/x");
  appendFact(store.factsFile, { story: "a-2", kind: "pr", by: "ship", via: "forced", data: { pr: 7, branch: "feature/x" } });
  appendFact(store.factsFile, { story: "b-3", kind: "pr", by: "ship", via: "tool", data: { pr: 8, branch: "feature/x" } });
  view(p, { 7: { state: "OPEN", branch: "feature/x" }, 8: { state: "OPEN", branch: "feature/x" } });
  p.ok("line", "after", "1");
  held(p.start("builder", CARD(2)), 2);
  held(p.start("builder", CARD(3)), 3);
});

test("an open-PR fix round is held again as soon as the saved view says closed", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 }), store = openStore(p.main);
  store.record({ story: "2", kind: "pr", by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  p.ok("line", "after", "1");
  view(p, { 7: { state: "OPEN", branch: "feature/x" } });
  for (const role of ["builder", "test-writer", "codex"]) assert.equal(p.start(role, CARD(2)).status, 0, role);
  view(p, { 7: { state: "CLOSED", branch: "feature/x" } });
  for (const role of ["builder", "test-writer", "codex"]) held(p.start(role, CARD(2)), 2);
});

test("the fact-guard logs the main conversation's move, line and track commands after an agent shell call", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 3 });
  p.ok("track", "add", "Shop", "--direction", "go é");
  p.ok("line", "after", "1");
  for (const args of [["move", "2", "above", "--why", "owner"], ["line", "after", "3"], ["set", "3", "--track", "shop"]]) {
    const prior = p.hook("fact-guard", { hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "b-1", agent_type: "trickster:builder", tool_input: { command: "trickster story card brief 1" } });
    assert.equal(prior.status, 0, prior.stderr);
    const main = p.hook("fact-guard", { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: `trickster story ${args.join(" ")}` } });
    assert.equal(main.status, 0, main.stderr);
    const result = p.run(...args);
    assert.equal(result.status, 0, `${args.join(" ")}: ${result.stderr}`);
  }
  assert.equal(p.start("builder", CARD(2)).status, 0);
  assert.equal(p.start("builder", CARD(3)).status, 0);
});

// plan-upkeep.md, part B: membership belongs to the brief's story, each new start reads it again,
// and changing the batch never discards an already running agent's stop facts.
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

const carded = (p, id) => saveCard(p.state, id, JOB_CARD.replace(/## Files\n[^\n]*/, `## Files\n- \`docs/x${id}.md\``));
const view = (p, prs) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ prs, branches: {} }));
const held = (result, id) => {
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, new RegExp(`outside the open batch.*trickster story batch add ${id} --why`, "s"));
};

test("a child listed in an old batch starts when its parent is outside it, even when the brief mentions the parent", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("set", "2", "--parent", "1");
  const saved = path.join(p.state, "stories.json"); // a sub-story is no feature (#1093): an old batch listed one
  fs.writeFileSync(saved, JSON.stringify({ ...JSON.parse(fs.readFileSync(saved, "utf8")), batch: { name: "Child", goal: null, ids: [2], at: new Date().toISOString() } }));
  for (const role of ["builder", "test-writer", "codex"]) {
    const result = p.start(role, `${CARD(2)}\nParent story #1.`);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(p.factsOf("agent-started", 2).at(-1)?.data.role, role);
  }
  assert.equal(p.factsOf("agent-started", 1).length, 0);
});

test("a planned feature admits its unlisted part", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("set", "2", "--parent", "1");
  p.ok("batch", "set", "Parent", "1");
  const result = p.start("builder", `${CARD(2)}\nParent story #1.`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(p.factsOf("agent-started", 2).length, 1);
});

test("a resumed builder start is held after a manual edit removes its story from the batch", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("batch", "set", "Night", "1", "2");
  assert.equal(p.start("builder", CARD(2)).status, 0);
  const file = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.batch.ids = [1];
  fs.writeFileSync(file, JSON.stringify(list));
  held(p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "builder", resume: "b-1", prompt: CARD(2) } }), 2);
  assert.equal(p.factsOf("agent-started", 2).length, 1);
});

test("recovering a lost test-writer start keeps its stop facts after a different batch opens", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("batch", "set", "First", "1");
  const agent = p.agent("test-writer", "tw-lost");
  agent.brief(CARD(1));
  p.ok("batch", "add", "2", "--why", "owner");
  p.ok("batch", "remove", "1", "--why", "owner");
  const result = agent.stop(`DONE: tests written.\nProcesses left: none\n${testsLine(p)}`);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(written(p, "tests-written"), [["1", "hook"]]);
  assert.equal(p.factsOf("agent-stopped", 1).length, 1);
});

test("a brief refused for a missing card cannot grant an outside exception", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 });
  p.ok("batch", "set", "Night", "1");
  const result = p.run("card", "brief", "2", "--outside", "--why", "owner choice");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /No job card/);
  carded(p, 2);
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
  p.ok("batch", "set", "Night", "1");
  held(p.start("builder", CARD(2)), 2);
  held(p.start("builder", CARD(3)), 3);
});

test("an open-PR fix round is held again as soon as the saved view says closed", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 2 }), store = openStore(p.main);
  store.record({ story: "2", kind: "pr", by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  p.ok("batch", "set", "Night", "1");
  view(p, { 7: { state: "OPEN", branch: "feature/x" } });
  for (const role of ["builder", "test-writer", "codex"]) assert.equal(p.start(role, CARD(2)).status, 0, role);
  view(p, { 7: { state: "CLOSED", branch: "feature/x" } });
  for (const role of ["builder", "test-writer", "codex"]) held(p.start(role, CARD(2)), 2);
});

test("the fact-guard logs the main conversation's batch and outside commands after an agent shell call", { timeout: 120000 }, (t) => {
  const p = world(t, { n: 3 });
  p.ok("batch", "set", "Night", "1");
  carded(p, 3);
  for (const args of [["batch", "add", "2", "--why", "owner"], ["card", "brief", "3", "--outside", "--why", "owner"]]) {
    const prior = p.hook("fact-guard", { hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "b-1", agent_type: "trickster:builder", tool_input: { command: "trickster story card brief 1" } });
    assert.equal(prior.status, 0, prior.stderr);
    const main = p.hook("fact-guard", { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: `trickster story ${args.join(" ")}` } });
    assert.equal(main.status, 0, main.stderr);
    const result = p.run(...args);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(p.start("builder", CARD(2)).status, 0);
  assert.equal(p.start("builder", CARD(3)).status, 0);
});

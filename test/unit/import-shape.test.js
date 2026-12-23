const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, put, read, ok } = require("../helpers/import");
const { validate } = require("../../scripts/import/shape");
const { loadConfig } = require("../../scripts/lib/config");

for (const collection of ["steps", "handoffs", "shipQueue", "worktrees", "prs"]) {
  test(`import shape: null ${collection} entry is a named shape error`, (t) => {
    const p = fixture(t);
    p.data[collection] = [null];
    assert.throws(() => validate(p.data, loadConfig(p.main)), (error) => {
      assert.equal(error instanceof TypeError, false);
      assert.match(error.message, new RegExp(`^${collection}:`));
      return true;
    });
  });
}

test("import shape: missing and nonexistent worktree paths are named shape errors", (t) => {
  const p = fixture(t);
  for (const value of [undefined, path.join(p.dir, "missing")]) {
    p.data.worktrees[0].path = value;
    assert.throws(() => validate(p.data, loadConfig(p.main)), /^Error: worktrees:/);
  }
});

for (const [collection, field, max] of [["stories", "title", 300], ["steps", "text", 2000], ["stories", "details", 4000], ["shipQueue", "branch", 4000]]) {
  test(`import shape: ${collection}.${field} accepts ${max} characters and refuses more`, (t) => {
    const p = fixture(t);
    p.data[collection][0][field] = "x".repeat(max);
    assert.doesNotThrow(() => validate(p.data, loadConfig(p.main)));
    p.data[collection][0][field] += "x";
    assert.throws(() => validate(p.data, loadConfig(p.main)), new RegExp(`${collection}.*${field}.*${max}`));
  });
}

test("import shape: nested strings are bounded too", (t) => {
  const p = fixture(t);
  p.data.worktrees[0].agent.agentId = "x".repeat(4001);
  assert.throws(() => validate(p.data, loadConfig(p.main)), /worktrees.*agentId.*4000/);
});

test("import shape: documented story fields survive but extra snapshot keys do not", (t) => {
  const p = fixture(t);
  Object.assign(p.data.stories[0], { details: "Keep details", parent: 42, tasks: [],
    needs: "Adapter-only flag", stageLog: [{ stage: "unknown" }], extra: "drop me" });
  put(path.join(p.old, "state.json"), p.data);
  ok(p.import());
  const story = read(path.join(p.state, "stories.json")).items[0];
  assert.equal(story.details, "Keep details");
  assert.equal(story.parent, undefined, "an import gives stories, never a bigger story (#1192)");
  assert.equal("parts" in story, false);
  assert.equal(Object.hasOwn(story, "tasks"), false, "tasks joined the steps (story management PR 2)");
  assert.equal(story.needs, null);
  assert.equal(story.stageLog, undefined, "an adapter's stageLog is not a story field any more (the history is derived from the facts)");
  assert.equal(Object.hasOwn(story, "extra"), false);
  assert.ok(fs.existsSync(path.join(p.state, "import.json")));
});

test("import shape: an adapter's stageLog is dropped on import (#438 Fix 7: the move log is gone; #376 kept it)", (t) => {
  const p = fixture(t);
  const history = [
    { stage: "todo", at: "2026-10-01T09:00:00.000Z", by: "you", why: "added" },
    { stage: "building", from: "todo", at: "2026-10-02T09:00:00.000Z", by: "claude", why: "builder started" },
  ];
  p.data.stories[0].stageLog = history;
  put(path.join(p.old, "state.json"), p.data);
  ok(p.import());
  const story = read(path.join(p.state, "stories.json")).items[0];
  assert.equal(story.stageLog, undefined);
});

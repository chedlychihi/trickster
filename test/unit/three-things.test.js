// docs/specs/story-three-things.md, "Test plan", Rules (#1192): the conversion is stable, Done is told by the files, and
// which steps are lines of a checklist.
const test = require("node:test");
const assert = require("node:assert/strict");
const { story } = require("../helpers/old-list");

test("rules: convert twice gives the same, a merged fact of only specs is no work, and only an open task step is a line", { timeout: 60000 }, () => {
  const { convert } = require("../../scripts/story/three-things-migration");
  const list = { version: 4, next: 5, foreign: [], tracks: [], needs: [], items: [
    story(1, "Built main", { level: "main", done: 4 }), story(2, "Open part", { parent: 1 }),
    story(3, "Open main", { level: "main" }), story(4, "Plain part", { parent: 3 })] };
  const once = convert(structuredClone(list));
  assert.equal(once.items.find((one) => one.id === 2).parent ?? null, null, "the open part stands alone");
  assert.deepEqual(convert(structuredClone(once)), once);

  const { isWork } = require("../../scripts/story/facts");
  assert.equal(typeof isWork, "function", "facts.js has isWork");
  const merged = (files) => ({ kind: "merged", story: "1", data: { pr: 1, ...(files ? { files } : {}) } });
  assert.deepEqual([isWork(merged("specs")), isWork(merged("work")), isWork(merged())], [false, true, true], "no files known counts as work");

  const { isLine } = require("../../scripts/story/steps");
  assert.equal(typeof isLine, "function", "steps.js has isLine");
  const step = (more) => ({ id: 1, type: "task", text: "Build it", done: false, ...more });
  assert.equal(isLine(step()), true);
  assert.equal(isLine(step({ from: 7, text: "from #7: a wish" })), true, "a taken-in wish is a line");
  for (const [name, one] of [["a question", step({ type: "question", text: "Which?" })], ["a round cap", step({ type: "question", text: "Round cap: #1" })],
    ["a ticked step", step({ done: true })], ["an ended step", step({ resolution: { kind: "wont-do" } })]]) assert.equal(isLine(one), false, name);
});

test("rules: a story merged before the update without an end is ended done, so no drift line stays; a reopened one stays open", { timeout: 60000 }, () => {
  const { convert } = require("../../scripts/story/three-things-migration");
  const { storyDrift } = require("../../scripts/story/drift");
  const at = "2026-12-01T10:00:00.000Z", work = (pr) => [{ kind: "merged", ts: at, data: { pr, files: "work" } }];
  const list = { version: 4, next: 5, foreign: [], tracks: [], needs: [], items: [
    story(1, "Main with an agreed spec", { level: "main", link: { pr: 11, branch: "fix/a-1" } }), story(2, "Plain story", { link: { pr: 12 } }),
    story(3, "Reopened story", { link: { pr: 13 }, reopenedPr: 13 }), story(4, "Not merged")] };
  const made = convert(structuredClone(list), { merged: new Map([[1, work(11)], [2, work(12)], [3, work(13)]]), agreed: new Set([1]) });
  const end = (id) => made.items.find((one) => one.id === id).resolution;
  assert.deepEqual([1, 2, 3, 4].map((id) => end(id)?.kind ?? null), ["done", "done", null, null]);
  assert.deepEqual([end(1).pr, end(1).at], [11, at], "the end names its PR and the day of the merge");
  const prs = Object.fromEntries([11, 12, 13].map((pr) => [pr, { state: "MERGED" }]));
  assert.deepEqual(storyDrift({ list: { ...made, view: { prs } } }).filter((gap) => gap.gap === "merged-not-done"), []);
});

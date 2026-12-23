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

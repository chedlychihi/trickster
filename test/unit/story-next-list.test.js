// story-pipeline R5 (#1117): the shared snapshot stays pure, and the CLI keeps its exact line contract.
const test = require("node:test");
const assert = require("node:assert/strict");

const item = (id, fields = {}) => ({ id, title: `Story ${id}`, stage: "todo", kind: "feature", order: id, ...fields });
const track = (id, stories, retiredAt = null) => ({ id, stories, retiredAt });
const snapshot = (items, tracks = [], steps = []) => ({ list: { items }, plan: { tracks, goal: { steps } },
  facts: [], config: {}, planKnobs: { planOrder: "track", prepareMinutes: 10 } });
const next = (state) => require("../../scripts/story/next-list").nextList(state);
const ids = (state) => next(state).map((one) => one.id);
function freeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") freeze(child);
  return Object.freeze(value);
}

test("nextList is the first 6 To do stories in the one order; a blocker, a track, a wait or a typed step moves none; the snapshot is unchanged", (t) => {
  const state = snapshot([item(1, { after: [{ id: 4 }] }), item(2, { tag: "ship-blocker" }), ...[3, 4, 5, 6, 7, 8].map((id) => item(id)), item(9, { stage: "building", order: 0 })],
    [track("a", [8, 7, 6])], [{ text: "Pick #7-#8" }]);
  const before = structuredClone(state);
  freeze(state);
  t.mock.method(console, "log", () => assert.fail("nextList printed"));
  assert.deepEqual(ids(state), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(state, before);
});

test("orderOf is uncapped: every open story once by its order, ideas last by number, done never, `keep` filters", () => {
  const { orderOf } = require("../../scripts/story/next-list");
  const state = snapshot([item(1, { order: 5 }), item(2, { order: 4, level: "main" }), item(3, { order: 1, parent: 2 }), item(4, { order: 2, stage: "hold" }),
    item(5, { order: 3, stage: "done" }), item(7, { inbox: true, stage: "inbox" }), item(6, { inbox: true, stage: "inbox" })]);
  assert.deepEqual(orderOf(state), [3, 4, 2, 1, 6, 7]);
  assert.deepEqual(orderOf(state, (one) => one.stage === "todo"), [3, 2, 1]);
});

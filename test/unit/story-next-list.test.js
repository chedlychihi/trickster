// story-pipeline R5 (#1117): the shared snapshot stays pure, and the CLI keeps its exact line contract.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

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

test("blockers keep the planner's dependency order, duplicates count once, and the snapshot is unchanged", (t) => {
  const state = snapshot([
    item(1), item(2, { tag: "ship-blocker", after: [{ id: 7 }] }), item(4), item(5),
    item(7, { tag: "ship-blocker", order: 40 }), item(8, { tag: "ship-blocker", order: 1 }),
    ...["building", "inbox", "hold", "done"].map((stage, at) => item(10 + at, { stage, tag: "ship-blocker" })),
  ], [track("a", [2, 1, 5, 4])], [{ text: "Pick #1-#2" }]);
  const before = structuredClone(state);
  freeze(state);
  t.mock.method(console, "log", () => assert.fail("nextList printed"));
  assert.deepEqual(ids(state), [7, 2, 8, 1, 5, 4]);
  assert.deepEqual(ids(state), [7, 2, 8, 1, 5, 4]);
  assert.deepEqual(state, before);
});

test("explicit story refs win over text; lone refs and ranges skip unavailable stories and done or PR steps", () => {
  const state = snapshot([
    ...[1, 2, 4, 5, 7, 8, 9, 11, 12, 90].map((id) => item(id)),
    item(3, { stage: "done" }), item(6, { stage: "merge" }),
  ], [track("a", [90, 8, 9])], [
    { text: "Already #8", done: true }, { text: "Pull #9", pr: 77 }, { text: "Call the host" },
    { text: "Ignore #90", story: 7 }, { text: "Then #5" }, { text: "Sparse #2-#4" },
    { story: 6 }, { text: "Finish #11-#12" },
  ]);
  assert.deepEqual(ids(state), [7, 5, 2, 4, 11, 12]);
});

test("active tracks keep their stored story order, followed by the planner's remaining To do stories", () => {
  const state = snapshot([item(1, { after: [{ id: 4 }] }), item(4), item(5), item(9, { order: 99 }), item(3, { stage: "building" })],
    [track("first", [5]), track("retired", [9], "2026-01-01"), track("last", [1, 4])]);
  assert.deepEqual(ids(state), [5, 1, 4, 9]);
  state.plan.tracks = [];
  assert.deepEqual(ids(state), [4, 1, 5, 9]);
});

test("mains expand their To do parts numerically, skipping other stages and parts already placed", () => {
  const state = snapshot([
    item(9, { level: "main" }), item(20, { parent: 9 }), item(10, { parent: 9 }),
    ...["done", "hold", "inbox", "building"].map((stage, at) => item(30 + at, { parent: 9, stage })),
    item(2, { level: "main", stage: "hold" }), item(3, { parent: 2 }), item(1),
  ], [track("a", [9, 20, 2, 1])]);
  assert.deepEqual(ids(state), [9, 10, 20, 3, 1]);
});

test("the CLI prints place, number and full title exactly, writes no state, and prints nothing when empty", (t) => {
  const { simplify, story } = require("../helpers/simplify");
  const p = simplify(t);
  const title = `Full title ${"long ".repeat(18)}é`;
  p.seed([story(1, { title }), story(2, { title: "Blocker é", tag: "ship-blocker" })]);
  p.view({});
  p.ok("status", "step", "add", "Pinned é", "--story", "1");
  const files = [p.listFile, path.join(p.state, "plan.json"), path.join(p.state, "facts.jsonl")];
  const before = files.map((file) => fs.readFileSync(file));
  const ran = p.run("next-list");
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout.replace(/\r/g, ""), `1 #2 Blocker é\n2 #1 ${title}\n`);
  assert.deepEqual(files.map((file) => fs.readFileSync(file)), before);
  p.seed([]);
  const empty = p.run("next-list");
  assert.equal(empty.status, 0, empty.stderr);
  assert.equal(empty.stdout, "");
});

test("orderOf is uncapped, lists stories past To do first in id order, and a main's parts once", () => {
  const { orderOf } = require("../../scripts/story/next-list");
  assert.equal(typeof orderOf, "function", "next-list exports orderOf");
  const todos = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => item(id));
  const state = snapshot([...todos, item(9, { level: "main" }), item(10, { parent: 9 }), item(21, { stage: "merge" }), item(20, { stage: "building" }),
    item(22, { stage: "inbox" }), item(23, { stage: "hold" }), item(24, { stage: "done" })], [track("a", [6, 2, 8, 1, 7, 3, 5, 4, 9, 10])]);
  assert.deepEqual(orderOf(state), [20, 21, 6, 2, 8, 1, 7, 3, 5, 4, 9, 10, 22, 23]);
});

test("nextList is the first 6 To do stories of orderOf", () => {
  const { orderOf } = require("../../scripts/story/next-list");
  assert.equal(typeof orderOf, "function", "next-list exports orderOf");
  const state = snapshot([...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => item(id)), item(20, { stage: "building" })], [track("a", [8, 7, 6, 5, 4, 3, 2, 1])]);
  const stage = new Map(state.list.items.map((one) => [one.id, one.stage]));
  assert.deepEqual(ids(state), orderOf(state).filter((id) => stage.get(id) === "todo").slice(0, 6));
  assert.deepEqual(ids(state), [8, 7, 6, 5, 4, 3]);
});

test("orderOf puts a To do main the planner leaves out last of the open To do stories, before inbox and hold, once", () => {
  const { orderOf } = require("../../scripts/story/next-list");
  const state = snapshot([item(1), item(2, { level: "main" }), item(3, { parent: 2 }), item(4), item(5, { stage: "inbox" }), item(6, { stage: "hold" })]);
  const order = orderOf(state);
  assert.equal(new Set(order).size, order.length, "a story stands once");
  assert.ok(order.includes(2), "the main stands in the list");
  const todo = order.filter((id) => [1, 2, 3, 4].includes(id));
  assert.equal(todo.length, 4);
  assert.ok(order.indexOf(2) < order.indexOf(5) && order.indexOf(5) < order.indexOf(6), "inbox and hold stay after");
  assert.ok(order.indexOf(2) > order.indexOf(1) || order.indexOf(2) > order.indexOf(4), "a main with no rank stands behind ranked stories");
});

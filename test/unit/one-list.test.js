// docs/specs/story-list-line.md, "Test plan", Rules (#1191): the pure conversion `convert(list, plan)` of
// scripts/story/one-list.js answers the new list. Rows in full: test/install/list-update.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { at, story, track, batch } = require("../helpers/old-list");

const T = { timeout: 120000 };
/** An old list whose order numbers are doubled, as groups numbered apart leave them */
const list = () => ({ version: 3, next: 7, foreign: [], batch: batch([3]), items: [
  story(1, "One", { order: 1 }), story(2, "Two", { order: 1 }), story(3, "Three", { order: 2 }), story(4, "Done", { order: 2, done: 4 }),
  story(5, "Listed wish", { idea: true }), story(6, "Other wish", { idea: true }),
] });
const plan = () => ({ version: 1, tracks: [track("shop", "Shop", [2, 1])], needs: [] });
const convert = (...args) => require("../../scripts/story/one-list").convert(...args);

test("convert: converting its own result again changes nothing", T, () => {
  const once = convert(list(), plan());
  assert.deepEqual(convert(structuredClone(once), plan()), once);
});

test("convert: every story gets a whole number of its own, doubled numbers of the old list included", T, () => {
  const orders = convert(list(), plan()).items.filter((item) => !item.inbox).map((item) => item.order);
  assert.equal(orders.length, 4);
  assert.ok(orders.every(Number.isInteger), String(orders));
  assert.equal(new Set(orders).size, 4, String(orders));
});

test("convert: an idea never gets a place, listed in the batch or not", T, () => {
  const made = convert({ ...list(), batch: batch([5, 3], { at: at(3) }) }, plan());
  for (const item of made.items.filter((one) => one.inbox)) assert.equal(item.order ?? null, null, `#${item.id}`);
});

test("countOf: a part above the line whose main story is below it counts that main story once", T, () => {
  const { countOf } = require("../../scripts/story/one-list");
  const items = [story(2, "Part", { parent: 1, order: 1 }), story(3, "Part", { parent: 1, order: 2 }), story(1, "Main", { level: "main", order: 3 })];
  assert.deepEqual(countOf({ items, line: { order: 2.5, at: at(2) } }), { done: 0, all: 1 });
  const dropped = [story(2, "Part", { parent: 1, order: 1, resolution: { kind: "wont-do" } }), story(1, "Main", { level: "main", order: 2 })];
  assert.deepEqual(countOf({ items: dropped, line: { order: 1.5, at: at(2) } }), { done: 0, all: 0 }, "a dropped part brings nothing in");
});

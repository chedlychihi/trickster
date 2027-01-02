// spec story-list-line, "Test plan", Rules (#1191): the pure conversion `convert(list, plan)` of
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

test("the migration reads an old list that waits for a look with no config, and keeps the line (#1493)", T, (t) => {
  const fs = require("node:fs"), path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "old list é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch {} });
  const file = path.join(dir, "stories.json");
  fs.writeFileSync(file, JSON.stringify({ version: 3, next: 2, items: [{ id: 1, title: "Cart é", needs: "your look: the cart" }], foreign: [] }));
  require("../../scripts/story/one-list-migration").migrate(dir, { dir });
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).items[0].needs, "your look: the cart");
});

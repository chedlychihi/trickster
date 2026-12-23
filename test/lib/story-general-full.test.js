// #1005: the format 18 step never loses a story to a full General track; closed stories make room.
const test = require("node:test");
const assert = require("node:assert/strict");
const { place } = require("../../scripts/story/placement-migration");
const T = require("../../scripts/story/tracks");

const full = (stage) => {
  const items = Array.from({ length: T.MAX.stories }, (_, n) => ({ id: n + 1, title: `old ${n}`, stage }));
  const plan = { version: 1, tracks: [{ id: "general", name: "General", stories: items.map((one) => one.id), retiredAt: null }], needs: [] };
  return { plan, list: { items: [...items, { id: 100, title: "new finding", stage: "inbox" }] } };
};
const general = (result) => result.plan.tracks.find((one) => one.id === "general").stories;

test("a General full of done stories drops them and takes the new one", { timeout: 60000 }, () => {
  const { plan, list } = full("done");
  const result = place(plan, list, [100]);
  assert.deepEqual(general(result), [100]);
  assert.deepEqual(result.unfiled, []);
});

test("a General full of open stories leaves the new one unfiled", { timeout: 60000 }, () => {
  const { plan, list } = full("todo");
  const result = place(plan, list, [100]);
  assert.deepEqual(result.unfiled, [100]);
  assert.equal(general(result).length, T.MAX.stories);
});

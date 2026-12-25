// Where the quick look stands (docs/specs/board-follow-ups.md, value 5): beside its card or line, never over it while a side has about 560 px.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { ROOT } = require("../helpers/project");

const load = () => import(pathToFileURL(path.join(ROOT, "dashboard-src", "board", "look", "place.js")).href);
const box = (left, width, top = 200, height = 150) => ({ left, right: left + width, width, top, bottom: top + height });
const over = (at, look) => look.left < at.right && look.left + look.width > at.left;

test("it shrinks to the free side instead of lying over its card", async () => {
  const { placeAt } = await load();
  for (const [wide, at] of [[1440, box(388, 264)], [1440, box(690, 264)], [1920, box(900, 264)]]) {
    const look = placeAt(at, { wide, high: 900, height: 500 });
    assert.ok(!over(at, look), `${wide}: ${JSON.stringify(look)}`);
    assert.ok(look.width >= 560 && look.left >= 12 && look.left + look.width <= wide - 12);
  }
});

test("with no side of 560 px it may cover, and stays inside the window", async () => {
  const { placeAt } = await load();
  const look = placeAt(box(230, 264), { wide: 720, high: 900, height: 500 });
  assert.ok(look.width === 696 && look.left === 12);
});

test("#1346 C: 12 px behind the title's end with its top on the row's top, a wide title too; without pictures it is 388 px", async () => {
  const { placeAt } = await load();
  const at = box(254, 200, 100, 20), look = placeAt(at, { wide: 1440, high: 900, height: 500 });
  assert.deepEqual([look.left, look.top], [at.right + 12, 100]);
  assert.equal(placeAt(box(254, 800, 100, 20), { wide: 1440, high: 900, height: 500 }).top, 100, "never under the line");
  assert.equal(placeAt(box(388, 264), { wide: 1440, high: 900, height: 300, slim: true }).width, 388);
});

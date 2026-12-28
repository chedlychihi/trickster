// The placing rules of the tiled board (docs/specs/board-tiles.md, part B), pure, in dashboard-src/board/layout.js.
//   THE HOOKS (the spec names the module, not its functions):
//   readLayout(text)          the saved string or null → [{id, w, h?}] of all six tiles, in their order
//   placeLayout(tiles, hidden) → [{id, row, col, span}] of the drawn ones; `hidden`: a Set of ids; row and col count from 1
//   moveTile(tiles, id, way)  way "up" | "down" | "left" | "right" → {tiles} or {refused: <the words>}
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const FILE = path.join(__dirname, "..", "..", "dashboard-src", "board", "layout.js");
function load() {
  assert.ok(fs.existsSync(FILE), "dashboard-src/board/layout.js, the placing rules, is not there yet");
  return import(pathToFileURL(FILE).href);
}
const STANDARD = ["needs", "checks", "agents", "plan", "done", "columns"];
const text = (...tiles) => JSON.stringify({ v: 1, tiles: tiles.map(([id, w, h]) => ({ id, w, ...(h === undefined ? {} : { h }) })) });
const pairs = (tiles) => tiles.map((one) => [one.id, one.w]);
const placed = (list) => list.map((one) => [one.id, one.row, one.col, one.span]);
const full = (ids) => ids.map((id) => [id, 12]);

test("dropTile: beside and own row; a full row and the columns say why; where it already stands nothing changes", { timeout: 120000 }, async () => {
  const { dropTile, readLayout } = await load();
  const tiles = readLayout(JSON.stringify({ v: 1, tiles: [{ id: "needs", w: 4 }, { id: "checks", w: 4 }, { id: "agents", w: 4 }] }));
  const row = (made) => made.tiles.slice(0, 3).map((one) => `${one.id} ${one.w}`);
  assert.deepEqual(row(dropTile(tiles, "agents", "needs", "left")), ["agents 4", "needs 4", "checks 4"]);
  assert.deepEqual(row(dropTile(tiles, "checks", "agents", "down")), ["needs 6", "agents 6", "checks 12"]);
  assert.equal(dropTile(tiles, "plan", "checks", "right").refused, "Three in a row is the most");
  assert.equal(dropTile(tiles, "columns", "plan", "left").refused, "The columns stay full width");
  assert.equal(dropTile(tiles, "plan", "done", "up").tiles.map((one) => one.id).join(), tiles.map((one) => one.id).join());
  assert.equal(dropTile(tiles, "checks", "needs", "right").tiles, tiles);
});

test("no entry, a broken one and an unknown version read as the standard order, all 12 wide", { timeout: 120000 }, async () => {
  const { readLayout } = await load();
  for (const bad of [null, "{broken", "null", '{"v":2,"tiles":[{"id":"plan","w":6}]}', '{"v":1,"tiles":7}']) assert.deepEqual(pairs(readLayout(bad)), full(STANDARD), String(bad));
});

test("unknown and repeated ids are skipped, a bad width reads as 12, a bad height as none", { timeout: 120000 }, async () => {
  const { readLayout } = await load();
  const tiles = readLayout(text(["needs", 3], ["gone", 6], ["checks", 13], ["needs", 6], ["agents", "6"], ["plan", 6, "tall"], ["done", 4.5, 420], ["columns", 6]));
  assert.deepEqual(pairs(tiles), [["needs", 12], ["checks", 12], ["agents", 12], ["plan", 6], ["done", 12], ["columns", 12]]);
  assert.deepEqual(tiles.map((one) => one.h), [undefined, undefined, undefined, undefined, 420, undefined]);
});

test("a section the entry does not name stands after the one before it in the standard order", { timeout: 120000 }, async () => {
  const { readLayout } = await load();
  assert.deepEqual(readLayout(text(["plan", 6], ["needs", 6], ["columns", 12])).map((one) => one.id), ["plan", "done", "needs", "checks", "agents", "columns"]);
});

test("rows come from the whole saved list: a hidden tile's row neighbour takes its columns, and no other row changes", { timeout: 120000 }, async () => {
  const { readLayout, placeLayout } = await load();
  const tiles = readLayout(text(["needs", 6], ["checks", 6], ["agents", 6], ["plan", 6]));
  assert.deepEqual(placed(placeLayout(tiles, new Set(["needs"]))).slice(0, 3), [["checks", 1, 1, 12], ["agents", 2, 1, 6], ["plan", 2, 7, 6]]);
});

test("every drawn row adds up to 12, also where saved widths do not fill it", { timeout: 120000 }, async () => {
  const { readLayout, placeLayout } = await load();
  for (const widths of [[4, 4, 4, 4, 4], [5, 5, 5, 5, 5], [8, 6, 4, 9, 7], [4, 5, 12, 11, 4]]) {
    const tiles = readLayout(text(...widths.map((w, i) => [STANDARD[i], w])));
    for (const hidden of [new Set(), new Set(["checks"]), new Set(["needs", "plan"])]) {
      const sums = {};
      for (const one of placeLayout(tiles, hidden)) sums[one.row] = (sums[one.row] || 0) + one.span;
      assert.deepEqual(Object.values(sums), Object.values(sums).map(() => 12), `${widths} without ${[...hidden]}`);
    }
  }
});

test("moveTile: an own row above or below, a swap, and alone the row above at its end or below at its start, widths equal", { timeout: 120000 }, async () => {
  const { readLayout, moveTile } = await load();
  const start = readLayout(null), ids = (made) => made.tiles.map((one) => one.id);
  assert.deepEqual(ids(moveTile(start, "plan", "up")).slice(0, 4), ["needs", "checks", "plan", "agents"]);
  assert.deepEqual(pairs(moveTile(start, "checks", "left").tiles).slice(0, 2), [["needs", 6], ["checks", 6]]);
  assert.deepEqual(pairs(moveTile(start, "checks", "right").tiles).slice(1, 3), [["checks", 6], ["agents", 6]]);
  const three = readLayout(text(["needs", 4], ["checks", 4], ["agents", 4]));
  assert.deepEqual(ids(moveTile(three, "checks", "left")).slice(0, 3), ["checks", "needs", "agents"]);
  assert.deepEqual(pairs(moveTile(three, "agents", "down").tiles).slice(0, 3), [["needs", 6], ["checks", 6], ["agents", 12]]);
});

test("moveTile refuses a fourth tile in a row and anything beside the columns, in words", { timeout: 120000 }, async () => {
  const { readLayout, moveTile } = await load();
  const three = readLayout(text(["needs", 4], ["checks", 4], ["agents", 4]));
  assert.deepEqual(moveTile(three, "plan", "left"), { refused: "Three in a row is the most" });
  assert.deepEqual(moveTile(three, "columns", "left"), { refused: "The columns stay full width" });
  assert.deepEqual(moveTile(three, "done", "right"), { refused: "The columns stay full width" });
});

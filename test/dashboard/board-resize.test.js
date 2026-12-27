// Journey board-resize (docs/specs/board-lists.md "Resizing", board-look.md "Resizing", #965). Parts 1 and 6 (the name says which).
// A section's height is a number of rows (aria-valuenow), read on the Agents and reports section: 7 by default, 2 at least, all rows up to 20.
const { world, open, need, section, press, ago, line, notes } = require("../helpers/board-live-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const EDGE = '[data-section="agents"] [role="separator"][aria-orientation="horizontal"]';
const now = (page, sel) => need(page, sel).getAttribute("aria-valuenow");
const values = (page, sel) => ["aria-valuemin", "aria-valuemax", "aria-valuenow"].map((name) => need(page, sel).getAttribute(name));
const key = (page, sel, name) => press(page, need(page, sel), name);
const twice = (page, sel) => need(page, sel).dispatchEvent(new page.doc.defaultView.Event("dblclick", { bubbles: true, cancelable: true }));

/** A world with `count` reports; `board()` is a page of it with Reports open and its edge drawn */
async function sized(t, count = 30) {
  const w = world(t);
  const files = notes(w, count);
  const dashboard = await w.server(), storage = new Map();
  const board = async () => {
    const page = await open(t, dashboard, { storage });
    await section(page, "agents", '[role="separator"]');
    return page;
  };
  return { w, files, dashboard, storage, board };
}
/** The storage keys a change wrote */
const written = (before, storage) => [...storage].filter(([k, v]) => before.get(k) !== v).map(([k]) => k);

test("part 1: keys set the height in rows within its limits, Enter and a double-click reset, and it is kept after a reload", { timeout: 120000 }, async (t) => {
  const s = await sized(t);
  const page = await s.board();
  assert.deepEqual(values(page, EDGE), ["2", "20", "7"]);
  key(page, EDGE, "ArrowDown");
  await page.until(() => now(page, EDGE) === "8", 4000, "one row more");
  key(page, EDGE, "ArrowUp");
  await page.until(() => now(page, EDGE) === "7", 4000, "one row less");
  key(page, EDGE, "End");
  await page.until(() => now(page, EDGE) === "20", 4000, "the largest");
  key(page, EDGE, "ArrowDown");
  key(page, EDGE, "Home");
  await page.until(() => now(page, EDGE) === "2", 4000, "the smallest");
  key(page, EDGE, "ArrowUp");
  key(page, EDGE, "Enter");
  await page.until(() => now(page, EDGE) === "7", 4000, "Enter resets");
  key(page, EDGE, "End");
  await page.until(() => now(page, EDGE) === "20", 4000, "the largest");
  twice(page, EDGE);
  await page.until(() => now(page, EDGE) === "7", 4000, "a double-click resets");
  key(page, EDGE, "ArrowDown");
  key(page, EDGE, "ArrowDown");
  await page.until(() => now(page, EDGE) === "9", 4000, "two rows more");
  page.close();
  assert.equal(now(await s.board(), EDGE), "9", "read back");
});

test("part 1: a broken or foreign kept value counts as none", { timeout: 120000 }, async (t) => {
  const s = await sized(t);
  const page = await s.board();
  const before = new Map(s.storage);
  key(page, EDGE, "ArrowDown");
  await page.until(() => now(page, EDGE) === "8", 4000, "one row more");
  const keys = written(before, s.storage);
  assert.ok(keys.length, "the height is kept in the browser");
  page.close();
  for (const bad of ["{broken", '{"agents":"tall"}']) {
    for (const k of keys) s.storage.set(k, bad);
    const next = await s.board();
    assert.equal(now(next, EDGE), "7", `kept value ${bad}`);
    next.close();
  }
});

test("part 1: with fewer rows the height is clamped when drawn, never rewritten; a live update writes nothing", { timeout: 120000 }, async (t) => {
  const s = await sized(t);
  const page = await s.board();
  key(page, EDGE, "End");
  await page.until(() => now(page, EDGE) === "20", 4000, "the largest");
  const kept = new Map(s.storage);
  s.w.add("a story arrives");
  await page.until(() => page.events.includes("rows"), 6000, "the live update");
  assert.deepEqual([...s.storage], [...kept], "a live update never writes");
  page.close();
  const texts = s.files.slice(3).map((file) => [file, fs.readFileSync(file)]);
  for (const [file] of texts) fs.rmSync(file);
  const few = await s.board();
  assert.deepEqual(values(few, EDGE), ["2", "3", "3"]);
  const sizes = (map) => [...map].filter(([key]) => !key.startsWith("trickster-seen:")); // every page load writes when it was seen
  assert.deepEqual(sizes(s.storage), sizes(kept), "clamped, not rewritten");
  few.close();
  for (const [file, text] of texts) fs.writeFileSync(file, text);
  assert.equal(now(await s.board(), EDGE), "20", "the kept height is back with the rows");
});

test("part 6: the line between two halves moves by keys, resets, and is kept after a reload", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = [w.add("one"), w.add("two")];
  line(w, ids, { at: ago(60) });
  w.track("Speed", ...ids);
  const dashboard = await w.server(), storage = new Map();
  const DIVIDER = '[data-section="plan"] [role="separator"][aria-orientation="vertical"]';
  const board = async () => {
    const page = await open(t, dashboard, { storage });
    await section(page, "plan", '[role="separator"][aria-orientation="vertical"]');
    return page;
  };
  const page = await board(), first = now(page, DIVIDER);
  key(page, DIVIDER, "ArrowRight");
  await page.until(() => Number(now(page, DIVIDER)) > Number(first), 4000, "the left half wider");
  const wider = now(page, DIVIDER);
  page.close();
  const again = await board();
  assert.equal(now(again, DIVIDER), wider, "read back");
  key(again, DIVIDER, "Enter");
  await again.until(() => now(again, DIVIDER) === first, 4000, "Enter resets");
  key(again, DIVIDER, "End");
  await again.until(() => now(again, DIVIDER) === need(again, DIVIDER).getAttribute("aria-valuemax"), 4000, "the largest");
  key(again, DIVIDER, "Home");
  await again.until(() => now(again, DIVIDER) === need(again, DIVIDER).getAttribute("aria-valuemin"), 4000, "the smallest");
  twice(again, DIVIDER);
  await again.until(() => now(again, DIVIDER) === first, 4000, "a double-click resets");
});

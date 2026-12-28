// Journey board-tiles-edit, part C (docs/specs/board-tiles.md): a tile dragged by its head. The fake page stacks the tiles downwards,
// each as wide as the board (1600 px), so a point near a tile's right end is "beside" it and one on its upper edge "above its row".
// Hooks: test/helpers/board-tiles-sample.js.
const h = require("../helpers/board-tiles-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { KEPT, at, saved, fire, hit, when, placed, layoutText, need, bar, words } = h;
const head = (page, id) => need(page, `[data-section="${id}"] summary`);
const rect = (page, id) => h.tile(page, id).getBoundingClientRect();
const beside = (page, id) => ({ clientX: 1500, clientY: rect(page, id).top + rect(page, id).height / 2 });
const above = (page, id) => ({ clientX: 800, clientY: rect(page, id).top + 2 });
/** `id` picked up by its head and held over `to(page, other)`; `drop()` lets go there */
function drag(page, id, to, other, pointerType = "mouse") {
  const el = head(page, id), from = rect(page, id);
  fire(page, el, "pointerdown", { pointerType, clientX: 200, clientY: from.top + 10 });
  fire(page, el, "pointermove", { pointerType, clientX: 220, clientY: from.top + 30 });
  const point = to(page, other);
  fire(page, el, "pointermove", { pointerType, ...point });
  return { drop: () => fire(page, head(page, id), "pointerup", { pointerType, ...point }) };
}

async function editing(t, options) {
  const s = await h.tiles(t, options);
  const page = await s.board();
  await h.edit(page);
  await when(page, () => page.$('[data-section="done"]'), "the tiles");
  return { s, page };
}

test("a head dragged beside a tile puts both in one row, above a row gives it its own; a drop line shows it, Undo takes one back", { timeout: 120000 }, async (t) => {
  const { s, page } = await editing(t);
  const first = drag(page, "checks", beside, "needs");
  await when(page, () => page.$("[data-drop-line]"), "the drop line");
  first.drop();
  await placed(page, "needs", [1, 1, 6]);
  await placed(page, "checks", [1, 7, 6]);
  assert.equal(page.$("[data-drop-line]"), null);
  drag(page, "checks", above, "needs").drop();
  await placed(page, "checks", [1, 1, 12]);
  await placed(page, "needs", [2, 1, 12]);
  assert.deepEqual(saved(s.storage).slice(0, 2), [["checks", 12], ["needs", 12]]);
  h.barButton(page, "Undo").click();
  await placed(page, "checks", [1, 7, 6]);
});

test("a head held over a full row draws no line and says why; letting go moves nothing", { timeout: 120000 }, async (t) => {
  const kept = layoutText(["needs", 4], ["checks", 4], ["agents", 4], ["plan", 12]);
  const { s, page } = await editing(t, { kept });
  const held = drag(page, "plan", beside, "checks");
  await when(page, () => words(page.doc.body).includes("Three in a row is the most"), "the words why");
  assert.equal(page.$("[data-drop-line]"), null);
  held.drop();
  await page.until(() => true);
  assert.deepEqual(at(page, "plan"), [2, 1, 12]);
  assert.equal(s.storage.get(KEPT), kept);
});

test("Esc ends a running drag and leaves edit mode on; touch on a head drags nothing", { timeout: 120000 }, async (t) => {
  const { s, page } = await editing(t);
  const held = drag(page, "checks", beside, "needs");
  await when(page, () => page.$("[data-dragging]"), "the dragged head (data-dragging)");
  hit(page, head(page, "checks"), "Escape");
  await when(page, () => !page.$("[data-dragging]") && !page.$("[data-drop-line]"), "the drag to end");
  held.drop();
  drag(page, "checks", beside, "needs", "touch").drop();
  await page.until(() => true);
  assert.ok(bar(page), "still editing");
  assert.deepEqual(at(page, "checks"), [2, 1, 12]);
  assert.equal(s.storage.has(KEPT), false);
});

test("a tile dropped behind the edit bar is scrolled into view below it", { timeout: 120000 }, async (t) => {
  const { page } = await editing(t);
  bar(page).getBoundingClientRect = () => ({ bottom: 10000 }); // the fake page draws no sticky bar
  page.doc.scrolledTo = null;
  drag(page, "checks", above, "needs").drop();
  await when(page, () => page.doc.scrolledTo === h.tile(page, "checks"), "the dropped tile scrolled into view");
});

test("touch drags a tile by its six dots", { timeout: 120000 }, async (t) => {
  const { page } = await editing(t);
  const dots = h.grip(page, "checks"), point = beside(page, "needs"), touch = { pointerType: "touch" };
  fire(page, dots, "pointerdown", { ...touch, clientX: 20, clientY: rect(page, "checks").top + 10 });
  fire(page, dots, "pointermove", { ...touch, ...point });
  fire(page, dots, "pointerup", { ...touch, ...point });
  await placed(page, "checks", [1, 7, 6]);
});

test("the columns are dragged by their stage line to a row above", { timeout: 120000 }, async (t) => {
  const { page } = await editing(t);
  const way = need(page, "[data-columns] .way"), point = above(page, "needs");
  fire(page, way, "pointerdown", { clientX: 200, clientY: rect(page, "columns").top + 10 });
  fire(page, way, "pointermove", point);
  fire(page, way, "pointerup", point);
  await placed(page, "columns", [1, 1, 12]);
  await placed(page, "needs", [2, 1, 12]);
});

test("a live update during a drag keeps it, and the release still lands beside the tile", { timeout: 120000 }, async (t) => {
  const { s, page } = await editing(t);
  const held = drag(page, "checks", beside, "needs");
  await when(page, () => page.$("[data-drop-line]"), "the drop line");
  for (const id of s.ids) s.w.finish(id);
  await page.untilAdvancing(() => !page.$('[data-section="needs"] [data-need]'), 40, "the live update");
  assert.ok(page.$("[data-dragging]"), "still dragging");
  held.drop();
  await placed(page, "checks", [1, 7, 6]);
});

test("a lost pointer ends the drag of a head and of the width line, and Esc ends the line's too; nothing moves", { timeout: 120000 }, async (t) => {
  const kept = layoutText(["needs", 6], ["checks", 6]);
  const { s, page } = await editing(t, { kept });
  const held = drag(page, "plan", above, "needs");
  await when(page, () => page.$("[data-dragging]"), "the dragged head");
  fire(page, head(page, "plan"), "pointercancel");
  await when(page, () => !page.$("[data-dragging]") && !page.$("[data-drop-line]"), "the drag to end");
  held.drop();
  const line = need(page, "[data-width-line]");
  const esc = () => { // a browser runs the Board's capturing window listener before the line's own
    for (const on of [page.doc.defaultView, line]) on.dispatchEvent(Object.assign(new page.doc.defaultView.Event("keydown", { bubbles: true, cancelable: true }), { key: "Escape" }));
  };
  for (const lose of [() => fire(page, line, "pointercancel"), esc]) {
    fire(page, line, "pointerdown", { clientX: 800 });
    fire(page, line, "pointermove", { clientX: 1070 });
    await placed(page, "checks", [1, 9, 4]);
    lose();
    await placed(page, "checks", [1, 7, 6]);
    fire(page, line, "pointerup", { clientX: 1070 });
    await page.until(() => true);
    assert.ok(bar(page), "still editing");
    assert.equal(s.storage.get(KEPT), kept);
  }
});

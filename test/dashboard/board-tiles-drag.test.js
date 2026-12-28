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

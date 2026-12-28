// The corner, a trial (docs/specs/board-tiles.md, "Edit mode"): all its tests are in this file, deleted with its build item.
// Hooks: test/helpers/board-tiles-sample.js.
const h = require("../helpers/board-tiles-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { fire, hit, when, placed, layoutText, need } = h;

test("a corner, there only in a shared row while editing, drags height and both widths at once, one Undo step", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t, { looks: 9, kept: layoutText(["needs", 6], ["checks", 6]) });
  const page = await s.board();
  await h.section(page, "needs", "[data-need]");
  const corners = () => page.$$("[data-tile-corner]");
  assert.equal(corners().length, 0, "not outside edit mode");
  await h.edit(page);
  const corner = () => need(page, '[data-section="needs"] [data-tile-corner]');
  await when(page, () => page.$('[data-section="needs"] [data-tile-corner]'), "the corner");
  assert.equal(page.$('[data-section="plan"] [data-tile-corner]'), null, "a tile alone has none");
  const tall = () => need(page, '[data-section="needs"] .s-body').style.maxHeight || "";
  fire(page, corner(), "pointerdown", { clientX: 800, clientY: 500 });
  fire(page, corner(), "pointermove", { clientX: 1070, clientY: 560 }); // two columns right, 60 px down
  fire(page, corner(), "pointerup", { clientX: 1070, clientY: 560 });
  await placed(page, "needs", [1, 1, 8]);
  await placed(page, "checks", [1, 9, 4]);
  await when(page, () => tall() === "460px", "a height of 460 px");
  h.barButton(page, "Undo").click();
  await placed(page, "needs", [1, 1, 6]);
  await when(page, () => tall() === "", "the height taken back too");
  hit(page, page.doc.body, "Escape");
  await when(page, () => !corners().length, "the corners gone with edit mode");
});

test("a dragged corner says the two widths and lights the width line; Esc or a lost pointer ends it and nothing moves", { timeout: 120000 }, async (t) => {
  const kept = layoutText(["needs", 6], ["checks", 6]);
  const s = await h.tiles(t, { looks: 9, kept });
  const page = await s.board();
  await h.section(page, "needs", "[data-need]");
  await h.edit(page);
  const corner = () => need(page, '[data-section="needs"] [data-tile-corner]');
  await when(page, () => page.$('[data-section="needs"] [data-tile-corner]'), "the corner");
  const line = () => need(page, "[data-width-line]");
  for (const lose of [() => fire(page, corner(), "pointercancel"), () => hit(page, page.doc.body, "Escape")]) {
    fire(page, corner(), "pointerdown", { clientX: 800, clientY: 500 });
    fire(page, corner(), "pointermove", { clientX: 1070, clientY: 560 });
    await when(page, () => h.words(line()).includes("8 and 4 of 12") && line().hasAttribute("data-dragging"), "the line lit, with the two widths");
    assert.ok(!page.$(".split[data-dragging][data-lit]"), "the dragged line is not Quick look's lit row");
    lose();
    await placed(page, "needs", [1, 1, 6]);
    await when(page, () => !line().hasAttribute("data-dragging") && !h.words(line()), "the line at rest");
    fire(page, corner(), "pointerup", { clientX: 1070, clientY: 560 });
    await page.until(() => true);
    assert.ok(h.bar(page), "still editing");
    assert.equal(s.storage.get(h.KEPT), kept);
  }
});

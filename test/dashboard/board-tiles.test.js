// Journeys board-tiles-edit and board-tiles-saved (docs/specs/board-tiles.md, part B): Edit layout by buttons, keys and the width
// line, and the layout a browser keeps. Hooks: test/helpers/board-tiles-sample.js. Dragging a head: board-tiles-drag.test.js.
const h = require("../helpers/board-tiles-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { KEPT, at, saved, grip, bar, fire, hit, when, placed, layoutText, need, words } = h;
const TILES = ["needs", "checks", "agents", "plan", "done", "columns"];
/** What a screen reader is told */
const said = (page) => page.$$('[aria-live="polite"]').map(words).join(" | ");
const heard = (page, text) => when(page, () => said(page).includes(text), `"${text}" read aloud`);

test("Edit layout brings the first tile into view with its bar and grips; a head does not open, and nothing is stored", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t);
  const page = await s.board();
  await h.edit(page);
  assert.match(words(bar(page)), /Drag a section by its head\. Drag the lines to size it\./);
  for (const name of ["Done", "Undo", "Standard layout"]) h.barButton(page, name);
  assert.equal(page.doc.scrolledTo, need(page, '[data-section="needs"]'));
  for (const id of TILES) grip(page, id);
  need(page, '[data-section="plan"] summary').click();
  await page.until(() => true);
  assert.equal(need(page, '[data-section="plan"]').hasAttribute("open"), false);
  assert.equal(s.storage.has(KEPT), false);
});

test("an open Plan moves beside Needs you by keys: 6 and 6, read aloud, the focus and the open rows stay, the plan is not read again", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t);
  const page = await s.board();
  await h.section(page, "plan", '[data-list="next"]');
  await page.until(() => !page.pending(), 6000, "the plan's read");
  const reads = () => page.requests.filter((one) => one.path.startsWith("/api/plan")).length, before = reads();
  await h.edit(page);
  const handle = grip(page, "plan");
  handle.focus();
  hit(page, handle, "ArrowUp");
  await placed(page, "plan", [3, 1, 12]); // above Agents and reports
  hit(page, grip(page, "plan"), "ArrowUp");
  await placed(page, "plan", [2, 1, 12]); // above Checks
  hit(page, grip(page, "plan"), "ArrowLeft"); // alone: joins the row above at its end
  await placed(page, "plan", [1, 7, 6]);
  await placed(page, "needs", [1, 1, 6]);
  await heard(page, "Plan, row 1, right, 6 of 12");
  assert.equal(page.doc.activeElement, grip(page, "plan"));
  assert.ok(need(page, '[data-section="plan"]').hasAttribute("open"));
  assert.equal(reads(), before);
  assert.deepEqual(saved(s.storage).slice(0, 3), [["needs", 6], ["plan", 6], ["checks", 12]]);
});

test("width by Shift and the arrows or by the width line, never under 4; Undo takes back one width or height at a time", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t, { looks: 9, kept: layoutText(["needs", 6], ["checks", 6]) });
  const page = await s.board();
  await h.section(page, "needs", "[data-need]");
  await h.edit(page);
  for (const [needs, checks] of [[7, 5], [8, 4]]) {
    hit(page, grip(page, "needs"), "ArrowRight", true);
    await placed(page, "needs", [1, 1, needs]);
    await placed(page, "checks", [1, needs + 1, checks]);
  }
  hit(page, grip(page, "needs"), "ArrowRight", true);
  await page.until(() => true);
  assert.deepEqual(saved(s.storage).slice(0, 2), [["needs", 8], ["checks", 4]], "at 4 it stops");
  h.barButton(page, "Undo").click();
  await placed(page, "needs", [1, 1, 7]);
  h.barButton(page, "Undo").click();
  await placed(page, "needs", [1, 1, 6]);

  const line = need(page, "[data-width-line]");
  fire(page, line, "pointerdown", { clientX: 800 });
  fire(page, line, "pointermove", { clientX: 1070 }); // two columns of a 1600 px board
  await when(page, () => words(page.doc.body).includes("8 and 4 of 12"), "the line to say the two widths");
  fire(page, line, "pointerup", { clientX: 1070 });
  await placed(page, "checks", [1, 9, 4]);
  h.barButton(page, "Undo").click();
  await placed(page, "checks", [1, 7, 6]);

  const edge = () => need(page, '[data-section="needs"] [role="separator"][aria-orientation="horizontal"]');
  const tall = () => need(page, '[data-section="needs"] .s-body').style.maxHeight || "";
  hit(page, edge(), "End");
  await when(page, () => tall() === "720px", "the full height");
  h.barButton(page, "Undo").click();
  await when(page, () => tall() === "", "the height taken back");
});

test("a fourth tile in a row and a tile beside the columns move nothing and say why", { timeout: 120000 }, async (t) => {
  const kept = layoutText(["needs", 4], ["checks", 4], ["agents", 4], ["plan", 12]);
  const s = await h.tiles(t, { kept });
  const page = await s.board();
  await h.edit(page);
  await placed(page, "plan", [2, 1, 12]);
  hit(page, grip(page, "plan"), "ArrowLeft");
  await heard(page, "Three in a row is the most");
  hit(page, grip(page, "columns"), "ArrowLeft");
  await heard(page, "The columns stay full width");
  assert.deepEqual([at(page, "plan"), at(page, "columns")], [[2, 1, 12], [4, 1, 12]]);
  assert.equal(s.storage.get(KEPT), kept);
});

test("Needs you empties during an edit: its head stays; after Done the other tile of its row takes the room, and storage is unchanged", { timeout: 120000 }, async (t) => {
  const kept = layoutText(["needs", 6], ["checks", 6]);
  const s = await h.tiles(t, { kept });
  const page = await s.board();
  await h.edit(page);
  await placed(page, "checks", [1, 7, 6]);
  for (const id of s.ids) s.w.finish(id);
  await page.untilAdvancing(() => !page.$('[data-section="needs"] [data-need]'), 40, "Needs you to empty");
  await placed(page, "needs", [1, 1, 6]);
  grip(page, "needs");
  h.barButton(page, "Done").click();
  await when(page, () => !page.$('[data-section="needs"]'), "Needs you gone");
  await placed(page, "checks", [1, 1, 12]);
  assert.equal(s.storage.get(KEPT), kept);
});

test("Standard layout removes the entry, Undo restores it, and Esc closes the View menu first, then ends edit mode", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t);
  const page = await s.board();
  await h.edit(page);
  hit(page, grip(page, "checks"), "ArrowLeft");
  await placed(page, "checks", [1, 7, 6]);
  const moved = s.storage.get(KEPT);
  h.barButton(page, "Standard layout").click();
  await placed(page, "checks", [2, 1, 12]);
  assert.equal(s.storage.has(KEPT), false);
  h.barButton(page, "Undo").click();
  await placed(page, "checks", [1, 7, 6]);
  assert.equal(s.storage.get(KEPT), moved);
  h.entry(page);
  hit(page, page.doc.body, "Escape");
  await page.until(() => true);
  assert.ok(bar(page), "the Esc that closed the menu");
  hit(page, page.doc.body, "Escape");
  await page.until(() => !bar(page) && !page.$("[data-tile-move]") && !page.$("[data-width-line]"), 6000, "edit mode to end");
  assert.equal(s.storage.get(KEPT), moved, "changes kept");
});

test("a broken saved layout opens as the standard one and is left as it is", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t, { kept: "{broken" });
  const page = await s.board();
  for (const [row, id] of TILES.entries()) await placed(page, id, [row + 1, 1, 12]);
  assert.equal(s.storage.get(KEPT), "{broken");
});

test("a saved layout without Done draws it after Plan, and skips an id it does not know", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t, { kept: layoutText(["plan", 6], ["needs", 6], ["gone", 12], ["checks", 12]) });
  const page = await s.board();
  await placed(page, "plan", [1, 1, 6]);
  await placed(page, "done", [2, 1, 12]);
  await placed(page, "needs", [1, 7, 6]);
});

test("under 900 px edit mode ends with its changes kept and the entry says why; a wider window does not reopen it", { timeout: 120000 }, async (t) => {
  const s = await h.tiles(t);
  const page = await s.board();
  await h.edit(page);
  hit(page, grip(page, "checks"), "ArrowLeft");
  await placed(page, "checks", [1, 7, 6]);
  const moved = s.storage.get(KEPT);
  const sized = (width) => { s.layout.width = width; page.fire("resize"); page.resize(); };
  sized(800);
  await when(page, () => !bar(page), "edit mode to end");
  const off = h.entry(page);
  assert.ok(off.hasAttribute("disabled") || off.getAttribute("aria-disabled") === "true", "Edit layout greyed");
  assert.match(words(off), /needs a wider window/);
  sized(1600);
  await when(page, () => !/needs a wider window/.test(words(h.entry(page))) && !h.entry(page).hasAttribute("disabled"), "the entry back");
  assert.equal(bar(page), null);
  assert.equal(s.storage.get(KEPT), moved);
});

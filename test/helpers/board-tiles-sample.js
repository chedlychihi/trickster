// The tiled board's page tools (docs/specs/board-tiles.md, parts B and C), over board-live-sample.js and drawn-heights.js.
//   THE HOOKS beside the spec's `data-section`, `data-tile-move`, `data-layout-bar` (the spec names none of these: the builder gives
//   the page them):
//   tiles     [data-section="needs|checks|agents|plan|done"] and [data-columns], each carrying its place as the CSS variables
//             --row, --col (its first column, from 1) and --span; the rows stack downwards in the DOM, so no test reads them there
//   entry     the View button of the stage line; its [role="menu"] has a button "Edit layout", disabled when the window is narrow
//   bar       [data-layout-bar] with the buttons "Done", "Undo", "Standard layout"
//   grips     [data-tile-move] inside every tile; [data-width-line] between two neighbours; [data-tile-corner] in a tile (trial)
//   drag      pointer events on the tile's head; the tile under the pointer is found from the tiles' getBoundingClientRect();
//             [data-drop-line] is drawn only while a release would move the tile
//   saved     localStorage "trickster-layout:<project>" = {"v":1,"tiles":[{"id","w","h"?}]}, ids as data-section, and "columns"
const assert = require("node:assert/strict");
const { world, open, need, section, words, ago } = require("./board-live-sample");
const { drawn } = require("./drawn-heights");

const KEPT = "trickster-layout:shop";
const layoutText = (...tiles) => JSON.stringify({ v: 1, tiles: tiles.map(([id, w, h]) => (h ? { id, w, h } : { id, w })) });
const tileOf = (id) => (id === "columns" ? "[data-columns]" : `[data-section="${id}"]`);
const tile = (page, id) => need(page, tileOf(id));
/** [row, first column, columns] of a drawn tile */
const at = (page, id) => ["--row", "--col", "--span"].map((name) => Number(tile(page, id).style[name]));
/** The saved layout as [id, w] pairs, in its order */
const saved = (storage) => JSON.parse(storage.get(KEPT) || '{"tiles":[]}').tiles.map((one) => [one.id, one.w]);
const grip = (page, id) => need(page, `${tileOf(id)} [data-tile-move]`);
const bar = (page) => page.$("[data-layout-bar]");
const fire = (page, el, type, more = {}) => el.dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), { button: 0, pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0, ...more }));
/** A key on `el`, with Shift when `shiftKey`; the element, then the window */
function hit(page, el, key, shiftKey = false) {
  const event = Object.assign(new page.doc.defaultView.Event("keydown", { bubbles: true, cancelable: true }), { key, code: key, shiftKey });
  el.dispatchEvent(event);
  if (!event.stopped) page.doc.defaultView.dispatchEvent(event);
}
/** Waits for `check`; the page's size observers are told on every look */
const when = (page, check, what) => page.until(() => { page.resize(); return check(); }, 6000, what);
const placed = (page, id, place) => when(page, () => String(at(page, id)) === String(place), `${id} at row ${place[0]}, column ${place[1]}, ${place[2]} wide`)
  .catch((error) => { throw new Error(`${error.message}; it is at ${at(page, id)}`); });

const button = (page, sel, text) => { const found = page.$$(`${sel} button`).find((el) => words(el).startsWith(text)); assert.ok(found, `a button "${text}" in ${sel}`); return found; };
const barButton = (page, text) => button(page, "[data-layout-bar]", text);
/** The View menu opened → its "Edit layout" entry */
function entry(page) {
  const view = page.$$("button").find((el) => words(el) === "View");
  if (view.getAttribute("aria-expanded") !== "true") view.click();
  return button(page, '[role="menu"]', "Edit layout");
}
async function edit(page) {
  await page.until(() => page.$$('[role="menu"] button').some((el) => words(el).startsWith("Edit layout")), 6000, 'the View menu\'s "Edit layout"');
  entry(page).click();
  await page.until(() => bar(page), 6000, "the edit bar");
}

/** A 1600 px wide board with `looks` stories under Needs you; `board()` is a page of it; `kept`: the saved layout it opens with */
async function tiles(t, { looks = 2, kept } = {}) {
  const layout = drawn(t), w = world(t), storage = new Map(kept === undefined ? [] : [[KEPT, kept]]);
  layout.width = 1600;
  const ids = Array.from({ length: looks }, (_, i) => w.add(`look ${i}`));
  ids.forEach((id, i) => w.move(id, "look", { branch: `feature/l${i}`, pr: 40 + i }));
  const dashboard = await w.server();
  const board = async () => {
    const page = await open(t, dashboard, { storage });
    await page.until(() => page.$('[data-section="needs"]') || !looks, 6000, "Needs you");
    return page;
  };
  return { layout, w, ids, storage, dashboard, board };
}

module.exports = { KEPT, layoutText, tileOf, tile, at, saved, grip, bar, fire, hit, when, placed, button, barButton, entry, edit, tiles, section, need, words };

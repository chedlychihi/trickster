// #363 Board panels scroll and the Next fold hides its cards. Hooks the fix draws (board.css styles them):
//   `[data-scroll]` on every column's `.col-body` and on the Done panel's `.done-list` (overflow auto: the wheel scrolls inside
//   the panel, header and filters stay put); `.nowrap` + `title` = the text on the Done time cell (`[data-time]`); `.ellipsis`
//   + `title` = the full text on the Closed-without-PR hint (`[data-closed-hint]`).
// Client: scroll replaces the script that hid the cards that did not fit (board-keys.js fitCols), so no script hides a card.
// Visual parts (overflow really scrolls, one line, the fold shows only its head) are checked by shot, not here.
const test = require("node:test");
const assert = require("node:assert/strict");
const { truth } = require("./helpers/board-truth");
const { byAttr, oneByAttr, attr, text } = require("./helpers/board3");
const { makeEnv } = require("./helpers/panel-env");

test("markup: every column body and the Done list are scroll containers", async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
  const next = oneByAttr(page, "data-col", "todo");
  assert.match(next.slice(next.indexOf('class="col-body"') - 1, next.indexOf('class="col-body"') + 60), /class="col-body"[^>]*\bdata-scroll\b/, "Next's body");
  const done = oneByAttr(page, "data-panel", "done");
  assert.match(done, /<div class="done-list"[^>]*\bdata-scroll\b/, "the Done list");
});

test("markup: a closed fold holds all its cards inside the closed details, none outside it", async (t) => {
  const run = await truth(t);
  const next = oneByAttr(await run.get("/"), "data-col", "todo");
  const fold = oneByAttr(next, "data-other-fold");
  assert.doesNotMatch(fold.slice(0, fold.indexOf(">")), /\sopen\b/);
  const outside = next.replace(fold, "");
  for (const id of fold.match(/data-story="\d+"/g)) assert.ok(!outside.includes(id), `${id} is only in the fold`);
});

test("markup: the Done time cell stays on one line and carries its text as title", async (t) => {
  const run = await truth(t);
  const row = oneByAttr(await run.get("/"), "data-done-row", String(run.P.p2));
  const cell = oneByAttr(row, "data-time");
  assert.match(attr(cell, "class"), /\bnowrap\b/);
  assert.equal(attr(cell, "title"), text(cell), "the full text as title");
  assert.match(text(cell), /\bago\b/);
});

test("markup: the Closed-without-PR hint is cut with an ellipsis and carries the full text as title", async (t) => {
  const run = await truth(t);
  const hint = oneByAttr(await run.get("/"), "data-closed-hint");
  assert.match(attr(hint, "class"), /\bellipsis\b/);
  assert.equal(attr(hint, "title"), "newest first · same columns, the reason in place of the PR");
});

// #370: overflow:auto alone never scrolled: nothing bounded the column row. On a desktop window the Flat board's page is a
// 100vh flex column, the grid takes what is left, the column row and the Done list may shrink. Measured in a browser (hand-off).
test("css: on a desktop window the Flat board fits the window and its column row and Done list may shrink", () => {
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "scripts", "dashboard", "assets", "board-truth.css"), "utf8");
  const at = css.indexOf("@media(min-width:1101px){");
  assert.notEqual(at, -1, "a desktop-only block");
  const desktop = css.slice(at);
  const rule = (selector) => (desktop.split("}").find((one) => (one.split("{").at(-2) || "").split(",").some((s) => s.trim() === selector)) || "").replace(/\s/g, "");
  assert.match(rule(".main:has(>#view>.board-page:not(:has(.colheads)))"), /height:100vh/, "the board page's main is the window's height");
  assert.match(rule("#view>.board-page:not(:has(.colheads))>.board-grid"), /flex:110;min-height:170px/, "the grid takes the height left, not fitGrid's");
  assert.match(rule(".board-main>[data-part=board-cols]"), /min-height:0/, "the column row may shrink below its cards");
  assert.match(rule("[data-part=done] .done-list"), /min-height:0/, "the Done list may shrink and scroll");
});

/** A Next column: 3 cards of which the last two lie below the grid's bottom, and a closed fold with 2 cards */
function column() {
  const env = makeEnv(), { h } = env;
  const rect = (el, bottom) => { el.getBoundingClientRect = () => ({ top: bottom - 40, bottom, left: 0, right: 100, width: 100, height: 40 }); return el; };
  const card = (id, bottom) => rect(h("a", { class: "story-card", "data-story": id, "data-updated": "x" }), bottom);
  const cards = [card(1, 60), card(2, 300), card(3, 340)], folded = [card(4, 380), card(5, 420)];
  const more = h("p", { class: "col-more", "data-more": "", "data-total": "8" }, "+3 more in Next");
  const body = rect(h("div", { class: "col-body" }, ...cards, h("details", { "data-other-fold": "" }, ...folded), more), 500);
  env.body.append(rect(h("div", { "data-board-grid": "" }, h("section", { "data-col": "todo" }, h("header", { class: "col-head" }, h("b", {}, "Next")), body)), 200));
  env.load("board-keys.js");
  return { cards, folded, more };
}

test("fitCols hides no card: the column scrolls instead, and the '+N more' line is the server's", () => {
  const { cards, more } = column();
  for (const card of cards) assert.notEqual(card.hidden, true, `card ${card.dataset.story} stays in the markup, shown`);
  assert.equal(more.textContent, "+3 more in Next", "not recounted by script");
});

test("fitCols never shows or counts a card of the closed fold", () => {
  const { folded, more } = column();
  for (const card of folded) assert.equal(card.hidden, undefined, "left to the closed details");
  assert.equal(more.hidden, undefined, "the line the server drew stays");
});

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


test("markup: the Done time cell stays on one line and carries its text as title", async (t) => {
  const run = await truth(t);
  const row = oneByAttr(await run.get("/api/part/done"), "data-done-row", String(run.P.p2)); // the Done cards load when opened (#659)
  const cell = oneByAttr(row, "data-time");
  assert.match(attr(cell, "class"), /\bnowrap\b/);
  assert.equal(attr(cell, "title"), text(cell), "the full text as title");
  assert.match(text(cell), /\bago\b/);
});

test("markup: the Closed-without-PR hint is cut with an ellipsis and carries the full text as title", async (t) => {
  const run = await truth(t);
  const hint = oneByAttr(await run.get("/api/part/done"), "data-closed-hint"); // the Done cards load when opened (#659)
  assert.match(attr(hint, "class"), /\bellipsis\b/);
  assert.equal(attr(hint, "title"), "newest first · same columns, the reason in place of the PR");
});

// #370 round 2: the column row runs from its top to the window's bottom (fitGrid), card rows never shrink, the Done list is
// one box of about 70% of the window. CSS shape only: the browser numbers in the hand-off are the real check.
const sheet = (name) => require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "scripts", "dashboard", "assets", name), "utf8");
/** The declarations of the rule whose selector list holds `selector` exactly, as written (comments dropped first) */
const ruleOf = (css, selector) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, list]) => list.split(",").some((one) => one.trim() === selector))?.[2] || "";

test("css: round 1's 100vh page bound is gone", () => {
  assert.equal(ruleOf(sheet("board-truth.css"), ".main:has(>#view>.board-page):not(:has(.colheads))"), "", ".main:has(>#view>.board-page):not(:has(.colheads))");
});

test("css: a card in a column body never shrinks", () => {
  assert.match(ruleOf(sheet("board-truth.css"), ".col-body .story-card"), /flex-shrink:0/, ".col-body .story-card");
});

test("css: the Done list is one box of about 70% of the window", () => {
  assert.match(ruleOf(sheet("board-truth.css"), "[data-part=done] .done-list"), /max-height:70vh/, "[data-part=done] .done-list");
});

/** fitGrid on a 900 px window, the grid's top at 200 px, a Done part 500 px tall below it */
function fitted() {
  const env = makeEnv(), { h } = env;
  const at = (el, top, height) => { el.getBoundingClientRect = () => ({ top, bottom: top + height, left: 0, right: 100, width: 100, height }); return el; };
  const grid = at(h("div", { "data-board-grid": "" }), 200, 300);
  env.body.append(grid, at(h("div", { "data-part": "done" }, h("section", { "data-panel": "done" })), 520, 500));
  env.window.innerHeight = 900;
  env.load("board-keys.js");
  return grid;
}

test("fitGrid: the column grid runs from its top to the window's bottom edge, whatever lies below it", () => {
  assert.equal(fitted().style.height, "700px", "900 - 200: Done sits below, the page scrolls to it");
});

/** A Next column: 3 cards of which the last two lie below the grid's bottom */
function column() {
  const env = makeEnv(), { h } = env;
  const rect = (el, bottom) => { el.getBoundingClientRect = () => ({ top: bottom - 40, bottom, left: 0, right: 100, width: 100, height: 40 }); return el; };
  const card = (id, bottom) => rect(h("a", { class: "story-card", "data-story": id, "data-updated": "x" }), bottom);
  const cards = [card(1, 60), card(2, 300), card(3, 340)];
  const body = rect(h("div", { class: "col-body" }, ...cards), 500);
  env.body.append(rect(h("div", { "data-board-grid": "" }, h("section", { "data-col": "todo" }, h("header", { class: "col-head" }, h("b", {}, "Next")), body)), 200));
  env.load("board-keys.js");
  return { cards };
}

test("fitCols hides no card: the column scrolls instead", () => {
  const { cards } = column();
  for (const card of cards) assert.notEqual(card.hidden, true, `card ${card.dataset.story} stays in the markup, shown`);
});

// #363: the Done list scrolls inside its panel; `.nowrap` + `title` on the Done time cell (`[data-time]`), `.ellipsis` + `title`
// on the Closed-without-PR hint (`[data-closed-hint]`). #680: no column scrolls on its own and no script hides a card.
// Visual parts (overflow really scrolls, one line) are checked by shot, not here.
const test = require("node:test");
const assert = require("node:assert/strict");
const { truth } = require("./helpers/board-truth");
const { byAttr, oneByAttr, attr, text } = require("./helpers/board3");
const { makeEnv } = require("./helpers/panel-env");

test("markup: the Done list is a scroll container", async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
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

// #370: the Done list is one box of about 70% of the window. CSS shape only.
const sheet = (name) => require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "scripts", "dashboard", "assets", name), "utf8");
/** The declarations of the rule whose selector list holds `selector` exactly, as written (comments dropped first) */
const ruleOf = (css, selector) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, list]) => list.split(",").some((one) => one.trim() === selector))?.[2] || "";

test("css: the Done list is one box of about 70% of the window", () => {
  assert.match(ruleOf(sheet("board-truth.css"), "[data-part=done] .done-list"), /max-height:70vh/, "[data-part=done] .done-list");
});

/** A Next column: 3 cards of which the last two lie below the grid's bottom */
function column() {
  const env = makeEnv(), { h } = env;
  const rect = (el, bottom) => { el.getBoundingClientRect = () => ({ top: bottom - 40, bottom, left: 0, right: 100, width: 100, height: 40 }); return el; };
  const card = (id, bottom) => rect(h("a", { class: "story-card", "data-story": id, "data-updated": "x" }), bottom);
  const cards = [card(1, 60), card(2, 300), card(3, 340)];
  const body = rect(h("div", { "data-slot": "cards" }, ...cards), 500);
  env.body.append(rect(h("div", { "data-board-grid": "" }, h("section", { "data-col": "todo" }, h("header", { "data-col-head": "todo" }, h("b", {}, "Next")), body)), 200));
  env.load("board-keys.js");
  return { cards };
}

test("no script hides a card of a column", () => {
  const { cards } = column();
  for (const card of cards) assert.notEqual(card.hidden, true, `card ${card.dataset.story} stays in the markup, shown`);
});

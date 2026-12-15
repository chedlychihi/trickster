// #806: every stage column shows at most five cards and scrolls inside; Done is a foldable section under the stage row.
// Read by data-* and visible text only (docs/specs/dashboard-plan.md "Board (part 2)").
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text } = require("../helpers/board3");
const { column } = require("../../scripts/dashboard/ui");
const { makeEnv } = require("../helpers/panel-env");

const T = { timeout: 120000 };
const pageOf = async (t) => { const answer = await ask(await serve(t, board3(t).main), "/old"); assert.equal(answer.status, 200); return answer.body; };
const rowOf = (page) => oneByAttr(page, "data-board-cols");

test("each stage column's card list carries the scroll mark", T, async (t) => {
  const filled = byAttr(rowOf(await pageOf(t)), "data-column");

  assert.ok(filled.length >= 3, "the fixture fills several columns");
  for (const one of filled) assert.match(one, /data-slot="cards"[^>]*data-scroll/, attr(one, "data-column"));
});

test("an extension stage's column carries the scroll mark too", () => {
  const html = column({ stage: { id: "ext-sign-off", label: "Sign off", extension: true }, count: 1, cards: "<a>x</a>" });

  assert.match(html, /data-slot="cards"[^>]*data-scroll/);
});

test("the stage row has no Done column", T, async (t) => {
  const stages = byAttr(rowOf(await pageOf(t)), "data-ui", "column").map((one) => attr(one, "data-stage"));

  assert.deepEqual(stages, ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge"]);
});

test("Done is a section under the stage row, folded at first, with its count", T, async (t) => {
  const page = await pageOf(t);

  const done = oneByAttr(page, "data-panel", "done");
  assert.ok(page.indexOf(done) > page.indexOf(rowOf(page)) + rowOf(page).length, "after the row");
  const head = oneByAttr(done, "data-done-head");
  assert.equal(attr(head, "aria-expanded"), "false");
  assert.match(head, /^<button[^>]* data-fold/, "the head folds");
  assert.match(text(head), /Done \d+$/);
});

const clientPage = (storage) => {
  const env = makeEnv(), { h } = env;
  env.window.localStorage = { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) };
  env.body.append(h("section", { class: "panel", "data-panel": "done" }, h("button", { class: "panel-head", "data-fold": "", "aria-expanded": "false" }, "Done")),
    h("section", { "data-column": "todo" }, h("div", { "data-slot": "cards", "data-scroll": "" }, "cards")));
  env.load("board-keys.js");
  return env;
};

test("the Done fold is remembered per browser", () => {
  const storage = new Map(), first = clientPage(storage);
  first.dispatch(first.document.querySelector("[data-fold]"), "click");

  const again = clientPage(storage);
  assert.equal(again.document.querySelector("[data-fold]").getAttribute("aria-expanded"), "true");
});

test("a column keeps its scroll position across a live swap", () => {
  const env = clientPage(new Map());
  const list = env.document.querySelector("[data-scroll]");
  list.scrollTop = 140;
  env.dispatch(list, "scroll");

  const old = env.document.querySelector('[data-column="todo"]');
  const fresh = env.h("section", { "data-column": "todo" }, env.h("div", { "data-slot": "cards", "data-scroll": "" }, "cards"));
  old.parent.append(fresh); old.remove();
  env.window.trickster.boardSwapped();

  assert.equal(env.document.querySelector("[data-scroll]").scrollTop, 140);
});

// Journey board-scroll-plan (docs/specs/board-scroll-plan.md, #1115, R1; test plan cases 1 and 3, on the columns of #965): each column's cards
// sit in one list of their own, `[data-card-list]`, under the header, and that list is the same node after a live change and a further draw, so
// its scroll stays. The height and the scrolling itself (case 2) are checked by screenshot.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board, words, patch, serve, add, lib } = require("../helpers/new-board-sample");
const { statusProject } = require("../helpers/status-band");

const column = '[data-column="todo"]';
/** To do holds more cards than a column draws at first, with group lines; another stage has cards too */
function full(t) {
  const where = statusProject(t);
  const tracks = lib("story", "tracks.js");
  assert.ok(!tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: ["Late"], direction: "go", now: Date.now() }, plan, list)).error, "fixture: the track");
  for (let at = 1; at <= 25; at++) add(where, { title: `Late ${at}`, kind: "chore" }, "late");
  return where;
}

test("every column with cards holds them and its group lines in one card list under its header; the footer stands below it", { timeout: 120000 }, async (t) => {
  const page = await board(t, await serve(t, full(t).main));
  const todo = page.$(column);
  assert.ok(todo.querySelector("[data-card]") && todo.querySelector("[data-group]") && todo.querySelector("[data-list-foot]"), "fixture: cards, group lines and a footer in To do");
  for (const one of page.$$("[data-column]").filter((el) => el.querySelector("[data-card]"))) {
    const name = one.getAttribute("data-column");
    const lists = one.querySelectorAll("[data-card-list]");
    assert.equal(lists.length, 1, `column ${name} has one card list`);
    assert.equal(lists[0].querySelector("[data-column-head]"), null, `the header of ${name} stays above the list`);
    assert.ok([...lists[0].querySelectorAll("[data-list-foot]")].every(foot=>foot.hasAttribute("data-section-more")), `the column footer of ${name} stays below its list`);
    for (const el of one.querySelectorAll("[data-card], [data-group]")) assert.ok(lists[0].contains(el), `in ${name}, "${words(el).slice(0, 40)}" is inside the list`);
  }
});

test("a live change and a further draw leave a column's card list and its scroll where they were", { timeout: 120000 }, async (t) => {
  const where = full(t);
  const page = await board(t, await serve(t, where.main));
  const list = page.$(`${column} [data-card-list]`);
  assert.ok(list, "the To do column has a card list");
  list.scrollTop = 120;
  const same = (when) => {
    assert.ok(page.$(`${column} [data-card-list]`) === list, `${when}: the list is not drawn anew`);
    assert.equal(list.scrollTop, 120, `${when}: the scroll stays`);
  };
  const before = page.$$(`${column} [data-card]`).length;
  page.$(`${column} [data-section-more] button`).click(); // a To do section is cut at 5 (#1271): "n more" draws on
  await page.until(() => page.$$(`${column} [data-card]`).length > before, 6000, "more cards");
  same("after the further draw");
  const shown = Number(page.$(`${column} [data-card]`).getAttribute("data-card"));
  patch(where, shown, { short: "Renamed live" });
  await page.until(() => words(page.$(`[data-card="${shown}"] [data-card-title]`)) === "Renamed live", 6000, "the card's new title");
  same("after a live change");
});

// Journey board-quick-look (docs/specs/board-cards.md, "Quick look"; #965). Part 8. Hooks: board-sections-sample.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world, ago, words, open, need, press, point } = require("../helpers/board-sections-sample");

const card = (page, id) => need(page, `[data-card="${id}"]`);
const look = (page) => page.$("[data-look]");
const focus = (page, id) => { const link = card(page, id).querySelector(`a[href="/story/${id}"]`); assert.ok(link, "the card's link"); link.focus(); return link; };
const opened = async (page, el) => { press(page, el, " "); await page.until(() => look(page), 6000, "Quick look [data-look]"); return look(page); };
function twoStories(t) {
  const w = world(t);
  const one = w.add("Cart total"), two = w.add("Search page");
  w.patch(one, { steps: [{ id: 1, text: "count the sum", type: "task", done: false }], pictures: [{ path: "a.png", label: "old drawing", at: ago(60) }, { path: "b.png", label: "new drawing", at: ago(5) }] });
  w.write("pictures/a.png", "x");
  w.write("pictures/b.png", "x");
  return { w, one, two };
}

test("part 8: Space on the focused card opens it with the newest picture and the steps; Space closes it and the focus returns", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  const dialog = await opened(page, focus(page, one));
  assert.equal(dialog.getAttribute("role"), "dialog");
  await page.until(() => words(look(page)).includes("count the sum"), 6000, "the step");
  assert.match(words(look(page)), /Cart total/);
  assert.match(words(look(page)), /new drawing.*1 of 2|1 of 2.*new drawing/);
  press(page, look(page), "ArrowRight");
  await page.until(() => words(look(page)).includes("old drawing"), 6000, "the next picture");
  press(page, look(page), " ");
  await page.until(() => !look(page), 6000, "closed");
  assert.ok(card(page, one).contains(page.doc.activeElement), "the focus is back on the card");
});

test("part 8: Space opens the card under the pointer; arrows move to the next card; Escape closes", { timeout: 120000 }, async (t) => {
  const { w, one, two } = twoStories(t);
  const page = await open(t, await w.server());
  point(page, card(page, one));
  await opened(page, page.doc.body);
  press(page, look(page), "ArrowDown");
  await page.until(() => words(look(page)).includes("Search page"), 6000, "the next card of the column");
  assert.ok(card(page, two));
  press(page, look(page), "Escape");
  await page.until(() => !look(page), 6000, "closed");
});

test("part 8: in a field and on a button Space stays what it is", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  point(page, card(page, one));
  const field = need(page, "input[data-search]"), button = need(page, "[data-filter]");
  for (const el of [field, button]) {
    el.focus();
    assert.equal(press(page, el, " ").defaultPrevented, false);
    assert.ok(!look(page));
  }
  await opened(page, focus(page, one)); // and on the card it does open
});

test("part 8: when the story cannot be read it says so with 'Try again', and what the card holds still stands", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  page.fail.add(`/api/state/story/${one}`);
  await opened(page, focus(page, one));
  await page.until(() => words(look(page)).includes("Try again"), 6000, "the failed read");
  assert.match(words(look(page)), /Cart total/);
});

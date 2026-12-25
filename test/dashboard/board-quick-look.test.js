// Journey board-quick-look (docs/specs/board-cards.md, "Quick look"; #965). Part 8. Hooks: board-sections-sample.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world, ago, words, open, need, section, press, rightClick, menuKey, live } = require("../helpers/board-sections-sample");

const card = (page, id) => need(page, `[data-card="${id}"]`);
const look = (page) => live(page, "[data-look]");
const focus = (page, id) => { const link = card(page, id).querySelector(`a[href="/story/${id}"]`); assert.ok(link, "the card's link"); link.focus(); return link; };
const opened = async (page, el) => { assert.equal(rightClick(page, el).defaultPrevented, true, "the browser's menu stays shut"); await page.until(() => look(page), 6000, "Quick look [data-look]"); return look(page); };
/** What a click on the quick view's picture focuses: the nearest element that can take the focus */
const picture = (page) => { let at = live(page, "[data-look] img"); while (!at.hasAttribute("tabindex")) at = at.parentNode; return at; };
const EYE = '[title="Quick view (right click)"]';
function twoStories(t) {
  const w = world(t);
  const one = w.add("Cart total"), two = w.add("Search page");
  w.patch(one, { steps: [{ id: 1, text: "count the sum", type: "task", done: false }], pictures: [{ path: "a.png", label: "old drawing", at: ago(60) }, { path: "b.png", label: "new drawing", at: ago(5) }] });
  w.write("pictures/a.png", "x");
  w.write("pictures/b.png", "x");
  return { w, one, two };
}

test("part 8: a right click on a card opens it with the newest picture and the steps; Space does not close it, Escape does and the focus returns", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  const dialog = await opened(page, focus(page, one));
  assert.equal(dialog.getAttribute("role"), "dialog");
  await page.until(() => words(look(page)).includes("count the sum"), 6000, "the step");
  assert.match(words(look(page)), /Cart total/);
  assert.match(words(look(page)), /new drawing.*1 of 2|1 of 2.*new drawing/);
  press(page, picture(page), "ArrowRight");
  await page.until(() => words(look(page)).includes("old drawing"), 6000, "the next picture");
  press(page, look(page), " ");
  await page.advance(500);
  assert.ok(look(page), "Space is no longer a key of it");
  assert.match(words(look(page)), /Esc/);
  assert.doesNotMatch(words(look(page)), /Space/);
  press(page, look(page), "Escape");
  await page.until(() => !look(page), 6000, "closed");
  assert.ok(card(page, one).contains(page.doc.activeElement), "the focus is back on the card");
});

test("part 8: a right click on another story moves it there; arrows move to the next card; Escape closes", { timeout: 120000 }, async (t) => {
  const { w, one, two } = twoStories(t);
  const page = await open(t, await w.server());
  await opened(page, card(page, one));
  rightClick(page, card(page, two));
  await page.until(() => words(look(page)).includes("Search page"), 6000, "moved to the other card");
  press(page, look(page), "ArrowUp");
  await page.until(() => words(look(page)).includes("Cart total"), 6000, "the card above");
  press(page, look(page), "ArrowDown");
  await page.until(() => words(look(page)).includes("Search page"), 6000, "the next card of the column");
  press(page, look(page), "Escape");
  await page.until(() => !look(page), 6000, "closed");
});

test("part 8: with Shift, on a picture or in a field the browser keeps its menu, and Space opens nothing", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  for (const [el, more] of [[card(page, one), { shiftKey: true }], [need(page, `[data-card="${one}"] img`)], [need(page, "input[data-search]")]]) {
    assert.equal(rightClick(page, el, more).defaultPrevented, false);
  }
  press(page, focus(page, one), " ");
  await page.advance(500);
  assert.ok(!look(page));
});

test("part 8: the menu key and Shift+F10 open the quick look of the focused line", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  for (const [key, shift] of [["ContextMenu", false], ["F10", true]]) {
    menuKey(page, focus(page, one), key, shift);
    await page.until(() => look(page), 6000, `opened by ${key}`);
    press(page, look(page), "Escape");
    await page.until(() => !look(page), 6000, "closed");
  }
});

test("part 8: a right click on an idea and on a line of the Plan opens it; a finished story's line shows that story and down goes to the next", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const next = w.add("Next thing"), older = w.add("Older finish"), newer = w.add("Newer finish"), idea = w.add("A bare idea");
  w.patch(idea, { inbox: true });
  w.line([next, older, newer]);
  w.finish(older, 20);
  w.finish(newer, 5);
  const page = await open(t, await w.server());
  await page.until(() => page.$(`[data-idea="${idea}"]`), 6000, "the idea");
  const shows = async (el, title) => { await opened(page, el); await page.until(() => words(look(page)).includes(title), 6000, title); };
  await shows(need(page, `[data-idea="${idea}"]`), "A bare idea");
  await section(page, "plan", `[data-list="done"] [data-line="${newer}"]`);
  await shows(need(page, `[data-list="next"] [data-line="${next}"] a`), "Next thing");
  await shows(need(page, `[data-list="done"] [data-line="${newer}"] a`), "Newer finish");
  press(page, look(page), "ArrowDown");
  await page.until(() => words(look(page)).includes("Older finish"), 6000, "the next finished line");
});

test("part 8: when the story cannot be read it says so with 'Try again', and what the card holds still stands", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  page.fail.add(`/api/state/story/${one}`);
  await opened(page, focus(page, one));
  await page.until(() => words(look(page)).includes("Try again"), 6000, "the failed read");
  assert.match(words(look(page)), /Cart total/);
});

test("#1346 C: an idea, a Plan line and a Done row carry the eye, with no words; a finished story's look has the green mark", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const next = w.add("Next thing"), done = w.add("Finished thing"), idea = w.add("A bare idea");
  w.patch(idea, { inbox: true });
  w.line([next, done]);
  w.finish(done, 5);
  const page = await open(t, await w.server());
  await page.until(() => page.$(`[data-idea="${idea}"]`), 6000, "the idea");
  assert.ok(need(page, `[data-idea="${idea}"] ${EYE}`));
  assert.doesNotMatch(words(need(page, `[data-idea="${idea}"]`)), /Right click/);
  await section(page, "plan", `[data-list="done"] [data-line="${done}"]`);
  assert.ok(need(page, `[data-list="next"] [data-line="${next}"] ${EYE}`));
  const line = need(page, `[data-list="done"] [data-line="${done}"]`);
  assert.ok(line.querySelector(EYE));
  await require("../helpers/done-sample").openDone(page, `[data-done-card="${done}"]`);
  assert.ok(need(page, `[data-done-card="${done}"] ${EYE}`));
  await opened(page, line.querySelector("a"));
  assert.ok(look(page).querySelector('.qh [aria-label="Done"].ok'), "the green check mark");
});

test("value 6: in the picture window the name, count and 'Close Esc' stand on top; only a truly tall picture scrolls", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  need(page, `[data-card="${one}"] img`).closest("button").click();
  await page.until(() => live(page, "[data-picture-window] img"), 6000, "the picture window");
  const win = () => live(page, "[data-picture-window]");
  const all = words(win());
  assert.match(all, /new drawing\s*1 of 2\s*Close\s*Esc/);
  const load = (naturalWidth, naturalHeight) => {
    const img = win().querySelector("img");
    Object.assign(img, { naturalWidth, naturalHeight });
    img.dispatchEvent(new page.doc.defaultView.Event("load", { bubbles: false }));
    return page.advance(100);
  };
  const tall = () => win().querySelector("img").closest(".ps-slide").classList.contains("tall");
  await load(1000, 1200);
  assert.ok(!tall(), "a little too high: it fits, whole");
  await load(900, 5000);
  assert.ok(tall(), "truly tall: it scrolls");
});

test("values 5: a finished story's look names its track", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const done = w.add("Finished thing");
  w.line([done]);
  w.track("First project ready", done);
  w.finish(done, 5);
  const page = await open(t, await w.server());
  await section(page, "plan", `[data-list="done"] [data-line="${done}"]`);
  await opened(page, need(page, `[data-list="done"] [data-line="${done}"] a`));
  await page.until(() => words(look(page)).includes("First project ready"), 6000, "the track's name");
});

test("value 6: the picture window's arrow keys still work after a click on the picture", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  need(page, `[data-card="${one}"] img`).closest("button").click();
  await page.until(() => live(page, "[data-picture-window] img"), 6000, "the picture window");
  const win = () => live(page, "[data-picture-window]");
  // a click focuses the nearest element that can take the focus
  let at = win().querySelector("img");
  while (!at.hasAttribute("tabindex")) at = at.parentNode;
  press(page, at, "ArrowRight");
  await page.until(() => /2 of 2/.test(words(win())), 6000, "the next picture");
});

test("#1346 C: right and left go to the next column that has cards; a focused picture takes them for itself", { timeout: 120000 }, async (t) => {
  const { w, one, two } = twoStories(t);
  w.move(two, "checks", { branch: "feature/search" }); // Tests and Building stay empty
  const page = await open(t, await w.server());
  await opened(page, focus(page, one));
  press(page, look(page), "ArrowRight");
  await page.until(() => words(look(page)).includes("Search page"), 6000, "the card of the Checks column");
  press(page, look(page), "ArrowLeft");
  await page.until(() => words(look(page)).includes("new drawing"), 6000, "back");
  assert.match(words(look(page)), /Esc.*←\s*→\s*↑\s*↓\s*cards/);
  assert.notEqual(picture(page), look(page), "the picture can take the focus");
  press(page, picture(page), "ArrowRight");
  await page.until(() => words(look(page)).includes("old drawing"), 6000, "the next picture");
  assert.match(words(look(page)), /Cart total/);
});

test("#1346 C: a click on a card's eye opens the quick view", { timeout: 120000 }, async (t) => {
  const { w, one } = twoStories(t);
  const page = await open(t, await w.server());
  need(page, `[data-card="${one}"] button${EYE}`).click();
  await page.until(() => look(page), 6000, "the quick view");
  assert.match(words(look(page)), /Cart total/);
});

test("#1346 C: down opens a cut To do section and shows its next card; on the column's last card it stays", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.line(Array.from({ length: 24 }, (_, n) => w.add(`Planned ${n + 1}.`)));
  const page = await open(t, await w.server());
  const cards = () => [...page.$$('[data-column="todo"] [data-card]')];
  assert.equal(cards().length, 11, "6 in the plan, 5 of Later: that section is cut");
  const shown = cards()[10];
  await opened(page, shown);
  press(page, look(page), "ArrowDown");
  await page.until(() => cards().length === 24, 6000, "the section open");
  const title = (el) => words(el.querySelector("[data-card-title]"));
  await page.until(() => words(look(page)).includes(title(cards()[11])), 6000, "the next card, drawn by the click");
  const last = cards().at(-1);
  await opened(page, last);
  press(page, look(page), "ArrowDown");
  await page.until(() => !page.pending(), 6000, "at rest");
  assert.ok(words(look(page)).includes(title(last)), "still the last card");
});

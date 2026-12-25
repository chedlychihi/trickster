// Journey board-motion (docs/specs/board-follow-ups-motion.md, "Tests", #1271). A real server; the built file in a page without a browser.
// Each test says its part (D, A, B, C): a part's builder makes its own pass.
// HOOKS: an element that moves carries data-motion with the words of what it does (open, place, mark, done, slide), taken away by a timer
// of the page's clock; a way out played on a copy is inert. The View menu's switch is [data-motion-switch] with aria-checked; off, the
// page's <html> carries data-motion-off. The picture window is [data-picture-window].
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../helpers/board-sections-sample");
const D = require("../helpers/done-sample");
const { openPage } = require("../helpers/new-page");
const { Element } = require("../helpers/fake-dom");

const { world, ago, words, open, need, section, press, rightClick, live, pictured, stripOf } = B;
const moves = (el, word) => [el, ...el.querySelectorAll("[data-motion]")].some((one) => (one.getAttribute("data-motion") || "").split(" ").includes(word));
const moving = (page) => page.$$("[data-motion]").map((el) => el.getAttribute("data-motion"));
const card = (page, id) => need(page, `[data-card="${id}"]`);
const flip = (page) => need(page, "[data-motion-switch]");
const checked = (page) => flip(page).getAttribute("aria-checked");
const off = (page) => page.doc.documentElement.hasAttribute("data-motion-off");

/** A running check of this PC with four parts; `pass(name)` turns one green */
function checking(t) {
  const w = world(t);
  const lanes = ["unit", "docs", "e2e", "last"].map((name) => ({ name, status: "running", seconds: 0, startedAt: ago(1) }));
  const write = () => w.check("run", { branch: "feature/run", pid: process.pid, at: ago(1), lanes });
  write();
  return { w, pass: (name) => { Object.assign(lanes.find((one) => one.name === name), { status: "green", seconds: 3 }); write(); } };
}
const lane = (page, name) => need(page, `[data-section="checks"] [data-lane="${name}"]`);
/** The page on that check's open row; `passed(name)` waits until the part's mark says so */
async function watched(t, dashboard, options) {
  const page = await openPage(t, dashboard, "/new", options);
  await page.until(() => page.$("[data-columns]"), 6000, "the Board");
  assert.deepEqual(moving(page),[],"the first drawing, before a click");
  await section(page, "checks", "[data-check]");
  const row = need(page, "[data-check]");
  if (!row.hasAttribute("open")) row.querySelector("summary").click();
  await page.advance(1000); // The opener clicks have finished before check-result movements are observed.
  page.passed = (name) => page.untilAdvancing(() => lane(page, name).querySelector('[aria-label="Passed"]'), 400, `${name} passed`, 100);
  return page;
}
const see = (page, hidden) => {
  Object.assign(page.doc, { hidden, visibilityState: hidden ? "hidden" : "visible" });
  page.doc.dispatchEvent(new page.doc.defaultView.Event("visibilitychange", { bubbles: true }));
};

test("part D: the first drawing, a hidden tab and Motion off move nothing; the switch outweighs a system that asks for less", { timeout: 120000 }, async (t) => {
  const { w, pass } = checking(t);
  const dashboard = await w.server(), storage = new Map();
  const first = await watched(t, dashboard, { storage });
  assert.deepEqual(moving(first), [], "the first drawing");
  assert.equal(checked(first), "true", "the system asks for nothing: on");
  see(first, true);
  pass("unit");
  await first.passed("unit");
  see(first, false);
  assert.deepEqual(moving(first), [], "what came while hidden");
  flip(first).click();
  await first.until(() => checked(first) === "false" && off(first), 6000, "off");
  pass("docs");
  await first.passed("docs");
  assert.deepEqual(moving(first), []);
  first.close();
  const again = await watched(t, dashboard, { storage });
  assert.equal(checked(again), "false", "kept in this browser");
  again.close();
  const still = await watched(t, dashboard, { reducedMotion: true });
  assert.equal(checked(still), "false", "until the user sets it, the system decides");
  assert.ok(off(still));
  flip(still).click();
  await still.until(() => checked(still) === "true" && !off(still), 6000, "on");
  pass("e2e");
  await still.passed("e2e");
  assert.ok(moves(lane(still, "e2e"), "done"), "it moves");
});

test("part D: a part of a check finishes: its mark grows once, and a redraw does not repeat it", { timeout: 120000 }, async (t) => {
  const { w, pass } = checking(t);
  const page = await watched(t, await w.server(), {});
  pass("unit");
  await page.passed("unit");
  assert.ok(moves(lane(page, "unit"), "done"));
  await page.advance(2000);
  assert.ok(!moves(lane(page, "unit"), "done"), "it stands");
  pass("docs");
  await page.passed("docs");
  assert.ok(!moves(lane(page, "unit"), "done"), "once");
});

test("part A: a track opens with a glide, and a click half way closes it at once", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.track("Speed", w.add("one"), w.add("two"));
  const page = await open(t, await w.server());
  await section(page, "plan", "[data-track-toggle]");
  await page.until(() => !page.$("[data-plan-skeleton]"), 6000, "the plan read");
  const toggle = need(page, "[data-track-toggle]");
  toggle.click();
  await page.until(() => live(page, "[data-track-story]"), 6000, "the stories");
  assert.ok(moves(need(page, "[data-track]"), "open"));
  toggle.click();
  await page.until(() => toggle.getAttribute("aria-expanded") === "false" && !live(page, "[data-track-story]"), 6000, "closed, with no wait on the clock");
});

/** Cards stand somewhere (the fake page has no layout) → the card numbers whose place was read */
function layout(t) {
  const real = Element.prototype.getBoundingClientRect, reads = [];
  Element.prototype.getBoundingClientRect = function at() {
    const column = this.getAttribute("data-card") && this.closest("[data-column]");
    if (!column) return { x: 0, y: 0, left: 0, top: 0, right: 1600, bottom: 1000, width: 1600, height: 1000 };
    reads.push(this.getAttribute("data-card"));
    const x = column.parentElement.children.indexOf(column) * 200, y = 100 + column.querySelectorAll("[data-card]").indexOf(this) * 60;
    return { x, y, left: x, top: y, right: x + 180, bottom: y + 50, width: 180, height: 50 };
  };
  t.after(() => { Element.prototype.getBoundingClientRect = real; });
  return reads;
}

test("part B: a story that reaches another stage glides there once and is marked; seven at once do not glide; a redraw reads no place", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = Array.from({ length: 9 }, (_, i) => w.add(`story ${i}`));
  for (const id of ids.slice(2)) w.finish(id);
  const reads = layout(t);
  const page = await open(t, await w.server());
  await page.until(() => page.$$("[data-card]").length === 2, 6000, "two cards");
  w.move(ids[0], "checks", { branch: "feature/a" });
  await page.untilAdvancing(() => page.$(`[data-column="checks"] [data-card="${ids[0]}"]`), 400, "the card in Checks", 100);
  assert.ok(moves(card(page, ids[0]), "place"));
  assert.ok(moves(card(page, ids[0]), "mark"));
  await page.advance(2000);
  assert.ok(!moves(card(page, ids[0]), "place"), "once");
  reads.length = 0;
  for (let i = 0; i < 10; i += 1) {
    w.patch(ids[1], { short: `redraw ${i}` });
    await page.until(() => words(card(page, ids[1])).includes(`redraw ${i}`), 6000, `redraw ${i}`);
  }
  assert.deepEqual(reads, [], "the same stories: nothing is measured");
  const many = Array.from({ length: 8 }, (_, i) => w.add(`more ${i}`));
  await page.untilAdvancing(() => page.$(`[data-card="${many[7]}"]`), 40, "eight more cards"); // their records follow 400 ms on, then Later is 3
  await page.advance(2000);
  const done = w.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (many.slice(0, 7).includes(one.id) ? { ...one, hold: { reason: "later", at: ago(1) } } : one)) } }), { why: "fixture", placement: { agent: false } });
  assert.equal(done.status, 200);
  await page.until(() => card(page, many[0]).getAttribute("class").includes("hold"), 6000, "seven on hold, all at once");
  assert.deepEqual(page.$$("[data-card]").filter((el) => moves(el, "place")), [], "no glide");
  assert.ok(page.$$("[data-card]").some((el) => moves(el, "mark")));
});

test("part B: a story finishes: its check mark appears once, and a redraw does not repeat it", { timeout: 120000 }, async (t) => {
  const w = D.world(t);
  const before = D.merged(w, "Finished before", 30, ["new", "An old thing"]), id = w.add("Finishes now");
  const page = await D.board(t, await w.server(), { storage: D.seen(Date.now() - D.HOUR) });
  await D.openDone(page, `[data-line="${before}"]`);
  const row = () => page.$(`[data-section="done"] [data-line="${id}"]`);
  w.finish(id, 0);
  await page.untilAdvancing(row, 900, "the finished row", 100);
  const done = () => moves(row().closest("[data-done-card]") || row(), "done");
  assert.ok(done());
  await page.advance(2000);
  assert.ok(!done());
  w.patch(before, { short: "renamed" });
  await page.advance(2000);
  await page.until(() => !page.pending(), 6000, "the reads");
  assert.ok(!done(), "once");
});

/** A card with three pictures, on the Board */
async function withPictures(t) {
  const w = world(t);
  const id = pictured(w);
  return { page: await open(t, await w.server()), id };
}

test("part C: next, next, back on a card all count and slide, the story stays closed; with Motion off the picture changes at once", { timeout: 120000 }, async (t) => {
  const { page, id } = await withPictures(t);
  const { strip, at, arrow } = stripOf(page, id);
  await page.until(() => page.$(`[data-card="${id}"] [data-card-picture]`), 6000, "the strip");
  arrow("Next");
  arrow("Next");
  arrow("Previous");
  await at(2);
  assert.ok(moves(strip(), "slide"));
  assert.ok(!page.$("[data-story-window]"));
  await page.advance(2000);
  flip(page).click();
  arrow("Previous");
  await at(1);
  assert.ok(!moves(strip(), "slide"));
});

test("part C: the quick look's big picture opens the picture window, and Esc closes only that", { timeout: 120000 }, async (t) => {
  const { page, id } = await withPictures(t);
  await page.until(() => page.$(`[data-card="${id}"]`), 6000, "the card");
  rightClick(page, card(page, id));
  await page.until(() => live(page, "[data-look] img"), 6000, "the quick look's picture");
  live(page, "[data-look] img").click();
  await page.until(() => live(page, "[data-picture-window]"), 6000, "the picture window");
  press(page, live(page, "[data-picture-window]"), "Escape");
  await page.until(() => !live(page, "[data-picture-window]"), 6000, "closed");
  assert.ok(page.$("[data-look]"), "the quick look stays");
});

test("part B: one card leaving the top of a long column glides; the ones it only shifts do not", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = Array.from({ length: 9 }, (_, i) => w.add(`story ${i}`));
  for (const id of ids) w.move(id, "building", { branch: `feature/b${id}` });
  layout(t);
  const page = await open(t, await w.server());
  const column = () => page.$$('[data-column="building"] [data-card]').map((el) => Number(el.getAttribute("data-card")));
  await page.until(() => column().length === 9, 6000, "nine cards");
  const [top, ...rest] = column();
  w.move(top, "checks", { branch: `feature/b${top}` });
  await page.untilAdvancing(() => page.$(`[data-column="checks"] [data-card="${top}"]`), 400, "the card in Checks", 100);
  assert.ok(moves(card(page, top), "place"), "the mover glides");
  assert.deepEqual(rest.filter((id) => moves(card(page, id), "place")), []);
});

test("#1346 C: the animations switch stands at the left menu's foot; a system that asks for less says so in a line either button ends for good", { timeout: 120000 }, async (t) => {
  const dashboard = await world(t).server();
  const SAID = /animations off, so the board stands still/;
  const said = (page) => SAID.test(words(page.doc.body));
  const asking = async (storage) => {
    const page = await openPage(t, dashboard, "/new", { storage, reducedMotion: true });
    await page.until(() => page.$("[data-columns]") && said(page), 6000, "the line");
    return page;
  };
  const turnOn = (page) => page.$$("button").find((one) => words(one) === "Turn on for the board");
  const plain = await open(t, dashboard);
  assert.ok(flip(plain).closest(".side"), "in the left menu");
  assert.match(words(flip(plain)), /Animations: on/);
  assert.ok(!said(plain));
  const first = await asking(new Map());
  assert.match(words(flip(first)), /Animations: off, as in (Windows|your system settings)/);
  turnOn(first).click();
  await first.until(() => checked(first) === "true" && !off(first) && !said(first), 6000, "on, and the line gone");
  const storage = new Map(), second = await asking(storage);
  let box = turnOn(second).parentNode;
  while (!SAID.test(words(box))) box = box.parentNode;
  box.querySelectorAll("button").find((one) => one !== turnOn(second)).click(); // the cross
  await second.until(() => !said(second), 6000, "the line gone");
  assert.ok(off(second), "still off");
  const again = await openPage(t, dashboard, "/new", { storage, reducedMotion: true });
  await again.until(() => again.$("[data-columns]"), 6000, "the Board");
  assert.ok(!said(again), "kept");
});

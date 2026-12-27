// Journey board-small, part E (docs/specs/one-list-behaviour-parts.md, #1413): rows 12 to 15.
// early: the last two tests read the style sheets of dashboard-src
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { Element } = require("../helpers/fake-dom");
const { glideLog } = require("../helpers/glide-log");

const { world, open, need } = h;
/** A person's press and click, told to the window too, as a browser's event reaches it */
function tap(page, el) {
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
    const event = Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), { button: 0 });
    el.dispatchEvent(event);
    if (!event.stopped) page.doc.defaultView.dispatchEvent(event);
  }
}

async function tools(t) {
  const w = world(t);
  w.move(w.add("waits"), "look", { branch: "feature/a", pr: 41 });
  for (let i = 0; i < 4; i += 1) w.add(`idle ${i}`);
  const page = await open(t, await w.server());
  const view = () => need(page, ".tools button[aria-haspopup]"), menu = () => need(page, '.tools [role="menu"]');
  const shown = () => !menu().hasAttribute("hidden");
  const openMenu = async () => { view().click(); await page.until(shown, 6000, "the View menu"); };
  return { page, view, menu, shown, openMenu };
}

test("E 12: a click outside closes the View menu", { timeout: 120000 }, async (t) => {
  const { page, view, shown, openMenu } = await tools(t);
  await openMenu();
  tap(page, page.doc.body);
  await page.until(() => !shown(), 3000, "the menu to close");
  assert.equal(view().getAttribute("aria-expanded"), "false");
});

test("E 12: a press inside the View menu keeps it open, and a choice still works", { timeout: 120000 }, async (t) => {
  const { page, menu, shown, openMenu } = await tools(t);
  await openMenu();
  tap(page, menu().querySelector("h4"));
  await page.until(() => true);
  assert.equal(shown(), true, "a press on the menu itself");
  tap(page, menu().querySelector('[data-filter="needs"]'));
  await page.until(() => !shown() && page.$('[data-filter="clear"]'), 6000, "the filter chosen");
});

/** A box is as high as the cards it holds, so a filter changes the columns' height */
function cardHeights(t) {
  const real = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function at() {
    const height = 40 + 100 * this.querySelectorAll("[data-card]").length;
    return { x: 0, y: 0, left: 0, top: 0, right: 100, width: 100, bottom: height, height };
  };
  t.after(() => { Element.prototype.getBoundingClientRect = real; });
}
/** Chooses "needs you" and takes it away again, waiting for the cards each time */
async function filterOnOff(page, openMenu, menu) {
  const cards = () => page.$$("[data-columns] [data-card]").length, all = cards();
  await openMenu();
  menu().querySelector('[data-filter="needs"]').click();
  await page.until(() => cards() < all, 6000, "the cards to go at once");
  need(page, '[data-filter="clear"]').click();
  await page.until(() => cards() === all, 6000, "every card back");
}
/** The animations of the columns or a box around them, not of the whole page */
const columnGlides = (log) => log.filter((el) => !el.hasAttribute("data-main") && (el.hasAttribute("data-columns") || el.querySelector("[data-columns]")));

test("E 13: the columns' height glides when the filter goes on and when it goes off", { timeout: 120000 }, async (t) => {
  cardHeights(t);
  const log = glideLog(t);
  const { page, menu, openMenu } = await tools(t);
  log.length = 0;
  await filterOnOff(page, openMenu, menu);
  assert.equal(columnGlides(log).length, 2);
});

test("E 13: with Animations off the filter glides nothing", { timeout: 120000 }, async (t) => {
  cardHeights(t);
  const log = glideLog(t);
  const { page, menu, shown, openMenu } = await tools(t);
  await openMenu();
  need(page, "[data-motion-switch]").click();
  await page.until(() => page.doc.documentElement.hasAttribute("data-motion-off"), 6000, "Animations off");
  if (shown()) need(page, ".tools button[aria-haspopup]").click();
  await page.until(() => menu().hasAttribute("hidden"), 6000, "the menu closed");
  log.length = 0;
  await filterOnOff(page, openMenu, menu);
  assert.deepEqual(columnGlides(log), []);
});

const src = path.join(ROOT, "dashboard-src");
/** [file, selector, body] of every rule of the page's style sheets */
const rules = () => fs.readdirSync(src, { recursive: true }).map((name) => String(name).replaceAll("\\", "/")).filter((name) => name.endsWith(".css") && !name.startsWith("node_modules/"))
  .flatMap((name) => [...fs.readFileSync(path.join(src, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((found) => [name, found[1].trim(), found[2]]));

test("E 14: the search results have a largest height, min(60vh, 480px), and then scroll", { timeout: 120000 }, () => {
  const body = rules().filter(([, selector]) => selector.split(",").some((one) => one.trim() === ".sres")).map((found) => found[2]).join(";");
  assert.match(body, /max-height\s*:\s*min\(\s*60vh\s*,\s*480px\s*\)/);
  assert.match(body, /overflow(-y)?\s*:\s*auto/);
});

/** The rows of the board's lists. Popovers and section heads keep their own hover; cards are no rows */
const ROW = /\.(need|c-ck|cag|rep|prow|now-row|kid|done-r|went-b)(?![\w-])/;

test("E 15: one rule lights the row under the pointer, for every list", { timeout: 120000 }, () => {
  const found = rules().filter(([, selector, body]) => ROW.test(selector) && selector.includes(":hover") && /background(-color)?\s*:\s*var\(--card-h\)/.test(body) && !selector.includes(".copy-n"));
  assert.equal(found.length, 1, found.map(([name, selector]) => `${name} ${selector}`).join("\n"));
});

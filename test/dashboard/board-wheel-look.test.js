// Journey board-wheel, what a look at parts D1 and D2 found (items 6 and 7 of the card, #1413): the ring, whole rows in a padded box, a
// card column's count and fade after the window changes size. The fake page draws no layout: heights are stubbed.
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const { drawn, boxOf, capOf } = require("../helpers/drawn-heights");
const { press } = require("../helpers/board-sections-sample");

const { world, open, need, section } = h;
const fire = (page, el, type, more = {}) => el.dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), { button: 0, ...more }));
/** A person's press and click, as a browser sends them */
function tap(page, el) { fire(page, el, "pointerdown"); fire(page, el, "pointerup"); el.click(); }
/** Tab from where the focus is to `to` */
function tab(page, to) {
  const from = page.doc.activeElement;
  press(page, from, "Tab");
  fire(page, from, "focusout", { relatedTarget: to });
  to.focus();
  fire(page, to, "focusin", { relatedTarget: from });
  fire(page, to, "keyup", { key: "Tab" });
}
/** Waits for `check`; the page's size observers are told on every look */
const when = (page, check, what) => page.until(() => { page.resize(); return check(); }, 6000, what);
const owns = (el) => el.hasAttribute("data-wheel-own");
const flip = (row) => row.querySelector("summary, [aria-expanded]");

/** Seven stories under Needs you, five shown */
async function lists(t) {
  drawn(t);
  const w = world(t);
  for (let i = 0; i < 7; i += 1) w.move(w.add(`look ${i}`), "look", { branch: `feature/l${i}`, pr: 40 + i });
  const page = await open(t, await w.server());
  await section(page, "needs", "[data-need]");
  const row = (at = 0) => [...page.$$('[data-section="needs"] [data-need]')][at];
  const needs = () => boxOf(row());
  await when(page, () => needs()?.hasAttribute("data-wheel"), "a resting wheel box (data-wheel)");
  return { page, row, needs };
}

test("D2: the ring marks only a list reached by Tab: not after a click and an arrow key, nor after Esc", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  const ring = () => needs().hasAttribute("data-wheel-ring");
  tap(page, flip(row()));
  await when(page, () => owns(needs()), "the list marked");
  press(page, flip(row()), "ArrowDown");
  assert.equal(ring(), false, "after a click and an arrow key");
  press(page, flip(row()), "Escape");
  await when(page, () => !owns(needs()), "Esc to give the wheel back");
  assert.equal(ring(), false, "after Esc");
  page.doc.body.focus();
  page.doc.activeElement = page.doc.body;
  tab(page, flip(row(1)));
  await when(page, ring, "the ring on the list Tab reached");
  press(page, flip(row(1)), "Escape");
  assert.equal(ring(), false, "Esc takes the ring away");
});

test("D1: a box whose rows touch ends at the last whole row, its padding does not show the next line", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  layout.size.line = 20;
  const output = ["not ok 1 - breaks", ...Array.from({ length: 20 }, (_, n) => `  line ${n}`)].join("\n");
  w.move(w.add("check"), "building", { branch: "feature/r" });
  w.check("run", { branch: "feature/r", lanes: [{ name: "unit", status: "red", seconds: 3, output }] });
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - h.HOUR) });
  page.doc.defaultView.getComputedStyle = (el) => ({ getPropertyValue: () => "", display: "block", overflowY: capOf(el) ? "auto" : "visible", paddingBottom: el.classList.contains("lns") ? "8px" : "0px" });
  await section(page, "checks", "[data-check][data-open] .lns");
  const lines = () => need(page, "[data-check][data-open] .lns");
  await when(page, () => layout.heightOf(lines()) === 160, "the lines box 160 px high")
    .catch((error) => { throw new Error(`${error.message}; it is ${layout.heightOf(lines())} px`); });
});

/** The first column's list with a height of its own and cards 100 px apart, as no fake page draws them */
async function column(t) {
  const w = world(t);
  for (let i = 0; i < 8; i += 1) w.move(w.add(`job ${i}`), "building", { branch: `feature/c${i}` });
  const page = await open(t, await w.server());
  await page.until(() => page.$('[data-column="building"] [data-card]'), 6000, "the cards");
  const list = need(page, '[data-column="building"] [data-card-list]'), size = { high: 350 };
  Object.defineProperty(list, "clientHeight", { configurable: true, get: () => size.high });
  [...list.querySelectorAll("[data-card]")].forEach((card, at) => Object.defineProperty(card, "offsetTop", { configurable: true, get: () => at * 100 }));
  const foot = () => page.$('[data-column="building"]>[data-list-foot]');
  return { page, list, size, foot };
}

test("a card column counts its cards again when the window's size changes, so a click finds its foot already right", { timeout: 120000 }, async (t) => {
  const { page, size, foot } = await column(t);
  page.fire("resize");
  await page.until(() => /4 more/.test(foot()?.textContent || ""), 3000, "4 more under a short list");
  size.high = 2000;
  page.fire("resize");
  await page.until(() => !foot(), 3000, "the foot gone when all cards fit");
});

test("D1: the fade's own strip does not keep the fade on a box that shows all its rows", { timeout: 120000 }, async (t) => {
  const { page, list, size } = await column(t);
  size.high = 800;
  Object.defineProperty(list, "scrollHeight", { configurable: true, get: () => (list.hasAttribute("data-more-below") ? 828 : 800) });
  list.setAttribute("data-more-below", "");
  page.fire("resize");
  await page.until(() => true);
  assert.equal(list.hasAttribute("data-more-below"), false);
});

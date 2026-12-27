// Journey board-lists-whole, steps 3 and 4: the row under the pointer holds, part C (docs/specs/one-list-behaviour-parts.md, #1413).
// The fake page draws no layout: rows are 80 px (test/helpers/drawn-heights.js), the page's own box is given 300 px so that it scrolls.
// The pointer is told by pointer events and elementFromPoint: the fake page knows no ":hover".
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const { drawn, boxOf } = require("../helpers/drawn-heights");
const { legacyMove } = require("../helpers/stage-moves");

const { world, open, need, section } = h;
const rows = (page) => [...page.$$('[data-section="needs"] [data-need]')];
const fire = (page, el, type, more = {}) => el.dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), { button: 0, ...more }));
const top = (el) => el.getBoundingClientRect().top;
const settle = async (page) => { for (let i = 0; i < 5; i += 1) { page.resize(); await page.until(() => true); } };

/** Needs you with `count` looks, the page's own box scrolled 100 px */
async function board(t, count) {
  drawn(t);
  const w = world(t);
  const ids = Array.from({ length: count }, (_, i) => { const id = w.add(`look ${i}`); w.move(id, "look", { branch: `feature/l${i}`, pr: 40 + i }); return id; });
  const page = await open(t, await w.server());
  await section(page, "needs", "[data-need]");
  const main = need(page, "[data-main]");
  main.style.maxHeight = "300px";
  page.doc.defaultView.getComputedStyle = (el) => ({ getPropertyValue: () => "", display: "block", overflowY: el === main || el.style?.maxHeight ? "auto" : "visible" });
  main.scrollTop = 100;
  fire(page, main, "scroll");
  const row = (id) => need(page, `[data-section="needs"] [data-need="${id}"]`);
  /** A look that has waited longest: it arrives above every other row */
  const arrive = async () => {
    const id = w.add("older");
    legacyMove(w.store, id, "look", { branch: "feature/older", pr: 90 }, { at: new Date(Date.now() - h.HOUR) });
    await page.untilAdvancing(() => { page.resize(); return rows(page)[0]?.getAttribute("data-need") === String(id); }, 40, "the new row above");
    await settle(page);
  };
  return { w, page, ids, main, row, arrive, list: () => boxOf(rows(page)[0]) };
}
/** The pointer comes to rest on `el` */
function point(page, el) {
  page.doc.elementFromPoint = () => el;
  const at = { clientX: 10, clientY: top(el) + 10 };
  for (const type of ["pointerover", "pointermove"]) fire(page, el, type, at);
}
/** Waits for `check`; on failure says what was read */
const reads = (page, check, what, seen) => page.until(() => { page.resize(); return check(); }, 3000, what)
  .catch((error) => { throw new Error(`${error.message}; ${seen()}`); });

test("C: a row that arrives above the pointed row scrolls the page by its height, not the list", { timeout: 120000 }, async (t) => {
  const { page, ids, main, row, arrive, list } = await board(t, 3);
  point(page, row(ids[1]));
  const was = top(row(ids[1]));
  await arrive();
  await reads(page, () => main.scrollTop === 180, "the page to scroll by 80", () => `it is at ${main.scrollTop}`);
  assert.equal(top(row(ids[1])), was, "the pointed row stays");
  assert.equal(list().scrollTop || 0, 0);
});

test("C: a row that leaves above the pointed row scrolls the page back by its height", { timeout: 120000 }, async (t) => {
  const { w, page, ids, main, row } = await board(t, 3);
  point(page, row(ids[1]));
  const was = top(row(ids[1]));
  w.move(ids[0], "done");
  await page.untilAdvancing(() => { page.resize(); return !page.$(`[data-section="needs"] [data-need="${ids[0]}"]`); }, 40, "the first row gone");
  await settle(page);
  await reads(page, () => main.scrollTop === 20, "the page to scroll back by 80", () => `it is at ${main.scrollTop}`);
  assert.equal(top(row(ids[1])), was);
});

test("C: when the pointed row would leave its list's view, the list scrolls by the rest", { timeout: 120000 }, async (t) => {
  const { page, ids, row, arrive, list } = await board(t, 7);
  point(page, row(ids[4])); // the last of the five shown
  const was = top(row(ids[4]));
  await arrive();
  await reads(page, () => list().scrollTop === 80, "the list to scroll by 80", () => `it is at ${list().scrollTop || 0}`);
  assert.equal(top(row(ids[4])), was, "the pointed row stays");
});

test("C: without a pointer the focused row holds", { timeout: 120000 }, async (t) => {
  const { page, ids, main, row, arrive } = await board(t, 3);
  const head = row(ids[1]).querySelector("summary");
  head.focus();
  fire(page, head, "focusin");
  await arrive();
  await reads(page, () => main.scrollTop === 180, "the page to scroll by 80", () => `it is at ${main.scrollTop}`);
});

test("C: with no pointed and no focused row nothing scrolls", { timeout: 120000 }, async (t) => {
  const { main, arrive } = await board(t, 3);
  await arrive();
  assert.equal(main.scrollTop, 100);
});

test("C: what the user's own click opens above the pointed row is not corrected", { timeout: 120000 }, async (t) => {
  const { page, ids, main, row, list } = await board(t, 3);
  point(page, row(ids[2]));
  row(ids[0]).querySelector("summary").click();
  await settle(page);
  assert.equal(main.scrollTop, 100);
  assert.equal(list().scrollTop || 0, 0);
});

test("C: nothing is corrected while a section grip is dragged", { timeout: 120000 }, async (t) => {
  const { page, ids, main, row, arrive } = await board(t, 3);
  point(page, row(ids[1]));
  need(page, '[role="separator"]').setAttribute("data-dragging", "");
  await arrive();
  assert.equal(main.scrollTop, 100);
});

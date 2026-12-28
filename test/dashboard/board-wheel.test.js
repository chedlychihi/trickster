// Journey board-wheel (docs/specs/board-tiles.md; docs/features/screens.md, #1413): a list scrolls under the pointer at once, no box
// owns the wheel; what marks a box of rows carries.
// The fake page draws no layout and no style sheet: heights are stubbed, and only the marks and values the code sets are read.
// early: the last tests read the style sheets of dashboard-src
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { drawn, boxOf, capOf } = require("../helpers/drawn-heights");
const { press } = require("../helpers/board-sections-sample");

const { world, open, need, section, ago, S } = h;

const rows = (page, sel) => [...page.$$(sel)];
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
const settled = async (page) => { page.resize(); await page.until(() => true); };
const flip = (row) => row.querySelector("summary, [aria-expanded]");
const owned = (page) => rows(page, "[data-wheel-own]").length + rows(page, "[data-wheel]").filter((el) => el.style["--bar-size"]).length;

/** `looks` stories under Needs you (five rows shown) */
async function lists(t, { looks = 7 } = {}) {
  const layout = drawn(t), w = world(t);
  for (let i = 0; i < looks; i += 1) w.move(w.add(`look ${i}`), "look", { branch: `feature/l${i}`, pr: 40 + i });
  const page = await open(t, await w.server());
  await section(page, "needs", "[data-need]");
  const row = (at = 0) => rows(page, '[data-section="needs"] [data-need]')[at];
  const needs = () => boxOf(row());
  await when(page, () => needs(), "the list's height");
  return { layout, page, row, needs };
}

test("a click on a row of a cut list, or Tab into it, opens nothing but the row: no list owns the wheel or paints a bar", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await when(page, () => needs().hasAttribute("data-wheel"), "a box that holds more (data-wheel)");
  const opener = flip(row()), was = opener.getAttribute("aria-expanded") ?? opener.parentElement.hasAttribute("open");
  tap(page, opener);
  await settled(page);
  assert.notEqual(opener.getAttribute("aria-expanded") ?? opener.parentElement.hasAttribute("open"), was, "the click opens the row");
  assert.equal(owned(page), 0, "after a click");
  tab(page, flip(row(1)));
  await settled(page);
  assert.equal(owned(page), 0, "after Tab");
});

test("a list that shows all it holds carries no wheel mark", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t, { looks: 3 });
  tap(page, flip(row()));
  await settled(page);
  assert.equal(needs().hasAttribute("data-wheel"), false);
});

test("D1: the fade's mark stays while more lies below and goes at the end of the list", { timeout: 120000 }, async (t) => {
  const { page, row, needs } = await lists(t);
  await when(page, () => needs().hasAttribute("data-more-below"), "data-more-below at rest");
  tap(page, flip(row(6))); // without opening a row in view
  await when(page, () => needs().hasAttribute("data-more-below"), "data-more-below after a click");
  fire(page, needs(), "wheel"); // the person scrolls, so the clicked row is no longer held in its place
  needs().scrollTop = needs().scrollHeight - needs().clientHeight;
  fire(page, needs(), "scroll");
  await when(page, () => !needs().hasAttribute("data-more-below"), "the mark to go at the end");
});

test("D1: a box with a fixed height ends after its last whole row that fits: a check's jobs, its lines, the stories not finished", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  Object.assign(layout.size, { job: 26, line: 20, went: 80 });
  const output = ["not ok 1 - breaks", ...Array.from({ length: 20 }, (_, n) => `  line ${n}`)].join("\n");
  w.move(w.add("check"), "building", { branch: "feature/r" });
  w.check("run", { branch: "feature/r", lanes: Array.from({ length: 12 }, (_, n) => ({ name: `lane${n}`, status: "red", seconds: 3, output })) });
  h.merged(w, "Result", 5); // without a finished story the section does not open
  for (let i = 0; i < 4; i += 1) h.unfinished(w, `Half ${i}`);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - h.HOUR) });
  page.doc.defaultView.getComputedStyle = (el) => ({ getPropertyValue: () => "", display: "block", maxHeight: capOf(el) ? `${capOf(el)}px` : "none", overflowY: capOf(el) ? "auto" : "visible" });
  await section(page, "checks", "[data-check][data-open] .lns");
  await h.openDone(page, "[data-went-open]");
  need(page, `${S} [data-went-open] [data-done-open]`).click();
  const boxes = { jobs: ["[data-check][data-open] .pn ul", 208], lines: ["[data-check][data-open] .lns", 160], "not finished": [`${S} .went-list`, 160] };
  for (const [what, [sel, height]] of Object.entries(boxes)) {
    let last;
    await when(page, () => (last = layout.heightOf(need(page, sel))) === height, `${what} to be ${height} px high`)
      .catch((error) => { throw new Error(`${error.message}; it is ${last} px`); });
  }
});

const src = path.join(ROOT, "dashboard-src");
/** [file, selector, body] of every rule of the page's style sheets */
const rules = () => fs.readdirSync(src, { recursive: true }).map((name) => String(name).replaceAll("\\", "/")).filter((name) => name.endsWith(".css") && !name.startsWith("node_modules/"))
  .flatMap((name) => [...fs.readFileSync(path.join(src, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((found) => [name, found[1].trim(), found[2]]));

test("D2: an outline is drawn only for :focus-visible, so a click never shows one", { timeout: 120000 }, () => {
  const found = rules().filter(([, selector, body]) => /(^|;)\s*outline\s*:(?!\s*(?:0|none)\b)/.test(body) && !selector.split(",").every((one) => one.includes(":focus-visible")));
  assert.deepEqual(found.map(([name, selector]) => `${name} ${selector}`), []);
});

test("no style rule hides a list's overflow at rest, so the wheel scrolls it at once", { timeout: 120000 }, () => {
  const found = rules().filter(([, selector, body]) => selector.includes("[data-wheel") && /overflow(-y)?\s*:\s*(hidden|clip)/.test(body));
  assert.deepEqual(found.map(([name, selector]) => `${name} ${selector}`), []);
});

test("low 1413.1: the Agents list keeps its bars off the open arrow and off the last row", { timeout: 120000 }, () => {
  const own = rules().filter(([name, selector]) => name === "board/agents/agents.css" && /\.scroll|\[data-wheel/.test(selector)).map(([, , body]) => body).join(";");
  assert.deepEqual({ sideBar: /(padding(-right|-inline-end)?|margin(-right|-inline-end)|scrollbar-gutter)\s*:/.test(own), bottomBar: /(overflow-x|padding-bottom|padding|margin-bottom)\s*:/.test(own) },
    { sideBar: true, bottomBar: true });
});

// Journey board-lists-whole, parts A and A2 (docs/features/screens.md, with docs/features/screens.md, #1413): a cut list is as
// high as its first rows as drawn plus what is open. Heights are stubbed (test/helpers/drawn-heights.js).
// early: the last test reads every file of dashboard-src
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { drawn, boxOf } = require("../helpers/drawn-heights");
const { driftSample, panel } = require("../helpers/plan-tiles-sample");
const { make } = require("../helpers/plan-panel-sample");

const { world, open, need, section, words, ago, HOUR, DAY, S } = h;

/** Waits until `get()` reads `height`; the page's size observers are told on every look */
async function high(page, layout, get, height, what) {
  let last;
  await page.until(() => { page.resize(); last = layout.heightOf(get()); return last === height; }, 6000, `${what} to be ${height} px high`)
    .catch((error) => { throw new Error(`${error.message}; it is ${last} px`); });
}
const scrollTo = (page, box, top) => { box.scrollTop = top; box.dispatchEvent(new page.doc.defaultView.Event("scroll")); };
const rows = (page, sel) => [...page.$$(sel)];
const flip = (row) => row.querySelector("summary, [aria-expanded]").click();
const foot = (page, sel) => words(page.$(`${sel} [data-list-foot]`));

async function needs(t, count) {
  const layout = drawn(t), w = world(t);
  for (let i = 0; i < count; i += 1) w.move(w.add(`look ${i}`), "look", { branch: `feature/l${i}`, pr: 40 + i });
  const page = await open(t, await w.server());
  await section(page, "needs", "[data-need]");
  const row = (at) => rows(page, '[data-section="needs"] [data-need]')[at];
  return { layout, page, row, box: () => boxOf(row(0)) };
}

test("A: Needs you stays whole with two rows open, after one closes, with one open further down, as its content grows and while scrolled", { timeout: 120000 }, async (t) => {
  const { layout, page, row, box } = await needs(t, 7);
  await high(page, layout, box, 400, "five rows");
  flip(row(0));
  flip(row(1));
  await high(page, layout, box, 600, "five rows, two of them open");
  flip(row(0));
  await high(page, layout, box, 500, "the other row stays whole");
  flip(row(6));
  await high(page, layout, box, 600, "a row open below the five");
  layout.size.open = 160;
  await high(page, layout, box, 720, "what is open grew");
  scrollTo(page, box(), 90);
  await high(page, layout, box, 720, "scrolled");
});

test("A: an expanded list counts the rows below from where they stand, not from a row of 51 px", { timeout: 120000 }, async (t) => {
  const { layout, page, box } = await needs(t, 14);
  need(page, '[data-section="needs"] [data-list-foot] button').click();
  await high(page, layout, box, 960, "twelve rows");
  scrollTo(page, box(), 70); // not one row further: rows 13 and 14 are still under the edge
  page.resize();
  await page.until(() => /2 more, scroll/.test(foot(page, '[data-section="needs"]')), 6000, `2 more below, not: ${foot(page, '[data-section="needs"]')}`);
});

test("A: a list scrolled while small and then expanded counts the rows below as they stand", { timeout: 120000 }, async (t) => {
  const { layout, page, box } = await needs(t, 14);
  await high(page, layout, box, 400, "five rows");
  scrollTo(page, box(), 70);
  need(page, '[data-section="needs"] [data-list-foot] button').click();
  await high(page, layout, box, 960, "twelve rows");
  await page.until(() => /2 more, scroll/.test(foot(page, '[data-section="needs"]')), 6000, `2 more below, not: ${foot(page, '[data-section="needs"]')}`);
});

test("A: a refused copy in Drift adds its own height and cuts no row", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), s = driftSample(t);
  for (let i = 0; i < 6; i += 1) make(s.where, `Wordless ${i}`, { details: "" });
  const { page } = await panel(t, s.where); // the fake page has no clipboard: every copy is refused
  const first = () => need(page, '[data-list="drift"] [data-gap]'), box = () => boxOf(first());
  await high(page, layout, box, 400, "five rows");
  first().querySelector(".p-copy").click();
  await page.until(() => page.$('[data-list="drift"] .p-refused'), 6000, "the refusal");
  await high(page, layout, box, 440, "five rows and the refusal");
});

test("A: the Agents list is whole rows, grows by exactly the opened agent and keeps that height scrolled", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  const ids = Array.from({ length: 9 }, (_, i) => w.add(`Job ${i}`));
  w.branch("feature/work", ["one", "two"]);
  w.move(ids[0], "building", { branch: "feature/work" });
  w.agents(ids.map((id, i) => ({ role: "builder", job: `#${id} x`, since: ago(i ? 5 : 60), doingAt: ago(0), agentId: `a${id}` })));
  const page = await open(t, await w.server());
  await section(page, "agents", "[data-agent] [aria-expanded]");
  const agent = () => need(page, `[data-agent="${ids[0]}"]`), box = () => boxOf(agent());
  await high(page, layout, box, 560, "seven agents");
  flip(agent());
  await high(page, layout, box, 660, "seven agents, one open");
  scrollTo(page, box(), 90);
  await high(page, layout, box, 660, "scrolled");
});

test("A: the Checks list is as high as its rows and its two open checks, no pixel more", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  for (let i = 0; i < 7; i += 1) {
    w.move(w.add(`check ${i}`), "building", { branch: `feature/r${i}` }); // a red run counts while an open story holds its branch
    w.check(`run-${i}`, { branch: `feature/r${i}`, lanes: [{ name: "unit", status: "red", seconds: 3 }] });
  }
  const page = await open(t, await w.server());
  await section(page, "checks", "[data-check][data-open]"); // the first opens with the section
  const check = (at) => rows(page, "[data-check]")[at], box = () => boxOf(check(0));
  await high(page, layout, box, 500, "five checks, one open");
  flip(check(1));
  await high(page, layout, box, 600, "five checks, two open");
  scrollTo(page, box(), 90);
  await high(page, layout, box, 600, "scrolled");
});

/** `results` new stories, 22 earlier days; the day `opened` (1: the newest) has three stories */
async function done(t, { results, opened, narrow = false }) {
  const layout = drawn(t), w = h.world(t);
  layout.size.result = 100; // the left rows are the taller ones
  layout.narrow = narrow;
  for (let i = 0; i < results; i += 1) h.merged(w, `Result ${i}`, 5 + i, ["new", `Thing ${i}`]);
  for (let day = 1; day <= 22; day += 1) {
    for (let i = 0; i < (day === opened ? 3 : 1); i += 1) {
      h.end(w, w.add(`Old ${day} ${i}`), { kind: "done", merged: true, pr: 900 + day * 10 + i }, new Date(Date.now() - day * DAY - 2 * HOUR).toISOString());
    }
  }
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  const style = (el) => ({ getPropertyValue: () => "", display: !narrow && el.classList.contains("done-pair") ? "contents" : "block", overflowY: narrow && el.classList.contains("done-pair") ? "auto" : "visible" });
  page.doc.defaultView.getComputedStyle = style;
  await h.openDone(page, '[data-half="right"] [data-day]');
  const list = (half) => () => need(page, `${S} [data-half="${half}"] [data-done-scroll]`);
  const day = () => rows(page, `${S} [data-half="right"] [data-day]`)[opened - 1];
  const openDay = async () => {
    day().querySelector("[data-done-open]").click();
    await page.until(() => day().querySelector("[data-line]"), 6000, "the day's stories");
  };
  return { layout, page, list, day, openDay };
}

test("A2: each Done half keeps its own seven rows; the taller one does not stretch the shorter, and both feet count right", { timeout: 120000 }, async (t) => {
  const { layout, page, list } = await done(t, { results: 25, opened: 1 });
  await high(page, layout, list("left"), 730, "the left half");
  await high(page, layout, list("right"), 590, "the right half");
  await page.until(() => { page.resize(); return /^18 more new$/.test(foot(page, `${S} [data-half="left"]`)) && /^15 more days$/.test(foot(page, `${S} [data-half="right"]`)); },
    6000, `the feet: ${foot(page, `${S} [data-half="left"]`)} / ${foot(page, `${S} [data-half="right"]`)}`);
});

test("A2: the Done edge is px like the others: it says no rows, and Home holds the body at 102 px with both halves", { timeout: 120000 }, async (t) => {
  const { page } = await done(t, { results: 25, opened: 1 });
  const grip = () => need(page, `${S} [role="separator"][aria-orientation="horizontal"]`);
  const send = (type, more) => grip().dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), more));
  send("pointerdown");
  await page.until(() => true);
  assert.equal(words(grip()), "");
  send("pointercancel");
  send("keydown", { key: "Home" });
  await page.until(() => { page.resize(); return need(page, `${S} .s-body`).style.maxHeight === "102px"; }, 6000, "the Done body at 102 px");
  assert.equal(grip().getAttribute("aria-valuemin"), "102");
  assert.equal(page.$$(`${S} [data-half] [data-done-scroll]`).length, 2);
});

test("A2: a Done made smaller grows again, past its height at rest: what its halves scroll counts for the largest", { timeout: 120000 }, async (t) => {
  const { page } = await done(t, { results: 25, opened: 1 });
  const grip = () => need(page, `${S} [role="separator"][aria-orientation="horizontal"]`);
  const at = () => { page.resize(); return Number(grip().getAttribute("aria-valuenow")); };
  const key = (name) => grip().dispatchEvent(Object.assign(new page.doc.defaultView.Event("keydown", { bubbles: true, cancelable: true }), { key: name }));
  await page.until(() => at() > 102, 6000, "the drawn height");
  const rest = at();
  key("Home");
  await page.until(() => at() === 102, 6000, "the smallest");
  key("End");
  await page.until(() => at() > rest, 6000, `more than the ${rest} px at rest`);
});

test("D1: a resting Done half that holds more carries data-more-below, for its fade", { timeout: 120000 }, async (t) => {
  const { layout, page, list } = await done(t, { results: 25, opened: 1 });
  await high(page, layout, list("left"), 730, "the left half");
  await page.until(() => { page.resize(); return list("left")().hasAttribute("data-more-below"); }, 6000, "data-more-below on the left half");
});

test("A2: an opened Done day grows its half by exactly its stories; the other half and scrolling change nothing", { timeout: 120000 }, async (t) => {
  const { layout, page, list, day, openDay } = await done(t, { results: 25, opened: 1 });
  await openDay();
  await high(page, layout, () => boxOf(day().querySelector("[data-line]")), 120, "the day's own list, three stories");
  await high(page, layout, list("right"), 710, "seven days and the open one's stories");
  await high(page, layout, list("left"), 730, "the left half");
  scrollTo(page, list("right")(), 90);
  await high(page, layout, list("right"), 710, "scrolled");
});

test("A2: in one column the list holds the first seven rows of both halves and what is open further down", { timeout: 120000 }, async (t) => {
  const { layout, page, list, openDay } = await done(t, { results: 3, opened: 6, narrow: true });
  const pair = () => list("left")().closest(".done-pair");
  await high(page, layout, pair, 680, "three stories and four days");
  await page.until(() => { page.resize(); return /^18 more days$/.test(words(page.$(`${S} .done-one-foot`))); }, 6000, `18 more days, not: ${words(page.$(`${S} .done-one-foot`))}`);
  await openDay(); // the ninth row
  await high(page, layout, pair, 800, "the open day further down adds its stories");
});

test("A: no list is sized by a --open variable or a sum of its rows outside the shared part", { timeout: 120000 }, () => {
  const src = path.join(ROOT, "dashboard-src");
  const files = fs.readdirSync(src, { recursive: true }).map((name) => String(name).replaceAll("\\", "/")).filter((name) => /\.(jsx|js|css)$/.test(name) && !name.startsWith("node_modules/"));
  const found = files.flatMap((name) => fs.readFileSync(path.join(src, name), "utf8").split("\n")
    .flatMap((line, at) => (/(?<![\w-])--open(?![\w-])|\bextra=\{/.test(line) ? [`${name}:${at + 1}`] : [])));
  assert.deepEqual(found, []);
});

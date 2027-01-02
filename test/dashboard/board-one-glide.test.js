// Journey board-one-glide, part B (docs/features/screens.md, #1413): the waiting state takes the final room at once.
// HOOKS: a grey waiting row is an element of class "sk" (test/helpers/drawn-heights.js gives it `size.grey`).
// early: the last test reads every .jsx file of dashboard-src
const h = require("../helpers/done-sample");
const W = require("../helpers/new-story-window");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { drawn } = require("../helpers/drawn-heights");
const { glideLog } = require("../helpers/glide-log");
const { openPage } = require("../helpers/new-page");

const { world, need, section, merged, DAY, HOUR, MIN, S } = h;
const settle = async (page) => { for (let i = 0; i < 5; i += 1) { page.resize(); await page.until(() => true); } };
/** Holds the reads of `address` from now on; `release()` lets them go */
function held(hold, address) {
  let release;
  hold[address] = new Promise((resolve) => { release = resolve; });
  return () => { delete hold[address]; release(); };
}

/** Done with one new story and an earlier day of three, whose stories are not read yet */
async function earlierDay(t, greyRow) {
  const layout = drawn(t), log = glideLog(t), w = world(t), hold = {};
  layout.size.grey = greyRow ?? layout.size.kid; // a grey row of a story's own height, unless a test says other
  merged(w, "New one", 5);
  for (let i = 0; i < 3; i += 1) merged(w, `Old ${i}`, (2 * DAY) / MIN + i);
  const page = await openPage(t, await w.server(), "/new", { storage: h.seen(Date.now() - HOUR), hold });
  await page.until(() => page.$(S), 6000, "the Done section");
  await h.openDone(page, "[data-day] [data-done-open]");
  await settle(page);
  const day = () => need(page, `${S} [data-half="right"] [data-day]`);
  const release = held(hold, "/api/done");
  log.length = 0;
  day().querySelector("[data-done-open]").click();
  await page.until(() => day().hasAttribute("data-open"), 6000, "the day open");
  await settle(page);
  return { page, log, day, release, grey: () => day().querySelectorAll(".sk").length };
}

test("B: a day whose stories are late takes its room at once and moves once", { timeout: 120000 }, async (t) => {
  const { page, log, day, release, grey } = await earlierDay(t);
  assert.equal(grey(), 3, "a grey row for each story of the day");
  release();
  await page.until(() => { page.resize(); return day().querySelectorAll("[data-done-card]").length === 3; }, 6000, "the day's stories");
  await settle(page);
  assert.equal(grey(), 0);
  assert.equal(log.filter((el) => day().contains(el)).length, 1, "one height animation of the day and what is in it");
});

test("B: a day whose read fails gives the room to the Try again line", { timeout: 120000 }, async (t) => {
  const { page, release, grey } = await earlierDay(t);
  assert.equal(grey(), 3, "the room before the answer");
  page.fail.add("/api/done");
  release();
  await page.until(() => page.$(`${S} [data-retry]`), 6000, "the Try again line");
  await settle(page);
  assert.equal(grey(), 0, "no empty room left");
});

test("B: a late Plan read sets its height without a second glide", { timeout: 120000 }, async (t) => {
  drawn(t);
  const log = glideLog(t), w = world(t), hold = {};
  const ids = [w.add("one"), w.add("two"), w.add("three")];
  w.line(ids);
  for (const id of ids.slice(1)) w.finish(id); // the read brings the Done list, which makes the panel higher
  const page = await openPage(t, await w.server(), "/new", { hold });
  await page.until(() => page.$('[data-section="plan"]'), 6000, "the Board");
  const release = held(hold, "/api/plan");
  await section(page, "plan", "[data-plan-skeleton]");
  await settle(page);
  log.length = 0; // the glide of the click is over
  release();
  await page.until(() => { page.resize(); return page.$("[data-plan-goal]") && !page.$("[data-plan-skeleton]"); }, 6000, "the plan's body");
  await settle(page);
  const plan = need(page, '[data-section="plan"]');
  assert.equal(log.filter((el) => el === plan || el.contains(plan)).length, 0);
});

test("B: rows of another height than their grey ones are set without a second glide", { timeout: 120000 }, async (t) => {
  const { page, log, day, release } = await earlierDay(t, 60);
  release();
  await page.until(() => { page.resize(); return day().querySelectorAll("[data-done-card]").length === 3; }, 6000, "the day's stories");
  await settle(page);
  assert.equal(log.filter((el) => day().contains(el)).length, 1);
});

test("B: a diff read late is set without a second glide", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), log = glideLog(t), hold = {};
  layout.size.grey = 10;
  const { where } = W.sample(t);
  W.codexJob(t, where);
  const { at } = await W.opened(t, await W.serve(t, where.main), { storage: new Map() });
  const page = await openPage(t, await W.serve(t, where.main), at(1), { hold });
  const file = () => page.$("[data-story-window] [data-file] summary")?.parentElement;
  await page.until(file, 6000, "the changed files");
  const release = held(hold, "/api/codex/1/diff");
  log.length = 0;
  file().querySelector("summary").click();
  await page.until(() => file().querySelector(".sk"), 6000, "the grey rows");
  await settle(page);
  release();
  await page.until(() => { page.resize(); return !file().querySelector(".sk"); }, 6000, "the diff");
  await settle(page);
  assert.equal(log.filter((el) => el === file()).length, 1);
});

test("B: the waiting Done section keeps room for its group head, its foot and the not finished row", { timeout: 120000 }, async (t) => {
  drawn(t);
  const w = world(t), hold = {};
  for (let i = 0; i < 9; i += 1) merged(w, `New ${i}`, 5 + i);
  h.unfinished(w, "Half done");
  const page = await openPage(t, await w.server(), "/new", { storage: h.seen(Date.now() - HOUR), hold });
  await page.until(() => page.$(S), 6000, "the Done section");
  const release = held(hold, "/api/done");
  await section(page, "done", "[data-waiting]");
  const waiting = need(page, `${S} [data-waiting]`);
  for (const part of [".went-b", ".gl", ".lf"]) assert.ok(waiting.querySelector(part), `room for ${part}`);
  release();
});

/** Opens each list of `lines` while every Done read fails: no grey row stays beside "Try again" */
async function failedLists(t, page, lines) {
  page.fail.add("/api/done");
  for (const line of lines) {
    need(page, `${S} ${line} [data-done-open]`).click();
    await page.until(() => page.$(`${S} [data-retry]`), 6000, "the Try again line");
    await settle(page);
    assert.equal(page.$$(`${S} ${line} .sk`).length, 0, `no grey row under ${line}`);
  }
}

test("B: Small fixes and Closed whose read fails keep no grey rows", { timeout: 120000 }, async (t) => {
  drawn(t);
  const w = world(t);
  merged(w, "Fix one", 5, ["fixed", "a typo"]);
  merged(w, "Fix two", 6, ["fixed", "a link"]);
  h.end(w, w.add("Dropped"), { kind: "dropped", reason: "not needed" }, 7);
  const page = await openPage(t, await w.server(), "/new", { storage: h.seen(Date.now() - HOUR) });
  await page.until(() => page.$(S), 6000, "the Done section");
  await h.openDone(page, '[data-done-group="closed"] [data-done-open]');
  await failedLists(t, page, ['[data-done-group="fixed"]', '[data-done-group="closed"]']);
});

test("B: a day's Closed whose read fails keeps no grey rows", { timeout: 120000 }, async (t) => {
  drawn(t);
  const w = world(t);
  merged(w, "New one", 5);
  merged(w, "Old one", (2 * DAY) / MIN);
  h.end(w, w.add("Dropped"), { kind: "dropped", reason: "not needed" }, (2 * DAY) / MIN + 1);
  const page = await openPage(t, await w.server(), "/new", { storage: h.seen(Date.now() - HOUR) });
  await page.until(() => page.$(S), 6000, "the Done section");
  await h.openDone(page, "[data-day] [data-done-open]");
  need(page, `${S} [data-day] [data-done-open]`).click();
  await page.until(() => page.$(`${S} [data-day] [data-done-card]`) && page.$(`${S} [data-day] .done-closed`), 6000, "the day's stories");
  await failedLists(t, page, ["[data-day] .done-closed"]);
});

/** The Plan opened with its read held → the grey rows of each column */
async function waitingPlan(t, line) {
  const w = world(t), hold = {};
  const ids = [w.add("one"), w.add("two"), w.add("three")];
  if (line) w.line(ids);
  for (const id of ids.slice(1)) w.finish(id);
  const page = await openPage(t, await w.server(), "/new", { hold });
  await page.until(() => page.$('[data-section="plan"]'), 6000, "the Board");
  const release = held(hold, "/api/plan");
  await section(page, "plan", "[data-plan-skeleton]");
  const columns = need(page, "[data-plan-skeleton]").children.map((column) => column.querySelectorAll(".sk").length).filter(Boolean);
  release();
  return columns;
}

test("B: the waiting Plan has a grey row for each group head and each row its two lists will show", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await waitingPlan(t, true), [3, 1]); // two done and no detour
});

test("B: the waiting Plan with no line has no grey row, because no list comes with the read", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await waitingPlan(t, false), []);
});

/** A grey block a screen writes itself */
const OWN_WAIT = /class=["{`][^"`}]*\b(sk|plan-skeleton|doc-skeleton|done-wait|checks-loading)\b/;

test("B: outside dashboard-src/shared no screen has its own waiting block", { timeout: 120000 }, () => {
  const src = path.join(ROOT, "dashboard-src");
  const files = fs.readdirSync(src, { recursive: true }).map(String).filter((name) => name.endsWith(".jsx") && !/^shared[\\/]/.test(name));
  const found = files.flatMap((name) => fs.readFileSync(path.join(src, name), "utf8").split("\n")
    .flatMap((line, at) => (OWN_WAIT.test(line) ? [`${name.replaceAll("\\", "/")}:${at + 1}`] : [])));
  assert.deepEqual(found, []);
});

// #1514 (docs/specs/dashboard-clicks-and-lists.md, Spec value 2): a guard, right since #1405
test("a day closed by its name button keeps its rows while it glides", { timeout: 120000 }, async (t) => {
  const { page, day, release } = await earlierDay(t);
  const cards = () => day().querySelectorAll("[data-done-card]").length;
  release();
  await page.until(() => { page.resize(); return cards() === 3; }, 6000, "the day's stories");
  await settle(page);
  const { Element } = require("../helpers/fake-dom");
  const logged = Element.prototype.animate, runs = [];
  Element.prototype.animate = () => { const run = { cancel() {}, finish() {} }; runs.push(run); return run; }; // held open until the test ends it
  try {
    day().querySelector("[data-done-open]").click();
    await page.until(() => !day().hasAttribute("data-open") && runs.length > 0, 6000, "the glide");
    await settle(page);
    assert.equal(cards(), 3, "while it glides");
    for (const run of runs) run.onfinish?.();
    await page.until(() => cards() === 0, 6000, "gone after the glide");
  } finally { Element.prototype.animate = logged; }
});

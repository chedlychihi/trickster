// Board hotfix #1316 (docs/features/board.md): no box on a row that opens, one head sign, the closed Plan head, the card's
// sign column. The boxes themselves are measured by hand on a running page; here the rules and the page's elements.
const { world, open, section, ago, building, line, running, words } = require("../helpers/board-live-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "..", "dashboard-src");
const css = fs.readdirSync(SRC, { recursive: true }).filter((name) => name.endsWith(".css"))
  .map((name) => fs.readFileSync(path.join(SRC, name), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({ selectors: selectors.split(/,(?![^()]*\))/).map((one) => one.trim()), body }));
const declared = (selector) => rules.filter((rule) => rule.selectors.includes(selector)).map((rule) => rule.body).join(";");

test("an open row has no box: no rule gives it a border, fill, radius, shadow or its own spacing", { timeout: 120000 }, () => {
  const openRow = /(\.plan-track|\.c-ck|\.done-day|\.need|\.row-line)\[(data-)?open\](\s*>\s*(summary|\.plan-track-toggle|\.done-r|\*|:first-child))?$/;
  const box = /(^|;)\s*(margin|padding|background|box-shadow|outline|border)[a-z-]*\s*:/;
  assert.deepEqual(rules.flatMap((rule) => (box.test(rule.body) ? rule.selectors.filter((one) => openRow.test(one)) : [])), []);
  assert.deepEqual(rules.filter((rule) => rule.selectors.some((one) => /^\.row-line[^ >]*$/.test(one)) && box.test(rule.body)), []);
  assert.match(declared(".row-line>*"), /border-top:1px solid var\(--line\)/);
});

test("Needs you, Checks and the Checks page draw their rows with the shared line", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const asks = w.add("Which way?");
  w.patch(asks, { needs: "Left or right?" });
  running(w, "busy", "feature/busy", { story: building(w, "Being checked", "feature/busy") });
  const dashboard = await w.server();
  const page = await open(t, dashboard);
  await section(page, "needs", "[data-need]");
  await section(page, "checks", "[data-check]");
  // the eye shows only on a line the quick view opens: the same list in the sheet and in the code (#1346)
  const LINE = /const LINE = "([^"]+)"/.exec(fs.readFileSync(path.join(SRC, "board/look/keys.js"), "utf8"))[1];
  assert.match(declared(`:is(${LINE}):is(:hover,:focus-within) .rc`), /display:inline-flex/);
  assert.deepEqual(rules.filter((rule) => /display:(inline-)?flex/.test(rule.body)).flatMap((rule) => rule.selectors).filter((one) => /[ >]\.(rc|sl-actions)$/.test(one) && !one.startsWith(`:is(${LINE})`) && !/^\.ki?[:>]/.test(one)), []);
  assert.match(declared(".sline.own .sl-title>.sl-a"), /flex:0 1 auto/, "the blank beside the title belongs to the row");
  for (const sel of ["[data-need]", "[data-check]"]) assert.ok(page.$(sel).classList.contains("row-line"), sel);
  for (const file of ["board/plan/PlanTracks.jsx", "board/done/Days.jsx", "checks/Row.jsx"]) assert.match(fs.readFileSync(path.join(SRC, file), "utf8"), /row-line/, file);
});

test("every section head draws its sign through the one head sign, 18 px in 20 px", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const asks = w.add("Which way?"), done = w.add("Finished"), next = w.add("Next one");
  w.patch(asks, { needs: "Left or right?" });
  line(w, [asks, done, next]);
  w.finish(done);
  running(w, "busy", "feature/busy", { story: building(w, "Being checked", "feature/busy") });
  w.agents([{ role: "builder", job: `#${asks} x`, since: ago(5), doingAt: ago(0), agentId: "a1" }]);
  const page = await open(t, await w.server());
  const heads = page.$$("[data-section] summary .h-lead .sline");
  assert.ok(heads.length >= 4, `${heads.length} heads with a story`);
  for (const head of heads) assert.ok(head.children[0].classList.contains("h-sign"), head.closest("[data-section]").getAttribute("data-section"));
  assert.match(declared(".h-lead .h-sign>*"), /width:18px;height:18px/);
  assert.match(declared(".h-kind"), /width:20px;height:20px/);
});

const planHead = (page) => page.$('[data-strip="plan"] summary .h-lead');

test("the closed Plan head names the story at work that started first, with its stage and since when", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const late = building(w, "Started later", "feature/late"), early = building(w, "Started first", "feature/early");
  line(w, [late, early, w.add("Waiting its turn")]);
  w.agents([[late, 5], [early, 90]].map(([id, minutes]) => ({ role: "builder", job: `#${id} x`, since: ago(minutes), doingAt: ago(0), agentId: `a${id}` })));
  const page = await open(t, await w.server());
  await page.until(() => planHead(page)?.querySelector("[data-plan-at-work]"), 6000, "the story at work");
  assert.match(words(planHead(page)), /Started first.*Building.*for 1 ?h/);
  assert.equal(planHead(page).querySelector("[data-plan-next]"), null);
});

test("with nobody at work the Plan head names the next one, and with neither it is empty", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const next = w.add("Waiting its turn");
  line(w, [next]);
  const page = await open(t, await w.server());
  await page.until(() => planHead(page)?.querySelector("[data-plan-next]"), 6000, "the next one");
  assert.match(words(planHead(page)), /Waiting its turn.*next in the plan/);
  const bare = world(t);
  const empty = await open(t, await bare.server());
  assert.equal(words(planHead(empty)), "");
});

test("a card's facts line stands in the sign column", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const spec = w.add("Needs its spec");
  w.fact(spec, "agent-started", { role: "spec-reviewer" });
  const page = await open(t, await w.server());
  await page.until(() => page.$(`[data-card="${spec}"] .ku3`), 6000, "the facts line");
  const facts = page.$(`[data-card="${spec}"] .ku3`);
  assert.deepEqual(facts.children.map((el) => el.getAttribute("class")), ["ksign spec", "ktx"]);
  assert.match(words(facts.children[1]), /Spec not agreed yet/);
  assert.match(declared(".ku3"), /grid-template-columns:18px/);
});

/** The open Plan with Next filled and nine tracks, the most there can be; `small`: the Plan kept at its smallest height */
async function nineTracks(t, small) {
  const w = world(t);
  for (let n = 1; n <= 9; n += 1) w.track(`Track ${n}`, w.add(`Story ${n}`));
  const storage = new Map(), get = storage.get.bind(storage);
  if (small) storage.get = (key) => String(key).startsWith("trickster-layout:") ? JSON.stringify({ v: 1, tiles: [{ id: "plan", w: 12, h: 102 }] }) : get(key);
  const page = await open(t, await w.server(), { storage });
  await section(page, "plan", "[data-track]");
  assert.ok(page.$$('[data-list="next"] [data-line]').length > 0, "Next holds stories");
  return page;
}

test("Tracks stands in two halves under a filled Next, at every width (#1405)", { timeout: 120000 }, async (t) => {
  const page = await nineTracks(t);
  assert.deepEqual(page.$$(".plan-stack").map((half) => half.querySelectorAll("[data-track]").length), [5, 4]);
  assert.deepEqual(declared(".plan-halves").match(/grid-template-columns:[^;]*/g), ["grid-template-columns:minmax(0,1fr) minmax(0,1fr)"]);
});

test("Tracks is never cut and never scrolls, also in a small Plan (#1405)", { timeout: 120000 }, async (t) => {
  const list = (await nineTracks(t, true)).$('[data-list="tracks"]');
  assert.equal(list.querySelectorAll("[data-track]").length, 9);
  assert.equal(list.querySelector("[data-list-foot]"), null, "no more-line");
  assert.equal(list.querySelector(".scroll"), null, "no box with a height of its own");
});

test("a track shown long stays long when it moves to the other half (#1405)", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = ["One", "Two", "Three", "Four"].map((name) => { const stories = [1, 2, 3, 4, 5, 6].map((n) => w.add(`${name} ${n}`)); w.track(name, ...stories); return stories; });
  const page = await open(t, await w.server());
  await section(page, "plan", "[data-track]");
  const halves = () => page.$$(".plan-stack").map((half) => half.querySelectorAll("[data-track]").map((el) => el.getAttribute("data-track")));
  const [[first]] = halves(), track = () => page.$(`[data-track="${first}"]`), shown = () => track().querySelectorAll("[data-track-story]").length;
  track().querySelector("[data-track-toggle]").click();
  await page.until(() => track().querySelector("[data-track-more] button"), 6000, "its stories");
  track().querySelector("[data-track-more] button").click();
  await page.until(() => shown() === 6, 6000, "all six");
  page.doc.activeElement = page.doc.body;
  w.agents([{ role: "builder", job: `#${ids[3][0]} x`, since: ago(5), doingAt: ago(0), agentId: "a1" }]);
  await page.untilAdvancing(() => halves()[1].includes(first), 40, "the other half");
  assert.equal(shown(), 6);
});

test("a list or column at its end lets the page scroll on; only windows hold the wheel (#1405)", () => {
  for (const list of [".scroll", ".kl", ".checks-log", ".story-diff"]) assert.doesNotMatch(declared(list), /overscroll-behavior:contain/, list);
  for (const box of [".window", ".reader-body", ".story-body"]) assert.match(declared(box), /overscroll-behavior:contain/, box);
});

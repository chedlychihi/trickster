// Journey new-plan-lazy, value 10 of docs/specs/dashboard-complete.md: the Plan's body (#974) and the document lists (#980), target dash-34;
// the Agents and Checks reads come with their parts. A real server; the built file in a page without a browser.
// HOOKS: [data-docs-skeleton] while GET /api/reports is on its way; its failure "Could not load the documents · Try again" with [data-retry].
// HOOKS: [data-plan-skeleton] while GET /api/plan is on its way; a failed read says "Could not load the plan · Try again" with [data-retry].
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { board, words, serve, ask, json, stateOf, fixture, openPage, keyed, patch } = require("../helpers/new-board-sample");
const { planSample, openPlan, writePlan, track, change, lib } = require("../helpers/new-plan-sample");

const { docsSample, manyNotes, listing } = require("../helpers/new-docs-sample");

const reads = (page) => page.requests.filter((one) => one.path === "/api/plan").length;
const drawn = (page) => { assert.ok(page.$("[data-needs]"), "the needs list"); assert.ok(page.$("[data-card]"), "the cards"); assert.ok(page.$('[data-strip="checks"]'), "the Checks row"); };

test("the Board's first read holds the Plan row only, and the Plan's body is not read before it is opened", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const dashboard = await serve(t, s.where.main);
  const { plan } = await stateOf(dashboard);
  assert.equal(plan.startedAt, s.startedAt, "the row has its start");
  assert.equal(plan.next?.id, s.building, "the row has its next");
  assert.equal(plan.goal, undefined, "no goal text in the state read");
  assert.equal(plan.steps, undefined, "no steps in the state read");
  for (const one of plan.tracks) assert.equal(one.stories, undefined, "no track stories in the state read");
  const page = await board(t, dashboard);
  drawn(page);
  assert.equal(reads(page), 0);
});

test("opening the Plan reads it once, with its own skeleton while the Board stays drawn", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const dashboard = await serve(t, s.where.main);
  const page = await openPage(t, dashboard, "/new", { storage: keyed(), hold: { "/api/plan": held } });
  await page.until(() => page.$("[data-needs]"), 6000, "the Board");
  openPlan(page);
  await page.until(() => page.$('[data-strip="plan"] [data-plan-skeleton]'), 6000, "the Plan's skeleton");
  drawn(page);
  assert.equal(reads(page), 1);
  release();
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the Plan's body");
  assert.ok(!page.$("[data-plan-skeleton]"), "the skeleton goes");
  assert.equal(reads(page), 1, "one request for one open");
  openPlan(page); // closed
  openPlan(page);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the Plan's body again");
  assert.ok(reads(page) <= 2, `${reads(page)} requests after two opens`);
});

test("an open Plan reads again quietly when its row changes, and not when nothing changed", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the Plan's body");
  const stateReads = () => page.requests.filter((one) => one.path === "/api/state").length;
  const before = stateReads();
  await page.advance(61000); // the minute read of the state
  await page.until(() => stateReads() > before && !page.pending(), 6000, "the state read again");
  assert.equal(reads(page), 1, "nothing changed");
  patch(s.where, s.building, { short: "Renamed step" });
  let blanked = false;
  await page.untilAdvancing(() => {
    blanked ||= !page.$("[data-plan-goal]");
    return /Renamed step/.test(words(page.$("[data-plan-steps]")));
  }, 90, "the step's new title in the open Plan");
  assert.ok(!blanked, "no skeleton on the way");
  assert.equal(reads(page), 2);
});

test("a failed Plan read says so in the Plan alone, and Try again loads it", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const failed = Promise.reject(new TypeError("fetch failed"));
  failed.catch(() => {});
  const hold = { "/api/plan": failed };
  const dashboard = await serve(t, s.where.main);
  const page = await openPage(t, dashboard, "/new", { storage: keyed(), hold });
  await page.until(() => page.$("[data-needs]"), 6000, "the Board");
  openPlan(page);
  await page.until(() => page.$('[data-strip="plan"] [data-retry]'), 6000, "the Plan's failure line");
  assert.match(words(page.$('[data-strip="plan"]')), /Could not load the plan ?· ?Try again/);
  drawn(page);
  delete hold["/api/plan"];
  page.$('[data-strip="plan"] [data-retry]').click();
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the Plan's body after Try again");
  assert.ok(!page.$('[data-strip="plan"] [data-retry]'), "the failure line goes");
});

test("with 800 stories the Plan read stays short and fast, needs no key and follows a change", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  change(where, (list) => {
    let next = list;
    for (let n = 0; n < 796; n += 1) next = lib("story", "stories.js").addStory(next, { title: `Story ${n}`, doneWhen: ["x"] }, { by: "you" }).list;
    return next;
  });
  const ids = where.store.read().items.map((one) => one.id);
  assert.equal(ids.length, 800);
  const tracks = Array.from({ length: 9 }, (_, at) => track(`t${at}`, `Track ${at}`, ids.slice(at * 60, at * 60 + 60)));
  writePlan(where, { tracks });
  const dashboard = await serve(t, where.main);
  await stateOf(dashboard); // the Board has been opened
  const times = [];
  let answer;
  for (let n = 0; n < 5; n += 1) {
    const from = performance.now();
    answer = await ask(dashboard, "/api/plan");
    times.push(performance.now() - from);
  }
  assert.equal(answer.status, 200, "no key: reading works");
  assert.deepEqual(json(answer).tracks.map((one) => one.stories.length), Array(9).fill(12));
  assert.ok(Math.min(...times) < 200, `the fastest of five reads took ${Math.round(Math.min(...times))} ms`); // the fastest: load on the machine does not count
  assert.equal((await ask(dashboard, "/api/plan", { host: "evil.example:80" })).status, 403);
  writePlan(where, { tracks: [track("t0", "Renamed track", ids.slice(0, 2))] });
  const after = json(await ask(dashboard, "/api/plan"));
  assert.deepEqual(after.tracks.map((one) => [one.name, one.stories.length]), [["Renamed track", 2]], "no stale plan");
});

const docReads = (page) => page.requests.filter((one) => /^\/api\/reports(\?|$)/.test(one.path)).length;

test("the documents are read with the page for the Reports header, then at most once more when the Plan opens, with their own skeleton", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const dashboard = await serve(t, s.where.main);
  assert.ok(!JSON.stringify(await stateOf(dashboard)).includes("picture check next"), "no document list in the state read");
  const page = await openPage(t, dashboard, "/new", { storage: keyed(), hold: { "/api/reports": held } });
  await page.until(() => page.$("[data-needs]"), 6000, "the Board");
  assert.equal(docReads(page), 1, "the Reports section (#965)");
  openPlan(page);
  await page.until(() => page.$("[data-plan-goal]") && page.$("[data-docs-skeleton]"), 6000, "the Plan's body beside the documents' skeleton");
  release();
  await page.until(() => page.$('[data-docs="all"] [data-doc]') && page.$('[data-docs="latest"] [data-doc]'), 6000, "the documents");
  assert.equal(page.$("[data-docs-skeleton]"), null, "the skeleton goes");
  assert.ok(docReads(page) <= 2, `${docReads(page)} reads for Latest and All reports`);
});

test("a failed document read says so for the documents alone, and Try again loads them", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const failed = Promise.reject(new TypeError("fetch failed"));
  failed.catch(() => {});
  const hold = { "/api/reports": failed };
  const page = await openPage(t, await serve(t, s.where.main), "/new", { storage: keyed(), hold });
  await page.until(() => page.$("[data-needs]"), 6000, "the Board");
  openPlan(page);
  await page.until(() => page.$('[data-docs="latest"] [data-retry]') && page.$("[data-plan-goal]"), 6000, "the documents' failure line beside the Plan's body");
  assert.match(words(page.$('[data-docs="latest"]')), /Could not load the documents ?· ?Try again/);
  drawn(page);
  delete hold["/api/reports"];
  page.$('[data-docs="latest"] [data-retry]').click();
  await page.until(() => page.$('[data-docs="latest"] [data-doc]'), 6000, "the documents after Try again");
});

test("with 800 stories and 500 documents a document read holds 20 rows and reads only their headings, once", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  change(where, (list) => {
    let next = list;
    for (let n = 0; n < 796; n += 1) next = lib("story", "stories.js").addStory(next, { title: `Story ${n}`, doneWhen: ["x"] }, { by: "you" }).list;
    return next;
  });
  manyNotes(where.main, 500);
  const dashboard = await serve(t, where.main);
  await stateOf(dashboard);
  const opened = t.mock.method(fs, "openSync"); // the dashboard runs in this process
  const notes = () => opened.mock.calls.filter((call) => /note-\d{3}\.md$/.test(String(call.arguments[0]))).length;
  const first = await listing(dashboard);
  assert.deepEqual([first.total, first.rows.length], [500, 20]);
  assert.equal(notes(), 20, "only the rows sent are opened");
  await listing(dashboard);
  assert.equal(notes(), 20, "an unchanged file is not read again");
});

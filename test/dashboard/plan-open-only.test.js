// docs/specs/tracks-tidy.md Part B (#1159, of #1127): the Plan panel lists a track's open stories only; done stories are the bar `N of N done`,
// the plan data gets a separate `open` count (R5) and each track's right side shows `N open` (`nothing left` when none), target tracks-open-1.png.
// A real server over a temp project (spaces, non-ASCII letters); the built file in a page without a browser.
// DATA: /api/state plan.tracks[] and GET /api/plan tracks[] carry { id, name, done, all, open }; open = open rows plus later, never all - merged rows shown.
// HOOKS: [data-track="<id>"] [data-track-toggle] holds the bar (its label says "<n> of <m> done") and the label "<n> open" or "nothing left"; [data-track-story], [data-track-more].
const test = require("node:test");
const assert = require("node:assert/strict");
const { board, words, serve, ask, json, stateOf, fixture, add, patch, ago, legacyMove } = require("../helpers/new-board-sample");
const { openPlan, writePlan, track } = require("../helpers/new-plan-sample");

const DAY = 86400000;
const trackRows = (page, id) => [...page.$$(`[data-track="${id}"] [data-track-story]`)];

function project(t) {
  const where = fixture(t);
  const merged = (n) => Array.from({ length: n }, (_, at) => {
    const id = add(where, { title: `Merged ${at}`, kind: "feature" }).id, when = ago(DAY);
    legacyMove(where.store, id, "done");
    patch(where, id, { doneAt: when, resolution: { kind: "done", merged: true, pr: 500 + id, by: "merge", at: when } });
    return id;
  });
  const open = (n, label) => Array.from({ length: n }, (_, at) => {
    const id = add(where, { title: `${label} ${at}`, kind: "feature" }).id;
    patch(where, id, { hold: { reason: "later", at: new Date().toISOString() } }); // parked: no computed step
    return id;
  });
  const mixed = [...merged(3), ...open(2, "Mixed")], finished = merged(2), long = [...merged(4), ...open(15, "Long")];
  writePlan(where, { tracks: [track("mixed", "Mixed", mixed), track("finished", "Finished", finished), track("long", "Long", long)] });
  return { where, mixed, finished, long };
}
const byId = (plan, id) => plan.tracks.find((one) => one.id === id);

test("the plan data counts open stories apart from done and all, in the state read and in GET /api/plan", { timeout: 120000 }, async (t) => {
  const s = project(t), dashboard = await serve(t, s.where.main);
  const row = (await stateOf(dashboard)).plan;
  assert.deepEqual([row.tracks.map((one) => one.id), byId(row, "mixed").open, byId(row, "finished").open, byId(row, "long").open], [["mixed", "finished", "long"], 2, 0, 15]);
  const plan = json(await ask(dashboard, "/api/plan"));
  assert.deepEqual([byId(plan, "mixed").done, byId(plan, "mixed").all, byId(plan, "mixed").open], [3, 5, 2], "done and all keep counting merged stories");
  assert.equal(byId(plan, "mixed").stories.length, 2, "open stories only");
  assert.deepEqual([byId(plan, "finished").done, byId(plan, "finished").all, byId(plan, "finished").open, byId(plan, "finished").stories.length], [2, 2, 0, 0]);
  assert.equal(byId(plan, "long").open, 15, "open rows plus later, past the 8 rows of a terminal block");
});

const barLabel = (page, id) => page.$(`[data-track="${id}"] [data-track-toggle] [aria-label]`).getAttribute("aria-label");

test("3 merged and 2 open: the track shows 2 stories, the bar 3 of 5 done, the label 2 open and no Show more", { timeout: 120000 }, async (t) => {
  const s = project(t), page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => page.$('[data-track="mixed"] [data-track-toggle]'), 6000, "the track");
  const head = words(page.$('[data-track="mixed"] [data-track-toggle]'));
  assert.match(barLabel(page, "mixed"), /3 of 5 done/);
  assert.match(head, /2 open/);
  page.$('[data-track="mixed"] [data-track-toggle]').click();
  await page.until(() => trackRows(page, "mixed").length, 6000, "the open stories");
  assert.deepEqual(trackRows(page, "mixed").map((el) => Number(el.getAttribute("data-track-story"))).sort((a, b) => a - b), s.mixed.slice(3));
  assert.equal(page.$('[data-track="mixed"] [data-track-more]'), null, "no false Show more");
  assert.ok(!/merged/i.test(words(page.$('[data-track="mixed"]'))), "no merged line or row");
});

test("a track of only done stories shows the bar and nothing left, no rows and no Show more", { timeout: 120000 }, async (t) => {
  const s = project(t), page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => page.$('[data-track="finished"] [data-track-toggle]'), 6000, "the track");
  const head = words(page.$('[data-track="finished"] [data-track-toggle]'));
  assert.match(barLabel(page, "finished"), /2 of 2 done/);
  assert.match(head, /nothing left/);
  assert.ok(!/\b0 open/.test(head), "nothing left, not 0 open");
  page.$('[data-track="finished"] [data-track-toggle]').click();
  await page.until(() => page.$('[data-track="finished"][data-open]'), 6000, "the track open");
  assert.equal(trackRows(page, "finished").length, 0);
  assert.equal(page.$('[data-track="finished"] [data-track-more]'), null);
});

test("#1346 A: 4 merged and 15 open show 3 and the list foot says 12 more, then all 15 and Show less", { timeout: 120000 }, async (t) => {
  const s = project(t), page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => page.$('[data-track="long"] [data-track-toggle]'), 6000, "the track");
  assert.match(words(page.$('[data-track="long"] [data-track-toggle]')), /15 open/);
  page.$('[data-track="long"] [data-track-toggle]').click();
  await page.until(() => trackRows(page, "long").length, 6000, "the first stories");
  assert.equal(trackRows(page, "long").length, 3);
  const foot = () => words(page.$('[data-track="long"] [data-list-foot]'));
  assert.match(foot(), /^12 more$/);
  page.$('[data-track="long"] [data-list-foot] button').click();
  await page.until(() => /^Show less/.test(foot()), 6000, "all of them, then Show less");
  assert.deepEqual(trackRows(page, "long").map((el) => Number(el.getAttribute("data-track-story"))), s.long.slice(4), "only open stories, in order, none twice");
});

test("#1346 B: the plan sends all of a track's open stories in one answer", { timeout: 120000 }, async (t) => {
  const s = project(t), dashboard = await serve(t, s.where.main);
  assert.equal(byId(json(await ask(dashboard, "/api/plan")), "long").stories.length, 15);
  assert.equal(json(await ask(dashboard, "/api/plan?track=long")).stories.length, 15);
});

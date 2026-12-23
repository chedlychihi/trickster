// Journey new-plan-full, Part B of docs/specs/dashboard-complete.md (#974; values 2 and 9; targets dash-30 and dash-4): the Plan row and the
// open panel. A real server over test/helpers/new-plan-sample.js; the built file in a page without a browser. "No reports yet" is Part C (#980).
//
// THE DATA: /api/state `plan` adds startedAt and next { id, short }; GET /api/plan -> { goal: { title, text }, steps: [{ text, done, pr }],
//   startedAt, next, tracks: [{ id, name, done, all, stories: [{ id, short, stage }] (at most 12) }] }.
// THE HOOKS (the builder gives the page these `data-` names):
//   the row      [data-strip="plan"] summary: the counts, [data-plan-started] (its `title` = the exact date), [data-plan-next]
//   open panel   [data-plan-goal], [data-plan-steps] (header "Steps", count "<n> left"), [data-plan-step] with data-state="done|building|waiting";
//                the done ones fold into "<n> earlier steps" with a control [data-plan-show]
//   a track      [data-track="<id>"] holds [data-track-toggle] (opens it), [data-track-story="<id>"] rows with [data-title], [data-track-more]
const test = require("node:test");
const assert = require("node:assert/strict");
const { board, words, serve, ask, json, stateOf } = require("../helpers/new-board-sample");
const { planSample, openPlan, GOAL, LONG } = require("../helpers/new-plan-sample");
const { cutTitle } = require("../../scripts/story/short.js");

const link = (el, id) => [...el.querySelectorAll(`a[href="/story/${id}"]`)].find((one) => words(one) === `#${id}`);
const trackRows = (page, id) => [...page.$$(`[data-track="${id}"] [data-track-story]`)];
async function openTrack(page, id) {
  await page.until(() => page.$(`[data-track="${id}"] [data-track-toggle]`), 6000, `the track ${id} with its toggle`);
  page.$(`[data-track="${id}"] [data-track-toggle]`).click();
  await page.until(() => trackRows(page, id).length, 6000, `the stories of the track ${id}`);
}

test("the plan data carries the goal, its steps, the start, what is next and at most 12 stories a track", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const dashboard = await serve(t, s.where.main);
  const row = (await stateOf(dashboard)).plan;
  assert.equal(row.startedAt, s.startedAt, "the row's start");
  assert.deepEqual(row.next, { id: s.building, short: "Temp folders" }, "the row's next: the first step not done");
  const answer = await ask(dashboard, "/api/plan");
  assert.equal(answer.status, 200, "GET /api/plan");
  const plan = json(answer);
  assert.deepEqual(plan.goal, { title: "Round two", text: GOAL });
  assert.equal(plan.startedAt, s.startedAt);
  assert.deepEqual(plan.next, { id: s.building, short: "Temp folders" });
  assert.deepEqual(plan.steps.map((step) => [step.story, step.done]), [...s.done, s.building, s.waiting].map((id, at) => [id, at < 3]));
  assert.equal(plan.steps.filter((step) => step.done).length, row.done, "the listed done steps are the header's count");
  assert.equal(plan.steps[3].pr, 413, "the building step names its story's PR");
  const stories = (id) => plan.tracks.find((one) => one.id === id).stories;
  const item = (id) => s.where.store.read().items.find((one) => one.id === id);
  assert.deepEqual([...stories("dashboard")].sort((a, b) => a.id - b.id),
    [s.building, s.waiting].sort((a, b) => a - b).map((id) => ({ id, short: item(id).short, stage: item(id).stage })));
  assert.equal(stories("tests").length, 12, "15 stories in the track, 12 sent");
  assert.equal(plan.tracks.find((one) => one.id === "tests").all, 15, "the count keeps them all");
});

test("the Plan row says how many steps are done, when the goal started and what is next", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const page = await board(t, await serve(t, s.where.main));
  const head = page.$('[data-strip="plan"] summary');
  assert.match(words(head), /3 of 5 stories done/);
  const started = head.querySelector("[data-plan-started]");
  assert.ok(started, "[data-plan-started]");
  assert.match(words(started), /started 2 days ago/);
  assert.ok(started.getAttribute("title"), "the exact date on hover");
  const next = head.querySelector("[data-plan-next]");
  assert.ok(next, "[data-plan-next]");
  assert.match(words(next), /Temp folders.*next in the plan/);
  assert.ok(next.querySelector(`a[href="/story/${s.building}"]`), "the story's title is its link (#965)");
});

test("the open Plan shows the goal and the steps left, and an opened track its stories", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the goal in the open Plan");
  assert.ok(words(page.$("[data-plan-goal]")).includes(GOAL), "the goal sentence, markup as text");
  assert.ok(!page.$('[data-strip="plan"] img'), "no markup from the goal");
  assert.match(words(page.$("[data-plan-steps] [data-head]")), /^Steps ?2 left$/);
  assert.match(words(page.$('[data-strip="plan"]')), /3 earlier steps/);
  page.$("[data-plan-show]").click();
  await page.until(() => page.$$('[data-plan-step][data-state="done"]').length === 3, 6000, "the three earlier steps");
  const building = page.$('[data-plan-step][data-state="building"]');
  assert.match(words(building), /Temp folders.*Building/);
  assert.doesNotMatch(words(building), /\(Temp folders\)/, "PR n without the title in brackets (#1096)");
  assert.ok(link(building, s.building), "the building step links its story by number");
  assert.ok([...building.querySelectorAll("a")].some((one) => words(one) === "413"), "the PR number is its own link");
  const waiting = page.$('[data-plan-step][data-state="waiting"]');
  assert.match(words(waiting), /Shared structures.*Waiting/);
  assert.ok(link(waiting, s.waiting));

  await openTrack(page, "dashboard");
  assert.match(page.$('[data-track="dashboard"] [data-track-toggle] [aria-label]').getAttribute("aria-label"), /1 of 3 done/);
  assert.deepEqual(trackRows(page, "dashboard").map((el) => Number(el.getAttribute("data-track-story"))).sort((a, b) => a - b), [s.building, s.waiting].sort((a, b) => a - b)); // the merged story is a count, no row (#1127)
  for (const el of trackRows(page, "dashboard")) assert.ok(link(el, Number(el.getAttribute("data-track-story"))), "each story by its number");
});

test("a long track shows at most 12 stories and says how many more; a story with no short title is cut at a word", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await openTrack(page, "tests");
  const rows = trackRows(page, "tests");
  assert.ok(rows.length <= 12, `${rows.length} stories shown`);
  assert.match(words(page.$('[data-track="tests"] [data-track-more]')), new RegExp(`Show ${15 - rows.length} more`));
  const title = page.$(`[data-track-story="${s.many[0]}"] [data-title]`);
  assert.ok(title, "the long story is among the first");
  assert.equal(words(title), cutTitle(LONG));
  assert.equal(title.getAttribute("title"), LONG, "the full title on hover");
});

test("Show more adds the next stories under the ones shown", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await openTrack(page, "tests");
  const first = trackRows(page, "tests").map((el) => el.getAttribute("data-track-story"));
  page.$('[data-track="tests"] [data-track-more]').click();
  await page.until(() => !page.$('[data-track="tests"] [data-track-more]'), 6000, "the last stories");
  const all = trackRows(page, "tests").map((el) => el.getAttribute("data-track-story"));
  assert.equal(all.length, 15);
  assert.deepEqual(all.slice(0, 12), first);
  assert.ok(!words(page.$('[data-track="tests"]')).includes("Back to"), "nothing to go back to");
});

test("the tracks heading carries the number of tracks", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the open Plan");
  assert.match(words(page.$(".plan-tracks [data-head]")), /^Tracks ?2$/);
});

test("with no batch the Plan shows the tracks and the computed Next steps (#981), and no start", { timeout: 120000 }, async (t) => {
  const s = planSample(t, { goal: false });
  const dashboard = await serve(t, s.where.main);
  const plan = json(await ask(dashboard, "/api/plan"));
  assert.deepEqual(plan.goal, { title: "Next steps", text: "" });
  assert.deepEqual(plan.steps.map((step) => step.story), [s.building, s.waiting], "the open stories of the tracks, in order");
  assert.equal(plan.startedAt, undefined, "no batch, no start");
  const page = await board(t, dashboard);
  assert.ok(!page.$('[data-strip="plan"] summary').querySelector("[data-plan-started]"), "no start");
  openPlan(page);
  await openTrack(page, "dashboard");
  assert.equal(trackRows(page, "dashboard").length, 2);
});

test("with no goal and no documents the Plan shows the tracks and says No reports yet", { timeout: 120000 }, async (t) => {
  const s = planSample(t, { goal: false });
  const page = await board(t, await serve(t, s.where.main));
  openPlan(page);
  await page.until(() => /No reports yet/.test(words(page.$('[data-docs="all"]'))), 6000, "the All reports section saying No reports yet");
  assert.ok(page.$('[data-track="dashboard"]'), "the tracks as before");
  assert.equal(page.$("[data-doc]"), null, "no rows");
});

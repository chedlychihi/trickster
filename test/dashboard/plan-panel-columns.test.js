// Journey plan-panel-columns (docs/specs/plan-panel.md, part B, value 4, #1096): one header for every section, the plan's own steps and the
// track rows. A real server; the built file in a page without a browser (no layout: heights, colours and bars are screenshot checks).
// HOOKS: the existing ones of the Plan tests, plus [data-head] (shared/Head.jsx) on each section and [data-step-waits] on a held step.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { words, serve, patch, add, stateOf, ago, legacyMove } = require("../helpers/new-board-sample");
const { docsSample, openDocs, put } = require("../helpers/new-docs-sample");
const { bare, make, feature, finish, openBatch, opened, planOf, stepOf, headOf, titled, writePlan, track } = require("../helpers/plan-panel-sample");

const TITLE = "A very long technical name for a story that goes on and on and on past sixty characters";
const step = (n, story, text, done = false) => ({ n, text, story, pr: null, state: "", done });
const openTrack = async (page, id) => {
  await page.until(() => page.$(`[data-track="${id}"] [data-track-toggle]`), 6000, `the track ${id}`);
  page.$(`[data-track="${id}"] [data-track-toggle]`).click();
  await page.until(() => page.$(`[data-track="${id}"] [data-track-story]`), 6000, `the open track ${id}`);
};

test("every section of the open Plan has the one header, with its count and action", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  for (const [n, role] of ["critic", "builder", "tester"].entries()) put(s.where.main, `.trickster/handoffs/${s.waiting}-${role}.md`, `# Waiting note ${n}\n`, 100 + n);
  const page = await openDocs(t, s.where);
  await openTrack(page, "dashboard");
  await page.until(() => page.$('[data-track="dashboard"] [data-docs="track"] [data-docs-all]') && page.$('[data-docs="latest"] [data-doc]'), 6000, "the documents");
  assert.equal(headOf(page, "[data-plan-goal]"), "Goal");
  assert.match(headOf(page, "[data-plan-steps]"), /^Steps ?2 left$/);
  assert.equal(headOf(page, '[data-docs="latest"]'), "Latest", "no count");
  assert.match(headOf(page, ".plan-tracks"), /^Tracks ?2$/);
  assert.match(headOf(page, '[data-track="dashboard"] [data-docs="track"]'), /^Notes and specs ?4 ?All 4 documents$/);
  assert.match(headOf(page, '[data-docs="all"]'), /^All reports ?last 5 ?Show all 10$/);
  for (const place of ['[data-track="dashboard"] [data-docs="track"]', '[data-docs="all"]']) assert.ok(page.$(`${place} [data-head] [data-docs-all]`), `the action of ${place} is in its header`);
});

test("a goal and a track name keep their full text in title", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  const { goal } = await planOf(await serve(t, s.where.main));
  assert.ok(titled(page.$('[data-track="dashboard"] [data-track-toggle]'), "Dashboard"), "the track's whole name on hover");
  assert.ok(titled(page.$("[data-plan-goal]"), goal.text), "the goal's whole text on hover");
});

/** Three planned features (sub-stories, part steps, a PR and a long title) and a typed step without a story */
function stepSample(t) {
  const where = bare(t);
  const subs = feature(where, "Feature with sub-stories"), steps = feature(where, "Feature with part steps"), single = feature(where, TITLE);
  finish(where, make(where, "Merged part", { parent: subs }), { pr: 500 });
  make(where, "Open part", { parent: subs });
  const part = (n, done) => ({ id: n, type: "task", text: `Part ${"AB"[n - 1]}: piece ${n}`, done, at: ago(1000), addedAt: ago(1000) });
  patch(where, steps, { steps: [part(1, true), part(2, false)], nextStep: 3 });
  patch(where, single, { short: "Long one", link: { branch: "feature/a-long", pr: 413 } });
  openBatch(where, [subs, steps, single]);
  writePlan(where, { goal: { batch: "Night", next: 2, steps: [step(1, null, "Call the host")] } });
  return { where, subs, steps, single };
}

test("a step shows one number with its copy button, PR n without a title, and how many of its parts are through", { timeout: 120000 }, async (t) => {
  const s = stepSample(t);
  const { dashboard, page } = await opened(t, s.where);
  const row = (id) => stepOf(page, id);
  for (const id of [s.subs, s.steps, s.single]) {
    assert.ok(row(id), `the step of #${id}`);
    assert.equal(words(row(id)).match(/#\d+/g).length, 1, `one number: ${words(row(id))}`);
    assert.equal([...row(id).querySelectorAll("button")].filter((b) => /^Copy/.test(b.getAttribute("aria-label") || "")).length, 1, "one copy button");
  }
  assert.ok(titled(row(s.single), TITLE), "the whole title");
  assert.ok([...page.$$("[data-plan-step]")].some((el) => /Call the host/.test(words(el))), "a typed step without a story is a step");
  assert.match(words(row(s.single)), /PR ?413/);
  assert.doesNotMatch(words(row(s.single)), /PR ?413 ?\(/, "no title in brackets after the PR");
  assert.match(words(row(s.subs)), /parts 1\/2 merged/);
  assert.match(words(row(s.steps)), /parts 1\/2 done/);
  assert.doesNotMatch(words(row(s.single)), /parts \d/);
  const parts = Object.fromEntries((await planOf(dashboard)).steps.map((one) => [one.story ?? "typed", one.parts]));
  assert.deepEqual(parts, { typed: undefined, [s.subs]: "parts 1/2 merged", [s.steps]: "parts 1/2 done", [s.single]: undefined });
});

test("an open track lists open stories with their stage word and highlights the ones in work; a finished track says nothing left", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const tests = add(s.where, { title: "Tests story", kind: "feature" }, "tests").id;
  legacyMove(s.where.store, tests, "tests");
  writePlan(s.where, { tracks: [track("dashboard", "Dashboard", [s.done[0], s.building, s.waiting, tests, 4]), track("over", "Over", [s.done[1]]), track("tests", "Tests", s.many)] });
  const page = await openDocs(t, s.where);
  assert.match(words(page.$('[data-track="over"] [data-track-toggle]')), /1 of 1 done.*nothing left/);
  await openTrack(page, "tests");
  await page.until(() => page.$('[data-track="tests"] [data-docs="track"]'), 6000, "the track's documents");
  const more = page.$('[data-track="tests"] [data-track-more]');
  assert.match(words(more), /Show 3 more/);
  assert.ok(more.compareDocumentPosition(page.$('[data-track="tests"] [data-docs="track"]')) & 4, "Show more, then Notes and specs");
  await openTrack(page, "dashboard");
  const rows = [...page.$$('[data-track="dashboard"] [data-track-story]')];
  const want = { [s.building]: "Building", [s.waiting]: "To do", [tests]: "Tests", 4: "Merge" };
  assert.deepEqual(rows.map((el) => Number(el.getAttribute("data-track-story"))).sort(), Object.keys(want).map(Number).sort(), "open stories only");
  for (const el of rows) {
    const id = Number(el.getAttribute("data-track-story"));
    assert.match(words(el), new RegExp(`${want[id]} ?#${id}$`), "the stage word, then the number last");
  }
  // no hook names the highlight: the rows in work share a class and data attributes that the others do not have
  const mark = (id) => {
    const el = rows.find((one) => one.getAttribute("data-track-story") === String(id));
    const data = el.attributes.filter((a) => a.name.startsWith("data-") && a.name !== "data-track-story").map((a) => [a.name, a.name === "data-stage" ? "" : a.value]);
    return JSON.stringify([el.getAttribute("class"), data]);
  };
  assert.equal(mark(s.building), mark(tests));
  assert.equal(mark(s.building), mark(4));
  assert.notEqual(mark(s.building), mark(s.waiting), "the story not in work is not highlighted");
});

/** A plan of features with every departure, and beside it a ship-blocker, two typed steps and a track story */
function planSample(t) {
  const where = bare(t);
  const taken = feature(where, "Taken out"), waits = feature(where, "Held after another"), merged = feature(where, "Merged one");
  const open = feature(where, "Open one"), dropped = feature(where, "Dropped one");
  const inside = make(where, "Blocker in the plan", { tag: "ship-blocker" }), outside = make(where, "Blocker outside", { tag: "ship-blocker" });
  const typed = make(where, "Typed open"), typedDone = make(where, "Typed done"), tracked = make(where, "Track story");
  finish(where, merged, { pr: 501 });
  finish(where, typedDone, { pr: 502 });
  finish(where, dropped, { kind: "wont-do" });
  patch(where, waits, { hold: { reason: "needs the other", at: ago(1000).slice(0, 10) }, after: [{ id: tracked }] });
  openBatch(where, [merged, open, waits, inside, dropped], { changes: [{ type: "removed", id: taken, why: "not now", at: ago(1000) }] });
  writePlan(where, { tracks: [track("shop", "Shop", [taken, tracked])],
    goal: { batch: "Night", next: 4, steps: [step(1, typed, "Typed open"), step(2, typedDone, "Typed done", true), step(3, inside, "Blocker again")] } });
  // today's computed steps: ship-blockers, the typed rows (a done one too), then the tracks' open stories
  const computed = [inside, outside, typed, typedDone, taken, tracked];
  return { where, merged, open, waits, inside, tracked, computed, steps: [inside, outside, typed, merged, open, waits] };
}
const cli = (where, ...args) => {
  const gh = path.join(where.dir, "gh prs.json");
  fs.writeFileSync(gh, "[]");
  const env = { ...process.env, TRICKSTER_GH: path.join(__dirname, "..", "helpers", "fake-gh.js"), FAKE_GH_FILE: gh };
  const done = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "story", "status", "--no-file", ...args],
    { cwd: where.main, encoding: "utf8", windowsHide: true, timeout: 60000, env });
  assert.equal(done.status, 0, done.stderr);
  return done.stdout.replace(/\r/g, "");
};

test("the terminal and --json keep the computed steps of a planned batch", { timeout: 120000 }, (t) => {
  const s = planSample(t);
  assert.deepEqual(JSON.parse(cli(s.where, "--json")).goal.steps.map((one) => one.story), s.computed);
  const text = cli(s.where);
  assert.match(text, /^## Night\n# \| Feature \| Done \| Added \| Taken out$/m, "the plan table of today");
  assert.match(text, /^1 \| Merged one \(#\d+\) \| 1 of 1 \| 0 \| 0\n2 \| Open one /m);
  assert.doesNotMatch(text, /^## Next steps/m, "a planned batch prints no step list, as today");
});

test("with a plan the steps are ship-blockers, open typed steps, then the planned features, each once, with the wait and Next", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const { dashboard, page } = await opened(t, s.where);
  const body = await planOf(dashboard);
  assert.deepEqual(body.steps.map((one) => one.story), s.steps);
  assert.deepEqual(body.steps.filter((one) => one.done).map((one) => one.story), [s.merged]);
  assert.deepEqual(body.steps.filter((one) => one.waits).map((one) => one.story), [s.waits]);
  const row = (await stateOf(dashboard)).plan;
  assert.deepEqual([row.done, row.all, row.next?.id], [1, 6, s.inside]);
  assert.match(words(page.$('[data-strip="plan"] summary')), /1 of 6 steps done/);
  assert.match(headOf(page, "[data-plan-steps]"), /^Steps ?5 left$/);
  assert.match(words(stepOf(page, s.waits).querySelector("[data-step-waits]")), new RegExp(`Waits for Track story \\(#${s.tracked}\\)`));
  assert.equal(page.$$("[data-step-waits]").length, 1);
});

test("with no plan the Plan's steps are the computed ones", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  s.where.store.change((list) => { const { batch, ...rest } = list; return { status: 200, list: rest }; }, { why: "fixture" });
  const body = await planOf(await serve(t, s.where.main));
  assert.deepEqual(body.steps.map((one) => one.story), s.computed);
});

test("a feature whose open parts are all held is on hold and never Next; with a later part building it is building", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const held = feature(where, "All parts held"), going = feature(where, "Second part builds");
  const hold = (reason) => ({ hold: { reason, at: ago(1000).slice(0, 10) } });
  finish(where, make(where, "Done part", { parent: held }), { pr: 510 });
  make(where, "Held part one", { parent: held, ...hold("Waiting for the keys") });
  make(where, "Held part two", { parent: held, ...hold("Later") });
  make(where, "First part held", { parent: going, ...hold("Not yet") });
  legacyMove(where.store, make(where, "Second part", { parent: going }), "building");
  openBatch(where, [held, going]);
  assert.equal((await stateOf(await serve(t, where.main))).plan.next?.id, going, "Next skips the held one");
  const { page } = await opened(t, where);
  assert.ok(stepOf(page, held), "the held feature stays a step");
  assert.equal(stepOf(page, held).getAttribute("data-state"), "waiting");
  assert.match(words(stepOf(page, held).querySelector("[data-step-waits]")), /Waiting for the keys/, "the first part's reason");
  assert.equal(stepOf(page, going).getAttribute("data-state"), "building");
  assert.equal(stepOf(page, going).querySelector("[data-step-waits]"), null);
});

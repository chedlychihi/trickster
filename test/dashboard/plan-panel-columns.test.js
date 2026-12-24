// Journey plan-panel-columns (docs/specs/plan-panel.md, part B, value 4, #1096): one header for every section, the plan's own steps and the
// track rows. A real server; the built file in a page without a browser (no layout: heights, colours and bars are screenshot checks).
// HOOKS: the existing ones of the Plan tests, plus [data-head] (shared/Head.jsx) on each section and [data-step-waits] on a held step.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { words, serve, patch, add, stateOf, ago, legacyMove, ask, json } = require("../helpers/new-board-sample");
const B = require("../helpers/board-live-sample");
const { openPage: openAt } = require("../helpers/new-page");
const { appendFact } = require("../../scripts/story/facts");
const { docsSample, openDocs, put } = require("../helpers/new-docs-sample");
const { bare, make, feature, finish, openStretch, stepSample, opened, planOf, stepOf, headOf, titled, writePlan, track } = require("../helpers/plan-panel-sample");

const { TITLE } = require("../helpers/plan-panel-sample");
const openTrack = async (page, id) => {
  await page.until(() => page.$(`[data-track="${id}"] [data-track-toggle]`), 6000, `the track ${id}`);
  page.$(`[data-track="${id}"] [data-track-toggle]`).click();
  await page.until(() => page.$(`[data-track="${id}"] [data-track-story]`), 6000, `the open track ${id}`);
};

test("a goal and a track name keep their full text in title", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  const { goal } = await planOf(await serve(t, s.where.main));
  assert.ok(titled(page.$('[data-track="dashboard"] [data-track-toggle]'), "Dashboard"), "the track's whole name on hover");
  assert.ok(titled(page.$("[data-plan-goal]"), goal.text), "the goal's whole text on hover");
});

test("a Next row says how many of its parts are through; the plan data keeps them too", { timeout: 120000 }, async (t) => {
  const s = stepSample(t);
  const { dashboard, page } = await opened(t, s.where);
  assert.match(words(page.$(`[data-list="next"] [data-line="${s.steps}"]`)), /1 of 2 parts/);
  assert.doesNotMatch(words(page.$(`[data-list="next"] [data-line="${s.single}"]`)), /parts/);
  const parts = Object.fromEntries((await planOf(dashboard)).steps.map((one) => [one.story, one.parts]));
  assert.deepEqual(parts, { [s.subs]: undefined, [s.steps]: "parts 1/2 done", [s.single]: undefined });
});

test("an open track lists open stories with their stage word and lights the track's bar; a finished track says nothing left", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const tests = add(s.where, { title: "Tests story", kind: "feature" }, "tests").id;
  legacyMove(s.where.store, tests, "tests");
  writePlan(s.where, { tracks: [track("dashboard", "Dashboard", [s.done[0], s.building, s.waiting, tests, 4]), track("over", "Over", [s.done[1]]), track("tests", "Tests", s.many)] });
  const page = await openDocs(t, s.where);
  const over = page.$('[data-track="over"] [data-track-toggle]');
  assert.match(words(over), /nothing left/);
  assert.doesNotMatch(words(over), /of \d+ done/, "the count is the bar's label, not text on the line");
  assert.match(over.querySelector("[aria-label]").getAttribute("aria-label"), /1 of 1 done/);
  await openTrack(page, "dashboard");
  const rows = [...page.$$('[data-track="dashboard"] [data-track-story]')];
  const want = { [s.building]: "Building", [s.waiting]: "To do", [tests]: "Tests", 4: "Merge" };
  await page.until(() => page.$('[data-track="dashboard"] [data-track-more]'), 6000, "three of four");
  page.$('[data-track="dashboard"] [data-track-more]').click();
  await page.until(() => !page.$('[data-track="dashboard"] [data-track-more]'), 6000, "the fourth");
  const shown = [...page.$$('[data-track="dashboard"] [data-track-story]')];
  assert.deepEqual(shown.map((el) => Number(el.getAttribute("data-track-story"))).sort(), Object.keys(want).map(Number).sort(), "open stories only");
  for (const el of shown) {
    const id = Number(el.getAttribute("data-track-story"));
    assert.match(words(el), new RegExp(`#${id} · ${want[id]}$`), "the number, then the stage word");
  }
});

/** A line over three planned stories, one dropped and one ship-blocker, beside it a ship-blocker outside and a track's stories */
function planSample(t) {
  const where = bare(t);
  const taken = feature(where, "Below the line"), waits = feature(where, "Held after another"), merged = feature(where, "Merged one");
  const open = feature(where, "Open one"), dropped = feature(where, "Dropped one");
  const inside = make(where, "Blocker in the plan", { tag: "ship-blocker" }), outside = make(where, "Blocker outside", { tag: "ship-blocker" });
  const tracked = make(where, "Track story");
  finish(where, merged, { pr: 501 });
  finish(where, dropped, { kind: "wont-do" });
  patch(where, waits, { hold: { reason: "needs the other", at: ago(1000).slice(0, 10) }, after: [{ id: tracked }] });
  openStretch(where, [merged, open, waits, inside, dropped]);
  writePlan(where, { tracks: [track("shop", "Shop", [taken, tracked])] });
  // today's computed steps: ship-blockers, then the tracks' open stories
  const computed = [inside, outside, taken, tracked];
  return { where, merged, open, waits, inside, tracked, computed, steps: [inside, outside, merged, open, waits] };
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

test("the terminal and --json keep the computed steps under a line", { timeout: 120000 }, (t) => {
  const s = planSample(t);
  // #1191 value 3: every story above the line is a computed step too (the held one is not)
  const [inside, outside, taken, tracked] = s.computed;
  assert.deepEqual(JSON.parse(cli(s.where, "--json")).goal.steps.map((one) => one.story), [inside, outside, s.merged, s.open, taken, tracked]);
  const text = cli(s.where);
  assert.match(text, /^## Night: 5 steps left$/m, "the computed steps under the line's name");
  assert.match(text, /^Merged one \(#\d+\) \| merged$/m);
});

test("with a plan the plan data's steps are ship-blockers, then the planned stories, each once, with the wait", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  const { dashboard, page } = await opened(t, s.where);
  const body = await planOf(dashboard);
  assert.deepEqual(body.steps.map((one) => one.story), s.steps);
  assert.deepEqual(body.steps.filter((one) => one.done).map((one) => one.story), [s.merged]);
  assert.deepEqual(body.steps.filter((one) => one.waits).map((one) => one.story), [s.waits]);
  const row = (await stateOf(dashboard)).plan;
  // #1191 value 3: the row counts what is above the line, so not the blocker outside it
  assert.deepEqual([row.done, row.all, row.next?.id], [1, 4, s.inside]);
  assert.match(words(page.$('[data-strip="plan"] summary')), /1 of 4 stories done/);
});

test("with no plan the Plan's steps are the computed ones", { timeout: 120000 }, async (t) => {
  const s = planSample(t);
  s.where.store.change((list) => { const { line, ...rest } = list; return { status: 200, list: rest }; }, { why: "fixture" });
  const body = await planOf(await serve(t, s.where.main));
  assert.deepEqual(body.steps.map((one) => one.story), s.computed);
});

/** A built fact of a story whose saved stage nobody moved */
const built = (where, id) => appendFact(where.store.factsFile, { story: String(id), kind: "built", by: "hook", via: "hook", data: { branch: "feature/a-built", sha: "a".repeat(40) } });
const hold = (reason) => ({ hold: { reason, at: ago(1000).slice(0, 10) } });

test("a track row says the stage of the one record, never the stored one; a held one says On hold", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const branch = feature(where, "Has a branch", { link: { branch: "feature/a-branch" } }), agent = feature(where, "Has an agent", { agent: "builder" });
  const fact = feature(where, "Has a built fact"), held = feature(where, "Held with a branch", { link: { branch: "feature/a-held" }, ...hold("No keys") });
  const looking = feature(where, "In a look");
  built(where, fact);
  legacyMove(where.store, looking, "look", { branch: "feature/a-look", pr: 21 });
  const ids = [branch, agent, fact, held, looking];
  openStretch(where, ids);
  writePlan(where, { tracks: [track("shop", "Shop", ids)] });
  const { dashboard, page } = await opened(t, where);
  const body = await planOf(dashboard);
  const stages = Object.fromEntries(body.tracks[0].stories.map((one) => [one.id, one.stage]));
  assert.deepEqual(stages, { [branch]: "building", [agent]: "building", [fact]: "checks", [held]: "hold", [looking]: "look" });
  const steps = Object.fromEntries(body.steps.map((one) => [one.story, one.state]));
  assert.deepEqual(steps, { [branch]: "building", [agent]: "building", [fact]: "building", [held]: "waiting", [looking]: "building" });
  await openTrack(page, "shop");
  page.$('[data-track="shop"] [data-track-more]').click();
  await page.until(() => page.$$('[data-track="shop"] [data-track-story]').length === 5, 6000, "all five");
  const { views, columns } = await stateOf(dashboard);
  const named = { look: "Look", merge: "Merge" }; // the columns' own names (docs/specs/board-stages-rest.md)
  const word = (id) => (views[id].hold ? "On hold" : named[views[id].stage] || columns.find((one) => one.id === views[id].stage).label);
  for (const id of ids) assert.ok(words(page.$(`[data-track-story="${id}"]`)).endsWith(word(id)), `#${id}: the record's word, ${word(id)}`);
});

test("a started story past the first page still lights its track's bar and reads Building on the next page", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const idle = Array.from({ length: 12 }, (_, at) => make(where, `Idle ${at}`)), late = make(where, "Late starter", { agent: "builder" });
  writePlan(where, { tracks: [track("big", "Big", [...idle, late]), track("calm", "Calm", [make(where, "Calm one")])] });
  const { dashboard, page } = await opened(t, where, '[data-track="big"]');
  const lit = (id) => [...page.$$(`[data-track="${id}"] .segs i`)].filter((el) => el.getAttribute("data-tone") !== "none").length;
  assert.equal(lit("big"), 1, "the highlight");
  assert.equal(lit("calm"), 0);
  assert.ok(!(await planOf(dashboard)).tracks[0].stories.some((one) => one.id === late), "not on the first page");
  const next = json(await ask(dashboard, "/api/plan?track=big&from=12"));
  assert.deepEqual(next.stories.map((one) => [one.id, one.stage]), [[late, "building"]]);
});

test("an idea in a track says Idea", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const idea = make(where, "Some idea", { inbox: true });
  writePlan(where, { tracks: [track("shop", "Shop", [idea])] });
  const { page } = await opened(t, where, '[data-track="shop"]');
  await openTrack(page, "shop");
  assert.match(words(page.$(`[data-track-story="${idea}"]`)), /#\d+ · Idea$/);
});

test("a To do story with only a spec agent on it is Spec in its track and Waiting in Steps", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const specced = feature(where, "Being specced", { agent: "spec-reviewer" });
  openStretch(where, [specced]);
  writePlan(where, { tracks: [track("shop", "Shop", [specced])] });
  const body = await planOf(await serve(t, where.main));
  assert.deepEqual(body.tracks[0].stories.map((one) => one.stage), ["spec"]);
  assert.deepEqual(body.steps.map((one) => one.state), ["waiting"]);
});

test("a done step draws no parts text", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const done = feature(where, "Done with open parts");
  for (const name of ["Part one", "Part two"]) finish(where, make(where, name, { parent: done }));
  finish(where, done, { pr: 530 });
  openStretch(where, [done]);
  const steps = (await planOf(await serve(t, where.main))).steps;
  assert.deepEqual(steps.map((one) => [one.story, one.done, one.parts]), [[done, true, undefined]]);
});

test("an open track: grey lines until its stories are read, the list cut between two tracks, the order held while the focus is in it", { timeout: 120000 }, async (t) => {
  const w = B.world(t);
  const ids = ["One", "Two", "Three", "Four"].map((name) => { const stories = [1, 2, 3, 4].map((n) => w.add(`${name} ${n}`)); w.track(name, ...stories); return stories; });
  const dashboard = await w.server();
  const tracks = (await B.stateOf(dashboard)).plan.tracks.map((one) => String(one.id));
  let release;
  const hold = { "/api/plan": new Promise((done) => { release = done; }) };
  const page = await openAt(t, dashboard, "/new", { storage: new Map([["trickster-tracks:shop", JSON.stringify(tracks)]]), hold });
  await page.until(() => page.$("[data-columns]"), 6000, "the Board");
  await B.section(page, "plan", "[data-track]");
  const first = () => page.$(`[data-track="${tracks[0]}"]`);
  await page.until(() => first().querySelector(".sk"), 6000, "the grey lines");
  const grey = first().querySelectorAll(".sk").length;
  release();
  await page.until(() => first().querySelector("[data-track-story]") && !first().querySelector(".sk"), 6000, "the stories");
  assert.equal(grey, first().querySelectorAll(".kid").length, "the grey lines stand in the final height");
  assert.match(words(page.$('[data-list="tracks"] [data-list-foot]')), /^1 more/);
  assert.ok(parseInt(/calc\((\d+)px/.exec(page.$('[data-list="tracks"] .scroll').style.maxHeight)[1], 10) <= 12 * 51, "at most 12 rows high");
  const order = () => page.$$("[data-track]").map((el) => el.getAttribute("data-track"));
  const toggle = first().querySelector("[data-track-toggle]");
  toggle.focus();
  w.agents([{ role: "builder", job: `#${ids[3][0]} x`, since: B.ago(5), doingAt: B.ago(0), agentId: "a1" }]);
  await page.untilAdvancing(() => /1 at work/.test(words(page.$(`[data-track="${tracks[3]}"]`))), 40, "the agent");
  assert.deepEqual(order(), tracks, "nothing jumps under the focus");
  page.doc.activeElement = page.doc.body;
  for (const type of ["focusout", "blur"]) toggle.dispatchEvent(new page.doc.defaultView.Event(type, { bubbles: type === "focusout" }));
  await page.until(() => order()[0] === tracks[3], 6000, "then the track takes its place");
});

// Journey plan-panel-columns (docs/specs/plan-panel.md, part B, value 4, #1096): one header for every section, the plan's own steps and the
// track rows. A real server; the built file in a page without a browser (no layout: heights, colours and bars are screenshot checks).
// HOOKS: the existing ones of the Plan tests, plus [data-head] (shared/Head.jsx) on each section and [data-step-waits] on a held step.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { words, serve, patch, add, stateOf, ago, legacyMove, ask, json } = require("../helpers/new-board-sample");
const { appendFact } = require("../../scripts/story/facts");
const { docsSample, openDocs, put } = require("../helpers/new-docs-sample");
const { bare, make, feature, finish, openBatch, stepSample, opened, planOf, stepOf, headOf, titled, writePlan, track, step } = require("../helpers/plan-panel-sample");

const { TITLE } = require("../helpers/plan-panel-sample");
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

test("a step shows one number with its copy button, PR n without a title, and how many of its parts are through", { timeout: 120000 }, async (t) => {
  const s = stepSample(t);
  const { dashboard, page } = await opened(t, s.where);
  const row = (id) => stepOf(page, id);
  for (const id of [s.subs, s.steps, s.single]) {
    assert.ok(row(id), `the step of #${id}`);
    assert.equal(words(row(id)).match(/#\d+/g).length, 1, `one number: ${words(row(id))}`);
    const copies = [...row(id).querySelectorAll("button")].filter((b) => /^Copy/.test(b.getAttribute("aria-label") || ""));
    assert.equal(copies.length, 1, "one copy button");
    assert.ok(["tabindex", "disabled", "hidden"].every((name) => copies[0].getAttribute(name) === null), "reachable by keyboard");
  }
  assert.ok(titled(row(s.single), TITLE), "the whole title");
  assert.ok([...page.$$("[data-plan-step]")].some((el) => /Call the host ?typed step/.test(words(el))), "a typed step without a story is a step, and says so");
  assert.match(words(row(s.single)), new RegExp(`Long one ?#${s.single} · PR 413`), "line 1 the title, line 2 the number, then its facts");
  assert.match(words(row(s.subs)), new RegExp(`#${s.subs} · parts 1/2 merged`));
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
  const over = page.$('[data-track="over"] [data-track-toggle]');
  assert.match(words(over), /nothing left/);
  assert.doesNotMatch(words(over), /of \d+ done/, "the count is the bar's label, not text on the line");
  assert.match(over.querySelector("[aria-label]").getAttribute("aria-label"), /1 of 1 done/);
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

/** A built fact of a story whose saved stage nobody moved */
const built = (where, id) => appendFact(where.store.factsFile, { story: String(id), kind: "built", by: "hook", via: "hook", data: { branch: "feature/a-built", sha: "a".repeat(40) } });
const hold = (reason) => ({ hold: { reason, at: ago(1000).slice(0, 10) } });

test("a started or looked-at story reads the same in Steps and in its track row; so do a held one and a feature's parts", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const branch = feature(where, "Has a branch", { link: { branch: "feature/a-branch" } }), agent = feature(where, "Has an agent", { agent: "builder" });
  const fact = feature(where, "Has a built fact"), held = feature(where, "Held with a branch", { link: { branch: "feature/a-held" }, ...hold("No keys") });
  const looking = feature(where, "In a look"), parts = feature(where, "Feature whose second part started");
  make(where, "Part held", { parent: parts, ...hold("Later") });
  make(where, "Part started", { parent: parts, agent: "builder" });
  built(where, fact);
  legacyMove(where.store, looking, "look", { branch: "feature/a-look", pr: 21 });
  const ids = [branch, agent, fact, held, looking, parts];
  openBatch(where, ids);
  writePlan(where, { tracks: [track("shop", "Shop", ids)] });
  const { dashboard, page } = await opened(t, where);
  const body = await planOf(dashboard);
  const stages = Object.fromEntries(body.tracks[0].stories.map((one) => [one.id, one.stage]));
  assert.deepEqual(stages, { [branch]: "building", [agent]: "building", [fact]: "checks", [held]: "hold", [looking]: "look", [parts]: "building" });
  const steps = Object.fromEntries(body.steps.map((one) => [one.story, one.state]));
  assert.deepEqual(steps, { [branch]: "building", [agent]: "building", [fact]: "building", [held]: "waiting", [looking]: "building", [parts]: "building" });
  await openTrack(page, "shop");
  const said = (id) => words(page.$(`[data-track-story="${id}"]`));
  assert.match(said(branch), /Building/);
  assert.match(said(held), /On hold/);
  assert.equal(stepOf(page, branch).getAttribute("data-state"), "building");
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
  assert.match(words(page.$(`[data-track-story="${idea}"]`)), /Idea ?#\d+$/);
});

test("a To do story with only a spec agent on it is Spec in its track and Waiting in Steps", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const specced = feature(where, "Being specced", { agent: "spec-reviewer" });
  openBatch(where, [specced]);
  writePlan(where, { tracks: [track("shop", "Shop", [specced])] });
  const body = await planOf(await serve(t, where.main));
  assert.deepEqual(body.tracks[0].stories.map((one) => one.stage), ["spec"]);
  assert.deepEqual(body.steps.map((one) => one.state), ["waiting"]);
});

test("a done step draws no parts text", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const done = feature(where, "Done with open parts");
  for (const name of ["Part one", "Part two"]) finish(where, make(where, name, { parent: done }), { kind: "wont-do" });
  finish(where, done, { pr: 530 });
  openBatch(where, [done]);
  const steps = (await planOf(await serve(t, where.main))).steps;
  assert.deepEqual(steps.map((one) => [one.story, one.done, one.parts]), [[done, true, undefined]]);
});

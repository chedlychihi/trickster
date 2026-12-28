// Journey plan-panel-now (docs/specs/board-look.md, "Rows of the Plan", #965): the Plan's Now says where each story in flight is and who
// has it. A real server; the built file in a page without a browser (no layout: sizes and colours are screenshot checks).
// HOOKS: [data-list="now"] the group with its head .gl; [data-line="<id>"] a row: `#id`, a link to /story/<id> (short title, full one in
// `title`), .now-bar > i[data-tone] the stages, .now-stage their words, .now-who who has it and for how long. /api/state holds `codex`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { placeAll } = require("../helpers/dashboard-live");
const { fixture, board, openPage, serve, stateOf, words, keyed, patch, add, ago, legacyMove, EVIL } = require("../helpers/new-board-sample");
const { openPlan, writePlan, track } = require("../helpers/new-plan-sample");
const { fact } = require("../helpers/new-story-window");
const { deadPid } = require("../helpers/new-api-sample");

const MIN = 60000;

/** The fixture without its red check and its own Codex job: 3 is in Building with a builder (10 min), 4 waits to merge, 1 and 2 are in To do */
function bare(t) {
  const where = fixture(t);
  fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true });
  fs.rmSync(path.join(where.dir, "codex", "1.json"));
  return where;
}
const make = (where, title, stage) => { const { id } = add(where, { title, kind: "feature" }, undefined, true); if (stage) legacyMove(where.store, id, stage); return id; };
const job = (where, id, runnerPid, since) => fs.writeFileSync(path.join(where.dir, "codex", `${id}.json`), JSON.stringify({ id, branch: `feature/a-${id}`, worktree: "wt", state: "running", runnerPid, startedAt: since }));

/** One story per stage, the held ones, the running ones and the three main stories */
async function sample(t) {
  const where = bare(t);
  const id = { spec: 1, building: 3, merge: 4, tests: make(where, "Tests story", "tests"), checks: make(where, "Checks story", "checks"), look: make(where, "Look story", "look"),
    held: make(where, "Held story"), todoRun: make(where, "Agent in To do"), codex: make(where, "Codex in To do"), dead: make(where, "Held with a dead job"),
    mainDone: make(where, "Main all done"), mainTodo: make(where, "Main parts to do", "building"), mainBusy: make(where, "Main part busy", "building") };
  const part = { done: make(where, "Part done", "done"), todo: make(where, "Part to do"), busy: make(where, "Part busy", "tests") };
  legacyMove(where.store, id.mainDone, "merge", { pr: 77, branch: "feature/a-main" }); // a main story with its own PR is worked like a story (story-pipeline R2): it waits for you
  fact(where, id.spec, "spec-agreed"); // agreed: a To do card the Board draws in Spec
  patch(where, id.spec, { short: "Cart" });
  patch(where, id.building, { needs: "Which index?" }); // a running agent wins over this
  for (const one of [id.held, id.dead]) legacyMove(where.store, one, "hold");
  placeAll(where);
  for (const [child, main] of [[part.done, id.mainDone], [part.todo, id.mainTodo], [part.busy, id.mainBusy]]) { patch(where, child, { parent: main }); patch(where, main, { level: "main" }); }
  patch(where, id.mainTodo, { needs: "Which part first?" });
  id.drift = add(where, { title: "Drifting story", kind: "feature" }).id; // filed after the batch and the track: an upkeep gap, no question
  legacyMove(where.store, id.drift, "tests");
  const since = ago(20.5 * MIN);
  job(where, id.codex, process.pid, since);
  job(where, id.dead, await deadPid(t), ago(MIN));
  fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify([
    { role: "builder", job: `#${id.building} Search page`, agentId: "a1", since: ago(10.5 * MIN), doingAt: ago(0) }, // at work, not quiet (#965)
    { role: "test-writer", job: `#${id.todoRun} Agent in To do`, agentId: "a2", since: ago(5.5 * MIN) },
  ]));
  // newest change first within each group of the order
  const age = [id.todoRun, id.codex, id.building, id.mainTodo, id.merge, id.look, id.mainDone, id.mainBusy, id.spec, id.tests, id.checks, part.busy, id.drift];
  age.forEach((one, at) => patch(where, one, { updatedAt: ago((at + 1) * 60 * MIN + 30000) }));
  const rows = [id.building, id.mainTodo, id.merge, id.look, id.mainDone, id.todoRun, id.codex, id.mainBusy, id.spec, id.tests, id.checks, part.busy, id.drift];
  return { where, id, part, since, rows };
}

const rowsIn = (page) => page.$$('[data-list="now"] [data-line]').map((el) => Number(el.getAttribute("data-line")));
const rowOf = (page, id) => { const el = page.$(`[data-list="now"] [data-line="${id}"]`); assert.ok(el, `the Now row of #${id}`); return el; };
const bar = (page, id) => [...rowOf(page, id).querySelectorAll(".now-bar i")].map((el) => el.getAttribute("data-tone") || "-").join(" ");
const stage = (page, id) => words(rowOf(page, id).querySelector(".now-stage"));
const who = (page, id) => [...rowOf(page, id).querySelectorAll(".now-who .b > span")].map(words);
const at = (now, tone) => Array.from({ length: 6 }, (_, n) => (n < now ? "green" : n === now ? tone : "-")).join(" ");

/** The Board with the Plan opened, its Now section drawn */
async function opened(t, where, options) {
  const dashboard = await serve(t, where.main);
  const page = options ? await openPage(t, dashboard, "/new", { storage: keyed(), ...options }) : await board(t, dashboard);
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "a Plan row that opens");
  openPlan(page);
  await page.until(() => page.$('[data-list="now"]'), 6000, "the Now group");
  return { dashboard, page };
}

test("the Now group lists each story in flight once, waiting for you first, then at work, then the rest, newest first", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { dashboard, page } = await opened(t, s.where);
  const { status } = await stateOf(dashboard);
  assert.ok(status.needsList.some((one) => one.kind === "drift" && one.id === s.id.drift), "sample: the drift story has a drift row");
  assert.deepEqual(rowsIn(page), s.rows, "no row for a held story, a part to do, or a finished part; a former main story is a story like any other (#1192)");
  assert.equal(words(page.$('[data-list="now"] .gl')), `Now${s.rows.length}`);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the Plan's body");
  assert.ok(page.$('[data-list="now"]').compareDocumentPosition(page.$('[data-list="next"]')) & 4, "Now stands above Next");
});

test("each Now row's bar shows the stage of the six, toned by who has it, and names it", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { page } = await opened(t, s.where);
  const want = { spec: [0, "idle", "Spec"], tests: [1, "idle", "Tests"], building: [2, "you", "Building"], checks: [3, "idle", "Checks"], look: [4, "you", "Look"],
    merge: [5, "you", "Merge"], mainDone: [5, "you", "Merge"], mainTodo: [2, "you", "Building"] };
  for (const [name, [now, tone, label]] of Object.entries(want)) {
    assert.equal(bar(page, s.id[name]), at(now, tone), name);
    assert.equal(stage(page, s.id[name]), `${label}, stage ${now + 1} of 6`, name);
  }
  assert.equal(bar(page, s.part.busy), at(1, "idle"), "the part in flight");
});

test("a Now row names the running role or Codex, else 'Waits for you' or 'Nobody on it', with the time from the job or the last change", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { page } = await opened(t, s.where);
  assert.equal(who(page, s.id.building)[0], "Builder", "a running agent wins over a needs answer");
  assert.match(who(page, s.id.building)[1], /^1[01] min$/);
  assert.equal(who(page, s.id.todoRun)[0], "Test-writer");
  assert.equal(who(page, s.id.codex)[0], "Codex");
  assert.match(who(page, s.id.codex)[1], /^2[01] min$/);
  for (const [name, ask] of [["look", "to look"], ["merge", "to merge"], ["mainTodo", "to answer"], ["mainDone", "to merge"]]) assert.deepEqual(who(page, s.id[name]), ["Waits for you", ask], name);
  for (const name of ["spec", "tests", "checks", "drift"]) assert.equal(who(page, s.id[name])[0], "Nobody on it", name);
  assert.match(who(page, s.id.spec)[1], /^for 9 h \d+ min$/, "since the story's last change");
});

test("a Now row shows its number and short title as a link to the story, the full title on hover, markup as text", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  patch(s.where, s.id.tests, { title: `${EVIL} full title`, short: EVIL });
  const { page } = await opened(t, s.where);
  const row = rowOf(page, s.id.spec), link = row.querySelector(`a[href="/story/${s.id.spec}"]`);
  assert.match(words(row), new RegExp(`#${s.id.spec}(?!\\d)`));
  assert.equal(words(link), "Cart");
  assert.equal(link.getAttribute("title"), "Cart total");
  assert.equal(words(rowOf(page, s.id.tests).querySelector("a")), EVIL);
  assert.equal(page.$('[data-list="now"] img'), null, "a title never becomes an element");
});

test("the state read lists the Codex jobs whose runner is alive, not one with a dead runner", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { codex } = await stateOf(await serve(t, s.where.main));
  assert.deepEqual(codex, [{ story: s.id.codex, since: s.since }]);
});

for (const [name, answer] of [["fails", () => { const failed = Promise.reject(new TypeError("fetch failed")); failed.catch(() => {}); return failed; }], ["is slow", () => new Promise(() => {})]]) {
  test(`the Now rows still show when the Plan read ${name}`, { timeout: 120000 }, async (t) => {
    const s = await sample(t);
    const { page } = await opened(t, s.where, { hold: { "/api/plan": answer() } });
    assert.deepEqual(rowsIn(page), s.rows);
    await page.until(() => page.$(name === "fails" ? '[data-strip="plan"] [data-retry]' : "[data-plan-skeleton]"), 6000, "the rest of the panel");
  });
}

test("a project with no batch and no track but stories in flight has a row that says no line is set, with no bar, Done or Detours", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const { page } = await opened(t, where);
  const summary = words(page.$('[data-strip="plan"] summary'));
  assert.match(summary, /Plan ?\d stories to do, no line set/);
  assert.doesNotMatch(summary, /steps done|All done/);
  assert.equal(page.$('[data-strip="plan"] summary [role="img"], [data-strip="plan"] summary [data-bar]'), null, "no bar");
  assert.deepEqual(rowsIn(page).sort(), [3, 4]);
  await page.until(() => !page.pending(), 6000, "the panel's reads");
  for (const gone of ["[data-plan-goal]", '[data-list="done"]', '[data-list="detours"]', '[data-strip="plan"] [data-docs]']) assert.equal(Boolean(page.$(gone)), false, gone); // the Reports section stands outside the Plan (#965)
});

test("an open Now group follows the rows live, keeps them on a lost connection and says when nothing is in flight", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const tests = make(where, "Tests story", "tests");
  placeAll(where);
  const { dashboard, page } = await opened(t, where);
  const { port } = dashboard.address();
  assert.equal(bar(page, tests), at(1, "idle"));
  legacyMove(where.store, tests, "building");
  await page.untilAdvancing(() => bar(page, tests) === at(2, "idle"), 40, "the bar to move to Build");
  await dashboard.close();
  await page.untilAdvancing(() => page.$("[data-lost]"), 40, "the lost connection to show");
  assert.deepEqual(rowsIn(page).sort(), [3, 4, tests].sort(), "the last rows stay");
  await serve(t, where.main, { port });
  for (const id of [3, 4, tests]) legacyMove(where.store, id, "done");
  await page.untilAdvancing(() => /Nothing is running/.test(words(page.$('[data-list="now"]'))), 40, "the Now group to say so");
  assert.deepEqual(rowsIn(page), []);
  assert.ok(page.$('[data-strip="plan"] summary'), "the panel stays");
});

test("a plan row with tracks, no line and nothing in flight says no line is set", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  for (const id of [3, 4]) legacyMove(where.store, id, "done");
  writePlan(where, { tracks: [track("shop", "Shop", [])] });
  const page = await board(t, await serve(t, where.main));
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "the Plan row");
  const summary = words(page.$('[data-strip="plan"] summary'));
  assert.match(summary, /\d stories to do, no line set/);
});

// Journey plan-panel-now (docs/specs/plan-panel.md, part A, values 1-3, Test plan): the Plan panel's first section says where each story in
// flight is and who has it. A real server; the built file in a page without a browser (no layout: the scroll past 5 rows is a screenshot check).
// HOOKS: [data-now] the section with [data-head]; [data-now-row="<id>"] a row: `#id`, a link to /story/<id> (short title, full one in `title`),
// [data-pipeline] > [data-step][data-state][data-tone][title], [data-holder][data-tone], the time in <time>. /api/state holds `codex: [{ story, since }]`.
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
const NAMES = ["spec", "tests", "build", "review", "ship", "merge"];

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
    { role: "builder", job: `#${id.building} Search page`, since: ago(10.5 * MIN) },
    { role: "test-writer", job: `#${id.todoRun} Agent in To do`, since: ago(5.5 * MIN) },
  ]));
  // newest change first within each group of the order
  const age = [id.todoRun, id.codex, id.building, id.mainTodo, id.merge, id.look, id.mainDone, id.mainBusy, id.spec, id.tests, id.checks, part.busy, id.drift];
  age.forEach((one, at) => patch(where, one, { updatedAt: ago((at + 1) * 60 * MIN + 30000) }));
  return { where, id, part, since, rows: [...age] };
}

const rowsIn = (page) => page.$$("[data-now-row]").map((el) => Number(el.getAttribute("data-now-row")));
const rowOf = (page, id) => { const el = page.$(`[data-now-row="${id}"]`); assert.ok(el, `the Now row of #${id}`); return el; };
const steps = (page, id) => [...rowOf(page, id).querySelectorAll("[data-pipeline] [data-step]")];
const bar = (page, id) => steps(page, id).map((el) => el.getAttribute("data-state")).join(" ");
const tone = (page, id) => steps(page, id).find((el) => el.getAttribute("data-state") === "now")?.getAttribute("data-tone");
const holder = (page, id) => { const el = rowOf(page, id).querySelector("[data-holder]"); return [words(el), el?.getAttribute("data-tone")]; };
const time = (page, id) => words(rowOf(page, id).querySelector("time"));
const at = (now) => NAMES.map((_, n) => (n < now ? "done" : n === now ? "now" : "next")).join(" ");

/** The Board with the Plan opened, its Now section drawn */
async function opened(t, where, options) {
  const dashboard = await serve(t, where.main);
  const page = options ? await openPage(t, dashboard, "/new", { storage: keyed(), ...options }) : await board(t, dashboard);
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "a Plan row that opens");
  openPlan(page);
  await page.until(() => page.$("[data-now]"), 6000, "the [data-now] section (not built yet)");
  return { dashboard, page };
}

test("the Now section lists each story in flight once, running first, then waiting for you, then the rest, newest first", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { dashboard, page } = await opened(t, s.where);
  const { status } = await stateOf(dashboard);
  assert.ok(status.needsList.some((one) => one.kind === "drift" && one.id === s.id.drift), "sample: the drift story has a drift row");
  assert.deepEqual(rowsIn(page), s.rows, "no row for a held story, a part to do, or a finished part; a former main story is a story like any other (#1192)");
  const head = words(page.$("[data-now] [data-head]"));
  assert.match(head, /Now/);
  assert.match(head, new RegExp(`${s.rows.length} in flight`));
  const all = words(page.$("[data-now]"));
  for (const column of ["Story", "Spec", "Tests", "Build", "Review", "Ship", "Merge", "Who has it", "Time"]) assert.match(all, new RegExp(column), column);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the Plan's body");
  assert.ok(page.$("[data-now]").compareDocumentPosition(page.$("[data-plan-goal]")) & 4, "Now stands above Goal");
});

test("each Now row's bars show its stage's step, coloured by who has it, and Ship is never current", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { page } = await opened(t, s.where);
  const want = { spec: [0, "grey"], tests: [1, "grey"], building: [2, "blue"], checks: [3, "grey"], look: [3, "amber"], merge: [5, "amber"],
    todoRun: [0, "blue"], codex: [0, "blue"], mainDone: [5, "amber"], mainTodo: [2, "amber"] };
  for (const [name, [now, colour]] of Object.entries(want)) {
    assert.equal(bar(page, s.id[name]), at(now), name);
    assert.equal(tone(page, s.id[name]), colour, `${name}: colour`);
  }
  assert.equal(bar(page, s.part.busy), at(1), "the part in flight");
  const found = steps(page, s.id.building);
  assert.deepEqual(found.map((el) => el.getAttribute("data-step").toLowerCase()), NAMES);
  found.forEach((el, n) => {
    assert.match(el.getAttribute("title") ?? "", new RegExp(NAMES[n], "i"), "hover names the step");
    assert.doesNotMatch(el.getAttribute("title"), /recorded|\d\d:\d\d/, "no time on hover");
  });
});

test("Who has it names the running role or Codex, else 'Waits: you' or 'Nobody', and Time counts from the job or the last change", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  const { page } = await opened(t, s.where);
  assert.deepEqual(holder(page, s.id.building), ["builder", "blue"], "a running agent wins over a needs answer");
  assert.deepEqual(holder(page, s.id.todoRun), ["test-writer", "blue"]);
  assert.deepEqual(holder(page, s.id.codex), ["Codex", "blue"]);
  for (const name of ["look", "merge", "mainTodo", "mainDone"]) assert.deepEqual(holder(page, s.id[name]), ["Waits: you", "amber"], name);
  for (const name of ["spec", "tests", "checks", "drift"]) assert.deepEqual(holder(page, s.id[name]), ["Nobody", "grey"], name);
  assert.match(time(page, s.id.building), /^1[01] min$/);
  assert.match(time(page, s.id.codex), /^2[01] min$/);
  assert.match(time(page, s.id.look), /^6 h \d+ min$/, "since the story's last change");
});

test("a Now row shows its number and short title as a link to the story, the full title on hover, markup as text", { timeout: 120000 }, async (t) => {
  const s = await sample(t);
  patch(s.where, s.id.tests, { title: `${EVIL} full title`, short: EVIL });
  const { page } = await opened(t, s.where);
  const row = rowOf(page, s.id.spec), link = row.querySelector(`a[href="/story/${s.id.spec}"]`);
  assert.match(words(row), new RegExp(`#${s.id.spec}\\b`));
  assert.equal(words(link), "Cart");
  assert.equal(link.getAttribute("title"), "Cart total");
  assert.equal(words(rowOf(page, s.id.tests).querySelector("a")), EVIL);
  assert.equal(page.$("[data-now] img"), null, "a title never becomes an element");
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

test("a project with no batch and no track but stories in flight opens a no-plan row that holds the Now section only", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const { page } = await opened(t, where);
  const summary = words(page.$('[data-strip="plan"] summary'));
  assert.match(summary, /Plan ?No plan chosen yet/);
  assert.match(summary, /2 in flight/);
  assert.doesNotMatch(summary, /steps done|All done/);
  assert.equal(page.$('[data-strip="plan"] summary [role="img"], [data-strip="plan"] summary [data-bar]'), null, "no bar");
  assert.deepEqual(rowsIn(page).sort(), [3, 4]);
  await page.until(() => !page.pending(), 6000, "the panel's reads");
  for (const gone of ["[data-plan-goal]", ".plan-tracks", '[data-strip="plan"] [data-docs]']) assert.equal(Boolean(page.$(gone)), false, gone); // the Reports section stands outside the Plan (#965)
});

test("an open Now section follows the rows live, keeps them on a lost connection and goes when nothing is in flight", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  const tests = make(where, "Tests story", "tests");
  placeAll(where);
  const { dashboard, page } = await opened(t, where);
  const { port } = dashboard.address();
  assert.equal(bar(page, tests), at(1));
  legacyMove(where.store, tests, "building");
  await page.untilAdvancing(() => bar(page, tests) === at(2), 40, "the bar to move to Build");
  await dashboard.close();
  await page.untilAdvancing(() => page.$("[data-lost]"), 40, "the lost connection to show");
  assert.deepEqual(rowsIn(page).sort(), [3, 4, tests].sort(), "the last rows stay");
  await serve(t, where.main, { port });
  for (const id of [3, 4, tests]) legacyMove(where.store, id, "done");
  await page.untilAdvancing(() => !page.$("[data-now]"), 40, "the Now section to go");
  assert.ok(page.$('[data-strip="plan"] summary'), "the panel stays");
});

test("a plan row with tracks, no batch and nothing in flight says no count", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  for (const id of [3, 4]) legacyMove(where.store, id, "done");
  writePlan(where, { tracks: [track("shop", "Shop", [])] });
  const page = await board(t, await serve(t, where.main));
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "the Plan row");
  const summary = words(page.$('[data-strip="plan"] summary'));
  assert.match(summary, /No plan chosen yet/);
  assert.doesNotMatch(summary, /in flight/);
});

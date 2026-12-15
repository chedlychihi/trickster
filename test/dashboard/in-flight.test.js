// #783, In flight compact and foldable, and the After-merge fold (docs/specs/dashboard-plan.md "Board (part 2)",
// dashboard-plan-build.md "Test plan" 2, target docs/specs/pictures/dashboard-plan-1.png; keep-list rows 3, 10, 11, 12,
// 14, 17, 22). Read by data-* and visible text only. A click on a job row is the browser's own <details> toggle.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, startTag, stamp, lib, HOSTILE } = require("../helpers/board3");
const { makeEnv } = require("../helpers/panel-env");

const T = { timeout: 120000 };
/** `promise`, or a failure after 30 s */
const within = (promise) => Promise.race([promise, new Promise((resolve, reject) => AbortSignal.timeout(30000).addEventListener("abort", () => reject(new Error("no answer in 30 s"))))]);
const get = async (dashboard, route = "/old") => { const answer = await within(ask(dashboard, route)); assert.equal(answer.status, 200, route); return answer.body; };
const pageOf = async (t, where) => get(await serve(t, where.main));
const flightOf = (page) => oneByAttr(page, "data-inflight");
const summaryOf = (element) => /<summary\b[\s\S]*?<\/summary>/.exec(element)?.[0] || "";
const isOpen = (element) => /\sopen(?=[\s>=])/.test(startTag(element, "^<[^>]*>"));
const jobOf = (page, id) => oneByAttr(oneByAttr(flightOf(page), "data-check-running", id), "data-job");
const setBatch = (where, batch) => where.store.change((list) => ({ status: 200, list: { ...list, batch } }));
const noAgents = (where) => fs.writeFileSync(path.join(where.dir, "agents-active.json"), "[]");

test("In flight starts with the goal and its next 3 open stories, linked", T, async (t) => {
  const where = board3(t);
  setBatch(where, { name: "Plan", goal: "Ship checkout", ids: [16, 4, 5, 6, 7], at: stamp(0) });

  const flight = flightOf(await pageOf(t, where));
  const goal = oneByAttr(flight, "data-goal-row");

  assert.equal(text(oneByAttr(goal, "data-goal")), "Ship checkout");
  assert.deepEqual(byAttr(goal, "data-goal-next").map(text), ["#4", "#5", "#6"]);
  assert.ok(flight.indexOf("data-goal-row") < flight.indexOf("data-agent-row"), "before the first job row");
});

test("without a batch the goal row says no goal is set", T, async (t) => {
  const flight = flightOf(await pageOf(t, board3(t)));

  assert.equal(text(oneByAttr(flight, "data-goal")), "No goal set");
});

test("the goal rail left the Board's sidebar", T, async (t) => {
  const page = await pageOf(t, board3(t));

  assert.equal(byAttr(page, "data-goal-rail").length, 0);
  assert.equal(byAttr(oneByAttr(page, "data-side"), "data-goal-row").length, 0);
});

test("a running check is one folded row: id, title, current step, lanes passed and time", T, async (t) => {
  const job = jobOf(await pageOf(t, board3(t)), "2000-running");

  assert.equal(isOpen(job), false);
  assert.match(text(summaryOf(job)), /#6\b.*Search box.*docs.*1 of 3 lanes passed.*5 min/);
});

test("a row's body holds the lane pills, Stop with its confirm, and the console", T, async (t) => {
  const job = jobOf(await pageOf(t, board3(t)), "2000-running");
  const summary = summaryOf(job);
  const body = job.replace(summary, "");

  assert.deepEqual(byAttr(body, "data-lane-pill").map((pill) => attr(pill, "data-lane-pill")), ["unit", "docs", "e2e"]);
  for (const hook of ["data-stop", "data-stop-box", "data-stop-send", "data-stop-cancel", "data-console"]) assert.equal(byAttr(body, hook).length, 1, hook);
  for (const hook of ["data-stop", "data-console", "data-lane-pill"]) assert.equal(byAttr(summary, hook).length, 0, `${hook} not on the folded row`);
});

test("a running check with a red lane is open by default", T, async (t) => {
  const where = board3(t, { withRuns: false });
  where.record("2100-red", { at: stamp(60000), pid: process.pid, branch: "feature/a-6-search", story: 6,
    lanes: [{ name: "unit", status: "red", seconds: 20 }, { name: "docs", status: "running", startedAt: stamp(30000) }] });

  assert.equal(isOpen(jobOf(await pageOf(t, where), "2100-red")), true);
});

test("the console of a failed lane says failed, with no live, pulse or caret", T, async (t) => {
  const where = board3(t, { withRuns: false });
  where.record("2150-failed", { at: stamp(60000), pid: process.pid, branch: "feature/a-6-search", story: 6,
    lanes: [{ name: "unit", status: "red", seconds: 20, tail: ["not ok 1"] }, { name: "docs", status: "running", startedAt: stamp(30000) }] });

  const shown = oneByAttr(jobOf(await pageOf(t, where), "2150-failed"), "data-console");

  assert.match(text(shown), /unit ?failed/);
  assert.doesNotMatch(shown, /live|pulse|data-caret/);
});

test("each running agent is one row, in the Agents panel above the running checks", T, async (t) => {
  const flight = flightOf(await pageOf(t, board3(t)));

  assert.deepEqual(byAttr(flight, "data-agent-row").map((row) => attr(row, "data-agent-row")), ["builder", "reviewer"]);
  assert.match(text(oneByAttr(flight, "data-agent-row", "builder")), /#6 Search box builder · Edit search\.js Working 10 min/);
  assert.ok(flight.indexOf("data-agent-row") < flight.indexOf("data-check-running"));
});

test("with nothing running In flight stays, with one calm line", T, async (t) => {
  const where = board3(t, { withRuns: false });
  noAgents(where);

  const flight = flightOf(await pageOf(t, where));

  assert.equal(byAttr(flight, "data-calm").length, 1);
  assert.equal(text(oneByAttr(flight, "data-calm")), "Nothing is running.");
});

test("with only agents at work the checks panel is one calm line", T, async (t) => {
  const flight = flightOf(await pageOf(t, board3(t, { withRuns: false })));

  assert.deepEqual(byAttr(flight, "data-calm").map(text), ["No check is running."]);
});

test("In flight ends with the last 3 finished runs, folded, linking to all runs", T, async (t) => {
  const flight = flightOf(await pageOf(t, board3(t)));
  const recent = oneByAttr(flight, "data-recent-runs");

  assert.equal(isOpen(recent), false);
  assert.match(text(summaryOf(recent)), /^Recent runs 3 .*All runs/);
  assert.equal(byAttr(summaryOf(recent), "href", "/runs").length, 1);
  assert.equal(byAttr(recent, "data-recent-run").length, 3);
  assert.ok(flight.indexOf("data-check-running") < flight.indexOf("data-recent-runs"), "after the jobs");
});

test("no agents dialog is drawn and a click on the Agents panel opens none", T, async (t) => {
  const page = await pageOf(t, board3(t));
  const env = makeEnv();
  let opened = 0;
  const dialog = env.h("dialog", { "data-agents-dialog": "" });
  dialog.showModal = () => { opened += 1; };
  const panel = env.h("section", { "data-agents": "" }, env.h("div", {}, "builder"));
  env.body.append(panel, dialog);
  env.load("board-actions.js");

  panel.children[0].click();

  assert.equal(byAttr(page, "data-agents-dialog").length, 0);
  assert.equal(opened, 0);
});

test("a hostile title and step stay escaped in In flight", T, async (t) => {
  const where = board3(t, { withRuns: false });
  where.patch(6, { title: HOSTILE });
  setBatch(where, { name: "Plan", goal: HOSTILE, ids: [6], at: stamp(0) });
  where.record("2200-hostile", { at: stamp(60000), pid: process.pid, branch: HOSTILE, story: 6,
    lanes: [{ name: HOSTILE, status: "running", startedAt: stamp(30000), tail: [HOSTILE] }] });

  const flight = flightOf(await pageOf(t, where));

  assert.doesNotMatch(flight, /<script/);
  assert.ok(text(summaryOf(jobOf(flight, "2200-hostile"))).includes(HOSTILE), "shown as text");
});

test("the After-merge band is a fold, open by default", T, async (t) => {
  const where = board3(t);
  const state = lib("dashboard", "data.js").readState(where.main);
  const registry = { stages: [{ id: "verify", label: "Verify", extension: true, after: "merge" }] };
  const stages = registry.stages;

  const html = lib("dashboard", "after-merge.js").afterMerge(state, {}, [], stages, () => null, null, () => "");

  assert.equal(isOpen(oneByAttr(html, "data-fold-key", "after-merge")), true);
  assert.match(text(summaryOf(html)), /^After merge/);
});

/** A browser with the two folds and a job row; `storage` is shared between page loads */
function foldPage(storage) {
  const env = makeEnv();
  env.window.localStorage = { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)) };
  const fold = (key, open) => Object.assign(env.h("details", { "data-fold-key": key }, env.h("summary", {}, key)), { open });
  const drawn = () => [fold("inflight", true), fold("after-merge", true), fold("job-2000-running", false)];
  const part = env.h("div", { "data-part": "inflight" }, ...drawn());
  env.body.append(part);
  env.load("board-keys.js");
  const of = (key) => part.querySelector(`[data-fold-key="${key}"]`);
  return {
    open: (key) => of(key).open,
    set(key, open) { of(key).open = open; env.dispatch(of(key), "toggle"); },
    swap() { part.children = []; part.append(...drawn()); env.window.trickster.boardSwapped("inflight"); },
  };
}

for (const key of ["inflight", "after-merge"]) {
  test(`the ${key} fold is remembered through a live swap and a reload`, T, () => {
    const storage = new Map(), page = foldPage(storage);

    page.set(key, false);
    page.swap();
    const swapped = page.open(key);

    assert.deepEqual([swapped, foldPage(storage).open(key)], [false, false]);
  });
}

test("an opened job row stays open through a live swap, and is shut again after a reload", T, () => {
  const storage = new Map(), page = foldPage(storage);

  page.set("job-2000-running", true);
  page.swap();

  assert.deepEqual([page.open("job-2000-running"), foldPage(storage).open("job-2000-running")], [true, false]);
});

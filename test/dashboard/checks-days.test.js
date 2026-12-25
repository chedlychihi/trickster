// Journey checks-days (docs/specs/story-window-checks-tests.md, "checks-days"; values 12 to 16, #1186): Now, Earlier, the open row, the
// reasons. Part E; the steps with GitHub's kept runs are part F. Hooks: test/helpers/checks-page.js.
const H = require("../helpers/checks-page");
const test = require("node:test");
const assert = require("node:assert/strict");

const { ago, words, clock, run, lanes, pr, poll, github, world, serve, checksPage, nowKeys, rows, rowFor, keyOf, textOf, openRow, reads } = H;
const part = (name, status, extra = {}) => ({ name, status, seconds: 3, ...extra });
/** A story in Building on its branch */
function building(w, title, branch) { const id = w.add(title); w.move(id, "building", { branch }); return id; }
/** A check record of this PC for story `id` */
const tried = (w, name, id, at, list, more = {}) => w.check(name, { at, story: id, branch: `feature/s${id}`, lanes: list, ...more });
const story = (w, title) => { const id = w.add(title); w.move(id, "building", { branch: `feature/s${id}` }); return id; };
const open = async (t, w, options) => checksPage(t, await serve(w), options);
const groups = (page) => page.$$("[data-earlier] [data-group]");
const groupKeys = (el) => [...el.querySelectorAll("[data-check-row]")].map(keyOf);

test("part E: tries of one story across midnight are one row of the night, passed, '2 tries, 1 failed'", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = story(w, "Night work");
  tried(w, "1-red", id, clock(2, 23), [part("unit", "red")]);
  tried(w, "2-green", id, clock(1, 1), [part("unit", "green")]);
  const page = await open(t, w);
  assert.deepEqual(rows(page).map(keyOf), [String(id)]);
  assert.match(textOf(page, "[data-group-head]"), /^Night to /);
  assert.equal(rowFor(page, id).getAttribute("data-result"), "passed");
  assert.match(words(rowFor(page, id)), /2 tries, 1 failed/);
});

test("part E: tries 7 hours apart across 18:00 are in one group, 9 hours apart in two", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const near = story(w, "Seven hours"), far = story(w, "Nine hours");
  tried(w, "1-near", near, clock(2, 14), [part("unit", "green")]);
  tried(w, "2-near", near, clock(2, 21), [part("unit", "green")]);
  tried(w, "3-far", far, clock(4, 13), [part("unit", "green")]);
  tried(w, "4-far", far, clock(4, 22), [part("unit", "green")]);
  const page = await open(t, w);
  const holding = (id) => groups(page).filter((el) => groupKeys(el).includes(String(id))).length;
  assert.deepEqual([holding(near), holding(far)], [1, 2]);
});

test("part E: 7 stories of a night give 5 rows, red first, and '2 more'; a part with 9 runs never fails most", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = Array.from({ length: 7 }, (_, n) => story(w, `Story ${n}`));
  ids.forEach((id, n) => tried(w, `n${n}`, id, clock(2, 20, n), [part("unit", n === 0 ? "red" : "green")]));
  for (let n = 0; n < 10; n += 1) w.check(`often${n}`, { at: clock(3, 9, n), branch: "feature/x", lanes: [part("often", n < 2 ? "red" : "green")] });
  for (let n = 0; n < 9; n += 1) w.check(`rare${n}`, { at: clock(3, 10, n), branch: "feature/x", lanes: [part("rare", "red")] });
  const page = await open(t, w);
  const night = () => groups(page).find((el) => groupKeys(el).includes(String(ids[0])));
  assert.equal(groupKeys(night()).length, 5);
  assert.equal(groupKeys(night())[0], String(ids[0]), "red first");
  assert.match(words(night().querySelector("[data-more]")), /2 more/);
  require("../helpers/new-board-sample").type(page, page.$("input[data-search]"), "Story");
  await page.until(() => groupKeys(night()).length === 7, 6000, "every match");
  assert.equal(night().querySelector("[data-more]"), null, "no foot that does nothing (#1346)");
  assert.match(textOf(page, "[data-often]"), /often/);
  assert.doesNotMatch(textOf(page, "[data-often]"), /rare/);
});

test("part E: the open row says each reason in words, with the command that fits", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const cases = [["unapproved", /waits for your yes/, /trickster approve gate/], ["timeout", /Ran out of time after 30 min/, /--lane gate/],
    [undefined, /failed and kept no reason/], ["the disk was full", /the disk was full/]];
  const ids = cases.map(([reason], n) => {
    const id = story(w, `Reason ${n}`);
    tried(w, `r${n}`, id, ago(5 + n), [part("gate", "red", { reason, seconds: 1800 }), part("unit", "green")]);
    return id;
  });
  const page = await open(t, w);
  for (const [n, [reason, said, command]] of cases.entries()) {
    const row = await openRow(page, ids[n]);
    assert.match(words(row), said, String(reason));
    if (command) assert.match(words(row.querySelector("[data-command]")), command);
    assert.match(words(row.querySelector("[data-passed]")), /1 passed/);
  }
});

test("part E: a red of this PC stands in Now only while its commit is the branch head; then it is in Earlier as 'older commit', still red", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = building(w, "At its head", "feature/head"), lost = building(w, "No head to read", "feature/gone");
  const head = w.branch("feature/head"), main = String(w.git("rev-parse", "main")).trim();
  w.check("a", { story: id, branch: "feature/head", sha: head, lanes: [part("unit", "red")] });
  w.check("b", { branch: "main", sha: main, lanes: [part("unit", "red")] });
  w.check("c", { story: lost, branch: "feature/gone", sha: "c".repeat(40), lanes: [part("unit", "red")] });
  const dashboard = await serve(w);
  const first = await checksPage(t, dashboard);
  assert.deepEqual(nowKeys(first).sort(), [String(id), "main", String(lost)].sort());
  first.close();
  w.git("commit", "-q", "--allow-empty", "-m", "newer on main");
  w.git("checkout", "-q", "feature/head");
  w.git("commit", "-q", "--allow-empty", "-m", "newer");
  w.git("checkout", "-q", "main");
  const page = await checksPage(t, dashboard);
  assert.deepEqual(nowKeys(page), [String(lost)]);
  assert.equal(rowFor(page, id).getAttribute("data-result"), "failed");
  assert.match(words(rowFor(page, id)), /older commit/);
  assert.match(textOf(page, "[data-earlier]"), /0 of \d+ passed/);
});

test("part E: a red branch without story or pull request is in Earlier, not in Now, and Now says All green", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.check("stray", { branch: "feature/stray", lanes: [part("unit", "red")] });
  const page = await open(t, w);
  assert.equal(rowFor(page, "feature/stray").getAttribute("data-result"), "failed");
  assert.deepEqual(nowKeys(page), []);
  assert.match(textOf(page, "[data-all-green]"), /All green/);
});

test("part E: a red piece of an old split is cleared once all pieces of the new split passed", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = story(w, "Split lane");
  tried(w, "1-old", id, ago(30), [part("unit.3of4", "red")]);
  tried(w, "2-new", id, ago(5), [1, 2, 3, 4, 5].map((n) => part(`unit.${n}of5`, "green")));
  const page = await open(t, w);
  assert.equal(rowFor(page, id).getAttribute("data-result"), "passed");
});

test("part E: ?run= opens its row, Failed leaves out a story that passed in the end, and Stop asks once", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const over = story(w, "Passed in the end"), bad = story(w, "Still red"), busy = story(w, "Running now");
  tried(w, "1-over", over, ago(30), [part("unit", "red")]);
  tried(w, "2-over", over, ago(20), [part("unit", "green")]);
  tried(w, "3-bad", bad, ago(10), [part("unit", "red")]);
  tried(w, "4-busy", busy, ago(1), [part("unit", "running", { startedAt: ago(1) })], { pid: process.pid });
  const page = await open(t, w, { address: "/new/checks?run=3-bad" });
  await page.until(() => rowFor(page, bad)?.querySelector("[data-row-open] [data-failed-part]"), 6000, "the row of ?run= open");
  page.$('[data-checks-tab="failed"]').click();
  await page.until(() => !rowFor(page, over), 6000, "Failed");
  assert.ok(rowFor(page, bad));
  const row = page.$(`[data-now] [data-now-row][data-story="${busy}"]`);
  assert.ok(row, "the running try stands in Now");
  row.querySelector('[data-control="stop-check"]').click();
  await page.until(() => page.$("[data-confirm]"), 6000, "the question");
  assert.equal(page.writes().length, 0, "nothing stops before the yes");
});

/** A project whose GitHub runs are read; the Checks page over it */
async function fromGithub(t, runs, jobs, { prs = [], config, prepare } = {}) {
  const w = world(t, config);
  const made = prepare?.(w);
  const gh = github(t, w, runs, jobs);
  gh.prs(prs);
  const dashboard = await serve(w);
  const page = await checksPage(t, dashboard);
  return { w, gh, dashboard, page, made };
}
const required = { prGate: { requiredChecks: ["check (ubuntu-latest)"] } };

test("part E: without an answer for main it says GitHub not read, never All green; an answer with main green says All green", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const gh = github(t, w, [run(1, "success", 30)], { 1: lanes(1, [["unit", "success"]]) });
  gh.down();
  const page = await checksPage(t, await serve(w));
  await reads(page, () => page.$("[data-github-note]"), "GitHub not read");
  assert.match(textOf(page, "[data-github-note]"), /GitHub not read/);
  assert.ok(!page.$("[data-all-green]"));
  gh.down(false);
  await reads(page, () => page.$("[data-all-green]"), "All green after an answer");
});

test("part E: a red Windows job makes main red in Now, with its system and 'not required for a merge'", { timeout: 120000 }, async (t) => {
  const { page } = await fromGithub(t, [run(2, "failure", 5)], { 2: lanes(2, [["unit", "success"], ["shots", "failure", "windows"]]) }, { config: required });
  await reads(page, () => nowKeys(page).includes("main"), "main in Now");
  const main = () => words(page.$('[data-now] [data-now-row][data-branch="main"]'));
  await reads(page, () => /Windows/i.test(main()), "the system");
  assert.match(main(), /not required for a merge/);
  assert.match(main(), /red since/);
});

test("part F: main red and a story red on one of a commit's two workflows are both in Now, with the failing test's lines and Open on GitHub", { timeout: 120000 }, async (t) => {
  const on = { headBranch: "feature/two", headSha: H.sha(9), event: "pull_request" };
  const runs = [run(1, "failure", 20), run(2, "failure", 10, on), run(3, "success", 9, { ...on, workflowName: "docs", url: "https://evil.example/run" })];
  const jobs = { 1: lanes(1, [["unit", "failure"]]), 2: lanes(2, [["journeys", "failure"]]), 3: lanes(3, [["docs", "success"]]) };
  const { page, made } = await fromGithub(t, runs, jobs, { prepare: (w) => building(w, "Two workflows", "feature/two"), prs: [{ ...pr(9, "feature/two", [["lane journeys (ubuntu-latest)", "FAILURE"]]), headRefOid: H.sha(9) }] });
  await reads(page, () => nowKeys(page).length === 2, "both in Now");
  assert.deepEqual(nowKeys(page).sort(), [String(made), "main"].sort());
  assert.ok(!rowFor(page, made), "not in Earlier");
  page.$(`[data-now] [data-story="${made}"] [data-row-toggle]`).click();
  const content = () => page.$(`[data-now] [data-story="${made}"] [data-row-open]`);
  await reads(page, () => words(content()).includes("not ok 1 - cart total"), "the failing lines");
  assert.doesNotMatch(words(content()), /ok 2 - a passing test/);
  assert.ok(content().querySelector(`a[href^="${H.RUN}2"]`), "Open on GitHub");
  assert.ok(!page.$('a[href^="https://evil.example"]'), "a foreign address is no link");
});

test("part F: red on GitHub stays red after this PC passed, and says on GitHub; a green run on GitHub clears it", { timeout: 120000 }, async (t) => {
  const on = { headBranch: "feature/s1", event: "pull_request" };
  const red = run(1, "failure", 60, on);
  const jobs = { 1: lanes(1, [["unit", "failure"]]), 2: lanes(2, [["unit", "success"]]) };
  const { gh, page, made } = await fromGithub(t, [red], jobs, { prepare: (w) => { const id = story(w, "Red there"); tried(w, "pc", id, ago(5), [part("unit", "green")]); return id; } });
  const row = () => page.$(`[data-story="${made}"][data-result]`);
  await reads(page, () => row()?.getAttribute("data-result") === "failed", "still red");
  assert.match(words(row()), /on GitHub/);
  gh.set([red, run(2, "success", 1, on)], jobs);
  await reads(page, () => row()?.getAttribute("data-result") === "passed", "passed");
});

test("part F: with only 'plan' red and every lane skipped the run is red and 'plan' is its red part", { timeout: 120000 }, async (t) => {
  const list = [...H.jobs(1, [["plan", "failure"]]), ...lanes(1, [["unit", "skipped"]])];
  const { page } = await fromGithub(t, [run(1, "failure", 5)], { 1: list });
  await reads(page, () => nowKeys(page).includes("main"), "main in Now");
  page.$('[data-now] [data-branch="main"] [data-row-toggle]').click();
  await page.until(() => page.$('[data-now] [data-failed-part="plan"]'), 6000, "plan as the red part");
});

test("part F: a red Windows part beside green Ubuntu ones is named; a red part of main that is gone is cleared by a newer green run of its system", { timeout: 120000 }, async (t) => {
  const first = run(1, "failure", 30), next = run(2, "success", 1, { event: "schedule" });
  const jobs = { 1: lanes(1, [["unit", "success"], ["old", "failure", "windows"]]), 2: lanes(2, [["unit", "success", "windows"]]) };
  const { gh, page } = await fromGithub(t, [first], jobs, { config: required });
  const main = () => words(page.$('[data-now] [data-branch="main"]'));
  await reads(page, () => /\bold\b/.test(main()) && /Windows/i.test(main()), "the part with its system");
  gh.set([first, next], jobs);
  await reads(page, () => !nowKeys(page).includes("main"), "main no longer red");
});

test("part F: an ended story's last check is its branch's newest run on GitHub, over an older one of this PC", { timeout: 120000 }, async (t) => {
  const on = { headBranch: "feature/s1", event: "pull_request" };
  const ended = (w) => {
    const id = story(w, "Ended");
    tried(w, "pc", id, ago(60), [part("unit", "green")]);
    w.patch(id, { stage: "done", doneAt: ago(2), resolution: { kind: "done", merged: true, pr: 71, by: "you", at: ago(2) } });
    return id;
  };
  const { w, dashboard, page, made } = await fromGithub(t, [run(1, "failure", 5, on)], { 1: lanes(1, [["unit", "success"], ["journeys", "failure"]]) }, { prepare: ended });
  await reads(page, () => H.kept(w)?.runs.length, "the run kept");
  const last = H.json(await H.ask(dashboard, `/api/state/story/${made}`)).lastCheck;
  assert.deepEqual([last.state, last.done, last.all, last.failed, last.part, last.run], ["failed", 1, 2, 1, "journeys", "gh-1"]);
});

test("main's row is named by its commit's title with the pull request; Earlier names the failed, the red in Now and the stopped", { timeout: 120000 }, async (t) => {
  const on = { headBranch: "feature/two", headSha: H.sha(9), event: "pull_request" };
  const runs = [run(1, "failure", 5, { displayTitle: "Agent effort per profile é (#612)" }), run(2, "failure", 10, on)];
  const prepare = (w) => {
    building(w, "Two", "feature/two");
    for (const [name, status] of [["bad", "red"], ["halt", "stopped"]]) w.check(name, { at: ago(8), branch: `feature/${name}`, lanes: [part("unit", status)] });
  };
  const { page } = await fromGithub(t, runs, { 1: lanes(1, [["unit", "failure"]]), 2: lanes(2, [["unit", "failure"]]) }, { prepare });
  await reads(page, () => nowKeys(page).length === 2, "main and the story in Now");
  const main = words(page.$('[data-now] [data-branch="main"]'));
  assert.match(main, /Main after “Agent effort per profile é”/);
  assert.match(main, /PR 612/);
  const earlier = () => words(page.$("[data-earlier]"));
  assert.match(earlier(), /1 failed, 1 stopped, 1 is red now, above in Now/);
  assert.match(textOf(page, "[data-group-head]"), /1 failed, 1 stopped, 1 is red now, above in Now/);
  page.$('[data-checks-tab="failed"]').click();
  await page.until(() => /more ended red/.test(earlier()), 6000, "Failed");
  assert.deepEqual(page.$$("[data-earlier] .h-segs i").map((el) => el.getAttribute("data-tone")), ["red"]);
  assert.match(words(page.$("[data-earlier] .h-mid")), /^since /);
});

test("Earlier names the red and the running ones in Now in one phrase (#1305)", { timeout: 120000 }, async (t) => {
  const on = { headBranch: "feature/two", headSha: H.sha(9), event: "pull_request" };
  const prepare = (w) => {
    building(w, "Two", "feature/two");
    w.check("go", { at: ago(2), branch: "feature/go", lanes: [part("unit", "running", { startedAt: ago(1) })], pid: process.pid });
  };
  const { page } = await fromGithub(t, [run(2, "failure", 10, on)], { 2: lanes(2, [["unit", "failure"]]) }, { prepare });
  await reads(page, () => nowKeys(page).length === 2, "the red story and the running branch in Now");
  assert.match(words(page.$("[data-earlier]")), /1 red and 1 running, above in Now/);
});

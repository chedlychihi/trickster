// Journey checks-history (docs/specs/story-window-checks-tests.md, "checks-history"; values 10 and 11, #1186). Part F: GitHub's runs
// kept, not read, read again. Hooks and the fake gh: test/helpers/checks-page.js. The kept file's runs carry `id`.
const H = require("../helpers/checks-page");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { ago, words, run, lanes, pr, poll, github, world, serve, watching, checks, checksPage, nowKeys, rowFor, textOf, reads, kept, stateOf } = H;
const ids = (w) => (kept(w)?.runs ?? []).map((one) => one.id);
const holds = (w, ...wanted) => poll(() => wanted.every((id) => ids(w).includes(id)), `runs ${wanted} kept`, 30000);
const file = (w) => path.join(w.dir, "github-runs.json");
const green = (id, minutes, more) => run(id, "success", minutes, more);
const jobsOf = (runs, conclusion = "success") => Object.fromEntries(runs.map((one) => [one.databaseId, lanes(one.databaseId, [["unit", conclusion]])]));

test("part F: when gh fails, a new server shows the kept rows with 'GitHub not read' and no 'All green'; without a github.com origin there is no note", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const gh = github(t, w, [green(1, 30, { headBranch: "feature/x" })], jobsOf([green(1, 30)]));
  w.check("pc", { branch: "feature/pc", lanes: [{ name: "unit", status: "green", seconds: 3 }] });
  const first = await serve(w);
  await holds(w, 1);
  await first.close();
  gh.down();
  const page = await checksPage(t, await serve(w));
  await reads(page, () => page.$("[data-github-note]"), "the note");
  assert.match(textOf(page, "[data-github-note]"), /GitHub not read/);
  assert.match(textOf(page, "[data-github-note]"), /last read/);
  assert.ok(rowFor(page, "feature/x"), "the kept row stays");
  assert.ok(!page.$("[data-all-green]"));
  page.close();
  w.git("config", "remote.origin.url", path.join(w.dir, "no github"));
  const local = await checksPage(t, await serve(w));
  assert.ok(rowFor(local, "feature/pc"), "this PC's row");
  assert.ok(!rowFor(local, "feature/x"), "no GitHub row");
  assert.ok(!local.$("[data-github-note]"));
});

test("part F: while gh hangs, the runs kept an hour ago show with 'GitHub not read' and that time", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const gh = github(t, w, [green(1, 90, { headBranch: "feature/x" })], jobsOf([green(1, 90)]));
  const first = await serve(w);
  await holds(w, 1);
  await first.close();
  const hourAgo = ago(60);
  fs.writeFileSync(file(w), JSON.stringify({ ...kept(w), readAt: hourAgo }));
  gh.hang();
  const dashboard = await serve(w);
  const body = await checks(dashboard); // answers while gh hangs: a request only reads the file
  assert.equal(body.github?.readAt, hourAgo);
  const page = await checksPage(t, dashboard);
  assert.match(textOf(page, "[data-github-note]"), /GitHub not read/);
  const at = new Date(hourAgo);
  assert.ok(textOf(page, "[data-github-note]").includes(`${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`));
  assert.ok(rowFor(page, "feature/x"));
});

/** A kept run made from a real one: its id and every time in it replaced */
const cloneOf = (model, id, at, branch) => JSON.parse(JSON.stringify(model, (key, value) => {
  if (value === model.id) return id;
  if (value === "main") return branch;
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) ? at : value;
}));

test("part F: the newest 500 runs and main's newest 50 are kept, none over 30 days; a broken file starts again", { timeout: 120000 }, async (t) => {
  const w = world(t);
  github(t, w, [green(7, 5)], jobsOf([green(7, 5)]));
  const first = await serve(w);
  await holds(w, 7);
  await first.close();
  const model = kept(w).runs[0];
  const many = Array.from({ length: 549 }, (_, n) => cloneOf(model, 1000 + n, ago(60 + n), "feature/x"));
  const mains = Array.from({ length: 50 }, (_, n) => cloneOf(model, 5000 + n, ago(2000 + n), "main"));
  const old = cloneOf(model, 9999, ago(31 * 24 * 60), "feature/x");
  fs.writeFileSync(file(w), JSON.stringify({ ...kept(w), runs: [...many, ...mains, old] }));
  const second = await serve(w);
  await poll(() => ids(w).includes(7) && !ids(w).includes(9999), "the next round's trim", 30000);
  const now = ids(w);
  assert.equal(mains.filter((one) => now.includes(one.id)).length, 49, "main's newest 50, the newest one read now among them");
  assert.equal(now.filter((id) => id >= 1000 && id < 5000).length, 499, "the newest 500 runs");
  await second.close();
  fs.writeFileSync(file(w), "{ broken");
  await serve(w);
  await holds(w, 7);
});

test("part F: a rerun is read again, a job read that fails is tried again, and a running push on main stands in Now", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const red = run(1, "failure", 30), locked = green(2, 20, { headBranch: "feature/y" }), moving = run(3, null, 1);
  const jobs = { ...jobsOf([red], "failure"), ...jobsOf([locked]) };
  const gh = github(t, w, [red, locked, moving], jobs);
  gh.unreadable([2]);
  const dashboard = await serve(w);
  const page = await checksPage(t, dashboard);
  await reads(page, () => nowKeys(page).includes("main"), "main in Now");
  assert.ok(!ids(w).includes(2), "a run whose jobs cannot be read is not kept");
  assert.ok(!ids(w).includes(3), "a running one is shown, not kept");
  assert.match(words(page.$('[data-now] [data-branch="main"]')), /running/i);
  gh.unreadable([]);
  gh.set([{ ...red, attempt: 2, conclusion: "success" }, locked], { ...jobs, ...jobsOf([red]) });
  await reads(page, () => ids(w).includes(2), "read again");
  await reads(page, () => !nowKeys(page).includes("main"), "the rerun's new result");
});

test("part F: a read that finds nothing new moves readAt on without building the state again; a fork's branch called main is its pull request's", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const fork = run(2, "failure", 5, { event: "pull_request", headBranch: "main", headSha: H.sha(22) });
  const gh = github(t, w, [green(1, 30), fork], { ...jobsOf([green(1, 30)]), ...jobsOf([fork], "failure") });
  gh.prs([{ ...pr(44, "main", [["unit", "FAILURE"]]), headRefOid: H.sha(22) }]);
  const dashboard = await serve(w);
  const events = await H.stream(t, dashboard);
  await holds(w, 1, 2);
  const body = await checks(dashboard);
  assert.notEqual(body.main?.state, "red", "main stays green");
  assert.match(JSON.stringify(body.now), /44/, "listed under its pull request");
  const from = gh.lists().length, readAt = kept(w).readAt;
  await poll(() => gh.lists().length >= from + 4, "two more rounds");
  const seen = events.events.length;
  await poll(() => gh.lists().length >= from + 10 && kept(w).readAt > readAt, "readAt moved on");
  assert.equal(events.events.length, seen, "nothing was drawn again");
});

test("part F: after 300 new runs one read of 500 brings all, without a note; after 700 the hole is said and stays over a new server", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const gh = github(t, w, [green(1, 9000)], jobsOf([green(1, 9000)]));
  const first = await watching(t, w);
  await holds(w, 1);
  const batch = (start, count, minutes) => Array.from({ length: count }, (_, n) => green(start + n, minutes - n / 10, { headBranch: "feature/x" }));
  const some = batch(1000, 300, 5000);
  gh.set([green(1, 9000), ...some], jobsOf([green(1, 9000), ...some]));
  const big = () => gh.lists().filter((args) => args.includes("500")).length;
  await poll(() => ids(w).length >= 301, "all 300 kept", 60000);
  assert.equal(big(), 1);
  assert.deepEqual((await checks(first)).github.holes, []);
  const lots = batch(3000, 700, 1000);
  gh.set([green(1, 9000), ...some, ...lots], jobsOf(lots));
  const hole = await poll(async () => (await checks(first)).github.holes[0], "the hole", 30000);
  assert.ok(Date.parse(hole.from) < Date.parse(hole.to));
  assert.equal(big(), 2);
  await first.close();
  const page = await checksPage(t, await serve(w));
  assert.match(textOf(page, "[data-github-note]"), /GitHub not read from .+ to /);
});

test("part F: 8 red jobs, one read before for the board's checks: at most 5 logs a round, no job twice", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const runs = Array.from({ length: 8 }, (_, n) => run(n + 1, "failure", 10 + n, { headBranch: `feature/r${n}`, event: "pull_request" }));
  const gh = github(t, w, runs, jobsOf(runs, "failure"));
  const open = pr(61, "feature/r0", [["lane unit (ubuntu-latest)", "FAILURE"]]);
  open.statusCheckRollup[0].detailsUrl = `${H.RUN}1/job/100`;
  gh.prs([open]);
  await watching(t, w);
  await poll(() => new Set(gh.logs()).size === 8, "all 8 logs", 30000);
  const from = gh.lists().length;
  await poll(() => gh.lists().length >= from + 4, "two more rounds");
  assert.equal(gh.logs().length, 8, `no job twice: ${gh.logs()}`);
  let most = 0, count = 0;
  for (const args of gh.calls()) {
    if (args[0] === "run" && args[1] === "list" && args.includes("--branch")) count = 0;
    else if (args.includes("--log-failed") && args[args.indexOf("--job") + 1] !== "100") most = Math.max(most, ++count);
  }
  assert.ok(most <= 5, `${most} logs in one round`);
});

test("part F: main red then green: the Done section's words and Now say the same, from one kept list", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const gh = github(t, w, [run(1, "failure", 30)], jobsOf([run(1, "failure", 30)], "failure"));
  const dashboard = await watching(t, w);
  const both = async () => [(await checks(dashboard)).main?.state, H.json(await H.ask(dashboard, `/api/done?since=${Date.now() - 3600000}`)).main?.state];
  const says = (state) => poll(async () => (await both()).every((one) => one === state), `both say ${state}`);
  await says("red");
  assert.ok(ids(w).includes(1), "from the kept list");
  gh.set([green(2, 1), run(1, "failure", 30)], { ...jobsOf([green(2, 1)]), ...jobsOf([run(1, "failure", 30)], "failure") });
  await says("green");
  assert.ok(ids(w).includes(2));
});

test("part F: a closed server starts no further gh, so a slow round never reaches the next test's GitHub", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const runs = Array.from({ length: 6 }, (_, n) => run(n + 1, "failure", 10 + n)); // one more than are read at once
  const gh = github(t, w, runs, jobsOf(runs, "failure"));
  gh.hold();
  const dashboard = await watching(t, w);
  await poll(() => gh.calls().filter((args) => args.includes("jobs")).length === 5, "the first five job reads", 30000);
  await dashboard.close();
  const before = gh.calls().length;
  gh.hold(false);
  await poll(() => ids(w).length >= 5, "the round's end: it writes the kept runs last", 30000);
  assert.deepEqual(gh.calls().slice(before), []);
});

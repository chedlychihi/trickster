// Journey done-went (docs/specs/done-section-data.md, "Test cases" and "Main's words", #1194): reports, unfinished stories, main's
// words. Part C. Hooks and the fake gh of runs: test/helpers/done-sample.js.
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { HOUR, S, ago, need, run, jobs, ask } = h;
const NAME = "night-report-12-23.md";
const looked = () => Date.now() - 3 * HOUR;
const query = () => `since=${looked()}`;
const when = "(today, |yesterday )?\\d\\d:\\d\\d";

test("part C: the night report of the checkout or of a worktree is shown, of one name the newer; an older one and one behind a link are not", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  h.merged(w, "Result", 5);
  h.report(w, "session-reports", "night-report-old.md", "Old night", 4 * 60);
  const outside = h.linked(w, ".claude/worktrees/linked");
  require("node:fs").writeFileSync(require("node:path").join(outside, "session-reports", "night-report-link.md"), "# Linked night\n");
  const tree = h.worktree(w, "night");
  h.report(w, tree, "notes.md", "No night report", 1);
  const dashboard = await w.server();
  assert.ok(!(await h.done(dashboard, query())).report, "older than the last look, and behind a link");
  h.report(w, "session-reports", NAME, "Checkout night", 60);
  const own = (await h.done(dashboard, query())).report;
  assert.deepEqual([own.dir, own.name, own.title], ["session", NAME, "Checkout night"]);
  assert.ok(Date.parse(own.at) > looked());
  h.report(w, tree, NAME, "Worktree night", 5);
  const newer = (await h.done(dashboard, query())).report;
  assert.deepEqual([newer.dir, newer.title], ["wt-night", "Worktree night"]);
  assert.equal((await ask(dashboard, `/api/reports/wt-night/${NAME}?text`)).status, 200);
  assert.equal((await ask(dashboard, "/api/reports/wt-night/notes.md?text")).status, 404, "night reports only");
  assert.equal((await ask(dashboard, "/api/reports/wt-linked/night-report-link.md?text")).status, 404, "no link");
});

test("part C: a report written while the section is open shows, from the checkout and from a worktree, and New is gone once it is opened", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = h.merged(w, "Result", 5);
  const tree = h.worktree(w, "night");
  const dashboard = await w.server();
  const storage = h.seen(looked());
  storage.set("trickster-read:shop", "[]");
  const page = await h.board(t, dashboard, { storage });
  await h.openDone(page, `[data-line="${id}"]`);
  assert.ok(!page.$(`${S} [data-went-report]`));
  const block = () => h.textOf(page, "[data-went-report]");
  const since = looked();
  const rev = (await h.head(dashboard, since)).rev;
  h.report(w, "session-reports", NAME, "Checkout night", 10);
  assert.notEqual((await h.head(dashboard, since)).rev, rev, "rev follows the report");
  await page.advance(61000);
  await page.until(() => /Checkout night/.test(block()), 6000, "the report of the checkout");
  h.report(w, tree, "night-report-12-24.md", "Worktree night", 1);
  await page.advance(61000);
  await page.until(() => /Worktree night/.test(block()), 6000, "the report of the worktree");
  assert.match(block(), /New/);
  need(page, `${S} [data-went-report] button`).click();
  await page.until(() => page.$("[data-doc-text]"), 6000, "the report window");
  await page.until(() => !/\bNew\b/.test(block()), 6000, "read");
  assert.match(block(), /Worktree night/);
});

test("part C: one unfinished story is named by its title, three are a count that opens their list, with stage and orange for one that waits", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  h.merged(w, "Result", 5);
  const one = h.unfinished(w, "Half built", 10);
  const agreed = w.add("Only in Spec");
  w.fact(agreed, "agent-started", { role: "spec-reviewer" }, 10);
  const stale = w.add("Built long ago");
  require("../helpers/stage-moves").legacyMove(w.store, stale, "building", { branch: "feature/old" }, { at: new Date(Date.now() - 2 * 24 * HOUR) });
  const dashboard = await w.server();
  assert.deepEqual((await h.done(dashboard, query())).open.map((row) => row.id), [one], "not the one in Spec, not the one with no work since");
  const storage = h.seen(looked());
  const first = await h.board(t, dashboard, { storage });
  await h.openDone(first, "[data-went-open]");
  assert.match(h.textOf(first, "[data-went-open]"), /Half built/);
  first.close();
  const held = h.unfinished(w, "On hold now", 10);
  w.patch(held, { hold: { reason: "later", at: ago(1) } });
  const waits = w.add("Started, no stop");
  w.move(waits, "look", { branch: "feature/w", pr: 41 });
  w.fact(waits, "agent-started", { role: "builder" }, 8);
  const page = await h.board(t, dashboard, { storage });
  assert.ok(h.pieces(page).includes("you"), "orange in the head");
  await h.openDone(page, "[data-went-open]");
  assert.match(h.textOf(page, "[data-went-open]"), /3 not finished/);
  need(page, `${S} [data-went-open] [data-done-open]`).click();
  const list = () => h.rowIds(page, "[data-went-open]").sort((a, b) => a - b);
  await page.until(() => list().length === 3, 6000, "the list");
  assert.deepEqual(list(), [one, held, waits]);
  assert.match(h.textOf(page, `[data-went-open] [data-line="${held}"]`), /Building/);
  assert.match(h.textOf(page, `[data-went-open] [data-line="${waits}"]`), /Look/);
  const orange = (id) => { const row = need(page, `${S} [data-went-open] [data-line="${id}"]`); return row.getAttribute("data-tone") === "you" || Boolean(row.querySelector('[data-tone="you"]')); };
  assert.deepEqual([orange(waits), orange(one)], [true, false]);
});

test("part C: a story with an agent or a Codex job that runs now counts, without a fact since you last looked", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  h.merged(w, "Result", 5);
  const at = new Date(Date.now() - 2 * 24 * HOUR);
  const make = (title, branch) => { const id = w.add(title); require("../helpers/stage-moves").legacyMove(w.store, id, "building", { branch }, { at }); return id; };
  const agent = make("Agent on it", "feature/a"), codex = make("Codex on it", "feature/c");
  make("Nobody", "feature/n");
  w.agents([{ role: "builder", job: `#${agent} Agent on it`, agentId: "a1", since: ago(3) }]);
  w.write(`codex/${codex}.json`, { id: codex, branch: "feature/c", worktree: "wt", state: "running", runnerPid: process.pid, startedAt: ago(3) });
  const open = (await h.done(await w.server(), query())).open.map((row) => row.id).sort((a, b) => a - b);
  assert.deepEqual(open, [agent, codex]);
});

/** A project whose GitHub has these runs, asked once the first read is in */
async function main(t, runs, failed, fits = (body) => body.main) {
  const w = h.world(t);
  h.merged(w, "Result", 5);
  const gh = h.github(t, w, runs, failed);
  const dashboard = await w.server();
  const body = await h.answer(dashboard, query(), fits, "main's answer");
  return { w, gh, dashboard, main: body.main };
}
async function mainWords(t, dashboard) {
  const page = await h.board(t, dashboard, { storage: h.seen(looked()) });
  await h.openDone(page, "[data-went-main]");
  return { page, text: h.textOf(page, "[data-went-main]") };
}
const reds = (count, from = 1, id = 100, more) => Array.from({ length: count }, (_, i) => run(id + i, "failure", from + i, more));

test("part C: main red on one system with no pass since you last looked names it and counts the runs since the last pass", { timeout: 120000 }, async (t) => {
  const runs = [...reds(14), run(1, "success", 4 * 60)];
  const { dashboard, main: got } = await main(t, runs, Object.fromEntries(runs.map((one) => [one.databaseId, jobs("windows-latest")])));
  assert.deepEqual([got.state, got.runs, got.passed, Boolean(got.capped)], ["red", 14, 0, false]);
  assert.match(got.system, /windows/i);
  const { page, text } = await mainWords(t, dashboard);
  assert.match(text, /Main is red on Windows/);
  assert.match(text, /14 runs, none passed/);
  assert.equal(need(page, `${S} [data-went-main] a`).getAttribute("href"), "https://github.com/o/shop/actions/runs/100");
});

test("part C: red on two systems names none; a pass inside the time says since when and how many runs", { timeout: 120000 }, async (t) => {
  const runs = [...reds(4), run(50, "success", 40), run(60, "failure", 50)];
  const first = runs[3].createdAt;
  const { dashboard, main: got } = await main(t, runs, Object.fromEntries(runs.map((one) => [one.databaseId, jobs("windows-latest", "ubuntu-latest")])));
  assert.deepEqual([got.state, got.runs, got.since], ["red", 4, first]);
  assert.ok(got.passed > 0 && !got.system);
  const { text } = await mainWords(t, dashboard);
  assert.doesNotMatch(text, / on /);
  assert.match(text, new RegExp(`Main is red.*red since ${when}, 4 runs`));
});

test("part C: red with no run since you last looked keeps the words with its real start", { timeout: 120000 }, async (t) => {
  const runs = [run(3, "failure", 5 * 60), run(2, "failure", 6 * 60), run(1, "success", 7 * 60)];
  const { main: got } = await main(t, runs, {});
  assert.deepEqual([got.state, got.runs, got.since], ["red", 2, runs[1].createdAt]);
});

test("part C: of two red workflows the one with the newest failure is told", { timeout: 120000 }, async (t) => {
  const other = { workflowName: "docs", name: "docs" };
  const runs = [run(9, "failure", 5, other), ...reds(3, 20), run(1, "success", 4 * 60), run(2, "success", 4 * 60, other)];
  const { main: got } = await main(t, runs, {});
  assert.deepEqual([got.runs, got.url], [1, "https://github.com/o/shop/actions/runs/9"]);
});

test("part C: green again says since when, the first pass after the red", { timeout: 120000 }, async (t) => {
  const runs = [run(4, "success", 10), run(3, "success", 20), run(2, "failure", 30), run(1, "success", 60)];
  const { dashboard, main: got } = await main(t, runs, {});
  assert.deepEqual([got.state, got.since], ["green", runs[1].createdAt]);
  const { text } = await mainWords(t, dashboard);
  assert.match(text, new RegExp(`Main is green.*again since ${when}`));
});

test("part C: with the last 50 runs all red it says none of them passed", { timeout: 120000 }, async (t) => {
  const { dashboard, main: got } = await main(t, [...reds(55), run(1, "success", 4 * 60)], {});
  assert.equal(got.capped, true);
  const { text } = await mainWords(t, dashboard);
  assert.match(text, /the last 50 runs, none passed/);
});

test("part C: a cancelled newest run, a skipped one and a red pull_request run say nothing beside the red one that counts", { timeout: 120000 }, async (t) => {
  const runs = [run(9, "cancelled", 1), run(8, "skipped", 2), run(7, "failure", 3, { event: "pull_request" }), run(6, "failure", 10), run(1, "success", 4 * 60)];
  const { main: got } = await main(t, runs, {});
  assert.deepEqual([got.state, got.runs, got.url], ["red", 1, "https://github.com/o/shop/actions/runs/6"]);
});

test("part C: a main never red since you last looked has no block; turned red while the section is open, without a merge, it shows within a minute", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = h.merged(w, "Result", 5);
  const gh = h.github(t, w, [run(1, "success", 30)]);
  const dashboard = await w.server({ prsEveryMs: 200 });
  const page = await h.board(t, dashboard, { storage: h.seen(looked()) });
  await h.openDone(page, `[data-line="${id}"]`);
  await h.poll(() => gh.reads() > 0, "main read");
  assert.ok(!(await h.done(dashboard, query())).main);
  assert.ok(!page.$(`${S} [data-went-main]`));
  const since = looked();
  const rev = (await h.head(dashboard, since)).rev;
  gh.set([run(2, "failure", 1), run(1, "success", 30)]);
  await h.answer(dashboard, query(), (body) => body.main?.state === "red", "main red");
  assert.notEqual((await h.head(dashboard, since)).rev, rev, "rev follows main");
  await page.advance(61000);
  await page.until(() => /Main is red/.test(h.textOf(page, "[data-went-main]")), 6000, "main red on the open section");
});

test("part C: GitHub not read is Main not read, never green; without GitHub there is no block", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  h.merged(w, "Result", 5);
  const bare = await w.server();
  assert.ok(!(await h.done(bare, query())).main, "no GitHub");
  const gh = h.github(t, w, [run(1, "success", 30)]);
  gh.down();
  const dashboard = await w.server();
  const got = await h.answer(dashboard, query(), (body) => body.main, "main's answer");
  assert.equal(got.main.state, "unread");
  const { text } = await mainWords(t, dashboard);
  assert.match(text, /Main not read/);
  assert.doesNotMatch(text, /green/);
});

test("part C: main is read once a minute, none on a redraw, and an address off GitHub is no link", { timeout: 120000 }, async (t) => {
  const { gh, dashboard } = await main(t, [run(2, "failure", 5, { url: "https://evil.example/run" }), run(1, "success", 4 * 60)], {});
  for (let i = 0; i < 5; i += 1) await h.done(dashboard, query());
  const { page, text } = await mainWords(t, dashboard);
  assert.match(text, /Main is red/);
  assert.ok(!page.$(`${S} [data-went-main] a`), "a foreign address is no link");
  await h.head(dashboard, looked());
  assert.equal(gh.reads(), 1);
});

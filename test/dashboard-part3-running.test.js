// Dashboard part 3 (docs/specs/dashboard-part3-routes.md, "Running now" and "The running record"; Test plan, journey
// Running now): the strip on the Board over the fixture of helpers/board3.js, whose running records are 2000-running
// (PR #31, lanes unit green / docs running / e2e waiting, 5 finished runs of its branch), 1500-older (no pid, no
// branch) and the finished 3000-red.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, elements, first, attr, text, stamp, deadPid } = require("./helpers/board3");

const strip = async (dashboard) => { const answer = await ask(dashboard, "/"); assert.equal(answer.status, 200); return first(answer.body, "<section\\b[^>]*\\bdata-running-now", "section"); };
const rowsOf = (html) => elements(html, '<article\\b[^>]*\\bdata-check-running="', "article");
const lastRuns = (html) => html.slice(html.search(/Last runs/));

test("Running now: check rows newest first with name, story, usual time, Log, Stop and a cell per lane", async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const html = await strip(dashboard);
  assert.match(text(html), /Running now · 2/);
  const rows = rowsOf(html);
  assert.deepEqual(rows.map((row) => attr(row, "data-check-running")), ["1500-older", "2000-running"], "newest start first");
  for (const row of rows) assert.ok(attr(row, "data-state"), "a state on each row");
  const row = text(rows[1]);
  assert.match(row, /PR #31/, "the name comes from the record's pr");
  assert.match(row, /#6/);
  assert.match(row, /Search box/);
  assert.match(row, /usual 2 min/, "the median of the last 5 green runs of its branch");
  assert.match(row, /\bStop\b/);
  assert.match(attr(first(rows[1], "<a\\b[^>]*href=\"/runs/2000-running", "a"), "href"), /^\/runs\/2000-running(#\w+)?$/);
  assert.match(row, /unit ✓/);
  assert.match(row, /docs ●/);
  assert.match(row, /e2e ○/);
});

test("Running now: an older record without pid is drawn as check <time> without Stop or a usual time; under 2 runs shows none", async (t) => {
  const where = board3(t);
  where.record("2500-one", { at: stamp(30000), pid: process.pid, branch: "fix/a-7-filters", sha: "d".repeat(7), pr: null, story: null, lanes: [{ name: "unit", status: "running" }] });
  const rows = rowsOf(await strip(await serve(t, where.main)));
  const older = text(rows.find((row) => attr(row, "data-check-running") === "1500-older"));
  assert.match(older, /check \d/);
  assert.doesNotMatch(older, /\bStop\b/);
  assert.doesNotMatch(older, /usual/);
  const one = text(rows.find((row) => attr(row, "data-check-running") === "2500-one"));
  assert.doesNotMatch(one, /usual/, "a branch with one finished run");
  assert.match(one, /\bStop\b/);
});

test("Running now: 4 rows at most, then +N more to /checks", async (t) => {
  const where = board3(t);
  for (let index = 0; index < 4; index += 1) where.record(`26${index}0-more`, { at: stamp((10 + index) * 60000), pid: process.pid, branch: `b${index}`, sha: "e".repeat(7), pr: null, story: null, lanes: [{ name: "unit", status: "running" }] });
  const html = await strip(await serve(t, where.main));
  assert.equal(rowsOf(html).length, 4);
  assert.match(text(html), /\+2 more/);
  assert.equal(attr(first(html, "<a\\b[^>]*href=\"/checks\"", "a"), "href"), "/checks");
});

test("Running now: agent rows with role, story, tool line and since; a Codex job row; the role colours", async (t) => {
  const html = await strip(await serve(t, board3(t).main));
  const builder = first(html, '<article\\b[^>]*\\bdata-agent="builder"', "article");
  assert.match(text(builder), /builder/);
  assert.match(text(builder), /#6/);
  assert.match(text(builder), /Edit scripts\/search\.js/);
  assert.match(text(builder), /since 10 min/);
  assert.match(first(html, '<article\\b[^>]*\\bdata-agent="reviewer"', "article"), /var\(--muted\)/, "no colour in an agent file: muted");
  const job = first(html, '<article\\b[^>]*\\bdata-codex-job="1"', "article");
  assert.equal(attr(job, "data-agent"), "codex");
  assert.match(text(job), /Codex job running/);
  assert.match(job, /var\(--text\)/, "Codex is drawn in the text colour");
});

test("Running now: nothing running names the last check; never run: No checks yet; Last runs lists the 5 newest finished", async (t) => {
  const where = board3(t, { withRuns: false });
  const dashboard = await serve(t, where.main);
  assert.match(text(await strip(dashboard)), /No checks yet/);
  assert.match(text(lastRuns(await strip(dashboard))), /No runs yet/);
  where.record("1000-passed", { at: stamp(12 * 60000), pid: 1, branch: "feature/a-6-search", sha: "a".repeat(7), pr: 31, story: 6, lanes: [{ name: "unit", status: "green", seconds: 60 }] });
  assert.match(text(await strip(dashboard)), /Nothing running · last check PR #31 passed 12 min ago/);
  where.record("1100-failed", { at: stamp(6 * 60000), pid: 1, branch: "feature/a-6-search", sha: "a".repeat(7), pr: 31, story: 6, lanes: [{ name: "unit", status: "red", seconds: 5 }] });
  assert.match(text(await strip(dashboard)), /last check PR #31 failed 6 min ago/);
  where.record("1200-stopped", { at: stamp(3 * 60000), pid: 1, branch: "feature/a-6-search", sha: "a".repeat(7), pr: 31, story: 6, stopped: { at: stamp(2 * 60000), by: "you" }, lanes: [{ name: "unit", status: "stopped" }] });
  assert.match(text(await strip(dashboard)), /last check PR #31 stopped 3 min ago/);
  const full = await strip(await serve(t, board3(t).main));
  const runs = lastRuns(full);
  assert.equal((text(runs).match(/\b(passed|failed|stopped)\b/g) || []).length, 5);
  const statuses = elements(runs, "<span\\b", "span").map(text);
  assert.equal(statuses.filter((one) => one === "✓ passed").length, 4, "#85 B8: the status pill reads ✓ passed");
  assert.equal(statuses.filter((one) => one === "✕ failed").length, 1);
  assert.equal(attr(first(runs, "<a\\b[^>]*href=\"/runs\"", "a"), "href"), "/runs");
});

test("Running now: a running lane over 12 h old with a dead pid is a finished run shown as stopped; a live pid keeps it running", async (t) => {
  const where = board3(t, { withRuns: false });
  const old = { at: stamp(13 * 3600000), branch: "x", sha: "f".repeat(7), pr: null, story: null, lanes: [{ name: "unit", status: "running" }] };
  where.record("1800-gone", { ...old, pid: await deadPid(t) });
  where.record("1700-alive", { ...old, pid: process.pid });
  const html = await strip(await serve(t, where.main));
  assert.deepEqual(rowsOf(html).map((row) => attr(row, "data-check-running")), ["1700-alive"]);
  assert.match(text(lastRuns(html)), /stopped/);
});

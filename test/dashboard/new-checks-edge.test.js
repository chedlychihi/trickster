// Checks beyond the first page and the log beyond a single 64 KB read / 200 drawn lines. The CLI accepts only one lane per invocation.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, words, type, keyed, ago, serve, openPage } = require("../helpers/new-board-sample");
const { makePlan } = require("../../scripts/lanes/plan");

const HOUR = 3600000;
const lane = (name, status, seconds, more = {}) => ({ name, status, seconds, ...more });
function record(where, id, body) {
  const folder = path.join(where.dir, "checks");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${id}.json`), JSON.stringify(body));
  return folder;
}
const put = (where, id, lanes, minutes = 1) => record(where, id, { at: ago(minutes * 60000), branch: "feature/checks", lanes });
async function open(t, where) {
  const dashboard = await serve(t, where.main);
  const page = await openPage(t, dashboard, "/new/checks", { storage: keyed() });
  await page.until(() => page.$("[data-check-row]"), 6000, "the rows");
  return page;
}
const openRow = (page, branch) => page.$(`[data-checks] details[data-branch="${branch}"] [data-row-toggle]`).click();

test("the history reaches beyond the Board's ten records; the copied command names one part the CLI's lane planner takes", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  for (let n = 0; n < 15; n += 1) put(where, `green-${n}`, [lane("unit", "green", 1)], n + 1);
  record(where, "old-failure", { at: ago(30 * 60000), branch: "feature/old", lanes: [lane("docs", "red", 1)] });
  const page = await open(t, where);
  openRow(page, "feature/old");
  const match = /--lane ([\w.-]+)$/.exec(words(page.$("[data-row-open] [data-command]")));
  assert.ok(match, "one supported --lane");
  assert.deepEqual(makePlan({ lanes: [{ name: "docs", files: [] }] }, [], { lane: match[1] }).lanes.map((one) => one.name), ["docs"]);
});

test("a finished log is drained across byte pieces, navigated beyond 200 lines, searched without case sensitivity and copied whole", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const log = Array.from({ length: 4500 }, (_, i) => i === 9 || i === 4299 ? `not ok ${i} - decisive failure` : `line ${i + 1}: a longer line with Unicode é`).join("\n") + "\n";
  const folder = put(where, "large-log", [lane("docs", "red", 1, { output: "not ok 9 - decisive failure\n" })]);
  fs.writeFileSync(path.join(folder, "large-log.0.log"), log);
  const page = await open(t, where);
  openRow(page, "feature/checks");
  page.$('[data-control="full-log"]').click();
  const last = () => Number(page.$$("[data-log-line]").at(-1)?.getAttribute("data-line"));
  await page.until(() => last() === 4500, 6000, "the whole log, beyond 64 KB");
  assert.ok(page.$$("[data-log-line]").length <= 200);
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-current]").getAttribute("data-line"), "10");
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-current]").getAttribute("data-line"), "4300");
  type(page, page.$("[data-find]"), "LINE 1200:");
  assert.equal(page.$("[data-match]").getAttribute("data-line"), "1200");
  assert.ok(page.$$("[data-log-line]").length <= 200);
  const copied = [];
  page.doc.defaultView.navigator.clipboard = { writeText: async (text) => copied.push(text) };
  page.$('[data-log-window] [data-control="copy-log"]').click();
  await page.until(() => copied.length, 6000, "the copy");
  assert.equal(copied[0], log);
  const reads = page.requests.filter((one) => /\/api\/checks\/large-log\/log\/0/.test(one.path));
  assert.ok(reads.length >= 3);
  assert.ok(reads.slice(1).every((one) => !/from=0(?:&|$)/.test(one.path)), "every piece advances its byte cursor");
  assert.deepEqual(page.errors, []);
});

test("the log status counts with a thousands separator, next failure moves one failure on, and a log with nothing printed says so", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const log = Array.from({ length: 1204 }, (_, i) => i === 207 || i === 699 ? `not ok ${i} - fails` : `line ${i + 1}`).join("\n") + "\n";
  const folder = put(where, "big", [lane("docs", "red", 1, { output: "not ok 1 - fails\n" })], 5);
  fs.writeFileSync(path.join(folder, "big.0.log"), log);
  record(where, "quiet", { at: ago(60000), pid: process.pid, branch: "feature/quiet", lanes: [lane("unit", "running", 0, { startedAt: ago(30000) })] });
  const page = await open(t, where);
  const status = () => words(page.$("[data-log-status]"));
  openRow(page, "feature/checks");
  page.$('[data-branch="feature/checks"] [data-control="full-log"]').click();
  await page.until(() => page.$$("[data-log-line]").length > 0, 6000, "the log");
  page.$('[data-control="next-failure"]').click();
  assert.match(status(), /Failure 1 of 2, line 208 of 1,204/);
  page.$('[data-control="next-failure"]').click();
  assert.match(status(), /Failure 2 of 2, line 700 of 1,204/);
  page.$('[aria-label="Close log"]').click();
  page.$('[data-branch="feature/quiet"] [data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-empty]"), 6000, "the empty log line");
  assert.match(words(page.$("[data-log-empty]")), /nothing has printed yet/i);
  assert.doesNotMatch(status(), /^0 lines/);
});

test("a run record that claims to run for days counts as no result; long titles are cut at a word", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const title = "feature work with a very long branch name that keeps going on and on and on past any sensible width";
  record(where, "stale", { at: ago(329 * HOUR), pid: process.pid, branch: "feature/stale", lanes: [lane("unit", "running", 0, { startedAt: ago(329 * HOUR) })] });
  record(where, "bad", { at: ago(20 * HOUR), branch: title, lanes: [lane("docs", "red", 1, { output: "not ok 1 - x\n" })] });
  const page = await open(t, where);
  assert.equal(page.$('[data-branch="feature/stale"]').getAttribute("data-result"), "stopped");
  assert.equal(page.$("[data-now] [data-now-row]"), null, "nothing runs");
  assert.equal(words(page.$('[data-menu] [data-count="running"]')), "", "the badge counts only live runs");
  const shown = words(page.$(`[data-branch="${title}"] a`) ?? page.$(`[data-branch="${title}"] .sline [title="${title}"]`));
  assert.match(shown, /…$/);
  assert.ok(shown.length <= 61, shown);
});

test("a part that did not run shows no 0:00, and a reason is said once, in words", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  put(where, "failed", [lane("dashboard", "red", 0, { reason: "unapproved" }), lane("docs", "unrun", 0, { reason: "an earlier lane is red" }), lane("unit", "green", 40)]);
  const page = await open(t, where);
  openRow(page, "feature/checks");
  const content = page.$("[data-row-open]");
  assert.doesNotMatch(words(content), /0:00|unapproved/);
  assert.equal(words(content).split("waits for your yes").length - 1, 1, "said once");
});

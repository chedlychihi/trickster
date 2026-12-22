// Checks beyond the first page and the log beyond a single 64 KB read / 200 drawn lines. The CLI accepts only one lane per invocation.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, words, type, keyed, ago, serve, openPage } = require("../helpers/new-board-sample");
const { makePlan } = require("../../scripts/lanes/plan");

function put(where, id, lanes, minutes = 1) {
  const folder = path.join(where.dir, "checks");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${id}.json`), JSON.stringify({ at: ago(minutes * 60000), branch: "feature/checks", lanes }));
  return folder;
}
async function open(t, where) {
  const dashboard = await serve(t, where.main);
  const page = await openPage(t, dashboard, "/new/checks", { storage: keyed() });
  await page.until(() => page.$("[data-run-detail]"), 6000, "a check to open");
  return page;
}

test("Checks keeps history beyond the Board's ten records; the copied line plans each failed part once through the actual CLI's lane planner", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  for (let n = 0; n < 15; n += 1) put(where, `green-${n}`, [{ name: "unit", status: "green", seconds: 1 }], n + 1);
  put(where, "old-failure", [
    { name: "docs", status: "red", seconds: 1, output: "not ok 1 - docs failed\n" },
    { name: "unit", status: "green", seconds: 2 },
    { name: "lib", status: "red", seconds: 3, output: "not ok 2 - lib failed\n" },
  ], 30);
  const page = await open(t, where);
  assert.equal(page.$("[data-run-detail]").getAttribute("data-run-detail"), "old-failure");
  assert.ok(page.$('[data-run="old-failure"]'), "history is available beyond the first ten");
  const command = words(page.$("[data-command]"));
  assert.doesNotMatch(command, /[\r\n]/);
  const invocations = command.split(/;\s*/);
  const config = { lanes: ["docs", "unit", "lib"].map((name) => ({ name, files: [] })) };
  const selected = invocations.flatMap((one) => {
    const match = /^trickster check --lane ([\w.-]+)$/.exec(one);
    assert.ok(match, `one supported --lane per invocation: ${one}`);
    return makePlan(config, [], { lane: match[1] }).lanes.map((lane) => lane.name);
  });
  assert.deepEqual(selected, ["docs", "lib"]);
});

test("a finished log is drained across byte pieces, navigated beyond 200 lines, searched without case sensitivity and copied whole", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const log = Array.from({ length: 4500 }, (_, i) => i === 9 || i === 4299 ? `not ok ${i} - decisive failure` : `line ${i + 1}: a longer line with Unicode é`).join("\n") + "\n";
  const folder = put(where, "large-log", [{ name: "docs", status: "red", seconds: 1, output: "not ok 9 - decisive failure\n" }]);
  fs.writeFileSync(path.join(folder, "large-log.0.log"), log);
  const page = await open(t, where);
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
  page.$('[data-control="copy-log"]').click();
  await page.until(() => copied.length, 6000, "the copy");
  assert.equal(copied[0], log);
  const reads = page.requests.filter((one) => /\/api\/checks\/large-log\/log\/0/.test(one.path));
  assert.ok(reads.length >= 3);
  assert.ok(reads.slice(1).every((one) => !/from=0(?:&|$)/.test(one.path)), "every piece advances its byte cursor");
  assert.deepEqual(page.errors, []);
});

const HOUR = 3600000;
const lane = (name, status, seconds, more = {}) => ({ name, status, seconds, ...more });
const record = (where, id, body) => { fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true }); fs.writeFileSync(path.join(where.dir, "checks", `${id}.json`), JSON.stringify(body)); };

test("a run with nine parts keeps its tiles readable: the row is marked many and wraps", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  put(where, "many", Array.from({ length: 9 }, (_, i) => lane(`dashboard-part-${i}`, "green", 5, { batch: i })));
  const page = await open(t, where);
  assert.equal(page.$$("[data-part]").length, 9);
  assert.equal(page.$(".checks-pipeline").getAttribute("data-many"), "true");
});

test("a failed part shows its test's name, the decisive line apart, and plain words when it has no diagnostic line", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  put(where, "failed", [
    lane("docs", "red", 4, { output: "not ok 1 - Every doc is linked\n", tail: ["test docs lists every file", "AssertionError: docs/checks.md is not listed", "  expected: true"] }),
    lane("merge", "red", 2, { output: "not ok 1 - x\n  ---\n  AssertionError: boom\n  expected: 1\n  ...\n" }),
    lane("lib", "red", 3),
  ]);
  const page = await open(t, where);
  assert.match(words(page.$('[data-failed-part="docs"] [data-failed-line]')), /Every doc is linked/);
  assert.equal(words(page.$('[data-failed-part="docs"] [data-decisive]')), "AssertionError: docs/checks.md is not listed");
  assert.match(words(page.$('[data-failed-part="merge"] pre')), /boom/, "the detail lines of a TAP test, from the output alone");
  assert.equal(words(page.$('[data-failed-part="merge"] [data-decisive]')), "AssertionError: boom");
  const bare = page.$('[data-failed-part="lib"]');
  assert.match(words(bare), /The part failed without a diagnostic line\./);
  assert.equal(bare.querySelector("pre"), null);
  assert.equal(bare.querySelector("[data-decisive]"), null);
});

test("the log status counts with a thousands separator, next failure moves one failure on, and a log with nothing printed says so", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const log = Array.from({ length: 1204 }, (_, i) => i === 207 || i === 699 ? `not ok ${i} - fails` : `line ${i + 1}`).join("\n") + "\n";
  const folder = put(where, "big", [lane("docs", "red", 1, { output: "not ok 1 - fails\n" })], 5);
  fs.writeFileSync(path.join(folder, "big.0.log"), log);
  record(where, "quiet", { at: ago(60000), pid: process.pid, branch: "feature/quiet", lanes: [lane("unit", "running", 0, { startedAt: ago(30000) })] });
  const page = await open(t, where);
  const status = () => words(page.$("[data-log-status]"));
  page.$('[data-run="big"]').click();
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$$("[data-log-line]").length > 0, 6000, "the log");
  page.$('[data-control="next-failure"]').click();
  assert.match(status(), /Failure 1 of 2, line 208 of 1,204/);
  page.$('[data-control="next-failure"]').click();
  assert.match(status(), /Failure 2 of 2, line 700 of 1,204/);
  page.$('[aria-label="Close log"]').click();
  page.$('[data-run="quiet"]').click();
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-empty]"), 6000, "the empty log line");
  assert.match(words(page.$("[data-log-empty]")), /nothing has printed yet/i);
  assert.doesNotMatch(status(), /^0 lines/);
});

test("a run record that claims to run for days is shown as lost, never opened by default; long titles are cut at a word", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const title = "feature work with a very long branch name that keeps going on and on and on past any sensible width";
  record(where, "stale", { at: ago(329 * HOUR + 35 * 60000), pid: process.pid, branch: "feature/stale", lanes: [lane("unit", "running", 0, { startedAt: ago(329 * HOUR) })] });
  record(where, "bad", { at: ago(20 * HOUR), branch: title, lanes: [lane("docs", "red", 1, { output: "not ok 1 - x\n" })] });
  const page = await open(t, where);
  assert.equal(page.$("[data-run-detail]").getAttribute("data-run-detail"), "bad", "the failed run, not the stale one");
  assert.equal(page.$('[data-run="stale"]').getAttribute("data-result"), "lost");
  assert.equal(page.$('[data-checks-group="running"]'), null);
  page.$('[data-run="stale"]').click();
  assert.match(words(page.$("[data-run-detail]")), /Lost, no word for 329 h/);
  assert.doesNotMatch(words(page.$("[data-run-detail]")), /\d{3,}:\d\d/, "no part clock of days");
  assert.equal(page.$('[data-part="unit"]').getAttribute("data-status"), "lost");
  assert.match(words(page.$('[data-part="unit"]')), /lost/);
  assert.equal(words(page.$('[data-menu] [data-count="running"]')), "", "the badge counts only live runs");
  const shown = words(page.$('[data-run="bad"] b'));
  assert.match(shown, /…$/);
  assert.ok(shown.length <= 61, shown);
});

test("a finished run says not run for parts that did not run, with no 0:00, and a failed part never repeats its head in its body", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  put(where, "failed", [
    { name: "dashboard", status: "red", seconds: 0, reason: "unapproved" },
    { name: "docs", status: "unrun", seconds: 0, reason: "an earlier lane is red" },
    { name: "unit", status: "green", seconds: 40 },
  ]);
  const page = await open(t, where);
  assert.match(words(page.$('[data-part="docs"]')), /not run/);
  assert.doesNotMatch(words(page.$('[data-part="docs"]')), /waits|0:00/);
  assert.doesNotMatch(words(page.$('[data-part="dashboard"]')), /0:00/);
  const failure = page.$('[data-failed-part="dashboard"]');
  assert.equal(words(failure).split("unapproved").length - 1, 1, "said once");
  assert.equal(failure.querySelector("pre"), null);
});

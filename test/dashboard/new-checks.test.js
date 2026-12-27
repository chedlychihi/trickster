// Journey new-checks, part 6 of docs/specs/new-dashboard.md (#942) as part E of docs/specs/story-window-checks.md (#1186) leaves it: the Checks
// page at /checks keeps the running check with its lines and Stop, the rerun command, the full log, search, Failed and the parts that fail
// often. A real server with hand-written records in <state>/checks/ and the page's built file in a page without a browser
// (test/helpers/new-page.js). /new/checks remains an alias. The new page's own journey: checks-days.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, words, type, keyed, ago, serve, ask, lib, openPage } = require("../helpers/new-board-sample");
const { EVIL } = require("../helpers/dashboard-live");

const MIN = 60000, HOUR = 3600000;
const FAIL_LOG = ["ok 1 - fine", "not ok 2 - breaks the tax", "  expected: 1", "ok 3 - fine again", "not ok 4 - breaks the total", EVIL, ""].join("\n");
const lane = (name, status, seconds, batch, more = {}) => ({ name, status, seconds, batch, ...more });

/** One run record (and its log files): `logs` is { <place of the part>: text } */
function put(where, id, record, logs = {}) {
  const dir = path.join(where.dir, "checks");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(record));
  for (const [n, text] of Object.entries(logs)) fs.writeFileSync(path.join(dir, `${id}.${n}.log`), text);
}
const green = (id, hours, story, dash) => [id, { at: ago(hours * HOUR), story, branch: "feature/a-1-cart", lanes: [lane("unit", "green", 40, 0), lane("dashboard", "green", dash, 1), lane("docs", "green", 3, 2), lane("lib", "green", 100, 2)] }];
/** One failed run of story 2 (docs and lib red), two green runs of story 1; running: story 3, unit passed, dashboard runs, docs and lib wait */
function seed(where, { running = true } = {}) {
  put(where, "5000-failed", { at: ago(2 * HOUR), story: 2, branch: "feature/a-2-docs", lanes: [
    lane("docs", "red", 4, 0, { output: FAIL_LOG }), lane("unit", "green", 40, 0), lane("lib", "red", 141, 1, { output: "not ok 1 - A long doc is reported\n" })] }, { 0: FAIL_LOG });
  for (const [id, record] of [green("4000-green-a", 5, 1, 90), green("3000-green-b", 6, 1, 100)]) put(where, id, record);
  if (running) put(where, "7000-run", { at: ago(3 * MIN), pid: process.pid, story: 3, branch: "feature/a-3-search", lanes: [
    lane("unit", "green", 40, 0), lane("dashboard", "running", 0, 1, { startedAt: ago(80000) }), lane("docs", "waiting", 0, 2), lane("lib", "waiting", 0, 2)] },
  { 1: Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join("\n") + "\n" });
}
async function checks(t, { running = true, extra, storage = keyed() } = {}) {
  const { where } = sample(t);
  seed(where, { running });
  extra?.(where);
  const dashboard = await serve(t, where.main);
  const page = await openPage(t, dashboard, "/checks", { storage });
  await page.until(() => page.$("[data-check-row]"), 6000, "the Checks page with its rows");
  return { where, dashboard, page };
}
const row = (page, story) => page.$(`[data-checks] details[data-story="${story}"]`);
const earlier = (page) => page.$$("[data-earlier] [data-check-row]").map((el) => el.getAttribute("data-story") ?? el.getAttribute("data-branch"));
const toggle = (page, story) => row(page, story).querySelector("[data-row-toggle]").click();
const lines = (page) => page.$$("[data-log-line]").map((el) => Number(el.getAttribute("data-line")));
const clipboard = (page) => { const copied = []; page.doc.defaultView.navigator.clipboard = { writeText: async (text) => { copied.push(text); } }; return copied; };
const key = (page, el, name) => { const event = new (page.doc.defaultView.KeyboardEvent)("keydown", { bubbles: true, cancelable: true }); event.key = name; el.dispatchEvent(event); };
const reads = (page) => page.requests.filter((one) => one.method === "GET" && /^\/api\/checks\/[^/]+\/log\//.test(one.path)).map((one) => ({ path: one.path.split("?")[0], from: Number(/from=(\d+)/.exec(one.path)?.[1] ?? 0) }));

test("the running check stands open in Now with its parts and Stop; what ran before stands in Earlier, one row a story", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t);
  assert.equal(row(page, 3).getAttribute("data-result"), "running");
  assert.ok(row(page, 3).querySelector('[data-row-open] [data-control="stop-check"]'));
  assert.match(words(row(page, 3)), /1 of 4 done, now: dashboard/);
  assert.match(words(row(page, 3).querySelector("[data-passed]")), /1 passed, 2 to go/);
  row(page, 3).querySelector("[data-passed]").click();
  assert.match(words(row(page, 3).querySelector('[data-status="waiting"]')), /waits/);
  assert.deepEqual(earlier(page).sort(), ["1", "2"]);
  assert.match(words(row(page, 1)), /Cart/, "the story's short title");
  assert.match(words(row(page, 1)), /2 tries/);
});

test("an open failed row shows the failing test's lines and copies the command that runs its part again", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t, { running: false });
  toggle(page, 2);
  const open = () => row(page, 2).querySelector("[data-row-open]");
  assert.deepEqual([...open().querySelectorAll("[data-failed-part]")].map((el) => el.getAttribute("data-failed-part")), ["docs", "lib"]);
  assert.match(words(open()), /breaks the tax/);
  assert.match(words(open().querySelector("[data-passed]")), /1 passed/);
  const copied = clipboard(page);
  open().querySelector('[data-control="copy-command"]').click();
  await page.until(() => copied.length === 1, 6000, "the copy");
  assert.match(copied[0], /--lane docs$/);
  assert.equal(words(open().querySelector("[data-command]")), copied[0]);
});

test("the live log follows a running part from where it stopped, draws at most 200 lines, and stops asking when the part ends", { timeout: 120000 }, async (t) => {
  const { where, page } = await checks(t);
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-window]") && lines(page).length > 0, 6000, "the log window with lines");
  assert.ok(lines(page).length <= 200, `${lines(page).length} lines drawn`);
  assert.equal(lines(page).at(-1), 500, "the end of the log is shown");
  const file = path.join(where.dir, "checks", "7000-run.1.log");
  fs.appendFileSync(file, "line 501\nline 502\n");
  await page.untilAdvancing(() => lines(page).at(-1) === 502, 40, "the two new lines");
  const before = reads(page);
  assert.ok(before.every((one) => one.path === "/api/checks/7000-run/log/1"), "the running part's place in the record");
  assert.ok(before.length >= 2 && before.slice(1).every((one) => one.from > 0), "later reads go on from the place the last one gave");
  fs.appendFileSync(file, "line 503\n");
  const record = path.join(where.dir, "checks", "7000-run.json");
  const ended = JSON.parse(fs.readFileSync(record, "utf8"));
  fs.writeFileSync(record, JSON.stringify({ ...ended, lanes: ended.lanes.map((one) => (one.name === "dashboard" ? { ...one, status: "green", seconds: 95 } : one)) }));
  await page.untilAdvancing(() => lines(page).at(-1) === 503, 40, "the last line");
  await page.advance(10000);
  const after = reads(page).length;
  await page.advance(20000);
  assert.equal(reads(page).length, after, "a part that is not running is not asked again");
});

test("the log window finds text, moves between the failures, copies the log, and draws a log line as text", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t, { running: false });
  toggle(page, 2);
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-window]") && lines(page).length === 6, 6000, "the six lines of the log");
  assert.deepEqual(page.$$("[data-log-line][data-failure]").map((el) => Number(el.getAttribute("data-line"))), [2, 5], "a failed test's line is marked");
  assert.equal(page.$("[data-log] img"), null, "a line with markup stays text");
  assert.match(words(page.$("[data-log]")), /<img src=x onerror=alert\(1\)>/);
  type(page, page.$("input[data-find]"), "tax");
  assert.deepEqual(page.$$("[data-log-line][data-match]").map((el) => Number(el.getAttribute("data-line"))), [2]);
  type(page, page.$("input[data-find]"), "");
  page.$('[data-control="next-failure"]').click();
  assert.match(words(page.$("[data-log-status]")), /Failure 1 of 2, line 2 of 6/);
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-log-line][data-current]").getAttribute("data-line"), "5");
  page.$('[data-control="prev-failure"]').click();
  assert.equal(page.$("[data-log-line][data-current]").getAttribute("data-line"), "2");
  const copied = clipboard(page);
  page.$('[data-log-window] [data-control="copy-log"]').click();
  await page.until(() => copied.length === 1, 6000, "the copy");
  assert.equal(copied[0], FAIL_LOG, "the whole log, as written");
  key(page, page.$("[data-log-window]"), "Escape");
  await page.until(() => !page.$("[data-log-window]"), 6000, "Escape to close");
});

test("Stop asks first; the question can be turned down; yes sends the stop; without the key Stop is off and says why", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t);
  page.$('[data-control="stop-check"]').click();
  assert.match(words(row(page, 3)), /Stop this check\?/);
  assert.deepEqual(page.writes(), [], "nothing is sent before the answer");
  page.$("[data-cancel]").click();
  assert.equal(page.$("[data-confirm]"), null);
  assert.deepEqual(page.writes(), []);
  page.$('[data-control="stop-check"]').click();
  page.$("[data-confirm]").click();
  await page.until(() => page.writes().length === 1, 6000, "the stop");
  assert.deepEqual([page.writes()[0].method, page.writes()[0].path], ["POST", "/api/checks/7000-run/stop"]);
  const look = (await checks(t, { storage: new Map() })).page;
  assert.equal(look.$('[data-control="stop-check"]').hasAttribute("disabled"), true);
  assert.match(words(look.$("[data-why]")), /only look/i);
  look.$('[data-control="stop-check"]').click();
  assert.equal(look.$("[data-confirm]"), null);
  assert.deepEqual(look.writes(), []);
});

test("search and Failed narrow the rows; the part that fails most opens the list and goes back to the days", { timeout: 120000 }, async (t) => {
  const often = (where) => { for (let n = 0; n < 10; n += 1) put(where, `often-${n}`, { at: ago(8 * HOUR), branch: "feature/often", lanes: [lane("docs", n < 4 ? "red" : "green", 1, 0)] }); };
  const { page } = await checks(t, { running: false, extra: often });
  type(page, page.$("input[data-search]"), "cart");
  assert.deepEqual(earlier(page), ["1"], "a word of the story's title");
  type(page, page.$("input[data-search]"), "");
  page.$('[data-checks-tab="failed"]').click();
  assert.ok(!earlier(page).includes("1"), "a story that passed is not among the failed");
  assert.ok(earlier(page).includes("2"));
  page.$('[data-checks-tab="all"]').click();
  page.$('[data-control="fail-often"]').click();
  assert.match(words(page.$('[data-often-part="docs"]')), /5 of 13 failed/);
  page.$("[data-often-back]").click();
  assert.equal(page.$("[data-often-part]"), null);
  assert.ok(page.$("[data-earlier]"));
});

test("Checks has its own address at /checks: the menu leads to it, it needs no key, the alias stays", { timeout: 120000 }, async (t) => {
  const { dashboard, page } = await checks(t);
  const item = page.$('[data-menu] [data-menu-item="checks"]');
  assert.equal(item.getAttribute("href"), "/checks");
  assert.equal(item.getAttribute("aria-current"), "page");
  assert.equal(words(page.$('[data-menu] [data-count="running"]')), "1 running");
  const answer = await ask(dashboard, "/checks");
  assert.equal(answer.status, 200);
  assert.match(answer.body, /<div[^>]*\sid="app"[^>]*\sdata-project=/);
  assert.match(answer.body, /<a[^>]*data-menu-item="checks"[^>]*href="\/checks"/);
  assert.equal(lib("dashboard", "routes.js").rightOf("GET", "/checks"), "read");
  assert.equal((await ask(dashboard, "/checks", { host: "evil.example:80" })).status, 403);
  assert.equal((await ask(dashboard, "/new/checks")).status, 200, "the former address remains an alias");
});

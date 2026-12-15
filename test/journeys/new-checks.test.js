// Journey new-checks, part 6 of docs/specs/new-dashboard.md (#942, values 9, 10, 13; data spec value 4; pictures dash-20..23): the Checks page at
// /new/checks, the runs left, one run right, opened on the running one, else the newest failure; the parts in the order they run (together side
// by side) with their usual time; the failed part's decisive line; the live log (at most 200 lines drawn, find, next failure, copy); the command that
// runs the failed parts again to copy; Stop asks first; "Parts that fail often". A real server with hand-written records in <state>/checks/ and
// the page's built file in a page without a browser (test/helpers/new-page.js). Old /runs stays until #943.
//
// THE HOOKS the tests read (the builder gives the page these `data-` names; a visible word is read as a person reads it):
//   page     [data-checks]; [data-menu] [data-menu-item="checks"] leads to /new/checks and is aria-current="page"; [data-count="running"] "1 running"
//   list     [data-checks-group="running|earlier"] > [data-run="<run id>"] (data-result = running | failed | passed | stopped; aria-current="true" on
//            the open one; its text holds the story's short title or the branch); input[data-search]; [data-checks-tab="all|failed"] (aria-pressed)
//   detail   [data-run-detail="<run id>"] with [data-run-title]; [data-part-group] (parts that run together) > [data-part="<name>"] (data-status; its
//            text the time: "0:40", a running one "1:20 / ~1:35", "waits"); [data-part-usual] the usual time of a part; [data-failed] > [data-failed-part="<name>"]
//            with [data-failed-line] (the decisive line, first); [data-command] the command text; the controls (data-control): copy-command, full-log,
//            stop-check, fail-often, and [data-often] > [data-often-part="<name>"] ("2 of 3", the usual time), [data-often-back]
//   log      [data-control="full-log"] opens [data-log-window] (role=dialog) with input[data-find], [data-log] > [data-log-line] (data-line = its place
//            in the log, 1 up; data-failure on a failed test's line; data-match on a line the find matches; data-current on the failure shown),
//            [data-log-status] ("Failure 1 of 2, line 2 of 6"), controls copy-log, prev-failure, next-failure; Escape closes
//   dialog   [data-dialog] with [data-confirm] and [data-cancel] (a question before a stop); [data-why] why the controls are off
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
/** Earlier: one failed run of story 2 (parts docs and unit together, then lib) and two whole green runs of story 1 (they give the usual times);
 *  running: story 3, unit passed, dashboard runs, docs and lib wait and run together; the lane's log: 500 lines */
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
  const page = await openPage(t, dashboard, "/new/checks", { storage });
  await page.until(() => page.$("[data-checks]") && page.$("[data-run-detail]"), 6000, "the Checks page with a run open");
  return { where, dashboard, page };
}
const runs = (page, group) => page.$$(`${group ? `[data-checks-group="${group}"] ` : ""}[data-run]`).map((el) => el.getAttribute("data-run"));
const open = (page) => page.$("[data-run-detail]")?.getAttribute("data-run-detail");
const lines = (page) => page.$$("[data-log-line]").map((el) => Number(el.getAttribute("data-line")));
const clipboard = (page, refuse) => { const copied = []; page.doc.defaultView.navigator.clipboard = { writeText: async (text) => { if (refuse) throw new Error("denied"); copied.push(text); } }; return copied; };
const key = (page, el, name) => { const event = new (page.doc.defaultView.KeyboardEvent)("keydown", { bubbles: true, cancelable: true }); event.key = name; el.dispatchEvent(event); };
const reads = (page) => page.requests.filter((one) => one.method === "GET" && /^\/api\/checks\/[^/]+\/log\//.test(one.path)).map((one) => ({ path: one.path.split("?")[0], from: Number(/from=(\d+)/.exec(one.path)?.[1] ?? 0) }));

test("opens on the running run: the runs left (running, then earlier, newest first), the parts in order with those that run together side by side and their usual time", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t);
  assert.equal(open(page), "7000-run", "opened on the running one");
  assert.deepEqual(runs(page, "running"), ["7000-run"]);
  assert.deepEqual(runs(page, "earlier"), ["5000-failed", "4000-green-a", "3000-green-b"]);
  assert.equal(page.$('[data-run="7000-run"]').getAttribute("aria-current"), "true");
  assert.equal(page.$('[data-run="5000-failed"]').getAttribute("data-result"), "failed");
  assert.match(words(page.$('[data-run="4000-green-a"]')), /Cart/, "the story's short title");
  const groups = page.$$("[data-part-group]").map((group) => [...group.querySelectorAll("[data-part]")].map((el) => el.getAttribute("data-part")));
  assert.deepEqual(groups, [["unit"], ["dashboard"], ["docs", "lib"]], "in the order they run; docs and lib run together");
  assert.match(words(page.$('[data-part="unit"]')), /0:40/);
  assert.match(words(page.$('[data-part="dashboard"]')), /1:20 \/ ~1:35/, "elapsed and the usual time of the running part");
  assert.match(words(page.$('[data-part="docs"]')), /waits/);
  assert.match(words(page.$("[data-control=\"stop-check\"]")), /Stop/);
});

test("with nothing running the newest failure is open; one that passed or a click on another run opens that one", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t, { running: false, extra: (where) => put(where, "6000-newest-green", green("x", 1, 1, 95)[1]) });
  assert.deepEqual(runs(page, "running"), [], "no running group");
  assert.equal(runs(page)[0], "6000-newest-green", "the newest run is first");
  assert.equal(open(page), "5000-failed", "but the newest failure is open");
  page.$('[data-run="4000-green-a"]').click();
  assert.equal(open(page), "4000-green-a");
  assert.equal(page.$("[data-command]"), null, "a run that passed has nothing to run again");
  assert.equal(page.$('[data-control="copy-command"]'), null);
});

test("a failed run names the failed parts and puts the decisive line first; the command to run them again is shown and copied, and only for the failed ones", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t, { running: false });
  assert.deepEqual(page.$$("[data-failed-part]").map((el) => el.getAttribute("data-failed-part")), ["docs", "lib"]);
  assert.match(words(page.$('[data-failed-part="docs"] [data-failed-line]')), /breaks the tax/, "the decisive line, not the whole log");
  assert.deepEqual(page.$$("[data-part]").map((el) => el.getAttribute("data-part")), ["docs", "unit", "lib"], "in the order they ran");
  assert.equal(page.$('[data-part="docs"]').getAttribute("data-status"), "red");
  const copied = clipboard(page);
  page.$('[data-control="copy-command"]').click();
  await page.until(() => copied.length === 1, 6000, "the copy");
  assert.match(copied[0], /^trickster check\b/);
  assert.match(copied[0], /docs/);
  assert.match(copied[0], /lib/);
  assert.doesNotMatch(copied[0], /unit/, "the part that passed is not run again");
  assert.equal(words(page.$("[data-command]")), copied[0], "the shown command is the one copied");
  const refused = clipboard(page, true);
  page.$('[data-control="copy-command"]').click();
  await page.until(() => /did not allow/i.test(words(page.$("[data-run-detail]"))), 6000, "the line that says copying was refused");
  assert.deepEqual(refused, []);
  assert.equal(words(page.$("[data-command]")), copied[0], "the command stays to copy by hand");
});

test("the live log follows a running part from where it stopped, draws at most 200 lines, and stops asking when the part ends", { timeout: 120000 }, async (t) => {
  const { where, page } = await checks(t);
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-window]") && lines(page).length > 0, 6000, "the log window with lines");
  assert.ok(lines(page).length <= 200, `${lines(page).length} lines drawn`);
  assert.equal(lines(page).at(-1), 500, "the end of the log is shown");
  assert.match(words(page.$$("[data-log-line]").at(-1)), /line 500/);
  const file = path.join(where.dir, "checks", "7000-run.1.log");
  fs.appendFileSync(file, "line 501\nline 502\n");
  await page.untilAdvancing(() => lines(page).at(-1) === 502, 40, "the two new lines");
  assert.ok(lines(page).length <= 200);
  const before = reads(page);
  assert.ok(before.every((one) => one.path === "/api/checks/7000-run/log/1"), "the running part's place in the record");
  assert.ok(before.length >= 2 && before.slice(1).every((one) => one.from > 0), "later reads go on from the place the last one gave, never from 0 again");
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
  page.$('[data-control="full-log"]').click();
  await page.until(() => page.$("[data-log-window]") && lines(page).length === 6, 6000, "the six lines of the log");
  assert.deepEqual(page.$$("[data-log-line][data-failure]").map((el) => Number(el.getAttribute("data-line"))), [2, 5], "a failed test's line is marked");
  assert.equal(page.$("[data-log] img"), null, "a line with markup stays text");
  assert.match(words(page.$("[data-log]")), /<img src=x onerror=alert\(1\)>/);
  type(page, page.$("input[data-find]"), "tax");
  assert.deepEqual(page.$$("[data-log-line][data-match]").map((el) => Number(el.getAttribute("data-line"))), [2]);
  type(page, page.$("input[data-find]"), "");
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-log-line][data-current]").getAttribute("data-line"), "2");
  assert.match(words(page.$("[data-log-status]")), /Failure 1 of 2, line 2 of 6/);
  page.$('[data-control="next-failure"]').click();
  assert.equal(page.$("[data-log-line][data-current]").getAttribute("data-line"), "5");
  assert.match(words(page.$("[data-log-status]")), /Failure 2 of 2/);
  page.$('[data-control="prev-failure"]').click();
  assert.equal(page.$("[data-log-line][data-current]").getAttribute("data-line"), "2");
  const copied = clipboard(page);
  page.$('[data-control="copy-log"]').click();
  await page.until(() => copied.length === 1, 6000, "the copy");
  assert.equal(copied[0], FAIL_LOG, "the whole log, as written");
  key(page, page.$("[data-log-window]"), "Escape");
  await page.until(() => !page.$("[data-log-window]"), 6000, "Escape to close");
});

test("Stop asks first; the question can be turned down; yes sends the stop; a run that is over has no Stop; without the key Stop is off and says why", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t);
  page.$('[data-control="stop-check"]').click();
  assert.match(words(page.$("[data-dialog]")), /Stop this check\?/);
  assert.deepEqual(page.writes(), [], "nothing is sent before the answer");
  page.$("[data-dialog] [data-cancel]").click();
  assert.equal(page.$("[data-dialog]"), null);
  assert.deepEqual(page.writes(), []);
  page.$('[data-control="stop-check"]').click();
  page.$("[data-dialog] [data-confirm]").click();
  await page.until(() => page.writes().length === 1, 6000, "the stop");
  assert.deepEqual([page.writes()[0].method, page.writes()[0].path], ["POST", "/api/checks/7000-run/stop"]);
  page.$('[data-run="5000-failed"]').click();
  assert.equal(page.$('[data-control="stop-check"]'), null, "a finished run cannot be stopped");
  const look = (await checks(t, { storage: new Map() })).page;
  assert.equal(look.$('[data-control="stop-check"]').hasAttribute("disabled"), true);
  assert.match(words(look.$("[data-why]")), /only look/i);
  look.$('[data-control="stop-check"]').click();
  assert.equal(look.$("[data-dialog]"), null);
  assert.deepEqual(look.writes(), []);
});

test("search and Failed narrow the runs; Parts that fail often counts each part's failures over the runs and goes back to the check", { timeout: 120000 }, async (t) => {
  const { page } = await checks(t, { running: false });
  type(page, page.$("input[data-search]"), "cart");
  assert.deepEqual(runs(page), ["4000-green-a", "3000-green-b"], "a word of the story's title");
  type(page, page.$("input[data-search]"), "");
  page.$('[data-checks-tab="failed"]').click();
  assert.deepEqual(runs(page), ["5000-failed"], "only the runs that failed");
  page.$('[data-checks-tab="all"]').click();
  page.$('[data-control="fail-often"]').click();
  await page.until(() => page.$("[data-often]"), 6000, "the second view");
  assert.match(words(page.$('[data-often-part="docs"]')), /1 of 3/, "docs failed in 1 of the 3 runs it ran in");
  assert.match(words(page.$('[data-often-part="lib"]')), /1 of 3/);
  assert.match(words(page.$('[data-often-part="unit"]')), /0 of 3/);
  assert.match(words(page.$('[data-often-part="dashboard"]')), /1:35/, "with its usual time");
  page.$("[data-often-back]").click();
  assert.equal(page.$("[data-often]"), null);
  assert.equal(open(page), "5000-failed", "back to the run that was open");
});

test("Checks has its own address beside the old pages: the menu leads to it, it needs no key, /runs stays", { timeout: 120000 }, async (t) => {
  const { dashboard, page } = await checks(t);
  const item = page.$('[data-menu] [data-menu-item="checks"]');
  assert.equal(item.getAttribute("href"), "/new/checks");
  assert.equal(item.getAttribute("aria-current"), "page");
  assert.equal(words(page.$('[data-menu] [data-count="running"]')), "1 running");
  const answer = await ask(dashboard, "/new/checks");
  assert.equal(answer.status, 200);
  assert.match(answer.body, /<div[^>]*\sid="app"[^>]*\sdata-project=/);
  assert.match(answer.body, /<a[^>]*data-menu-item="checks"[^>]*href="\/new\/checks"/);
  assert.equal(lib("dashboard", "routes.js").rightOf("GET", "/new/checks"), "read");
  assert.equal((await ask(dashboard, "/new/checks", { host: "evil.example:80" })).status, 403);
  assert.equal((await ask(dashboard, "/runs")).status, 200, "the old page stays until the finish");
});

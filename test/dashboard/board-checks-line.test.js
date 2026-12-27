// Journey board-checks-line (docs/specs/board-agents-checks.md "Checks" and "Contract", #965). Part 3. A fake gh, never the network.
const { world, github, pr, poll, ago, words, stateOf, open, need, section, EVIL, building, red, running, summary, rowOf, links } = require("../helpers/board-live-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const CHECKS = '[data-section="checks"]';
const rows = (page) => page.$$(`${CHECKS} [data-check]`);
const ids = (page) => rows(page).map((el) => Number(links(el)[0]?.getAttribute("href").split("/").pop() ?? 0));
const green = (w, name, branch, more = {}) => w.check(name, { branch, at: ago(0), ...more });
const openRow = (el) => { if (!el.hasAttribute("open")) el.querySelector("summary").click(); }; // the first row is open by itself
const outside = (page, start) => page.$$("a").filter((a) => String(a.getAttribute("href")).startsWith(start));
// done-section.md value 8: the same poll also reads main's runs (`gh run list`); a log read is `run view --log-failed`
const logReads = (gh) => gh.calls().filter((args) => args.includes("--log-failed"));
const mainReads = (gh) => gh.calls().filter((args) => args[0] === "run" && args[1] === "list" && args.includes("--branch")); // one a round

test("part 3: red stands first until a newer run of the branch starts; a red branch of no open story is left out, however many runs came after", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const bad = building(w, "Red story", "feature/bad"), busy = building(w, "Running story", "feature/busy"), over = w.add("Finished story");
  w.patch(over, { link: { branch: "feature/over" } });
  w.finish(over);
  red(w, "bad", "feature/bad", { story: bad, at: ago(10) });
  red(w, "gone", "feature/gone", { at: ago(5) });
  red(w, "over", "feature/over", { story: over, at: ago(5) });
  running(w, "busy", "feature/busy", { story: busy });
  for (let i = 0; i < 12; i += 1) green(w, `ok${i}`, "feature/other");
  const dashboard = await w.server();
  assert.deepEqual((await stateOf(dashboard)).boardChecks?.map((one) => one.branch), ["feature/bad", "feature/busy"]);
  const page = await open(t, dashboard);
  await section(page, "checks", "[data-check]");
  assert.deepEqual(ids(page), [bad, busy], "red first, then the newest");
  assert.match(summary(page, "checks"), /1 red, 1 running/);
  page.close();
  running(w, "again", "feature/bad", { story: bad, at: ago(0) });
  const after = (await stateOf(dashboard)).boardChecks;
  assert.deepEqual(after.map((one) => one.branch).sort(), ["feature/bad", "feature/busy"]);
  assert.ok(after.every((one) => one.lanes === undefined ? one.parts.every((part) => part.status !== "red") : one.lanes.every((part) => part.status !== "red")), "the red run is replaced");
});

test("part 3: with nothing running or red the header says All green and how many passed today, with no row", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const last = building(w, "Last passed", "feature/last");
  for (const name of ["one", "two"]) green(w, name, "feature/other");
  green(w, "three", "feature/last", { story: last, at: ago(0) });
  const page = await open(t, await w.server());
  await page.until(() => /All green/.test(summary(page, "checks")), 6000, "All green");
  assert.match(summary(page, "checks"), /3 passed today/);
  assert.match(summary(page, "checks"), /Last passed/);
  assert.deepEqual(rows(page), []);
});

const RUN = "https://github.com/o/shop/actions/runs/";
const LOG = "check\tunit\t2026-01-01T00:00:00Z not ok 1 - cart total\ncheck\tunit\t2026-01-01T00:00:00Z   expected 3\n";

test("part 3: GitHub's running and red checks join the list by PR or branch, a failed log is read once and never on a redraw", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const broken = w.add("Broken on GitHub"), moving = w.add("Running on GitHub"), fine = w.add("Passed on GitHub");
  w.patch(broken, { link: { branch: "feature/broken", pr: 61 } });
  w.patch(moving, { link: { branch: "feature/moving" } });
  w.patch(fine, { link: { branch: "feature/fine", pr: 63 } });
  const gh = github(t, w, [pr(61, "feature/broken", [["lint", "SUCCESS"], ["unit", "FAILURE"]]), pr(62, "feature/moving", [["unit", ""]]), pr(63, "feature/fine", [["unit", "SUCCESS"]])], LOG);
  const dashboard = await w.server();
  const got = await poll(async () => { const s = await stateOf(dashboard); return s.prChecks?.rows.find((one) => one.pr === 61)?.lines && s.prChecks; }, "prChecks with the failed lines");
  assert.equal(got.failed, false);
  assert.deepEqual(got.rows.map((one) => [one.pr, one.story]).sort(), [[61, broken], [62, moving], [63, fine]], "running, red and the passed pull request");
  assert.equal(got.rows.find((one) => one.pr === 63).state, "green");
  const bad = got.rows.find((one) => one.pr === 61);
  assert.equal(bad.failed, "unit");
  assert.match(JSON.stringify(bad.lines), /not ok 1 - cart total/);
  assert.deepEqual(bad.parts.map((part) => part.name), ["lint", "unit"]);
  assert.ok(bad.url.startsWith(RUN));
  const page = await open(t, dashboard);
  await section(page, "checks", "[data-check]");
  assert.deepEqual(ids(page), [broken, moving, fine], "red, running, passed");
  openRow(rowOf(page, `${CHECKS} [data-check]`, broken));
  await page.until(() => outside(page, RUN).length, 6000, "Open on GitHub");
  await page.until(() => words(need(page, CHECKS)).includes("not ok 1 - cart total"), 6000, "the failing lines");
  w.add("something changes");
  await stateOf(dashboard);
  await stateOf(dashboard);
  assert.equal(logReads(gh).length, 1, "one read a red check");
  assert.equal(mainReads(gh).length, 1, "one read of main's runs, none on a redraw");
  assert.ok(gh.calls().find((args) => args[0] === "pr")?.join(" ").includes("files"), "the changed files come in the same read");
});

test("the red row opens by itself and a click on its bars closes it for good; title and number are its only links; a passed one opens to its checks", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const broken = w.add("Broken on GitHub"), fine = w.add("Passed on GitHub");
  w.patch(broken, { link: { branch: "feature/broken", pr: 61 } });
  w.patch(fine, { link: { branch: "feature/fine", pr: 63 } });
  github(t, w, [pr(63, "feature/fine", [["unit", "SUCCESS"]]), pr(61, "feature/broken", [["unit", "FAILURE"]])], LOG);
  const dashboard = await w.server(), storage = new Map();
  await poll(async () => (await stateOf(dashboard)).prChecks?.rows.length === 2, "both pull requests");
  const page = await open(t, dashboard, { storage });
  await section(page, "checks", "[data-check]");
  const row = (on, id) => rowOf(on, `${CHECKS} [data-check]`, id);
  await page.until(() => row(page, broken).hasAttribute("open"), 6000, "the red row open");
  assert.deepEqual(ids(page), [broken, fine], "the passed one below");
  assert.equal(row(page, fine).hasAttribute("open"), false);
  assert.match(summary(page, "checks"), /1 red, 1 passed/);
  assert.deepEqual(row(page, broken).querySelector("summary").querySelectorAll("a").map(words), ["Broken on GitHub", `#${broken}`]);
  assert.match(words(row(page, fine)), /1 passed/);
  openRow(row(page, fine));
  await page.until(() => /Passed in /.test(words(row(page, fine))) && /Open on GitHub/.test(words(row(page, fine))), 6000, "the passed check");
  row(page, fine).querySelector(".segs").click();
  await page.until(() => !row(page, fine).hasAttribute("open"), 6000, "closed by its bars");
  openRow(row(page, broken));
  row(page, broken).querySelector(".segs").click();
  await page.until(() => !row(page, broken).hasAttribute("open"), 6000, "closed");
  page.close();
  const again = await open(t, dashboard, { storage });
  await section(again, "checks", "[data-check]");
  assert.equal(row(again, broken).hasAttribute("open"), false, "a closed row stays closed");
});

test("opening a second check leaves the first open, so nothing above it moves; both stay open over a reload (#1316)", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const first = building(w, "First red", "feature/first"), second = building(w, "Second red", "feature/second");
  red(w, "one", "feature/first", { story: first, at: ago(0) });
  red(w, "two", "feature/second", { story: second, at: ago(5) });
  const dashboard = await w.server(), storage = new Map();
  const page = await open(t, dashboard, { storage });
  await section(page, "checks", "[data-check]");
  const row = (on, id) => rowOf(on, `${CHECKS} [data-check]`, id);
  await page.until(() => row(page, first).hasAttribute("open"), 6000, "the first red row opens by itself");
  row(page, second).querySelector("summary").click();
  await page.until(() => row(page, second).hasAttribute("open"), 6000, "the second opens");
  assert.equal(row(page, first).hasAttribute("open"), true, "the first stays open");
  assert.deepEqual(ids(page), [first, second]);
  page.close();
  const again = await open(t, dashboard, { storage });
  await section(again, "checks", "[data-check]");
  await again.until(() => row(again, second).hasAttribute("open") && row(again, first).hasAttribute("open"), 6000, "both kept");
  row(again, second).querySelector("summary").click();
  await again.until(() => !row(again, second).hasAttribute("open"), 6000, "the second closes");
  assert.equal(row(again, first).hasAttribute("open"), true);
});

test("part 3: a foreign address is no link and a check's name is text", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const own = w.add("Own address"), foreign = w.add("Foreign address");
  w.patch(own, { link: { branch: "feature/own", pr: 1 } });
  w.patch(foreign, { link: { branch: "feature/foreign", pr: 2 } });
  const bad = pr(2, "feature/foreign", [[EVIL, "FAILURE"]]);
  bad.statusCheckRollup[0].detailsUrl = "https://github.com.evil.example/o/shop/actions/runs/2/job/20";
  github(t, w, [pr(1, "feature/own", [["unit", "FAILURE"]]), bad]);
  const dashboard = await w.server();
  await poll(async () => (await stateOf(dashboard)).prChecks?.rows.length === 2, "both red checks");
  const page = await open(t, dashboard);
  await section(page, "checks", "[data-check]");
  openRow(rowOf(page, `${CHECKS} [data-check]`, own));
  await page.until(() => outside(page, RUN).length, 6000, "the GitHub address is a link");
  openRow(rowOf(page, `${CHECKS} [data-check]`, foreign));
  await page.until(() => words(need(page, CHECKS)).includes(EVIL), 6000, "the name as text");
  assert.deepEqual(outside(page, "https://github.com.evil.example"), []);
  assert.equal(page.$(`${CHECKS} img`), null);
});

test("part 3: without GitHub there is no prChecks and this PC's check shows; when GitHub cannot be read the rows stay and Checks says since when", { timeout: 120000 }, async (t) => {
  const local = world(t);
  red(local, "main-red", "main");
  const plain = await local.server();
  const state = await stateOf(plain);
  assert.equal(state.boardChecks?.length, 1);
  assert.equal(state.prChecks, undefined);
  const w = world(t);
  const broken = w.add("Broken on GitHub");
  w.patch(broken, { link: { branch: "feature/broken", pr: 61 } });
  const gh = github(t, w, [pr(61, "feature/broken", [["unit", "FAILURE"]])]);
  const dashboard = await w.server({ prsEveryMs: 200, now: Date.now });
  await poll(async () => (await stateOf(dashboard)).prChecks?.rows.length, "the first read");
  const page = await open(t, dashboard);
  await section(page, "checks", "[data-check]");
  assert.doesNotMatch(summary(page, "checks"), /GitHub not read/);
  gh.down();
  await poll(async () => (await stateOf(dashboard)).prChecks?.failed, "a failed read");
  assert.equal((await stateOf(dashboard)).prChecks.rows.length, 1, "what was shown stays");
  await page.untilAdvancing(() => /GitHub not read since \d\d:\d\d/.test(summary(page, "checks")), 40, "not read since"); // the page reads again on its own clock
});

test("part 3: of two red parts the one outside the required checks is named, read and shown; a required one only when it is the only red", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: { prGate: { requiredChecks: ["all green"] } } });
  const both = w.add("Summary and unit red"), alone = w.add("Only the summary red");
  w.patch(both, { link: { branch: "feature/both", pr: 61 } });
  w.patch(alone, { link: { branch: "feature/alone", pr: 62 } });
  const newer = pr(62, "feature/alone", [["all green", "FAILURE"], ["unit", "SUCCESS"]]);
  for (const check of newer.statusCheckRollup) check.startedAt = ago(4); // the other red row stands first and opens by itself: its lines and pressed part are on the page too
  const gh = github(t, w, [pr(61, "feature/both", [["all green", "FAILURE"], ["unit", "FAILURE"]]), newer], LOG);
  const dashboard = await w.server();
  const rows = await poll(async () => { const got = (await stateOf(dashboard)).prChecks?.rows; return got?.length === 2 && got.every((one) => one.lines) && got; }, "both rows with lines");
  const of = (number) => rows.find((one) => one.pr === number);
  assert.deepEqual([of(61).failed, of(62).failed], ["unit", "all green"]);
  assert.ok(of(61).url.endsWith("/job/611"), of(61).url);
  assert.deepEqual(logReads(gh).map((args) => args[args.indexOf("--job") + 1]).sort(), ["611", "620"]);
  const page = await open(t, dashboard);
  await section(page, "checks", "[data-check]");
  const row = () => rowOf(page, `${CHECKS} [data-check]`, both); // this row's only: rows stand open beside each other (#1316)
  openRow(row());
  await page.until(() => words(row()).includes("not ok 1 - cart total"), 6000, "the lines of the named part");
  assert.equal(row().querySelector('[data-lane][aria-pressed="true"]').getAttribute("data-lane"), "unit");
});

test("part 3: lines that could not be read offer Try again, which reads them again", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const broken = w.add("Broken on GitHub");
  w.patch(broken, { link: { branch: "feature/broken", pr: 61 } });
  github(t, w, [pr(61, "feature/broken", [["unit", "FAILURE"]])], null); // no log yet: the log read fails
  const dashboard = await w.server();
  await poll(async () => (await stateOf(dashboard)).prChecks?.rows[0]?.lines === null, "a failed log read");
  const page = await open(t, dashboard);
  await section(page, "checks", "[data-check]");
  openRow(rowOf(page, `${CHECKS} [data-check]`, broken));
  const again = () => page.$$(`${CHECKS} button`).find((one) => words(one) === "Try again");
  await page.until(again, 6000, "Try again");
  require("node:fs").writeFileSync(require("node:path").join(w.dir, "fake gh", "log.txt"), LOG);
  again().click();
  await page.until(() => words(need(page, CHECKS)).includes("not ok 1 - cart total"), 6000, "the lines after Try again");
  assert.equal(again(), undefined);
});

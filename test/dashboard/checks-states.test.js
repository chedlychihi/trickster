// The open row of the Checks page in every state of a run (docs/specs/story-window-checks.md, values 13 to 15, #1186): PC and GitHub,
// running, waiting and ended, with and without parts and an address. A PC record without parts never counts as running. Hooks: test/helpers/checks-page.js.
const H = require("../helpers/checks-page");
const test = require("node:test");
const assert = require("node:assert/strict");

const { ago, words, run, lanes, poll, github, world, serve, checksPage, reads } = H;
const part = (name, status, extra = {}) => ({ name, status, seconds: 3, ...extra });
const story = (w, title) => { const id = w.add(title); w.move(id, "building", { branch: `feature/s${id}` }); return id; };
const tried = (w, name, id, at, list, more = {}) => w.check(name, { at, story: id, branch: `feature/s${id}`, lanes: list, ...more });

test("an opened row of each state of a run says what it is, keeps the red it knows, and has its link or Stop", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = {};
  for (const name of ["ghRunning", "ghRed", "ghForeign", "ghEmpty", "pcRed", "pcWaits", "pcOlder"]) ids[name] = story(w, name);
  const on = (name, n, more = {}) => ({ headBranch: `feature/s${ids[name]}`, headSha: H.sha(n), event: "pull_request", ...more });
  const runs = [run(1, null, 3, on("ghRunning", 1)), run(2, "failure", 30, on("ghRed", 2)), run(3, null, 2, on("ghRed", 3)),
    run(4, null, 3, on("ghForeign", 4, { url: "https://evil.example/run" })), run(5, "cancelled", 3, on("ghEmpty", 5)), run(6, "success", 1, on("pcOlder", 6))];
  const running = (name, list) => tried(w, name, ids[name], ago(5), list, { pid: process.pid });
  running("pcRed", [part("unit", "red"), part("docs", "running", { startedAt: ago(1) })]);
  running("pcWaits", [part("unit", "red"), part("docs", "waiting")]);
  running("pcOlder", [part("docs", "running", { startedAt: ago(1) })]);
  github(t, w, runs, { 2: lanes(2, [["journeys", "failure"]]) });
  const dashboard = await serve(w);
  const page = await checksPage(t, dashboard);
  const row = (name) => page.$(`[data-story="${ids[name]}"][data-result]`);
  await reads(page, () => ["ghRunning", "ghRed", "ghForeign", "pcRed"].every((name) => row(name)?.getAttribute("data-result") === "running")
    && row("ghEmpty"), "the rows");

  // [state, says, never says, part named red, link to the run, Stop]
  const table = [
    ["ghRunning", /Running on GitHub/, /No part ran/, null, 1, false],
    ["ghRed", /Running on GitHub/, /No part ran/, "journeys", 3, false],
    ["ghForeign", /Running on GitHub/, /No part ran/, null, null, false],
    ["ghEmpty", /No part ran to an end/, /Running/, null, 5, false],
    ["pcRed", /unit/, /No part ran/, "unit", null, true],
    ["pcWaits", /unit/, /No part ran/, "unit", null, true],
    ["pcOlder", /Running docs/, /No part ran/, null, null, true],
  ];
  const wrong = [];
  for (const [name, says, never, red, link, stop] of table) {
    const content = () => row(name)?.querySelector("[data-row-open]");
    if (!content()) row(name).querySelector("[data-row-toggle]").click();
    await poll(() => content(), 6000);
    const said = words(content());
    if (!says.test(said)) wrong.push(`${name}: not ${says} in "${said}"`);
    if (never.test(said)) wrong.push(`${name}: ${never} in "${said}"`);
    if (red && !content().querySelector(`[data-failed-part="${red}"]`)) wrong.push(`${name}: red part ${red} is hidden`);
    const hrefs = [...content().querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    if (link && !hrefs.includes(`${H.RUN}${link}`)) wrong.push(`${name}: no link to run ${link}: ${hrefs}`);
    if (hrefs.some((href) => href.includes("evil"))) wrong.push(`${name}: a foreign link`);
    if (Boolean(content().querySelector('[data-control="stop-check"]')) !== stop) wrong.push(`${name}: Stop ${stop ? "is missing" : "is shown"}`);
  }
  assert.deepEqual(wrong, []);
  // #1305: the failed part's button says where it leads, and a running row names what failed
  row("ghRed").querySelector("[data-row-toggle]").click();
  await poll(() => row("ghRed").querySelector("[data-row-open]"), 6000);
  assert.match(words(row("ghRed").querySelector("[data-row-open]")), /Open on GitHub.*Open the failed run/);
  assert.match(words(row("pcRed")), /of 2 done, failed: unit, now: docs/);
});

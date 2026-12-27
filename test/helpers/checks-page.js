// The Checks page tools (docs/specs/story-window-checks.md, #1186) and a fake `gh` of runs, over story-window-checks.js. The fake
// answers `pr list`, `run list [--branch] [--limit]`, `run view <id> --json jobs` and `run view --job <id> --log-failed`; its run and
// job shapes are those of the Done section's fake (done-sample.js, #1194).
//   THE HOOKS the page tests read (the spec names none: the builder gives the page these, all under [data-checks]):
//   now       [data-now]; a row [data-now-row] with data-story="<id>" or data-branch="<name>"; all green: [data-all-green]
//   earlier   [data-earlier] > [data-group] with [data-group-head]; a row [data-check-row] with data-story or data-branch and
//             data-result="passed|failed|stopped"; [data-row-toggle] opens it, its content is [data-row-open]; [data-more] "n more";
//             [data-older] "Older days"; the last line [data-often]
//   open row  [data-try] buttons (the last is chosen), [data-failed-part="<name>"], [data-passed] "n passed", [data-command]
//   others    [data-github-note]; [data-checks-tab="failed"], [data-search], [data-control="stop-check"], [data-confirm]
//   kept      <state>/github-runs.json = { repository, readAt, runs: [{ id, ... }] }
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const H = require("./story-window-checks");
const { openPage } = require("./new-page");
const { stream } = require("./dashboard-live");

const FAKE = `const fs = require("node:fs"), path = require("node:path"), args = process.argv.slice(2), here = (name) => path.join(__dirname, name);
fs.appendFileSync(here("calls"), JSON.stringify(args) + "\\n");
const read = (name, none) => { try { return JSON.parse(fs.readFileSync(here(name))); } catch { return none; } };
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const out = (value) => process.stdout.write(JSON.stringify(value));
if (fs.existsSync(here("down"))) process.exitCode = 1;
else if (fs.existsSync(here("hang"))) { const end = Date.now() + 15000, wait = setInterval(() => { if (Date.now() > end || !fs.existsSync(here("hang"))) { clearInterval(wait); process.exitCode = 1; } }, 50); }
else if (args[0] === "pr" && args[1] === "list") out(read("prs.json", []));
else if (args[0] === "run" && args[1] === "list") out(read("runs.json", []).filter((run) => !flag("--branch") || run.headBranch === flag("--branch")).slice(0, Number(flag("--limit") || flag("-L") || 20)));
else if (args[0] === "run" && args[1] === "view" && flag("--job")) process.stdout.write(read("logs.json", {})[flag("--job")] || "check\\tunit\\t2026-01-01T00:00:00Z not ok 1 - cart total\\ncheck\\tunit\\t2026-01-01T00:00:00Z   expected 3\\ncheck\\tunit\\t2026-01-01T00:00:00Z ok 2 - a passing test\\n");
else if (args[0] === "run" && args[1] === "view") {
  while (fs.existsSync(here("hold"))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); // until the test releases the job read
  const id = args.slice(2).find((one) => /^\\d+$/.test(one));
  if (read("unreadable.json", []).includes(Number(id))) process.exitCode = 1;
  else out({ ...read("runs.json", []).find((run) => String(run.databaseId) === id), jobs: read("jobs.json", {})[id] || [] });
} else process.exitCode = 1;
`;

const RUN = "https://github.com/o/shop/actions/runs/";
const sha = (n) => String(n).padStart(40, "0");
/** One finished run as `gh run list --json` gives it, `minutes` ago */
function run(id, conclusion, minutes, more = {}) {
  const at = H.ago(minutes);
  return { databaseId: id, attempt: 1, number: id, workflowName: "trickster-ci", name: "trickster-ci", event: "push", headBranch: "main", headSha: sha(id),
    status: conclusion ? "completed" : "in_progress", conclusion, createdAt: at, startedAt: at, updatedAt: at, url: `${RUN}${id}`, ...more };
}
/** Jobs of run `id`: [[name, conclusion]] */
const jobs = (id, list) => list.map(([name, conclusion], at) => ({ databaseId: id * 100 + at, name, status: "completed", conclusion,
  startedAt: H.ago(10), completedAt: H.ago(9), url: `${RUN}${id}/job/${id * 100 + at}` }));
/** One lane job a system: [["unit", "failure", "windows"]] */
const lanes = (id, list) => jobs(id, list.map(([name, conclusion, system = "ubuntu"]) => [`lane ${name} (${system}-latest)`, conclusion]));

/** GitHub for `w` → { set(runs, jobsById), prs(list), unreadable(ids), down(on), hang(on), hold(on), calls(), lists(), logs() } */
function github(t, w, runs = [], failed = {}) {
  const dir = path.join(w.dir, "fake gh runs");
  fs.mkdirSync(dir, { recursive: true });
  const file = (name, value) => fs.writeFileSync(path.join(dir, name), typeof value === "string" ? value : JSON.stringify(value));
  const mark = (name) => (on = true) => (on ? file(name, "1") : fs.rmSync(path.join(dir, name), { force: true }));
  const set = (next, more = {}) => { file("runs.json", [...next].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))); file("jobs.json", more); };
  file("gh.js", FAKE);
  set(runs, failed);
  w.git("config", "remote.origin.url", "https://github.com/o/shop.git");
  const before = process.env.TRICKSTER_GH;
  process.env.TRICKSTER_GH = path.join(dir, "gh.js");
  t.after(() => { mark("hang")(false); mark("hold")(false); if (before === undefined) delete process.env.TRICKSTER_GH; else process.env.TRICKSTER_GH = before; });
  const calls = () => (fs.existsSync(path.join(dir, "calls")) ? fs.readFileSync(path.join(dir, "calls"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  return { set, calls, prs: (list) => file("prs.json", list), unreadable: (ids) => file("unreadable.json", ids), down: mark("down"), hang: mark("hang"), hold: mark("hold"),
    lists: () => calls().filter((args) => args[0] === "run" && args[1] === "list"), logs: () => calls().filter((args) => args.includes("--log-failed")).map((args) => args[args.indexOf("--job") + 1]) };
}

/** A world whose base is main, on a real clock, reading GitHub every 200 ms while a page is open */
const world = (t, config = {}) => H.world(t, { config: { branches: { base: "main", live: "main" }, ...config } });
const serve = (w, options) => w.server({ prsEveryMs: 200, now: Date.now, ...options });
/** A server with an open stream, so GitHub is read again and again */
async function watching(t, w, options) { const dashboard = await serve(w, options); await stream(t, dashboard); return dashboard; }
/** GET /api/checks */
async function checks(dashboard) {
  const answer = await H.ask(dashboard, "/api/checks");
  assert.equal(answer.status, 200, "GET /api/checks is not built");
  return H.json(answer);
}
/** The Checks page, drawn with its Earlier section */
async function checksPage(t, dashboard, { address = "/new/checks", key = true } = {}) {
  const page = await openPage(t, dashboard, address, { storage: key ? H.keyed() : new Map() });
  await page.until(() => page.$("[data-checks] [data-earlier]"), 6000, "the Checks page with [data-earlier]");
  return page;
}


const keyOf = (el) => el.getAttribute("data-story") ?? el.getAttribute("data-branch");
const nowKeys = (page) => page.$$("[data-now] [data-now-row]").map(keyOf);
const rows = (page, under = "[data-earlier]") => page.$$(`${under} [data-check-row]`);
const rowFor = (page, key) => rows(page).find((el) => keyOf(el) === String(key));
const textOf = (page, sel) => H.words(page.$(sel));
/** Opens a row of Earlier → its content */
async function openRow(page, key) {
  const row = rowFor(page, key);
  assert.ok(row, `the row of ${key} is in Earlier`);
  row.querySelector("[data-row-toggle]").click();
  await page.until(() => rowFor(page, key).querySelector("[data-row-open]"), 6000, `the open row of ${key}`);
  return rowFor(page, key).querySelector("[data-row-open]");
}
/** Waits, reading the page again on its own clock, until `check()` */
const reads = (page, check, what) => page.untilAdvancing(check, 40, what);
const kept = (w) => { try { return JSON.parse(fs.readFileSync(path.join(w.dir, "github-runs.json"), "utf8")); } catch { return null; } };

module.exports = { ...H, RUN, sha, run, jobs, lanes, github, world, serve, watching, stream, checks, checksPage, keyOf, nowKeys, rows, rowFor, textOf, openRow, reads, kept };

// The projects and page tools of the Done section's tests (docs/features/board.md, #1194), over
// board-sections-sample.js. GitHub runs are a small fake gh of its own.
//   THE HOOKS the page tests read (the spec names none: the builder gives the page these, all inside <details data-section="done">):
//   head      its <summary>: the words, and one <i data-tone="green|work|you"> a piece (over 20 pieces: one a tone)
//   scroll    [data-done-scroll] the box that scrolls (everything under "how it went")
//   groups    [data-done-group="new|better|fixed|none|closed|earlier"], its rows inside; a line that opens in place has [data-done-open]
//   rows      [data-line="<id>"] with one link a[href="/story/<id>"]; the pictures word [data-done-pictures]
//   days      [data-day="2026-12-21"|"none"], opened by its [data-done-open]; its rows, its closed line and [data-done-rest] inside
//   went      [data-went-report] (its button opens the report window), [data-went-open] (several: [data-done-open] opens the list),
//             [data-went-main] (the run is its <a>)
//   states    [data-retry] "Try again"; [data-list-foot] the footer
//   the visit localStorage "trickster-seen:<project>" = {"base":<ms>,"at":<ms>}: base = you last looked, at = the last activity
const fs = require("node:fs");
const path = require("node:path");
const sample = require("./board-sections-sample");
const { drawLine } = require("./dashboard-live");
const { put } = require("./status-band");
const { world: emptyWorld, ago, words, open, need, poll, ask, json } = sample;

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

/** `world` whose base branch is main */
const world = (t, config = {}) => emptyWorld(t, { config: { branches: { base: "main", live: "main" }, ...config } });
/** A story that ended `minutes` ago (or at the ISO `at`) as `resolution` says */
function end(w, id, resolution, minutes = 5) {
  const at = typeof minutes === "string" ? minutes : ago(minutes);
  w.patch(id, { doneAt: at, resolution: { by: "you", at, ...resolution } });
}
/** A merged story → its id; `recap`: [kind, what, gives] */
function merged(w, title, minutes = 5, recap, fields) {
  const id = w.add(title, fields);
  w.finish(id, minutes);
  if (recap) describe(w, id, ...recap);
  return id;
}
const describe = (w, id, kind, what, gives = `${what} for you`) => w.patch(id, { recap: { kind, what, gives, at: ago(1) } });
/** A story started and not finished: in Building, an agent ended on it `minutes` ago */
function unfinished(w, title, minutes = 5) {
  const id = w.add(title);
  w.move(id, "building", { branch: `feature/s${id}` });
  w.fact(id, "agent-stopped", { role: "builder" }, minutes);
  return id;
}

/** One browser whose visit is kept: it last looked at `base` (ms), and was last active at `at` */
const seen = (base, at = Date.now() - MIN) => new Map([["trickster-seen:shop", JSON.stringify({ base, at })]]);
const visitOf = (storage) => { try { return JSON.parse(storage.get("trickster-seen:shop")) || {}; } catch { return {}; } };
/** A pointer and a key on the page, as a person's */
function touch(page) {
  for (const type of ["pointermove", "pointerdown", "keydown"]) {
    page.doc.body.dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true }), { key: "Shift" }));
    page.fire(type);
  }
  page.fire("focus");
}

/** GET /api/done; fails while the answer is the old one */
async function done(dashboard, query = "since=1") {
  const body = json(await ask(dashboard, `/api/done?${query}`));
  assert(body.kinds || query.includes("list="), `/api/done has not the new shape: ${Object.keys(body).join(", ")}`);
  return body;
}
async function head(dashboard, since) {
  const body = json(await ask(dashboard, since ? `/api/state?since=${since}` : "/api/state"));
  assert(body.doneHead, "/api/state has no `doneHead`");
  return body.doneHead;
}
function assert(value, message) { require("node:assert/strict").ok(value, message); }

const S = '[data-section="done"]';
const box = (page) => need(page, S);
const headWords = (page) => words(need(page, `${S} summary`));
const pieces = (page) => page.$$(`${S} summary i[data-tone]`).map((el) => el.getAttribute("data-tone"));
const rowIds = (page, under = "") => page.$$(`${S} ${under} [data-line]`).map((el) => Number(el.getAttribute("data-line")));
const groups = (page) => page.$$(`${S} [data-done-group]`).map((el) => el.getAttribute("data-done-group"));
const textOf = (page, sel = "") => words(page.$(`${S} ${sel}`));
/** Opens the section, brings it into view and waits for `inside` */
async function openDone(page, inside) {
  const el = box(page);
  if (!el.hasAttribute("open")) el.querySelector("summary").click();
  await page.until(() => { page.see(box(page)); return !inside || page.$(`${S} ${inside}`); }, 6000, `${inside} in the Done section`);
  return box(page);
}
/** Reads on until `enough()`: the rest control, the last row in view, or the footer's button */
async function readOn(page, enough, under = "") {
  await page.until(() => {
    if (enough()) return true;
    const last = ["[data-line]", "[data-day]"].map((rows) => page.$$(`${S} ${under} ${rows}`).at(-1)).filter(Boolean); // one a half
    for (const one of last) page.see(one);
    const more = page.$(`${S} ${under} [data-done-rest]`) || page.$$(`${S} [data-list-foot] button`).find((el) => /more/.test(words(el)));
    if (!last.length || more?.hasAttribute("data-done-rest")) more?.click(); // the foot reads too: seeing the last row and a click at once would skip a page
    return false;
  }, 8000, "the next rows");
}
/** The page with its Done section there */
async function board(t, dashboard, options) {
  const page = await open(t, dashboard, options);
  await page.until(() => page.$(S), 6000, "the Done section");
  return page;
}

/** `minutes` ago as a report file of `folder` (under the checkout) */
const report = (w, folder, name, title, minutes = 5) => put(w.main, `${folder}/${name}`, `# ${title}\n\nText.\n`, minutes);
/** A real worktree under devEnv.worktreeRoot → its session-reports/ below the checkout, for `report` */
function worktree(w, name) {
  const folder = `.claude/worktrees/${name}`;
  w.git("worktree", "add", "-q", folder, "-b", `chore/${name}`);
  return `${folder}/session-reports`;
}
/** A folder outside the repository, linked at `rel` (a junction on Windows) */
function linked(w, rel) {
  const outside = path.join(path.dirname(w.main), "outside é");
  fs.mkdirSync(path.join(outside, "session-reports"), { recursive: true });
  fs.mkdirSync(path.dirname(path.join(w.main, rel)), { recursive: true });
  fs.symlinkSync(outside, path.join(w.main, rel), "junction");
  return outside;
}

const FAKE = `const fs = require("node:fs"), path = require("node:path"), args = process.argv.slice(2), here = (name) => path.join(__dirname, name);
fs.appendFileSync(here("calls"), JSON.stringify(args) + "\\n");
const read = (name) => JSON.parse(fs.readFileSync(here(name)));
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
if (args[0] === "pr" && args[1] === "list") process.stdout.write("[]");
else if (args[0] !== "run" || fs.existsSync(here("down"))) process.exitCode = 1;
else if (args[1] === "list") process.stdout.write(JSON.stringify(read("runs.json").filter((run) => !flag("--branch") || run.headBranch === flag("--branch")).slice(0, Number(flag("--limit") || flag("-L") || 20))));
else if (args[1] === "view") process.stdout.write(JSON.stringify({ jobs: read("jobs.json")[args[2]] || [] }));
else process.exitCode = 1;
`;
/** One finished run of main as \`gh run list --json\` gives it, \`minutes\` ago */
function run(id, conclusion, minutes, more = {}) {
  const at = ago(minutes);
  return { databaseId: id, number: id, workflowName: "trickster-ci", name: "trickster-ci", event: "push", headBranch: "main", headSha: String(id).padStart(40, "0"),
    status: "completed", conclusion, createdAt: at, startedAt: at, updatedAt: at, url: `https://github.com/o/shop/actions/runs/${id}`, ...more };
}
/** Failed jobs of a run, one a system name */
const jobs = (...names) => names.map((name, at) => ({ databaseId: at + 1, name: `check (${name})`, status: "completed", conclusion: "failure" }));
/** GitHub for `w`: \`runs\` newest first, \`failed\` = { [run id]: jobs } → { set(runs, failed), down(), reads() } */
function github(t, w, runs = [], failed = {}) {
  const dir = path.join(w.dir, "fake gh runs");
  fs.mkdirSync(dir, { recursive: true });
  const file = (name, value) => fs.writeFileSync(path.join(dir, name), typeof value === "string" ? value : JSON.stringify(value));
  const set = (next, more = {}) => { file("runs.json", [...next].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))); file("jobs.json", more); };
  file("gh.js", FAKE);
  set(runs, failed);
  w.git("config", "remote.origin.url", "https://github.com/o/shop.git");
  const before = process.env.TRICKSTER_GH;
  process.env.TRICKSTER_GH = path.join(dir, "gh.js");
  t.after(() => { if (before === undefined) delete process.env.TRICKSTER_GH; else process.env.TRICKSTER_GH = before; });
  const calls = () => (fs.existsSync(path.join(dir, "calls")) ? fs.readFileSync(path.join(dir, "calls"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  return { set, down: () => file("down", "1"), reads: () => calls().filter((args) => args[0] === "run" && args[1] === "list" && args.includes("--branch")).length }; // one a round
}

/** Polls /api/done until `fits(body)` → the body */
const answer = (dashboard, query, fits, what) => poll(async () => { const body = await done(dashboard, query); return fits(body) && body; }, what);

/** The selectors of four lists: the small fixes, the left half's closed line, an earlier day, that day's closed line */
const FIXED = '[data-done-group="fixed"]', CLOSED = '[data-half="left"] .done-closed', DAY_LINE = "[data-day]";
/** Done open with two small fixes, a closed one and an earlier day of one merged and one closed → { page, open, failing, retry }.
 *  `failing` fails every read from now on and opens the small fixes; `retry({ works })` presses Try again, with reads working again */
async function failedLists(t) {
  const w = world(t), old = (2 * DAY) / MIN;
  merged(w, "Fix one", 5, ["fixed", "a typo"]);
  merged(w, "Fix two", 6, ["fixed", "a link"]);
  merged(w, "Old one", old);
  end(w, w.add("Dropped"), { kind: "dropped", reason: "not needed" }, 7);
  end(w, w.add("Old dropped"), { kind: "dropped", reason: "too old" }, old + 1);
  const page = await board(t, await w.server(), { storage: seen(Date.now() - HOUR) });
  await openDone(page, `${DAY_LINE} [data-done-open]`);
  const open = (line) => need(page, `${S} ${line} [data-done-open]`).click();
  const failing = async () => { page.fail.add("/api/done"); open(FIXED); await page.until(() => page.$(`${S} [data-retry]`), 6000, "the Try again line"); };
  const retry = ({ works } = {}) => { if (works) page.fail.delete("/api/done"); need(page, `${S} [data-retry]`).click(); };
  return { page, open, failing, retry };
}

module.exports = { ...sample, MIN, HOUR, DAY, S, world, end, merged, describe, unfinished, seen, visitOf, touch, done, head, box, headWords, pieces, rowIds, groups, textOf,
  openDone, readOn, board, drawLine, report, worktree, linked, run, jobs, github, answer, failedLists, FIXED, CLOSED, DAY_LINE };

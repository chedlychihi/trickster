// #1288 (spec red-main, Test plan "Rules"), the pure rules of scripts/ship/main-red.js. Names chosen here (the
// spec leaves them; the builder follows them):
//   verdictOf(saved, runs, required) → saved | { id, attempt, sha, state: "red"|"green", failed: [job], redSince };
//     `runs`: main's push runs as gh answers them, jobs included, newest first; `saved`: an earlier answer or undefined
//   testsOf(log) → the files of its `Check RED:` line, [] with none
//   isOutage(jobs) → no failed job failed in its check step
const test = require("node:test");
const assert = require("node:assert/strict");

const T = { timeout: 120000 };
const rules = () => require("../../scripts/ship/main-red");
const REQUIRED = ["check (ubuntu-latest)", "check (windows-latest)"];
const at = (minute) => `2026-12-26T10:${String(minute).padStart(2, "0")}:00Z`;
/** a run whose ubuntu job ended `result` (the windows job: success) */
const run = (id, attempt, result, minute, status = "completed") => ({ databaseId: id, attempt, headSha: `sha${id}`, status, conclusion: result,
  jobs: REQUIRED.map((name, n) => ({ name, status, conclusion: n ? (result ? "success" : "") : result, completedAt: at(minute) })) });

test("the verdict follows the newest attempt of the highest run; redSince stays until a green", T, () => {
  const { verdictOf } = rules();
  const read = (saved, ...runs) => verdictOf(saved, runs, REQUIRED);
  assert.ok(!read(undefined), "nothing saved, no run: not red");
  const red = read(undefined, run(10, 1, "timed_out", 1));
  assert.deepEqual([red.state, red.id, red.attempt, red.sha, red.failed], ["red", 10, 1, "sha10", ["check (ubuntu-latest)"]]);
  assert.equal(Date.parse(red.redSince), Date.parse(at(1)));
  assert.deepEqual(read(red, run(9, 3, "success", 2)), red, "a lower run id is ignored");
  assert.deepEqual(read(red, run(11, 1, "cancelled", 3)), red, "a cancelled run keeps it");
  assert.deepEqual(read(red, run(10, 2, "", 4, "in_progress")), red, "a rerun under way keeps it");
  const again = read(red, run(10, 2, "failure", 5));
  assert.deepEqual([again.state, again.attempt, Date.parse(again.redSince)], ["red", 2, Date.parse(at(1))]);
  const green = read(again, run(10, 3, "success", 6));
  assert.deepEqual([green.state, green.attempt], ["green", 3]);
});

test("the failing tests are the files of the log's Check RED line", T, () => {
  const { testsOf } = rules();
  const line = (text) => `check (ubuntu-latest)\tCheck one lane\t2026-12-26T10:00:00.0000000Z ${text}`;
  assert.deepEqual(testsOf([line("not ok 1"), line("Check RED: test/a.test.js, test/b é.test.js")].join("\n")), ["test/a.test.js", "test/b é.test.js"]);
  assert.deepEqual(testsOf(line("Process completed with exit code 1.")), []);
});

test("a red run is an outage unless a failed job failed in its check step", T, () => {
  const { isOutage } = rules();
  const job = (step) => ({ name: "check", conclusion: "failure", steps: [{ name: "Set up job", conclusion: "success" }, { name: step, conclusion: "failure" }] });
  for (const step of ["Check one lane", "Check every lane serially", "Plan every lane nightly"]) assert.equal(isOutage([job(step)]), false, step);
  assert.equal(isOutage([job("Run actions/checkout@v4")]), true);
  assert.equal(isOutage([job("Run actions/checkout@v4"), job("Check one lane")]), false, "one real failure is enough");
});

const fs = require("node:fs"), path = require("node:path");
const { project, minimalConfig, ROOT } = require("../helpers/project");

function mainWorld(t) {
  const p = project(t, { config: minimalConfig({ prGate: { ci: "github", requiredChecks: REQUIRED } }) });
  p.git("remote", "add", "origin", "https://github.com/acme/shop.git");
  const store = require("../../scripts/story/store").openStore(p.main);
  const file = path.join(p.dir, "github.json"), keys = ["TRICKSTER_GH", "FAKE_GH_FILE", "FAKE_GH_RUNS_DOWN"], keep = keys.map((key) => process.env[key]);
  Object.assign(process.env, { TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh.js"), FAKE_GH_FILE: file });
  delete process.env.FAKE_GH_RUNS_DOWN;
  t.after(() => keys.forEach((key, n) => { if (keep[n] === undefined) delete process.env[key]; else process.env[key] = keep[n]; }));
  fs.writeFileSync(file, "[]");
  const runs = (...list) => fs.writeFileSync(`${file}.runs`, JSON.stringify(list));
  return { p, store, runs };
}

test("repair exemptions end on merge, drop and reopen, and belong only to fixes", { timeout: 120000 }, (t) => {
  const { store } = mainWorld(t), Cards = require("../../scripts/story/cards"), Spec = require("../../scripts/story/spec-ready");
  store.config.prGate.testsFirst = ["fix", "feature"];
  const repair = { id: 2, kind: "fix", stage: "todo", repair: { sha: "red", run: 10, test: "test/a.test.js", redSince: at(1) } };
  assert.equal(Cards.needsTests(repair, store.config), false);
  assert.equal(Spec.riskyHeld(store, repair, { route: "risky", always: true }), null);
  for (const fields of [{ kind: "feature" }, { stage: "done" }, { resolution: { kind: "done", merged: true } }, { resolution: { kind: "dropped" } }, { reopened: 1, reopenedAt: at(20) }, { reopenedPr: 2 }]) {
    const stale = { ...repair, ...fields }, why = JSON.stringify(fields);
    assert.equal(Cards.needsTests(stale, store.config), true, why);
    assert.ok(Spec.riskyHeld(store, stale, { route: "risky", always: true }), why);
    assert.equal(rules().repairOf(store, stale), "no", why);
  }
});

test("busy suppresses calls only for a newer push or rerun, not the red run's remaining jobs", { timeout: 120000 }, (t) => {
  const { store, runs } = mainWorld(t);
  const red = run(10, 1, "failure", 1, "in_progress");
  red.jobs.forEach((job) => { job.status = "completed"; });
  runs(red);
  const refresh = () => rules().refresh(store.root, store.config);
  assert.equal(refresh().busy, false, "the required red is final while unrelated jobs still run");
  assert.ok(rules().callLines(store).length, "the repair is called immediately");
  for (const pending of [run(10, 2, "", 2, "in_progress"), run(11, 1, "", 2, "queued")]) {
    runs(pending, red);
    assert.equal(refresh().busy, true);
    assert.deepEqual(rules().callLines(store), []);
  }
  runs(run(9, 1, "", 0, "in_progress"));
  assert.equal(refresh().busy, false, "an older unfinished run cannot hide the saved red");
  process.env.FAKE_GH_RUNS_DOWN = "1";
  assert.equal(refresh().busy, false, "a failed read keeps the last saved answer");
});

test("the needs-you line keeps its identity as red minutes advance, so the watch says it once", { timeout: 120000 }, (t) => {
  const { store, runs } = mainWorld(t);
  runs(run(10, 1, "failure", 1)); rules().refresh(store.root, store.config);
  const results = require("../../scripts/story/watch-results");
  const line = () => rules().callLines(store).find((one) => one.startsWith("needs you:"));
  store.now = () => Date.parse(at(1)) + 61 * 60000;
  const first = line();
  assert.match(first, /no repair is open/);
  assert.doesNotMatch(first, /\d+ minutes/);
  assert.deepEqual(results.fresh(store.dir, "called", "s1", [first]), [first]);
  store.now = () => Date.parse(at(1)) + 62 * 60000;
  assert.equal(line(), first);
  assert.deepEqual(results.fresh(store.dir, "called", "s1", [line()]), []);
});

const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
/** mainWorld with origin's base here; `commit(dates)` → a commit on feature/x */
function ageWorld(t) {
  const world = mainWorld(t), { p, store } = world, git = require("../helpers/project").gitIn;
  p.git("update-ref", "refs/remotes/origin/" + store.config.branches.base, p.git("rev-parse", "main").trim());
  let n = 0;
  const commit = ({ authored = ago(10), committed = ago(10) } = {}) => {
    const keys = ["GIT_AUTHOR_DATE", "GIT_COMMITTER_DATE"], keep = keys.map((key) => process.env[key]);
    Object.assign(process.env, { GIT_AUTHOR_DATE: authored, GIT_COMMITTER_DATE: committed });
    try {
      fs.writeFileSync(path.join(p.wt, "fix" + ++n + ".js"), "module.exports = 1;\n");
      git(p.wt, "add", "-A");
      git(p.wt, "commit", "-qm", "work");
      return git(p.wt, "rev-parse", "HEAD").trim();
    } finally { keys.forEach((key, i) => { if (keep[i] === undefined) delete process.env[key]; else process.env[key] = keep[i]; }); }
  };
  const item = (fields = {}) => ({ id: 2, kind: "fix", stage: "todo", repair: { sha: "red", redSince: ago(30) }, link: { branch: "feature/x" }, ...fields });
  return { ...world, commit, item };
}

test("a commit whose author date is before the red is no repair, however new its committer date", T, (t) => {
  const { store, commit, item } = ageWorld(t);
  commit({ authored: ago(90) });
  assert.equal(rules().repairOf(store, item()), "old");
});

test("the given PR head is dated, not the story's local branch", T, (t) => {
  const { p, store, commit, item } = ageWorld(t);
  const old = commit({ authored: ago(90), committed: ago(90) });
  p.git("update-ref", "refs/heads/fix/ancient", old);
  require("../helpers/project").gitIn(p.wt, "reset", "-q", "--hard", "HEAD~1");
  commit();
  assert.equal(rules().repairOf(store, item()), "new");
  assert.equal(rules().repairOf(store, item(), old), "old");
});

test("a real repair whose local branch is gone is dated at its PR head", T, (t) => {
  const { p, store, commit, item } = ageWorld(t);
  const head = commit();
  fs.writeFileSync(path.join(p.dir, "github.json"), JSON.stringify([{ number: 2, headRefOid: head, createdAt: ago(10) }]));
  const gone = item({ link: { branch: "fix/gone", pr: 2 } });
  assert.equal(rules().repairOf(store, gone, head), "new");
  assert.equal(rules().repairOf(store, gone), "new");
});

test("an unknown answer is never a repair: each input that cannot be judged says which kind", T, (t) => {
  const { store, commit, item } = ageWorld(t), { repairOf } = rules();
  const since = new Date(Math.floor(Date.now() / 1000) * 1000 - 600000).toISOString();
  commit({ authored: since, committed: since });
  assert.equal(repairOf(store, item({ repair: undefined })), "no", "no mark");
  assert.equal(repairOf(store, item({ repair: { sha: "red" } })), "old", "a mark without redSince");
  assert.equal(repairOf(store, item({ repair: { sha: "red", redSince: since } })), "old", "clock equal to the red");
  assert.equal(repairOf(store, item({ link: {} })), "none", "no branch, no PR: nothing built");
  assert.equal(repairOf(store, item({ link: { pr: 9 } })), "unknown", "a PR that cannot be read");
  assert.equal(repairOf(store, item(), "f".repeat(40)), "unknown", "a head that cannot be read");
});

/** the saved verdict: red at `sha` since `since` minutes ago */
const redAt = (store, sha, since) => require("../../scripts/ship/merge-lock").change(store.dir, (state) => {
  state.main = { id: 10, attempt: 1, sha, state: "red", failed: [REQUIRED[0]], redSince: ago(since), jobs: [REQUIRED[0]], tests: [], outage: false };
});
const add = (store) => rules().addRepair(store, { title: "Main is green again", kind: "fix" }, { by: "claude" });
const edit = (store, fields) => store.change((list) => { Object.assign(list.items[0], fields); return { list }; });

for (const [what, fields] of [["reopened", { stage: "todo", reopened: 1, reopenedAt: at(20) }], ["given another kind", { kind: "feature" }]]) {
  test("a repair " + what + " is no repair at a new red: one can be added and the call appears", T, (t) => {
    const { store } = mainWorld(t);
    redAt(store, "first", 60);
    assert.ok(!add(store).error);
    edit(store, fields);
    redAt(store, "second", 5);
    assert.match(rules().callLines(store).join("\n"), /--repair/);
    assert.ok(!add(store).error, "a new repair is taken");
  });
}

test("a built, open repair stays the repair at the next red, judged against its own", T, (t) => {
  const { store, commit } = ageWorld(t);
  redAt(store, "first", 30);
  assert.ok(!add(store).error);
  commit();
  edit(store, { link: { branch: "feature/x" } });
  redAt(store, "second", 1);
  assert.equal(rules().repairOf(store, store.read().items[0]), "new");
  assert.match(add(store).error, /is the repair of this red already/);
});

test("an open repair built from old work blocks no new one", T, (t) => {
  const { store, commit } = ageWorld(t);
  redAt(store, "first", 30);
  assert.ok(!add(store).error);
  commit({ authored: ago(90), committed: ago(90) });
  edit(store, { link: { branch: "feature/x" } });
  assert.ok(!add(store).error);
});

test("a repair done for the same red commit allows no second one", T, (t) => {
  const { store } = mainWorld(t);
  redAt(store, "first", 30);
  assert.ok(!add(store).error);
  edit(store, { stage: "done" });
  assert.match(add(store).error, /is the repair of this red already/);
});

// #1513 (docs/specs/red-main-repair.md, Lock fix)
test("a second add asks GitHub for the open repair's head outside the story list lock", T, (t) => {
  const { p, store, commit } = ageWorld(t);
  redAt(store, "first", 30);
  assert.ok(!add(store).error);
  fs.writeFileSync(path.join(p.dir, "github.json"), JSON.stringify([{ number: 2, headRefOid: commit(), createdAt: ago(10) }]));
  edit(store, { link: { branch: "feature/x", pr: 2 } });
  const note = path.join(p.dir, "views.txt"), wrapper = path.join(p.dir, "gh-noting.js");
  fs.writeFileSync(wrapper, `const fs = require("node:fs");
if (process.argv[2] === "pr" && process.argv[3] === "view") fs.appendFileSync(${JSON.stringify(note)}, fs.existsSync(${JSON.stringify(path.join(store.dir, "stories.json.lock"))}) ? "locked\\n" : "free\\n");
require(${JSON.stringify(process.env.TRICKSTER_GH)});
`);
  process.env.TRICKSTER_GH = wrapper; // mainWorld restores it
  assert.match(add(store).error, /is the repair of this red already/);
  assert.deepEqual([...new Set(fs.readFileSync(note, "utf8").trim().split("\n"))], ["free"]);
});

/** `before` runs once, between what addRepair reads first and its first locked write */
function beforeLock(store, before) {
  const change = store.change;
  store.change = (...args) => { store.change = change; before(); return change(...args); };
}

test("a repair added between the first read and the lock refuses the other add (guard)", T, (t) => {
  const { p, store } = mainWorld(t), other = require("../../scripts/story/store").openStore(p.main);
  redAt(store, "first", 30);
  beforeLock(store, () => assert.ok(!add(other).error));
  assert.match(add(store).error, /is the repair of this red already/);
  assert.equal(store.read().items.filter((item) => item.repair).length, 1);
});

test("a repair reopened between the first read and the lock blocks no new one (guard)", T, (t) => {
  const { p, store, commit } = ageWorld(t), other = require("../../scripts/story/store").openStore(p.main);
  redAt(store, "first", 30);
  assert.ok(!add(store).error);
  commit();
  edit(store, { link: { branch: "feature/x" } });
  beforeLock(store, () => edit(other, { reopened: 1, reopenedAt: ago(1) }));
  assert.ok(!add(store).error);
});

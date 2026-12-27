// #1288 (docs/specs/red-main.md, Test plan "Rules"), the pure rules of scripts/ship/main-red.js. Names chosen here (the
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
  const repair = { id: 2, kind: "fix", stage: "todo", repair: { sha: "red", run: 10, test: "test/a.test.js" } };
  assert.equal(Cards.needsTests(repair, store.config), false);
  assert.equal(Spec.riskyHeld(store, repair, { route: "risky", always: true }), null);
  for (const fields of [{ kind: "feature" }, { stage: "done" }, { resolution: { kind: "done", merged: true } }, { resolution: { kind: "dropped" } }, { reopened: 1, reopenedAt: at(20) }, { reopenedPr: 2 }]) {
    const stale = { ...repair, ...fields }, why = JSON.stringify(fields);
    assert.equal(Cards.needsTests(stale, store.config), true, why);
    assert.ok(Spec.riskyHeld(store, stale, { route: "risky", always: true }), why);
    assert.equal(rules().counts(store, stale, { redSince: at(1) }), false, why);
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

test("repair age fails closed without readable own commits and ignores the base's old commits", { timeout: 120000 }, (t) => {
  const { p, store } = mainWorld(t), { counts } = rules();
  const repair = { id: 2, kind: "fix", repair: { sha: "red" }, link: { branch: "feature/x" } };
  const main = { redSince: new Date(Date.now() - 60000).toISOString() };
  assert.equal(counts(store, repair, main), false, "no own commit is no new repair work");
  assert.equal(counts(store, { ...repair, link: { branch: "missing" } }, main), false, "unreadable branch");
  assert.equal(counts(store, { ...repair, link: {} }, main), false, "no source of age");
  fs.writeFileSync(path.join(p.wt, "fix.js"), "module.exports = 1;\n");
  require("../helpers/project").gitIn(p.wt, "add", "fix.js");
  require("../helpers/project").gitIn(p.wt, "commit", "-qm", "new repair");
  p.git("update-ref", `refs/remotes/origin/${store.config.branches.base}`, p.git("rev-parse", "main").trim());
  assert.equal(counts(store, repair, main), true, "only the branch's own work is dated");
  assert.equal(counts(store, repair, { redSince: "unreadable" }), false);
});

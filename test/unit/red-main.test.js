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

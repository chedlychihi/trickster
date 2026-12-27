// Journey even-groups (docs/specs/even-test-groups.md, Test plan 1 to 6, #1269): the plan reads how long each test group
// took on main and chooses its number of jobs. Real CLI in a fixture project, the job times from a fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { check } = require("../helpers/lanes");
const { ROOT } = require("../helpers/project");
const { grouped, planned, run, parts, dispose } = require("../helpers/job-times");

const slow = { timeout: 180000 };
test.after(dispose);
const said = (done) => `${done.stdout}${done.stderr}`;
const NOTICE = /^::warning[^\n]*Test times not read \([^\n]+\)/m;
const ran = (p, group) => Object.fromEntries(fs.readdirSync(p.wt).filter((name) => name.startsWith(`.ran-${group}-`))
  .map((name) => [name.slice(`.ran-${group}-`.length), fs.readFileSync(path.join(p.wt, name), "utf8").length]));
function approve(p, name) {
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "approve", name], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(done.status, 0, said(done));
}
/** the three last runs of main: 328, 428 and 421 s, and an older one that no longer counts */
const history = () => [run({ id: 104, linux: { T: 328, U: 3 } }), run({ id: 103, linux: { T: 428, U: 3 } }), run({ id: 102, linux: { T: 421, U: 3 } }), run({ id: 101, linux: { T: 2000, U: 3 } })];

test("the middle of the last three runs counts: T gets 3 jobs that run every file once, a 3 s group keeps its name", slow, (t) => {
  const p = grouped(t, { T: 7, U: 2 });
  const plan = planned(p, history());
  assert.deepEqual(plan.names, [...parts("T", 3), "U"]);
  assert.match(plan.err, /^T: 3 jobs, 421 s, slowest part 421 s \(run 102\)$/m);
  assert.doesNotMatch(plan.err, /^U: /m, "only a split group gets a line");
  approve(p, "T");
  for (const name of parts("T", 3)) {
    const done = check(p, ["--lane", name]);
    assert.equal(done.status, 0, said(done));
  }
  assert.deepEqual(ran(p, "T"), { f01: 1, f02: 1, f03: 1, f04: 1, f05: 1, f06: 1, f07: 1 });
});

test("the parts of an earlier run are added up, and the line names the slowest one", slow, (t) => {
  const p = grouped(t, { T: 7 });
  const split = (id, a, b, c) => run({ id, linux: { "T.1of3": a, "T.2of3": b, "T.3of3": c } });
  const plan = planned(p, [split(203, 120, 130, 78), split(202, 190, 150, 81), split(201, 150, 150, 128)]);
  assert.deepEqual(plan.names, parts("T", 3));
  assert.match(plan.err, /^T: 3 jobs, 421 s, slowest part 190 s \(run 202\)$/m);
});

test("a run with a red part of the group does not count for it, a run red in another group does", slow, (t) => {
  const p = grouped(t, { T: 7, U: 2 });
  const plan = planned(p, [
    run({ id: 303, linux: { "T.1of2": 25, "T.2of2": [25, "failure"], U: 3 } }), // counted, the middle would be 200 s: 2 jobs
    run({ id: 302, linux: { T: 421, U: [3, "failure"] } }),
    run({ id: 301, linux: { T: 200, U: 3 } }),
  ]);
  assert.deepEqual(plan.names, [...parts("T", 3), "U"]);
  assert.match(plan.err, /^T: 3 jobs, 421 s, slowest part 421 s \(run 302\)$/m, "two green runs: the longer one");
});

test("GitHub not answering: a group over 20 files gets 4 jobs, one of 20 gets 1, and the run says why", slow, (t) => {
  const p = grouped(t, { T: 21, U: 20 });
  const untimed = [...parts("T", 4), "U"];
  const noToken = planned(p, history(), { env: { GH_TOKEN: "" } });
  assert.deepEqual(noToken.names, untimed);
  assert.doesNotMatch(noToken.err, /::warning/, "no token: no notice");
  const firstRun = planned(p, []);
  assert.deepEqual(firstRun.names, untimed);
  assert.doesNotMatch(firstRun.err, /::warning/, "a first run: no notice");
  for (const mode of ["down", "broken"]) {
    const plan = planned(p, history(), { mode });
    assert.deepEqual(plan.names, untimed, mode);
    assert.match(plan.err, NOTICE, mode);
  }
});

test("a failed question is asked once more: after one error the times count, after two they do not", slow, (t) => {
  const p = grouped(t, { T: 21 });
  const once = planned(p, history(), { mode: "once" });
  assert.deepEqual(once.names, parts("T", 3));
  assert.doesNotMatch(once.err, /::warning/);
  const down = planned(p, history(), { mode: "down" });
  assert.deepEqual(down.names, parts("T", 4));
  assert.equal(down.calls.filter((one) => one === down.calls[0]).length, 2, down.calls.join("\n"));
});

test("answers that take longer than 30 seconds are not waited for", slow, (t) => {
  const plan = planned(grouped(t, { T: 21 }), history(), { mode: "slow" });
  assert.deepEqual(plan.names, parts("T", 4));
  assert.match(plan.err, NOTICE);
});

test("a set parts is kept exactly, also 1, while a group without it is split by time", slow, (t) => {
  const p = grouped(t, { T: 7, one: { files: 7, parts: 1 }, five: { files: 7, parts: 5 } });
  const plan = planned(p, [run({ linux: { T: 421, one: 421, "five.1of5": 1, "five.2of5": 1, "five.3of5": 1, "five.4of5": 1, "five.5of5": 1 } })]);
  assert.deepEqual(plan.names, [...parts("T", 3), "one", ...parts("five", 5)]);
});

test("a pull request run of a branch called main is never read as a run on main", slow, (t) => {
  const p = grouped(t, { T: 12 });
  const plan = planned(p, [run({ event: "pull_request", branch: "main", linux: { T: 5000 } }), run({ linux: { T: 421 } })], { event: "pull_request" });
  assert.deepEqual(plan.names, parts("T", 3));
});

test("a pull request cannot change its own partMinutes: the base's counts", slow, (t) => {
  const p = grouped(t, { T: 12 });
  p.configure({ partMinutes: 0 }, false);
  assert.deepEqual(planned(p, [run({ linux: { T: 421 } })], { event: "pull_request" }).names, parts("T", 3));
});

test("check --lane T.2of3 without parts runs the same files again; a part that cannot be is refused", slow, (t) => {
  const p = grouped(t, { T: 5 });
  approve(p, "T");
  for (const time of [1, 2]) {
    const done = check(p, ["--lane", "T.2of3", "--no-post"]); // as the CI job does: no lane cache
    assert.equal(done.status, 0, said(done));
    assert.deepEqual(ran(p, "T"), { f02: time, f05: time });
  }
  assert.notEqual(check(p, ["--lane", "T.2of9"]).status, 0, "9 is over 8 jobs");
  const none = check(p, ["--lane", "T.8of8"]);
  assert.notEqual(none.status, 0, said(none));
  assert.match(said(none), /T has 5 test files, no part 8 of 8/);
});

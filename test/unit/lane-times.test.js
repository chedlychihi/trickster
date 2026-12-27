// The rules of the measured test groups (docs/specs/even-test-groups.md, values 1, 2, 3 and 6, #1269), read off the real
// plan line: the job times come from a fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const { put } = require("../helpers/lanes");
const { grouped, planned, run, parts, dispose } = require("../helpers/job-times");

const slow = { timeout: 180000 };
test.after(dispose);
const OVER = (minutes) => new RegExp(`^::warning[^\\n]*T\\b[^\\n]*its slowest part took over ${minutes} minutes \\(\\d+ jobs?\\)`, "m");

test("180 s stays one job, 181 s gets two", slow, (t) => {
  const p = grouped(t, { T: 4, U: 4 });
  assert.deepEqual(planned(p, [run({ linux: { T: 180, U: 181 } })]).names, ["T", ...parts("U", 2)]);
});

test("partMinutes 0 never splits", slow, (t) => {
  const p = grouped(t, { T: 30 }, { partMinutes: 0 });
  assert.deepEqual(planned(p, [run({ linux: { T: 5000 } })]).names, ["T"]);
  assert.deepEqual(planned(p, []).names, ["T"], "nor without times");
});

test("partMinutes 10 splits only what takes over 10 minutes", slow, (t) => {
  const p = grouped(t, { T: 12, U: 12 }, { partMinutes: 10 });
  assert.deepEqual(planned(p, [run({ linux: { T: 1500, U: 599 } })]).names, [...parts("T", 3), "U"]);
});

test("never over 8 jobs for a group, nor more than it has files", slow, (t) => {
  const p = grouped(t, { T: 12, U: 5 });
  assert.deepEqual(planned(p, [run({ linux: { T: 100000, U: 100000 } })]).names, [...parts("T", 8), ...parts("U", 5)]);
});

test("never over 20 jobs in all: the group with the longest job gets the next one", slow, (t) => {
  const p = grouped(t, { X: 12, Y: 12, Z: 12 });
  assert.deepEqual(planned(p, [run({ linux: { X: 61000, Y: 30000, Z: 10000 } })]).names, [...parts("X", 8), ...parts("Y", 8), ...parts("Z", 4)]);
});

test("19 groups leave one job to split, 21 groups leave none", slow, (t) => {
  for (const count of [19, 21]) {
    const names = Array.from({ length: count }, (_, at) => `g${at + 10}`);
    const p = grouped(t, Object.fromEntries(names.map((name) => [name, 2])));
    const plan = planned(p, [run({ linux: Object.fromEntries(names.map((name, at) => [name, 5000 - at])) })]);
    assert.deepEqual(plan.names, count === 19 ? [...parts(names[0], 2), ...names.slice(1)] : names, `${count} groups`);
  }
});

test("set numbers count toward the 20; without times the group with the most files per job is next", slow, (t) => {
  const p = grouped(t, { P: { files: 8, parts: 8 }, Q: { files: 8, parts: 8 }, R: 60, S: 21 });
  assert.deepEqual(planned(p, []).names, [...parts("P", 8), ...parts("Q", 8), ...parts("R", 3), "S"]);
});

test("a group without a time comes before a timed one inside the 20", slow, (t) => {
  const p = grouped(t, { P: { files: 8, parts: 8 }, Q: { files: 8, parts: 8 }, R: 40, T: 12 });
  assert.deepEqual(planned(p, [run({ linux: { T: 100000 } })]).names, [...parts("P", 8), ...parts("Q", 8), ...parts("R", 3), "T"]);
});

test("of the systems a run uses, the slowest counts", slow, (t) => {
  const p = grouped(t, { T: 7 });
  const runs = [run({ linux: { T: 100 }, windows: { T: 421 } })];
  assert.deepEqual(planned(p, runs).names, parts("T", 3), "main: Linux and Windows");
  assert.deepEqual(planned(p, runs, { event: "pull_request" }).names, ["T"], "a pull request: Linux only");
});

test("a system with only red times uses the newest of them, never another system's shorter time; a stopped job has no time", slow, (t) => {
  const p = grouped(t, { T: 12, U: 12 });
  const green = { T: 200, U: 200 };
  const runs = [
    run({ linux: green, windows: { "T.1of2": [90, "cancelled"], "T.2of2": 30, U: 200 } }),
    run({ linux: green, windows: { "T.1of2": 900, "T.2of2": [500, "failure"], U: 200 } }),
    run({ linux: green, windows: { T: [5000, "failure"], U: 200 } }),
  ];
  const plan = planned(p, runs);
  assert.deepEqual(plan.names, [...parts("T", 8), ...parts("U", 2)]);
  assert.match(plan.err, /^T: 8 jobs, 1400 s, slowest part 900 s /m);
  assert.deepEqual(planned(p, runs, { event: "pull_request" }).names, [...parts("T", 2), ...parts("U", 2)], "Linux only: its own green times");
});

test("Windows runs only at night: its times are read there, after three pushes without it", slow, (t) => {
  const p = grouped(t, { T: 12 });
  const pushes = Array.from({ length: 9 }, () => run({ linux: { T: 200 } }));
  const plan = planned(p, [...pushes, run({ event: "schedule", linux: { T: 200 }, windows: { T: 1400 } })]);
  assert.deepEqual(plan.names, parts("T", 8));
});

test("a new group that reads all eight pushes does not keep the nightly runs from being read", slow, (t) => {
  const p = grouped(t, { T: 12, U: 2 });
  const pushes = Array.from({ length: 9 }, () => run({ linux: { T: 200 } }));
  const plan = planned(p, [...pushes, run({ event: "schedule", linux: { T: 200 }, windows: { T: 1400 } })]);
  assert.deepEqual(plan.names, [...parts("T", 8), "U"]);
});

test("a push without a lane job says nothing about a system: an older push with its time counts", slow, (t) => {
  const p = grouped(t, { T: 12 });
  const plan = planned(p, [run(), run(), run(), run({ linux: { T: 200 }, windows: { T: 1400 } })]);
  assert.deepEqual(plan.names, parts("T", 8));
});

test("a slowest part over 5 minutes is a yellow notice on a pull request only", slow, (t) => {
  const p = grouped(t, { T: 7 });
  const runs = [run({ linux: { T: 400 } })];
  const err = planned(p, runs, { event: "pull_request" }).err;
  assert.match(err, OVER(5));
  assert.match(err, /over 5 minutes \(1 job\)/, "the jobs the time was measured with, not the 3 planned now");
  assert.doesNotMatch(planned(p, runs).err, /::warning/);
});

test("with a higher partMinutes the notice starts over that", slow, (t) => {
  const p = grouped(t, { T: 7 }, { partMinutes: 8 });
  assert.doesNotMatch(planned(p, [run({ linux: { T: 400 } })], { event: "pull_request" }).err, /::warning/);
  assert.match(planned(p, [run({ linux: { T: 500 } })], { event: "pull_request" }).err, OVER(8));
});

test("with partMinutes 0 there is no notice", slow, (t) => {
  const p = grouped(t, { T: 7 }, { partMinutes: 0 });
  const plan = planned(p, [run({ linux: { T: 4000 } })], { event: "pull_request" });
  assert.deepEqual(plan.names, ["T"]);
  assert.doesNotMatch(plan.err, /::warning/);
});

test("refuses a plan in which one job name means two lanes", slow, (t) => {
  const p = grouped(t, { T: 21, "T.1of4": 2 });
  assert.throws(() => planned(p, []), /job name T\.1of4: lane T\.1of4 and part 1 of 4 of lane T/);
});

/** a change that selects only the lane T */
const touchT = (p) => put(p.wt, "test/T/f01.test.js", "require('node:test')('ok', () => {});\n");

test("refuses a part that has the name of a lane the plan does not select", slow, (t) => {
  const p = grouped(t, { T: 21, "T.1of4": 2 });
  touchT(p);
  assert.throws(() => planned(p, [], { all: false }), /job name T\.1of4: lane T\.1of4 and part 1 of 4 of lane T/);
});

test("the time of a lane named like a part is never counted for the group", slow, (t) => {
  const p = grouped(t, { T: 7, "T.1of9": 2 });
  touchT(p);
  assert.deepEqual(planned(p, [run({ linux: { T: 100, "T.1of9": 5000 } })], { all: false }).names, ["T"]);
});

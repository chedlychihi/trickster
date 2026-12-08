// #704 (docs/specs/test-health.md, values 1, 2, 10; threat model): history from a JUnit report a lane writes, and a
// report that is stale, broken, huge, outside the repository, behind a link or carrying secrets.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/test-health");
const { put } = require("../helpers/lanes");
const { A, B, REPORT, green, red, report, fails, passes, records, finding, punch, punchLists, stepsFor, storyText, lines, output } = H;
const LONG = { timeout: 300000 };
const SAYS = /junit|reports[\\/]t\.xml/i;

test("a JUnit lane red then green unchanged records both runs and files the flaky step", LONG, (t) => {
  const p = H.junitProject(t);
  red(report(p, fails()));
  const second = green(report(p, passes()));
  assert.equal(records(p, A).length, 2, "both runs kept");
  const [before, after] = records(p, A);
  assert.deepEqual([before.ok, after.ok], [false, true]);
  assert.equal(after.fingerprint, before.fingerprint);
  assert.ok(before.system, "the system is kept");
  assert.equal(after.ms, 1000, "the case's seconds");
  assert.equal(finding(second, A, "flaky").length, 1, output(second));
  assert.equal(stepsFor(punch(p), A).length, 1);
});

test("a file is slow only when over the default 100 s in 3 runs in a row", LONG, (t) => {
  const p = H.junitProject(t);
  for (const time of [150, 150, 100, 150, 150]) green(report(p, H.slow(A, time)));
  assert.equal(records(p, A).length, 5);
  assert.deepEqual(punchLists(p), []);
  const third = green(report(p, H.slow(A, 101)));
  assert.equal(finding(third, A, "slow").length, 1, output(third));
});

test("a case is kept under its repository file, else under its classname", LONG, (t) => {
  const p = H.junitProject(t);
  green(report(p, { cases: [{ file: A, classname: "pkg.A" }, { classname: "pkg.NoFile" },
    { file: path.join(p.dir, "elsewhere.js"), classname: "pkg.Outside" }] }));
  assert.equal(records(p, A).length, 1);
  assert.equal(records(p, "pkg.A").length, 0);
  assert.equal(records(p, "pkg.NoFile").length, 1);
  assert.equal(records(p, "pkg.Outside").length, 1);
});

for (const [word, plan] of [["a broken", { raw: `<testsuites><testsuite><testcase file="${A}" name="x"` }],
  ["a missing", {}], ["a 65 MB", { cases: [{ file: A }], padMb: 65 }]]) {
  test(`${word} report records nothing, says one line and the check stays green`, LONG, (t) => {
    const p = H.junitProject(t);
    green(report(p, passes()));
    const run = green(report(p, plan));
    assert.equal(lines(run, SAYS).length, 1, output(run));
    assert.equal(records(p, A).length, 1);
  });
}

test("a report left from before is removed, never read as this run's", LONG, (t) => {
  const p = H.junitProject(t);
  put(p.wt, REPORT, `<testsuites><testsuite><testcase file="${B}" name="old" time="1"/></testsuite></testsuites>`);
  green(report(p, {}));
  assert.equal(fs.existsSync(path.join(p.wt, REPORT)), false);
  assert.equal(records(p, B).length, 0);
});

test("a report path git does not ignore is not read or removed, and says one line", LONG, (t) => {
  const p = H.junitProject(t, { junit: "A/input.txt" });
  const run = green(report(p, passes()));
  assert.equal(lines(run, /junit|A[\\/]input\.txt/i).length, 1, output(run));
  assert.equal(fs.readFileSync(path.join(p.wt, "A", "input.txt"), "utf8"), "one");
  assert.equal(records(p, A).length, 0);
});

test("a report path outside the repository is never removed or read", LONG, (t) => {
  const p = H.junitProject(t);
  green(report(p, passes()));
  assert.equal(records(p, A).length, 1);
  const outside = path.join(p.dir, "out.xml");
  const text = `<testsuites><testsuite><testcase classname="pkg.Planted" name="x" time="1"/></testsuite></testsuites>`;
  fs.writeFileSync(outside, text);
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  config.lanes[0].junit = "../out.xml";
  H.commit(p, { "trickster.config.json": JSON.stringify(config) });
  report(p, {});
  assert.equal(fs.readFileSync(outside, "utf8"), text);
  assert.equal(records(p, "pkg.Planted").length, 0);
});

test("a report behind a linked folder is not removed or read", LONG, (t) => {
  const p = H.junitProject(t);
  const outside = path.join(p.dir, "linked out");
  const text = `<testsuites><testsuite><testcase classname="pkg.Planted" name="x" time="1"/></testsuite></testsuites>`;
  put(outside, "t.xml", text);
  fs.symlinkSync(outside, path.join(p.wt, "reports"), "junction");
  const run = green(report(p, {}));
  assert.equal(lines(run, SAYS).length, 1, output(run));
  assert.equal(fs.readFileSync(path.join(outside, "t.xml"), "utf8"), text);
  assert.equal(records(p, "pkg.Planted").length, 0);
});

test("a story step holds no secret and no absolute path from the report", LONG, (t) => {
  const p = H.junitProject(t);
  const token = `ghp_${"A1b2".repeat(9)}`;
  const plan = (fail) => ({ cases: [{ classname: `pkg ${token}`, name: token, fail }, { file: path.join(p.wt, A), fail }] });
  red(report(p, plan(true)));
  green(report(p, plan(false)));
  assert.equal(stepsFor(punch(p), A).length, 1);
  const all = storyText(p);
  assert.ok(!all.includes(token), "the secret is scrubbed");
  assert.doesNotMatch(punch(p).steps.map((step) => `${step.text} ${step.details || ""}`).join("\n"), /wt one|my project/);
});

test("the last 20 runs are kept; a gone file and a classname unseen for 20 runs are dropped", { timeout: 900000 }, (t) => {
  const p = H.junitProject(t);
  green(report(p, { cases: [{ file: A }, { file: B }, { classname: "pkg.Once" }] }));
  assert.equal(records(p, B).length, 1);
  assert.equal(records(p, "pkg.Once").length, 1);
  fs.rmSync(path.join(p.wt, B));
  for (let run = 0; run < 20; run += 1) green(report(p, passes()));
  assert.equal(records(p, A).length, 20);
  assert.equal(records(p, B).length, 0);
  assert.equal(records(p, "pkg.Once").length, 0);
});

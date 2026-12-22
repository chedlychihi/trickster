// Story #703 (docs/specs/red-evidence.md, Test plan 4-6): the CLI writers leave one record per red lane run, with each failed test
// file's own output: check (local and CI `--no-post`) and the merge gate. The writer's rules: test/lib/red-evidence.test.js; the train:
// test/merge/red-evidence-train.test.js; the older record tests: test/ship/cause-records-writers.test.js.
// Choices of this test (the spec leaves them open): the cause line is the last stderr line; the CI file section is the log's
// `-- <file> --` header, printed on stderr before that line; a lane's real `node --test` file is `test/a.test.js`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { fixture, seed, check, put } = require("../helpers/lanes");
const { gating } = require("../helpers/merge-gate");

// #973: a docs PR with no story; the gate is under test, so the short path is off
const NO_SHORT = { normal: { shortLines: 0 } };

const lastLine = (text) => String(text).trimEnd().split(/\r?\n/).pop();
const real = (f) => fs.realpathSync.native(f);
const causes = (trust) => (fs.existsSync(path.join(trust, "causes")) ? fs.readdirSync(path.join(trust, "causes")) : []);
const records = (trust) => causes(trust).filter((name) => name.endsWith(".json"));
const readRecord = (trust, name) => JSON.parse(fs.readFileSync(path.join(trust, "causes", name), "utf8"));
const pathOf = (line) => line.slice(line.lastIndexOf("(") + 1, -1);

/** lane A: a real failing `node --test` file; lane B: green with 70 KB of output */
function redProject(t) {
  const node = `"${process.execPath}"`;
  const p = fixture(t, { lanes: [
    { name: "A", command: `${node} --test --test-timeout=60000 test/a.test.js`, files: ["A/**"], cache: true },
    { name: "B", command: `${node} B.js`, files: ["B/**"], cache: true },
  ] });
  seed(p, p.config.lanes.map((lane) => lane.command));
  put(p.wt, "test/a.test.js", `require("node:test")("cart total é", () => { console.log("OUT-A own line"); throw new Error("red-evidence-marker é"); });\n`);
  put(p.wt, "B.js", `for (let i = 0; i < 1400; i++) console.log("BLANESPAM-" + "x".repeat(40));\n`);
  put(p.wt, "A/input.txt", "two"); put(p.wt, "B/input.txt", "two");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "red A");
  return p;
}

test("a red check: the last stderr line names one record with A's failed file and error text, none of B's output", (t) => {
  const p = redProject(t);
  const run = check(p);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  const line = lastLine(run.stderr);
  assert.match(line, /^cause: lane A failed \(/);
  assert.doesNotMatch(run.stderr, /^\| -- test\/a\.test\.js --$/m, "a local check prints the cause line only");
  assert.equal(records(p.trust).length, 1);
  const record = readRecord(p.trust, records(p.trust)[0]);
  assert.equal(real(pathOf(line)), real(path.join(p.trust, "causes", records(p.trust)[0])));
  assert.equal(record.command, "check");
  assert.equal(record.reason, "lane A failed");
  assert.equal(record.lanes.length, 1, "only the red lane");
  assert.equal(record.lanes[0].lane, "A");
  assert.equal(record.lanes[0].exit, 1);
  assert.deepEqual(record.lanes[0].files, [{ file: "test/a.test.js", tests: ["cart total é"] }]);
  assert.equal(record.lanes[0].complete, true);
  assert.equal(record.head, gitIn(p.wt, "rev-parse", "HEAD").trim());
  assert.ok(!record.failing.includes("failing tests:"), JSON.stringify(record.failing));
  const log = fs.readFileSync(path.join(p.trust, "causes", record.output), "utf8");
  assert.match(log, /^== lane A exit 1 ==$/m);
  assert.match(log, /^-- test\/a\.test\.js --$/m);
  assert.match(log, /red-evidence-marker é/);
  assert.match(log, /OUT-A own line/);
  assert.doesNotMatch(log, /BLANESPAM/);
  for (const name of fs.readdirSync(path.join(p.state, "checks")).filter((one) => one.endsWith(".json"))) {
    assert.doesNotMatch(fs.readFileSync(path.join(p.state, "checks", name), "utf8"), /"failed"/, "failed never enters checks/*.json");
  }
});

test("check --no-post prints the file section, then the cause line; without --no-post only the cause line", (t) => {
  const p = redProject(t);
  const ci = check(p, ["--no-post"]);
  assert.equal(ci.status, 1, ci.stdout + ci.stderr);
  const section = ci.stderr.search(/^\| -- test\/a\.test\.js --$/m);
  assert.ok(section >= 0, `the file section on stderr: ${ci.stderr}`);
  assert.match(ci.stderr, /OUT-A own line/);
  assert.ok(section < ci.stderr.lastIndexOf("cause: lane A failed ("), "the section comes first");
  assert.match(lastLine(ci.stderr), /^cause: lane A failed \(/);
  const local = check(p);
  assert.equal(local.status, 1, local.stdout + local.stderr);
  assert.match(lastLine(local.stderr), /^cause: lane A failed \(/);
  assert.doesNotMatch(local.stderr, /^\| -- test\/a\.test\.js --$/m);
});

test("a red merge gate saves one merge record with the lane and the cause line", (t) => {
  const p = gating(t, { work: { profiles: NO_SHORT } });
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.publish();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.equal(records(p.trust).length, 1, p.say(run));
  const record = readRecord(p.trust, records(p.trust)[0]);
  assert.equal(record.command, "merge");
  assert.equal(record.pr, 1);
  assert.equal(record.reason, "lane docs failed");
  assert.equal(record.lanes[0].lane, "docs");
  assert.equal(record.lanes[0].exit, 1);
  const line = lastLine(run.stderr);
  assert.match(line, /^cause: lane docs failed \(/);
  assert.equal(real(pathOf(line)), real(path.join(p.trust, "causes", records(p.trust)[0])));
});

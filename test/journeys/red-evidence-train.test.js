// Story #703 (docs/specs/red-evidence.md, Test plan 7): `merge --train` leaves one cause record per red gate, and its
// `Needs you:` line ends ` (cause: <record path>)`; the run stays exit 0. The train's other journeys: merge-train.test.js.
// Choices of this test (the spec leaves them open): a group of several PRs has `pr` null; the record's `head` is a commit id
// (the gated tip is built without a branch, so only its shape is asserted); a conflict record has no lanes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train } = require("../helpers/merge-train");

const TIMEOUT = { timeout: 300000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const real = (f) => fs.realpathSync.native(f);
const dir = (p) => path.join(p.trust, "causes");
const records = (p) => (fs.existsSync(dir(p)) && fs.statSync(dir(p)).isDirectory() ? fs.readdirSync(dir(p)).filter((name) => name.endsWith(".json")) : []);
const read = (p) => records(p).map((name) => ({ name, ...JSON.parse(fs.readFileSync(path.join(dir(p), name), "utf8")) }));
const needs = (run, pr) => say(run).split(/\r?\n/).filter((line) => line.startsWith(`Needs you: PR #${pr} `));
const pathOf = (line) => line.slice(line.lastIndexOf("(cause: ") + 8, -1);
const BROKEN = { files: { "A/pr2.txt": "BROKEN\n" } };

test("one red PR: one train record with its pr and head, the Needs you line ends with its path, exit 0", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "BROKEN\n" } }]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  const found = read(p);
  assert.equal(found.length, 1, say(run));
  assert.equal(found[0].command, "merge --train");
  assert.equal(found[0].pr, 1);
  assert.match(found[0].head, /^[0-9a-f]{7,40}$/);
  assert.equal(found[0].lanes[0].lane, "A");
  const line = needs(run, 1);
  assert.equal(line.length, 1, say(run));
  assert.match(line[0], / \(cause: .+\)$/);
  assert.equal(real(pathOf(line[0])), real(path.join(dir(p), found[0].name)));
  assert.doesNotMatch(say(run), /^cause: /m, "no separate cause: line");
});

test("two PRs, the second red: one record per red gate (the group, then the half), the line names the PR's record", TIMEOUT, (t) => {
  const p = train(t, [{}, BROKEN]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  const found = read(p);
  assert.equal(found.length, 2, say(run));
  assert.deepEqual(found.map((one) => one.pr).sort(), [2, null].sort(), "the group has pr null, the half is PR 2");
  const own = found.find((one) => one.pr === 2);
  const line = needs(run, 2);
  assert.equal(line.length, 1, say(run));
  assert.equal(real(pathOf(line[0])), real(path.join(dir(p), own.name)));
});

test("a conflict leaves one plain record (no lane) and the Needs you line names it", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/input.txt": "one from PR 1\n" } }, { files: { "A/input.txt": "one from PR 2\n" } }]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  const found = read(p);
  assert.equal(found.length, 1, say(run));
  assert.equal(found[0].pr, 2);
  assert.match(found[0].reason, /conflicts with PR #1/);
  assert.ok(!found[0].lanes || found[0].lanes.length === 0, "a red without a lane has no lanes");
  const line = needs(run, 2);
  assert.equal(line.length, 1, say(run));
  assert.equal(real(pathOf(line[0])), real(path.join(dir(p), found[0].name)));
});

test("a file in place of causes/: today's Needs you line, exit 0, nothing merged for the red PR", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "BROKEN\n" } }]);
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(dir(p), "a file");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  const line = needs(run, 1);
  assert.equal(line.length, 1, say(run));
  assert.match(line[0], /is red in the merge train: lane A failed/);
  assert.doesNotMatch(line[0], /\(cause: /);
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

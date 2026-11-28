// Fix round of story #82 after its real run (docs/specs/ship-merge.md): a new file's findings count from 0 in the
// merge gate's audit, and a pending PR check never merges (required or not). Fixture: test/helpers/merge-gate.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gating } = require("./helpers/merge-gate");
const { put, read } = require("./helpers/ship");

const DELAY = "await new Promise((done) => setTimeout(done, 100));\n"; // literal-delay finding (over 50 ms)
const ci = (name, bucket) => ({ name, state: bucket.toUpperCase(), bucket });

test("a PR adding a NEW test file with a literal delay is refused by the audit (absent on the base counts from 0)", (t) => {
  const p = gating(t);
  p.commit("test/realrun-delay.test.js", DELAY); p.publish();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /test\/realrun-delay\.test\.js:literal-delay/);
  assert.equal(p.merged(), false); assert.equal(read(p.file)[0].state, "OPEN");
});

// #229 fix round: a head changing only the version files over its one parent reuses the lanes of the parent's saved green
// check (lane A here); a head that also changes another file, or a saved check of another sha, reuses nothing.
const { save } = require("../scripts/ship/status");
const { gitIn } = require("./helpers/project");
/** PR #1: A/input.txt (lane A), a green check of A saved for `checked(parent)`, then a head changing the version files and `extra` */
function versionHead(t, extra = [], checked = (parent) => parent) {
  const p = gating(t);
  const parent = p.commit("A/input.txt", "two");
  save({ trust: p.trust }, checked(parent, p), p.config.lanes.filter((lane) => lane.name === "A"));
  for (const file of ["package.json", ".claude-plugin/plugin.json", ...extra]) put(p.wt, file, '{ "version": "0.1.3" }\n');
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version 0.1.3");
  p.publish();
  return p;
}

test("a head changing only the version files reuses its parent's green lane A; only B (the version files' lane) runs", (t) => {
  const p = versionHead(t);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["B"]);
});

test("a head changing the version files and another file (a hand edit) reuses nothing: every lane runs", (t) => {
  const p = versionHead(t, ["notes.txt"]);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
});

test("a saved green check of another sha than the version head's parent is never reused: every lane runs", (t) => {
  const p = versionHead(t, [], (parent, q) => q.git("rev-parse", "main").trim());
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
});

test("a pending PR check is never merged over: refused with no required checks, with the check required or not", (t) => {
  for (const required of [undefined, ["test"], ["other"]]) {
    const p = gating(t, required ? { prGate: { requiredChecks: required } } : {});
    p.commit("A/input.txt", "two"); p.publish();
    put(p.dir, "github.json.checks", JSON.stringify({ 1: [ci("test", "pending"), ci("lint", "pass")] }));
    const run = p.merge();
    assert.equal(run.status, 1, `required ${JSON.stringify(required)}: ${p.say(run)}`);
    assert.match(run.stderr, /pending/);
    assert.equal(p.merged(), false); assert.equal(read(p.file)[0].state, "OPEN");
  }
});

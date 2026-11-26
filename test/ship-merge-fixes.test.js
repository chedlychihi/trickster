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

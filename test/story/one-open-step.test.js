// #1273 value 8 (docs/specs/first-try.md, journey one-open-step, Test plan 9): `story end` and `step drop` mean the same
// open step: a parked one does not stop the end, an old type can be dropped, and the refusal names each step's command.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, story } = require("../helpers/inbox-work");

const PAST = "2026-11-01T09:00:00.000Z";
const step = (id, type, more = {}) => ({ id, type, text: `step ${id} é`, done: false, at: PAST, addedAt: PAST, ...more });

test("story end names each open step's own command, an old type is dropped, and a parked step does not stop the end", { timeout: 240000 }, (t) => {
  const steps = [step(1, "task", { resolution: { kind: "parked", story: 2, by: "claude", at: PAST } }), step(2, "review"), step(3, "question", { answer: null })];
  const p = inbox(t, [story(1, { kind: "chore", nextStep: 4, steps }), story(2, { kind: "chore" })]);
  const end = () => p.cli(["end", "1", "dropped", "--why", "not needed"]);
  const held = end();
  assert.equal(held.status, 1, held.stdout);
  assert.match(held.stderr, /trickster story step (move\|)?drop 1\.2/);
  assert.match(held.stderr, /trickster story answer 1\.3/);
  assert.doesNotMatch(held.stderr, /\b1\.1\b/);
  const dropped = p.cli(["step", "drop", "1.2", "--why", "old"]);
  assert.equal(dropped.status, 0, dropped.stderr);
  assert.equal(p.cli(["answer", "1.3", "no"]).status, 0);
  const done = end();
  assert.equal(done.status, 0, done.stderr);
});

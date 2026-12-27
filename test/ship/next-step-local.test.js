// #1256 Part A, journey local-route: with checks on the PC, built calls the reviewer and ships nothing; the approval on a
// green head starts the one ship. Choices of the helper: test/helpers/next-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world } = require("../helpers/next-step");

const T = { timeout: 240000 };
const approve = (p) => p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });

test("built calls the reviewer and ships nothing; approved on green ships once", T, async (t) => {
  const p = world(t, { ci: "local" });
  p.work("two"); p.handoff();
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  p.builds();
  await p.settle();
  assert.equal(p.rows().length, 0, "no ship before the approval");
  assert.match(p.next(), /"A change" \(#1\).*Start trickster:card-reviewer/);
  approve(p); approve(p);
  await p.settle();
  assert.equal(p.rows().length, 1);
  assert.equal(p.created().length, 1);
});

test("with builders 0 a stopped ship's call names the main conversation and no agent", T, (t) => {
  const p = world(t, { ci: "local", profile: { builders: 0 } });
  p.work("two"); p.handoff();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "red", reason: "Light check red" });
  const said = p.next();
  assert.match(said, /"A change" \(#1\).*main conversation/);
  assert.doesNotMatch(said, /Start trickster:(builder|test-writer|pr-shipper|ci-fixer)/);
});

test("a clone still on light reads as normal: a stopped ship's call names the pr-shipper (#1078)", T, (t) => {
  const p = world(t, { ci: "local" });
  p.git("config", "--local", "trickster.work", "light");
  p.work("two"); p.handoff();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "red", reason: "check red" });
  assert.match(p.next(), /"A change" \(#1\).*trickster:pr-shipper/);
});

// #1427 (docs/specs/big-story-in-parts.md): a part is done only with a built naming it, written after the part was last
// opened or reopened, and an approval after that built at a commit that holds it. World: test/helpers/opens-green.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { built } = require("../helpers/opens-green");

const T = { timeout: 300000 };
/** story #1 with the steps "Part A:" (1.1) and "Part B:" (1.2) */
function parts(p) {
  p.story("set", "1", "--done-when", "The change works");
  for (const part of ["A", "B"]) p.story("step", "add", "1", "task", `Part ${part}: the ${part} half`, "--serves", "1");
  return p;
}
const rebuilt = (p, part) => p.fact(1, "built", { branch: "feature/x", commit: p.head(), part });
const ship = (p, part) => { const done = p.run("ship", [...p.args, "--story", "1", "--part", part]); assert.equal(done.status, 0, p.say(done)); };
const review = (p) => p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
const tick = (p, step) => p.story("tick", `1.${step}`, p.head());
const refusedTick = (p, step) => {
  const done = p.run("story", ["tick", `1.${step}`, p.head()], { cwd: p.main });
  assert.notEqual(done.status, 0, p.say(done));
  assert.match(p.say(done), /is not approved yet/);
};
const nextOf = (p) => { const done = p.run("next", ["1"], { cwd: p.main }); assert.equal(done.status, 0, p.say(done)); return done.stdout; };
/** the check's or the merge's settle at the head, with no new verdict */
function settle(p) {
  const store = require("../../scripts/story/store").openStore(p.main);
  return require("../../scripts/hooks/review-settle").settle({ root: p.main, store, now: Date.now() }, 1, p.head(), "check", { green: true });
}
/** Part A built, shipped to its draft and approved */
function approvedA(t) {
  const p = parts(built(t));
  rebuilt(p, "A");
  ship(p, "A");
  p.checks("pass");
  review(p);
  p.idle();
  assert.equal(p.factsOf("approved").length, 1, "setup: approved");
  return p;
}

test("Part B with no commit of its own is reviewed again and ticked at A's head", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  rebuilt(p, "B");
  settle(p);
  assert.equal(p.factsOf("approved").length, 1, "A's verdicts approve no Part B");
  refusedTick(p, 2);
  review(p);
  assert.equal(p.factsOf("approved").length, 2);
  tick(p, 2);
});

test("Part A built again after its approval is ticked on a fresh approval", T, (t) => {
  const p = approvedA(t);
  rebuilt(p, "A");
  refusedTick(p, 1);
  review(p);
  tick(p, 1);
});

test("a builder's built on a later part than the open one is refused", T, (t) => {
  const p = parts(built(t));
  const { refusal } = require("../../scripts/story/fact-check");
  const ctx = { root: p.main, store: require("../../scripts/story/store").openStore(p.main) };
  assert.match(String(refusal(ctx, { id: 1, role: "builder", message: `${p.report()} part=B` })), /part=B is not the open part.*part=A/);
});

test("a built of Part B written before Part A's tick builds no Part B", T, (t) => {
  const p = parts(built(t));
  rebuilt(p, "B");
  rebuilt(p, "A");
  ship(p, "A");
  p.checks("pass");
  review(p);
  tick(p, 1);
  refusedTick(p, 2);
});

test("an unticked part needs a new build and a new approval", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  p.story("untick", "1", "1");
  refusedTick(p, 1);
  assert.match(nextOf(p), /build Part A/);
  rebuilt(p, "A");
  refusedTick(p, 1);
  review(p);
  tick(p, 1);
});

test("a part reopened by a changed spec line needs a new build", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  const store = require("../../scripts/story/store").openStore(p.main);
  const spec = "# S\n\nDone when: it works\n\n## Parts\n\n| Part | One concern | Build items |\n|---|---|---|\n| A | a wholly other half | 2 |\n| B | the B half | 2 |\n";
  const done = require("../../scripts/story/spec-parts").steps(store, store.read().items.find((one) => one.id === 1), { text: spec });
  assert.ok(!done.error, done.error);
  refusedTick(p, 1);
});

test("a late approval of Part A's commit approves no Part B", T, (t) => {
  const p = approvedA(t);
  const a = p.head();
  tick(p, 1);
  p.work("three");
  rebuilt(p, "B");
  ship(p, "B");
  p.fact(1, "approved", { sha: a });
  refusedTick(p, 2);
});

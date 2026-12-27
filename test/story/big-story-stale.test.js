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

const open = (p) => require("../../scripts/story/store").openStore(p.main);
const itemOf = (store, id = 1) => store.read().items.find((one) => one.id === id);
const factsOf = (store) => require("../../scripts/story/facts").readFacts(store.factsFile).facts.filter((one) => String(one.story) === "1");
/** Part A approved and ticked, Part B built and shipped at A's head */
function builtB(t) {
  const p = approvedA(t);
  tick(p, 1);
  rebuilt(p, "B");
  ship(p, "B");
  return p;
}

test("Part B at A's head names the card-reviewer again", T, (t) => {
  assert.match(builtB(t).next(), /Start trickster:card-reviewer/);
});

test("the watch counts no verdict from before the open part's build", T, (t) => {
  const p = builtB(t), store = open(p);
  const said = require("../../scripts/story/watch-results").saidOf(store, itemOf(store), factsOf(store), p.head(), 1);
  assert.deepEqual([said.judged, said.approved], [[], false]);
});

test("a security approval from before the open part's build neither stands nor blocks a new look", T, (t) => {
  const p = parts(built(t));
  p.fact(1, "verdict", { role: "security-reviewer", verdict: "APPROVED", sha: p.head() }, 0, "security-reviewer");
  const store = open(p);
  const stands = () => require("../../scripts/ship/approval-subject").lookStands({ root: p.main, store, now: Date.now() }, store, itemOf(store), p.head(), factsOf(store),
    require("../../scripts/hooks/review-reads").budget());
  assert.equal(stands(), p.head(), "setup: it stands before the build");
  rebuilt(p, "A");
  assert.equal(stands(), null, "at the head");
  p.commit("docs/note.md", "note");
  rebuilt(p, "A");
  assert.equal(stands(), null, "carried");
});

test("the merge's reader owes both looks again for a new build of a part", T, (t) => {
  const p = parts(built(t));
  for (const role of ["security-reviewer", "card-reviewer"]) p.fact(1, "verdict", { role, verdict: "APPROVED", sha: p.head() }, 0, role);
  const store = open(p), ctx = { root: p.main, store, now: Date.now() };
  const lines = () => require("../../scripts/ship/review-refusal").reviews(ctx, { config: store.config }, store, { ...itemOf(store), route: { path: "risky" } },
    { number: 1, headRefOid: p.head(), baseRefName: "main" }, { knobs: { review: "risky" }, why: "risky route" }, null, null, false).join("\n");
  assert.doesNotMatch(lines(), /APPROVED at/, "setup: both count");
  rebuilt(p, "A");
  assert.match(lines(), /needs the security-reviewer's APPROVED/);
  assert.match(lines(), /needs the card-reviewer's APPROVED/);
  assert.doesNotMatch(lines(), /not at the PR head/, "the old yes is at this very head");
});

test("a build before its part was added, or beside an unreadable time, builds no part; a missing time is as before", () => {
  const { partState } = require("../../scripts/story/steps-ship"), sha = "a".repeat(40);
  const before = "2026-12-01T12:00:00.000Z", at = "2026-12-01T12:00:01.000Z", after = "2026-12-01T12:00:02.000Z";
  const state = (step, named) => partState({ steps: [{ id: 1, type: "task", text: "Part A: x", done: false, ...step }] },
    [{ kind: "built", ts: at, data: { commit: sha, ...named } }, { kind: "approved", ts: at, data: { sha } }], { local: true, shipped: true }).state;
  for (const named of [{ part: "A" }, {}]) {
    assert.equal(state({ addedAt: before }, named), "tick");
    assert.equal(state({}, named), "tick", "no time at all");
    assert.equal(state({ addedAt: after }, named), "build", "added later");
    assert.equal(state({ openedAt: after }, named), "build", "reopened later");
    assert.equal(state({ addedAt: "x" }, named), "build", "unreadable addedAt");
    assert.equal(state({ openedAt: "x" }, named), "build", "unreadable openedAt");
  }
});

test("parts added by the spec after a letterless build and its approval need a new build each", T, (t) => {
  const p = built(t);
  p.story("set", "1", "--done-when", "The change works");
  p.ship();
  p.checks("pass");
  review(p);
  p.idle();
  const store = open(p);
  const spec = "# S\n\nDone when: it works\n\n## Parts\n\n| Part | One concern | Build items |\n|---|---|---|\n| A | the A half | 2 |\n| B | the B half | 2 |\n";
  const done = require("../../scripts/story/spec-parts").steps(store, itemOf(store), { text: spec });
  assert.ok(!done.error, done.error);
  const [a] = require("../../scripts/story/spec-parts").partSteps(itemOf(store));
  refusedTick(p, a.id);
  assert.match(nextOf(p), /build Part A/);
});

test("an approved Part B dropped and another Part B added is not ticked", T, (t) => {
  const p = builtB(t);
  review(p);
  p.story("step", "drop", "1.2", "--why", "other plan");
  p.story("step", "add", "1", "task", "Part B: a wholly other thing", "--serves", "1");
  refusedTick(p, 3);
  assert.match(nextOf(p), /build Part B/);
});

test("a step moved to another story opens then", T, (t) => {
  const p = built(t);
  p.add("Second");
  p.story("set", "1", "--done-when", "The change works");
  p.story("step", "add", "1", "task", "Part A: the A half", "--serves", "1");
  const before = Date.now();
  p.story("step", "move", "1.1", "--to", "2");
  assert.ok(Date.parse(itemOf(open(p), 2).steps.at(-1).openedAt) >= before);
});

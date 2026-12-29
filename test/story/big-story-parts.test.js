// #1427 (spec big-story-in-parts), journey parts-rounds: a story with `Part <letter>:` steps ships each part to one
// draft PR, is ticked part by part and merges once. Steps 1-10 of the Test plan. Real CLI and hooks, a real git remote,
// the fake gh; helpers: test/helpers/next-step.js, opens-green.js (built), own-start.js (a story ready to merge).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, until } = require("../helpers/next-step");
const { built } = require("../helpers/opens-green");
const { autoMergeOn } = require("../helpers/switch");
const { ready, merges, rowOf } = require("../helpers/own-start");
const { sweep } = require("../../scripts/codex/sweep");

const T = { timeout: 300000 };
const TICK_A = (p) => `part approved: tick it (trickster story tick 1.1 ${p.head().slice(0, 9)})`;
const BUILD_B = "part done: build Part B (save its card, then start the builder)";

/** story #1 gets the steps "Part A:" (1.1) and "Part B:" (1.2); `old`: its built facts name no part (before the change) */
function parts(p, { old = false } = {}) {
  p.story("set", "1", "--done-when", "The change works");
  for (const part of ["A", "B"]) p.story("step", "add", "1", "task", `Part ${part}: the ${part} half`, "--serves", "1");
  if (!old) rebuilt(p, "A");
  return p;
}
const refusedTick = (p, step, commit = p.head()) => {
  const done = p.run("story", ["tick", `1.${step}`, commit], { cwd: p.main });
  assert.notEqual(done.status, 0, p.say(done));
  assert.match(p.say(done), /is not approved yet/);
};
const tick = (p, step, commit = p.head()) => p.story("tick", `1.${step}`, commit);
const rebuilt = (p, part) => p.fact(1, "built", { branch: "feature/x", commit: p.head(), part });
const ship = (p, part) => { const done = p.run("ship", [...p.args, "--story", "1", "--part", part]); assert.equal(done.status, 0, p.say(done)); };
/** on the GitHub route: the reviewer's yes on a green check; the idle agent makes this session the one that is told */
function approve(p) {
  p.checks("pass");
  p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  p.idle();
  assert.equal(p.factsOf("approved").length, 1, "setup: approved");
}
const nextOf = (p) => { const done = p.run("next", ["1"], { cwd: p.main }); assert.equal(done.status, 0, p.say(done)); return done.stdout; };
/** every `trickster ship` started from here on, as its arguments → reader of the list */
function shipCalls(p) {
  const log = path.join(p.dir, "ship calls.log"), preload = path.join(p.dir, "ship calls.js");
  fs.writeFileSync(preload, `if (process.argv[2] === "ship") require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + "\\n");`);
  p.env.NODE_OPTIONS = `--require "${preload.replace(/\\/g, "/")}"`;
  return () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
}
const partOf = (args) => args[args.indexOf("--part") + 1];
/** on the GitHub route: Part A built, shipped to its draft and approved */
function approvedA(t) {
  const p = parts(built(t));
  ship(p, "A");
  approve(p);
  return p;
}

test("parts-rounds 1: a built head with A and B open is shipped as Part A, to a draft", T, async (t) => {
  const p = parts(built(t));
  p.handoff();
  const calls = shipCalls(p);
  p.builds();
  await p.settle();
  assert.deepEqual(calls().map(partOf), ["A"], JSON.stringify(p.item().log));
  assert.equal(p.created().length, 1);
  assert.equal(p.pr().isDraft, true);
});

test("parts-rounds 2: A approved and green, B open: the tick is the next step, nothing merges", T, async (t) => {
  const p = approvedA(t);
  t.after(() => sweep(p.dir)); // a merge wrongly started is detached
  await p.watched(); // reads the run green
  autoMergeOn(p);
  p.idle(); // an agent's end asks for the merge
  const said = p.next();
  assert.ok(said.includes(TICK_A(p)), said);
  assert.doesNotMatch(said, /trickster merge/);
  const one = nextOf(p);
  assert.ok(one.includes(TICK_A(p)), one);
  assert.doesNotMatch(one, /^(next|run):|waiting merge|trickster merge/m);
  assert.equal(rowOf(p), undefined, "no merge started");
});

test("parts-rounds 3: A ticked, B open: build Part B, never a tick for B", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  for (const said of [p.next(), nextOf(p)]) {
    assert.ok(said.includes(BUILD_B), said);
    assert.doesNotMatch(said, /story tick 1\.2|part approved/);
  }
});

test("parts-rounds 4: a green head with B open stays a draft, and next says why", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  rebuilt(p, "B");
  ship(p, "B");
  p.row({ kind: "check", on: "github", status: "green", story: "1", sha: p.head() });
  const said = p.next();
  assert.equal(p.readies(), 0, said);
  assert.equal(p.pr().isDraft, true);
  assert.match(said, /PR 1 stays a draft: Part B is open/);
});

test("parts-rounds 5 and 6: with B open nothing merges; the tick of B alone starts the one merge", { timeout: 400000 }, async (t) => {
  const p = parts(ready(t));
  p.shipHead();
  p.approved();
  tick(p, 1);
  p.commit("A/input.txt", "three");
  rebuilt(p, "B");
  p.shipHead();
  p.approveIt(); // B approved, not ticked
  assert.equal(rowOf(p), undefined, "no merge starts while B is open");
  const refused = p.run("merge", ["1"], { cwd: p.main });
  assert.notEqual(refused.status, 0, p.say(refused));
  assert.match(p.say(refused), /waits for its checklist/);
  assert.equal(merges(p).length, 0);
  tick(p, 2);
  assert.equal(rowOf(p)?.head, p.head(), "the tick starts the merge");
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
});

test("parts-rounds 7: A ticked with the commit that holds its work, not the head: build Part B, never a tick for B", T, (t) => {
  const p = parts(built(t));
  const work = p.head();
  p.work("a review fix");
  rebuilt(p, "A");
  ship(p, "A");
  p.row({ kind: "check", on: "github", status: "green", story: "1", sha: p.head() });
  approve(p);
  tick(p, 1, work);
  const said = nextOf(p);
  assert.ok(said.includes(BUILD_B), said);
  assert.doesNotMatch(said, /1\.2|part approved/);
});

test("parts-rounds 8: B's tests committed, not built: build Part B, no reviewer call, no ship", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  p.commit("test/b.test.js", "// b\n", "Tests first: part B (failing)");
  p.push();
  for (const said of [p.next(), nextOf(p)]) {
    assert.ok(said.includes(BUILD_B), said);
    assert.doesNotMatch(said, /Start trickster:card-reviewer|trickster ship/);
  }
});

test("parts-rounds 9: local route, A approved and not shipped: ship Part A first, then the tick, with no draft and no merge", T, async (t) => {
  const p = world(t, { ci: "local" });
  p.work("two"); p.idle();
  parts(p);
  p.handoff();
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  rebuilt(p, "A");
  for (const role of ["card-reviewer", "security-reviewer"]) p.fact(1, "verdict", { role, verdict: "APPROVED", sha: p.head() }, 0, role);
  p.fact(1, "approved", { sha: p.head() }, 0, "reviewer");
  assert.doesNotMatch(p.next(), /part approved/);
  const calls = shipCalls(p);
  p.idle(); // an agent's end asks for the ship
  await p.settle();
  assert.deepEqual(calls().map(partOf), ["A"], JSON.stringify(p.item().log));
  assert.deepEqual(p.rows().map((row) => row.status), ["green"]);
  const said = p.next();
  assert.ok(said.includes(TICK_A(p)), said);
  assert.doesNotMatch(said, /trickster merge/);
  assert.ok(!p.calls().some((args) => args.includes("--draft")), "not a draft");
});

test("parts-rounds 10: autoMerge off, B approved and green on the draft: the tick of B opens it, the merge stays the owner's", T, async (t) => {
  const p = approvedA(t);
  tick(p, 1);
  p.commit("A/input.txt", "three");
  p.push();
  rebuilt(p, "B");
  ship(p, "B");
  fs.writeFileSync(p.file, JSON.stringify([{ ...p.pr(), headRefOid: p.head() }])); // the fake keeps the head it was opened at
  p.checks("pass");
  p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  p.idle();
  await p.watched();
  assert.equal(p.readies(), 0, "a draft while B is open");
  assert.equal(p.pr().isDraft, true);
  tick(p, 2);
  assert.equal(p.readies(), 1);
  assert.equal(p.pr().isDraft, false);
  assert.equal(rowOf(p), undefined, "no merge started");
  assert.equal(p.calls().filter((args) => args[0] === "pr" && args[1] === "merge").length, 0);
  assert.match(nextOf(p), /trickster merge 1\b/);
});

test("a fix commit on Part A after its tick builds no Part B", T, (t) => {
  const p = approvedA(t);
  tick(p, 1);
  p.work("a fix on A");
  rebuilt(p, "A");
  const said = nextOf(p);
  assert.ok(said.includes(BUILD_B), said);
  refusedTick(p, 2);
});

test("a builder's built on a story with open parts names its part", T, (t) => {
  const p = parts(built(t));
  const { refusal } = require("../../scripts/story/fact-check");
  const ctx = { root: p.main, store: require("../../scripts/story/store").openStore(p.main) };
  const ask = (message) => String(refusal(ctx, { id: 1, role: "builder", message }));
  assert.match(ask(p.report()), /part=<letter>.*open part is A/);
  assert.match(ask(`${p.report()} part=Z`), /part=Z is no part/);
  assert.doesNotMatch(ask(`${p.report()} part=A`), /part=/);
});

test("a part is ticked only when it is built, approved and shipped; never two on one approval", T, (t) => {
  const p = parts(built(t));
  refusedTick(p, 1); // built, not reviewed
  ship(p, "A");
  approve(p);
  refusedTick(p, 2); // B before A
  tick(p, 1);
  refusedTick(p, 2); // A's approval is not B's
});

test("a story from before the part letter finishes on one approval at the head", T, (t) => {
  const p = parts(built(t), { old: true });
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }); // after the steps opened, naming no part
  refusedTick(p, 1);
  ship(p, "B");
  approve(p);
  tick(p, 1);
  tick(p, 2);
});

test("a dropped or parked part counts neither as ticked nor as open", () => {
  const { partState, openPart } = require("../../scripts/story/steps-ship");
  const step = (id, letter, more) => ({ id, type: "task", text: `Part ${letter}: x`, done: false, ...more });
  const facts = [{ kind: "built", ts: "2026-12-01T10:00:00Z", data: { part: "B" } }];
  const dropped = step(3, "C", { done: true, doneAt: "2026-12-02T10:00:00Z", resolution: { kind: "dropped" } });
  const a = step(1, "A", { done: true, doneAt: "2026-11-30T10:00:00Z" });
  const where = { local: true, shipped: false };
  assert.equal(partState({ steps: [a, step(2, "B"), dropped] }, facts, where).state, "review");
  const parked = { steps: [a, step(2, "B", { done: true }), step(3, "C", { resolution: { kind: "parked" } })] };
  assert.equal(partState(parked, facts, where).state, "merge");
  assert.equal(openPart(parked), false);
});
const openParts = (...names) => ({ id: 1, steps: names.map((name, at) => ({ id: at + 1, type: "task", text: `Part ${name}: x`, done: false, addedAt: "2026-12-01T09:00:00Z" })) });
const written = (kind, data) => ({ kind, ts: "2026-12-01T10:00:00Z", data }); const stateOf = (item, facts) => require("../../scripts/story/steps-ship").partState(item, facts, { contains: (commit, sha) => commit === "ccc" && ["ccc", "ddd"].includes(sha), local: true, shipped: true });
const ticked = (item, doneAt) => Object.assign(item.steps[0], { done: true, doneAt }) && item;
test("#1490 a yes before its built line counts once: the built commit or one holding it, never one an earlier built line used", () => {
  const state = (sha) => stateOf(openParts("A", "B"), [written("approved", { sha }), written("built", { part: "A", commit: "ccc" })]).state;
  assert.deepEqual(["ccc", "ddd", "eee"].map(state), ["tick", "tick", "review"]);
  const used = [written("built", { part: "A", commit: "ccc" }), written("approved", { sha: "ccc" }), written("built", { part: "B", commit: "ccc" })]; assert.equal(stateOf(ticked(openParts("A", "B"), "2026-12-01T09:30:00Z"), used).state, "review");
});
test("#1490 one built line naming part=A,B counts for both parts; a --part ship reads numbered parts too", () => {
  const item = openParts("A", "B"), facts = [written("built", { part: "A,B", commit: "ccc" }), written("approved", { sha: "ccc" })];
  assert.equal(require("../../scripts/story/steps-ship").partMissing(item, "A,B"), null);
  assert.equal(stateOf(item, facts).state, "tick");
  const next = stateOf(ticked(item, "2026-12-01T11:00:00Z"), facts);
  assert.deepEqual([next.state, next.part], ["tick", "B"]);
  assert.equal(require("../../scripts/checks/old-parts").shipParts(openParts("1", "2"), "1"), "1");
});

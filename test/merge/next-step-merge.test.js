// #1256 Part D, journey merge-start (Spec values 7, 8): approved and green, autoMerge on: `merge --auto` starts by itself,
// once. Then the recap is asked for; a red run of main is one repair call (#1288). Helper: test/helpers/next-step.js
// over test/helpers/merge-gate.js (lanes, fake gh, bare remote). The journeys own-start and queued-refusal of #1289 part A
// too (helper test/helpers/own-start.js; its attack list: own-start.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { world, until, put } = require("../helpers/next-step");
const { openPr } = require("../helpers/ship");
const H = require("../helpers/own-start");
const Queue = require("../../scripts/ship/merge-queue");
const { pidAlive } = require("../../scripts/lib/parent-watch");

const { ready, merges, rowOf, logOf, launch, own, holdLock, holdByChild, queued, drain, ownMerges, later, away } = H;

const T = { timeout: 400000 };
test("approved and green with autoMerge on: the merge starts by itself, once, and the recap is asked for", T, async (t) => {
  const p = ready(t);
  p.next(); // the first run sets the start mark: only merges after it count
  p.approveIt(); p.again("card-reviewer", { verdict: "APPROVED", sha: p.head() }); // a second start at one head is refused (value 6)
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
  assert.match(p.next(), /"A change" \(#1\).*story recap 1/);
});

test("the head moved after the ship (a base merge, a fix): the verdict there starts the merge", T, async (t) => {
  const p = ready(t);
  p.commit("A/input.txt", "three"); p.publish(); openPr(p); // the built commit is behind the head now
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  p.approveIt();
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
});

test("autoMerge off: nothing merges, the merge is a call", T, (t) => {
  const p = ready(t, { on: false });
  p.approveIt();
  assert.equal(merges(p).length, 0);
  assert.match(p.next(), /"A change" \(#1\).*trickster merge 1\b/);
});

test("a config change is never merged by itself: the refusal is the call", T, async (t) => {
  const p = ready(t, { file: "trickster.config.json" });
  p.review("security-reviewer", { verdict: "APPROVED", sha: p.head() }); // a config change runs strict: without it the gate asks for this review first
  p.approveIt();
  await until(() => /"A change" \(#1\).*config or workflow change/.test(p.next()));
  assert.equal(merges(p).length, 0);
});

/** waits for the merge trickster started: merged, or its process gone */
const ended = (p) => until(() => p.factsOf("merged").length > 0 || Boolean(rowOf(p) && !pidAlive(rowOf(p).pid)));

for (const [name, key, value] of [["riskyMerge on", "riskyMerge", "on"], ["a night run", "nightRun", later()]]) {
  test(`own start: an approved, green risky pull request merges by itself with ${name}`, T, async (t) => {
    const p = ready(t, { risky: "route" });
    p.owner(key, value);
    p.approveIt();
    await ended(p);
    assert.equal(merges(p).length, 1, logOf(p));
  });
}

test("own start: in Away, with or without a night run, it merges nothing; after Away it does", T, async (t) => {
  const p = ready(t, { risky: "route" });
  p.owner("riskyMerge", "on");
  p.approved();
  away(p, true);
  for (const what of ["Away", "Away and a night run"]) {
    if (what !== "Away") p.owner("nightRun", later());
    const done = await own(t, p).done;
    assert.notEqual(done.code, 0, `${what}: ${done.output}`);
    assert.equal(merges(p).length, 0, what);
  }
  away(p, false);
  await ownMerges(t, p);
});

test("own start: queued, then asked by the main conversation: one queued run, judged as main", T, async (t) => {
  const p = ready(t, { risky: "route" });
  p.owner("riskyMerge", "on");
  const release = await queuedOwn(t, p);
  const asked = await launch(t, p, ["merge", "1", "--auto"], { CLAUDE_CODE_SESSION_ID: "s-main" }).done;
  assert.equal(asked.code, 0, asked.output);
  assert.deepEqual(queued(p), [{ args: ["1", "--auto"], by: null, head: p.head(), session: "s-main" }]);
  release();
  const said = await drain(t, p);
  assert.equal(merges(p).length, 1, said);
});

test("own start: refused by day, it merges the same head once when a night run starts and another story has an event", T, async (t) => {
  const p = ready(t, { risky: "files" });
  p.add("Second", "--branch", "feature/y");
  // #1406: a build under a night run waits for the owner's first round
  p.story("log", "2", "--kind", "decision", "--first-round", "--source", "a second story", "first round answered");
  p.approveIt();
  await ended(p);
  assert.equal(merges(p).length, 0);
  assert.match(p.next(), /merge refused: risky: waits for you, type "risky merge on".*trickster merge 1 --auto/, logOf(p));
  const head = p.head();
  p.owner("nightRun", later());
  p.idle({ id: 2 });
  p.idle({ id: 2 });
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
  assert.ok(merges(p)[0].includes(head), "the same head");
});

/** story #1's own merge queued behind a held lock, its process over → the release of the lock */
async function queuedOwn(t, p, hold = holdLock) {
  const release = await hold(t, p);
  p.approveIt();
  await until(() => queued(p).length === 1 && !pidAlive(rowOf(p).pid));
  return release;
}

test("queued refusal: the story's line says why and what to run, also while another merge runs", T, async (t) => {
  const p = ready(t, { risky: "route" });
  const release = await queuedOwn(t, p);
  assert.doesNotMatch(p.next(), /merge refused/, "queued: the running merge takes it");
  release();
  await drain(t, p);
  const refused = /merge refused: risky: waits for you, type "risky merge on".*trickster merge 1 --auto/;
  assert.match(p.next(), refused, logOf(p));
  await holdLock(t, p);
  assert.match(p.next(), refused, "another merge runs");
});

test("queued refusal: the running merge died with the entry taken: the line says the queued merge never ran", T, async (t) => {
  const p = ready(t);
  const holder = await queuedOwn(t, p, holdByChild);
  holder.release();
  assert.doesNotMatch(p.next(), /merge refused/, "the lock is free, its holder lives: it takes the queue next");
  Queue.take(p.main); // taken by the holder, which then died
  await holder.die();
  assert.match(p.next(), /merge refused: its queued merge never ran.*trickster merge 1 --auto/, logOf(p));
});

test("queued refusal: one that waits for the owner keeps its own words and gets no command", T, async (t) => {
  const p = ready(t, { file: "trickster.config.json" });
  p.review("security-reviewer", { verdict: "APPROVED", sha: p.head() }); // a config change runs strict
  const release = await queuedOwn(t, p);
  release();
  await drain(t, p);
  const said = p.next();
  assert.match(said, /merge refused: .*config or workflow change/, logOf(p));
  assert.doesNotMatch(said, /trickster merge 1 --auto/);
});

test("queued refusal: one refused in Away gets no command, also after Away ends", T, async (t) => {
  const p = ready(t, { risky: "route" });
  p.owner("riskyMerge", "on");
  const release = await queuedOwn(t, p);
  away(p, true);
  release();
  await drain(t, p);
  for (const what of ["Away", "back"]) {
    if (what === "back") away(p, false);
    const said = p.next();
    assert.match(said, /merge refused: Away.*never/, `${what}: ${logOf(p)}`);
    assert.doesNotMatch(said, /trickster merge 1 --auto/, what);
  }
});

test("main red after a merge is one repair call per red commit, first in the list", T, (t) => {
  const p = world(t);
  p.next(); // the start mark
  p.work("two");
  p.git("merge", "-q", "--no-ff", "-m", "Merge pull request #1", "feature/x");
  p.git("push", "-q", "origin", "main");
  const sha = p.git("rev-parse", "main").trim();
  p.fact(1, "merged", { pr: 1, sha }, 0, "merge");
  put(p.dir, "github.json.runs", JSON.stringify([{ databaseId: 7, headSha: sha, status: "completed", conclusion: "failure", url: "https://github.com/acme/shop/actions/runs/7", workflowName: "trickster-ci",
    jobs: [{ databaseId: 70, name: "check (ubuntu-latest)", status: "completed", conclusion: "failure", annotations: [], steps: [{ name: "Check one lane", conclusion: "failure" }] }] }]));
  p.doctor(); p.doctor();
  const said = p.next();
  const red = new RegExp(`main is red at ${sha.slice(0, 7)}[0-9a-f]* \\(check \\(ubuntu-latest\\), test "check \\(ubuntu-latest\\)"\\): start its repair: trickster story add`, "g");
  assert.equal((said.match(red) || []).length, 1, said);
  assert.match(said.split("\n").find((line) => line.trim()), /main is red/);
});

test("a recap line saved before the merge counts; a second pull request merged after it wants a new one (#1375)", T, (t) => {
  const p = world(t);
  p.next(); // the start mark
  p.story("recap", "1", "new", "Quiet watch", "Only news wakes the conversation.");
  p.fact(1, "merged", { pr: 1, sha: p.head() }, 0, "merge");
  assert.doesNotMatch(p.next(), /story recap 1/);
  p.fact(1, "merged", { pr: 2, sha: p.head() }, 0, "merge");
  assert.match(p.next(), /story recap 1/);
});

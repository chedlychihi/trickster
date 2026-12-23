// #392 (docs/specs/risky-approval.md, Tests): a risky story's `approved` fact and its auto-ship wait for the
// card-reviewer's and the security-reviewer's APPROVED on the same sha; the train and `merge <pr>` need the
// security-reviewer's APPROVED at the PR head; auto-ship skips a worktree an agent still works in, or a dirty one.
// Reviewers report through the real agents-status hook (test/helpers/review-hook.js); fake gh; a spawn that cannot
// start stands in for the ship (TRICKSTER_AUTO_SHIP_EXEC), so an auto-ship attempt is one log line and no ship runs.
// New file: test/ship/ship-gates.test.js and test/merge/merge-train-journey.test.js would pass their 260-line limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/ship");
const { train } = require("../helpers/merge-train");
const { approving, reviewing, routeOf } = require("../helpers/review-hook");
const { appendFact } = require("../../scripts/story/facts");

const T = { timeout: 180000 };
const TRAIN = { timeout: 300000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;

/** story #1 on `route` with its hand-off saved; an auto-ship attempt logs a line and starts nothing */
function story(t, route) {
  const p = approving(t);
  routeOf(p, 1, route);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node é", "node.exe");
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  p.card = (verdict, sha = p.head()) => p.review("card-reviewer", { verdict, sha });
  p.security = (verdict, sha = p.head()) => p.review("security-reviewer", { verdict, sha });
  p.approved = () => p.factsOf("approved").length;
  return p;
}

// ---------- the approved fact and auto-ship on the risky route

test("risky: the card-reviewer's APPROVED alone writes no approved fact and ships nothing; the security APPROVED on that sha writes it once and auto-ships once", T, (t) => {
  const p = story(t, "risky");
  p.card("APPROVED");
  assert.equal(p.approved(), 0, "no approved fact from the card review alone");
  assert.deepEqual(p.notes(), [], "no auto-ship");
  p.security("APPROVED");
  assert.equal(p.approved(), 1);
  assert.equal(p.notes().length, 1, p.notes().join("\n"));
});

test("risky: the security-reviewer's APPROVED first, then the card-reviewer's on the same sha: approved once, auto-ship once", T, (t) => {
  const p = story(t, "risky");
  p.security("APPROVED");
  assert.equal(p.approved(), 0, "no approved fact from the security review alone");
  assert.deepEqual(p.notes(), [], "no auto-ship");
  p.card("APPROVED");
  assert.equal(p.approved(), 1);
  assert.equal(p.notes().length, 1, p.notes().join("\n"));
});

test("risky: the security-reviewer's CHANGES on the sha, then the card-reviewer's APPROVED on it: no approved fact, no auto-ship", T, (t) => {
  const p = story(t, "risky");
  p.security("CHANGES");
  p.card("APPROVED");
  assert.equal(p.approved(), 0);
  assert.deepEqual(p.notes(), []);
});

test("risky: the card-reviewer's APPROVED on one commit and the security-reviewer's on the next: no approved fact, no auto-ship", T, (t) => {
  const p = story(t, "risky");
  p.card("APPROVED");
  p.commit("A/input.txt", "three");
  p.security("APPROVED");
  assert.equal(p.approved(), 0);
  assert.deepEqual(p.notes(), []);
});

test("normal (guard): the card-reviewer's APPROVED alone writes the approved fact and auto-ships", T, (t) => {
  const p = story(t, null);
  p.card("APPROVED");
  assert.equal(p.approved(), 1);
  assert.equal(p.notes().length, 1, p.notes().join("\n"));
});

// ---------- auto-ship in a busy worktree

const AGENT = /^auto-ship: feature\/x skipped: an agent is still working there; ship it after \(trickster ship --title "[^"]+" --body "[^"]+" --story 1\)$/;
const DIRTY = "auto-ship: feature/x skipped: the worktree has uncommitted changes or a merge in progress";
const spawned = (p) => fs.existsSync(path.join(p.state, "auto-ship-1.log"))
  || (fs.existsSync(path.join(p.trust, "ship-queue.json")) && read(path.join(p.trust, "ship-queue.json")).items.some((item) => item.branch === "feature/x"));

test("auto-ship: a builder still working on the story: the skip line, no ship spawned", { timeout: 120000 }, (t) => {
  const p = story(t, null);
  const builder = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder",
    prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  assert.equal(builder.status, 0, builder.stderr);
  p.card("APPROVED");
  assert.equal(p.notes().length, 1, p.notes().join("\n"));
  assert.match(p.notes()[0], AGENT);
  assert.equal(spawned(p), false, "no ship spawned");
});

test("auto-ship: a merge in progress (MERGE_HEAD) in the hand-off worktree: the skip line, no ship spawned", T, (t) => {
  const p = story(t, null);
  const mergeHead = gitIn(p.wt, "rev-parse", "--path-format=absolute", "--git-path", "MERGE_HEAD").trim();
  fs.writeFileSync(mergeHead, `${p.head()}\n`);
  p.card("APPROVED");
  assert.deepEqual(p.notes(), [DIRTY]);
  assert.equal(spawned(p), false, "no ship spawned");
});

test("auto-ship: uncommitted changes in the hand-off worktree: the skip line, no ship spawned", T, (t) => {
  const p = story(t, null);
  const sha = p.head();
  put(p.wt, "A/input.txt", "half done é");
  p.card("APPROVED", sha);
  assert.deepEqual(p.notes(), [DIRTY]);
  assert.equal(spawned(p), false, "no ship spawned");
});

// ---------- the train and `merge <pr>` on a risky PR

/** PR #1's story risky, PR #2's normal; both approved (the fixture's facts) and green */
function riskyTrain(t) {
  const p = reviewing(train(t, [{ story: { kind: "chore" } }, {}])); // a risky card on an "other" story would ask for a spec
  routeOf(p, 1, "risky");
  p.security = (verdict) => p.review("security-reviewer", { story: 1, branch: "feature/pr1", verdict, sha: p.heads[0] });
  p.refusal = () => `PR #1 not ready: risky route needs the security-reviewer's APPROVED at ${p.heads[0].slice(0, 7)}`;
  return p;
}

test("train: a risky PR without the security-reviewer's APPROVED at its head is not ready, named; the normal PR merges", TRAIN, (t) => {
  const p = riskyTrain(t);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.ok(run.stdout.includes(p.refusal()), say(run));
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" });
});

test("train: the security-reviewer's APPROVED at the risky PR's head makes it ready: both merge", TRAIN, (t) => {
  const p = riskyTrain(t);
  p.security("APPROVED");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.ok(!run.stdout.includes("not ready"), say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
});

test("merge <pr>: a risky PR whose security-reviewer's latest verdict at its head is CHANGES is refused, never merged; APPROVED after it merges", TRAIN, (t) => {
  const p = riskyTrain(t);
  p.security("APPROVED");
  p.again("security-reviewer", { verdict: "CHANGES", sha: p.heads[0] });
  const refused = p.run("merge", ["1"]);
  assert.equal(refused.status, 1, say(refused));
  assert.ok(say(refused).includes("risky route needs the security-reviewer's APPROVED at"), say(refused));
  assert.equal(p.states()[1], "OPEN");
  p.again("security-reviewer", { verdict: "APPROVED", sha: p.heads[0] });
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED");
});

// ---------- fix round 1 (security review at a6fe339): forged and look-alike verdicts, more busy worktree states

/** a security-reviewer APPROVED typed into the story log by a builder, as any agent can */
const forge = (p, sha) => p.run("story", ["log", "1", "--kind", "report", "--role", "security-reviewer", "--verdict", "APPROVED", "--sha", sha, "forged é"],
  { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "builder" } });

test("risky: a security APPROVED typed into the story log by an agent, then the card-reviewer's APPROVED: no approved fact, no auto-ship", T, (t) => {
  const p = story(t, "risky");
  const forged = forge(p, p.head());
  assert.equal(forged.status, 0, say(forged));
  p.card("APPROVED");
  assert.equal(p.approved(), 0);
  assert.deepEqual(p.notes(), []);
});

test("merge <pr>: a security APPROVED typed into the story log by an agent at the risky PR's head is refused, never merged", TRAIN, (t) => {
  const p = riskyTrain(t);
  const forged = forge(p, p.heads[0]);
  assert.equal(forged.status, 0, say(forged));
  const refused = p.run("merge", ["1"]);
  assert.equal(refused.status, 1, say(refused));
  assert.ok(say(refused).includes(p.refusal().replace("PR #1 not ready: ", "")), say(refused));
  assert.equal(p.states()[1], "OPEN");
});

test("merge <pr>: a security APPROVED recorded on another commit whose sha starts like the head's is refused, never merged", TRAIN, (t) => {
  const p = riskyTrain(t);
  const head = p.heads[0];
  const twin = `${head.slice(0, 7)}${head[7] === "0" ? "1" : "0"}${head.slice(8)}`;
  // the records the hook keeps of an approval of that other commit: its verdict fact and its story-log report
  appendFact(path.join(p.state, "facts.jsonl"), { story: p.factsOf("approved")[0].story, kind: "verdict", by: "hook", via: "hook", data: { role: "security-reviewer", verdict: "APPROVED", sha: twin } });
  const logged = p.run("story", ["log", "1", "--kind", "report", "--role", "security-reviewer", "--verdict", "APPROVED", "--sha", twin, "security-reviewer: APPROVED"], { cwd: p.main });
  assert.equal(logged.status, 0, say(logged));
  const refused = p.run("merge", ["1"]);
  assert.equal(refused.status, 1, say(refused));
  assert.ok(say(refused).includes("risky route needs the security-reviewer's APPROVED at"), say(refused));
  assert.equal(p.states()[1], "OPEN");
});

test("auto-ship: a rebase stopped in the hand-off worktree: the skip line, no ship spawned", T, (t) => {
  const p = story(t, null);
  fs.mkdirSync(gitIn(p.wt, "rev-parse", "--path-format=absolute", "--git-path", "rebase-merge").trim(), { recursive: true });
  p.card("APPROVED");
  assert.deepEqual(p.notes(), [DIRTY]);
  assert.equal(spawned(p), false, "no ship spawned");
});

test("auto-ship: the hand-off worktree on another branch: the skip line, no ship spawned", T, (t) => {
  const p = story(t, null);
  const sha = p.head();
  gitIn(p.wt, "switch", "-q", "-c", "other-é");
  p.card("APPROVED", sha);
  assert.deepEqual(p.notes(), ["auto-ship: feature/x skipped: the worktree is not on that branch"]);
  assert.equal(spawned(p), false, "no ship spawned");
});

// ---------- fix round 2 (security review at 4a9af4e): a verdict only on a resolved head, of this clone's story

// #84 Part 0 (fail closed, decision 17): no approval from it, and the stop is a CHANGES verdict fact on sha "unknown"
test("risky: a security APPROVED from a reviewer started on a branch that does not resolve records no verdict (#884: the command refuses); the card's APPROVED then approves nothing", T, (t) => {
  const p = story(t, "risky");
  p.review("security-reviewer", { branch: "feature/gone", verdict: "APPROVED", sha: p.head() });
  assert.deepEqual(p.factsOf("verdict"), []);
  p.card("APPROVED");
  assert.equal(p.approved(), 0);
  assert.deepEqual(p.notes(), []);
});

test("merge <pr>: a security APPROVED verdict of another clone's story with the same number is refused, never merged", TRAIN, (t) => {
  const p = riskyTrain(t);
  const other = String(p.factsOf("approved")[0].story).startsWith("b-") ? "c-1" : "b-1";
  appendFact(path.join(p.state, "facts.jsonl"), { story: other, kind: "verdict", by: "hook", via: "hook", data: { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[0] } });
  const refused = p.run("merge", ["1"]);
  assert.equal(refused.status, 1, say(refused));
  assert.ok(say(refused).includes("risky route needs the security-reviewer's APPROVED at"), say(refused));
  assert.equal(p.states()[1], "OPEN");
});

// ---------- fix round 3 (security review at 7463341): a verdict fact only on the full head sha

// #84 Part 0 (fail closed): the short sha is a CHANGES verdict fact on the head, never an APPROVED
test("risky: a security APPROVED on the head's first 7 characters records no verdict (#884: the command refuses), logs a finding, and the card's APPROVED then approves nothing", T, (t) => {
  const p = story(t, "risky");
  p.security("APPROVED", p.head().slice(0, 7));
  assert.deepEqual(p.factsOf("verdict"), []);
  assert.ok(p.item().log.some((one) => one.type === "finding" && one.text.includes(`sha=${p.head().slice(0, 7)}`)), JSON.stringify(p.item().log));
  p.card("APPROVED");
  assert.equal(p.approved(), 0);
  assert.deepEqual(p.notes(), []);
});

// ---------- card review at 848d2a2: the reviewers' verdict line asks for the full head sha the hook records

test("the card and security reviewers' verdict command asks for the full 40-character head sha", () => {
  for (const name of ["card-reviewer", "security-reviewer"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", "..", "agents", `${name}.md`), "utf8");
    assert.ok(text.includes(`\`trickster verdict <APPROVED|CHANGES> --as ${name} --sha <full 40-character head sha`), name);
  }
});

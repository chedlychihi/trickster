// The merge train's split and stale-branch journeys (fix #312, found in the first real train 28-11: PRs behind the base,
// a split half gated on the bare base and called green, a Version commit pushed on a stale branch, the right half never
// run). Fixture: test/helpers/merge-train.js with `behind` (the base moves after the PR branches were made, on the dev
// channel by a "Version" commit, as on 28-11); gate-lane.js logs the files each lane run saw. Effects are checked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train } = require("../helpers/merge-train");

const TIMEOUT = { timeout: 300000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const baseHas = (p, file) => p.remoteGit("ls-tree", "-r", "--name-only", "refs/heads/main").split("\n").includes(file);
const baseVersion = (p) => JSON.parse(p.remoteGit("show", "refs/heads/main:package.json")).version;
const ancestor = (p, sha, ref) => { try { p.remoteGit("merge-base", "--is-ancestor", sha, ref); return true; } catch { return false; } };
/** lane A's runs (every PR changes A/), with the PR files each saw */
const gatesOfA = (p) => p.logs().filter((one) => one.lane === "A").map((one) => one.seen.filter((file) => /^pr\d+\.txt$/.test(file)));
const trainRuns = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "train");

test("stale branches: PRs behind the base are brought up to date before the Version commit and merge without conflicts", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { dev: true, behind: true });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" }, say(run));
  for (const file of ["A/pr1.txt", "A/pr2.txt", "B/base.txt"]) assert.ok(baseHas(p, file), file);
  assert.equal(baseVersion(p), "0.1.3-dev.2", "the train's Version, after the base's own 0.1.3-dev.1");
  assert.ok(gatesOfA(p).some((seen) => seen.includes("pr1.txt") && seen.includes("pr2.txt")), `one gate saw both PRs: ${JSON.stringify(gatesOfA(p))}`);
  assert.ok(ancestor(p, p.heads[1], "refs/heads/main"), "PR 2's own commits reached the base (never reset away)");
});

test("split: every half is gated on its own PRs, never the bare base; the PR after the red one and the right half still merge", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "BROKEN\n" } }, {}, {}], { dev: true, behind: true }); // 28-11: #136 | #133 then #134
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED", 3: "MERGED" }, say(run));
  assert.ok(!baseHas(p, "A/pr1.txt") && baseHas(p, "A/pr2.txt") && baseHas(p, "A/pr3.txt"), "PR 2 and 3 reached the base, PR 1 never");
  assert.deepEqual(p.facts("red").map((one) => [String(one.story), one.data.lane]), [["1", "A"]], "PR 1 alone is red, found by its lane");
  const bare = gatesOfA(p).filter((seen) => !seen.length);
  assert.deepEqual(bare, [], `a gate ran on the base without any PR of its half: ${JSON.stringify(gatesOfA(p))}`);
  assert.ok(gatesOfA(p).some((seen) => seen.includes("pr2.txt") && !seen.includes("pr1.txt")), "PR 2 was gated without PR 1");
});

test("zero changed files: a PR that changes nothing over the base is red, never merged untested; the rest of the train merges", TIMEOUT, (t) => {
  const p = train(t, [{}, {}]);
  p.remoteGit("update-ref", "refs/heads/main", p.heads[0]); // PR 1's commit already is the base: it adds nothing
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" }, say(run));
  assert.deepEqual(p.facts("red").map((one) => [String(one.story), /changes no file/.test(one.data.reason)]), [["1", true]], say(run));
  assert.deepEqual(p.facts("merged").map((one) => String(one.story)), ["2"], "no merged fact for the PR that changed nothing");
  assert.deepEqual(trainRuns(p).map((one) => one.status), ["red"], "the run is not green");
});

test("merge error: GitHub refuses a PR: the train stops naming it, nothing after it merges, no Version commit pushed, state clean", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MERGE_REFUSE: "1" });
  assert.equal(run.status, 1, say(run));
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "OPEN" }, say(run));
  assert.ok(say(run).split(/\r?\n/).some((line) => /merge conflicts/.test(line) && /#1\b/.test(line)), `the stop line names PR #1:\n${say(run)}`);
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), p.heads[1], "no Version commit pushed on PR 2's branch");
  assert.deepEqual(p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean), ["refs/tags/v0.1.2"], "no tag");
  assert.deepEqual(p.left(), { worktrees: [], refs: [] });
  assert.ok(!fs.existsSync(p.lockFile()), "the lock went with the train");
  assert.notDeepEqual(trainRuns(p).map((one) => one.status), ["green"]);
});

test("mergeability: GitHub says the PR carrying the Version commit conflicts: the Version commit is never pushed, no tag", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MERGE_REFUSE: "2" });
  assert.equal(run.status, 1, say(run));
  assert.equal(p.states()[2], "OPEN", say(run));
  assert.ok(say(run).split(/\r?\n/).some((line) => /conflict/i.test(line) && /#2\b/.test(line)), `the stop line names PR #2:\n${say(run)}`);
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), p.heads[1], "no Version commit pushed on PR 2's branch");
  assert.deepEqual(p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean), ["refs/tags/v0.1.2"], "no tag");
});

test("mergeability UNKNOWN (GitHub computes it lazily): the check asks again until MERGEABLE, then the Version commit is pushed and merged", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MERGEABLE: "2:UNKNOWN,MERGEABLE" });
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" }, say(run));
  assert.ok(Number(fs.readFileSync(`${p.file}.mergeable`, "utf8")) >= 2, "PR 2's mergeable was asked again after UNKNOWN");
});

test("mergeability UNKNOWN until the deadline: refused naming it, the Version commit never pushed, no tag", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MERGEABLE: "2:UNKNOWN" });
  assert.equal(run.status, 1, say(run));
  assert.equal(p.states()[2], "OPEN", say(run));
  assert.ok(say(run).split(/\r?\n/).some((line) => /UNKNOWN/.test(line) && /#2\b/.test(line)), `the stop line names PR #2 and UNKNOWN:\n${say(run)}`);
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), p.heads[1], "no Version commit pushed on PR 2's branch");
  assert.deepEqual(p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean), ["refs/tags/v0.1.2"], "no tag");
});

test("single dev merge (trickster merge <pr>): a branch behind the base is merged up to date before its Version commit and merges", TIMEOUT, (t) => {
  const p = train(t, [{}], { dev: true, behind: true });
  const run = p.run("merge", ["1"], { env: p.env });
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" }, say(run));
  for (const file of ["A/pr1.txt", "B/base.txt"]) assert.ok(baseHas(p, file), file);
  assert.equal(baseVersion(p), "0.1.3-dev.2", "the merge's Version, after the base's own 0.1.3-dev.1");
  assert.ok(ancestor(p, p.heads[0], "refs/heads/main"), "PR 1's own commits reached the base (never reset away)");
});

// #375 (docs/specs/switch-part-a.md, Spec value 4): the train applies the merge gate's behind-the-base rule to each PR:
// only the lanes of what the base changed run (on the tip), the PR's own lanes reuse its head's green check
test("behind the base: a PR whose head is green re-runs only the lane of the base's change (B), not its own lane A", TIMEOUT, (t) => {
  const p = train(t, [{}], { behind: true });
  require("../../scripts/ship/status").save({ trust: p.trust }, p.heads[0], p.config.lanes.filter((lane) => lane.name === "A"));
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.deepEqual(p.ran(), ["B"], "base changed B/base.txt: lane B only");
  assert.ok(p.logs()[0].seen.includes("base.txt"), "B ran on the tip, with the base's change");
});

// #375 fix round 1 (card review S1), round 2 (S3): every PR of a group reuses its head's green unless the base or another
// PR of the group changed its lanes' files; the clone keeps one green per commit. PR 1 changes A, PR 2 docs, the base B
const laneGreen = (p, head, name) => require("../../scripts/ship/status").save({ trust: p.trust, config: p.config }, head, p.config.lanes.filter((lane) => lane.name === name));
test("behind the base, a group of two green PRs re-runs only the lane of the base's change (B)", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "docs/pr2.md": "change 2\n" } }], { behind: true });
  laneGreen(p, p.heads[0], "A"); laneGreen(p, p.heads[1], "docs");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" }, say(run));
  assert.deepEqual(p.ran(), ["B"], say(run));
});

test("ship A, ship B, merge A behind the base: A's green, saved before B's, is reused: only B (the base's lane) runs", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "docs/pr2.md": "change 2\n" } }], { behind: true });
  laneGreen(p, p.heads[0], "A"); laneGreen(p, p.heads[1], "docs"); // each ship saves its head's green
  const run = p.run("merge", ["1"], { env: p.env });
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.ran(), ["B"], say(run));
});

// #375 fix round 1 (card review S2): on channel dev the Version commit's gate reuses the green of the first gate's temp
// merge (the same tree as the bump's merge): lane A (the PR's own, green) never runs, B (the base's) runs once
test("single dev merge behind the base: the PR's green lane A never runs, the base's B runs once", TIMEOUT, (t) => {
  const p = train(t, [{}], { dev: true, behind: true });
  require("../../scripts/ship/status").save({ trust: p.trust }, p.heads[0], p.config.lanes.filter((lane) => lane.name === "A"));
  const run = p.run("merge", ["1"], { env: p.env });
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" }, say(run));
  assert.deepEqual(p.ran(), ["B"], say(run));
});

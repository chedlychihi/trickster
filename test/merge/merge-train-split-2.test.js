// The merge train's split and stale-branch journeys, part 2 (#708): see merge-train-split.test.js for fix #312.
const test = require("node:test");
const assert = require("node:assert/strict");
const { train } = require("../helpers/merge-train");

const say = (run) => `${run.stdout}\n${run.stderr}`;
const baseHas = (p, file) => p.remoteGit("ls-tree", "-r", "--name-only", "refs/heads/main").split("\n").includes(file);
const baseVersion = (p) => JSON.parse(p.remoteGit("show", "refs/heads/main:package.json")).version;
const ancestor = (p, sha, ref) => { try { p.remoteGit("merge-base", "--is-ancestor", sha, ref); return true; } catch { return false; } };

test("mergeability UNKNOWN until the deadline: refused naming it, the Version commit never pushed, no tag", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_MERGEABLE: "2:UNKNOWN" });
  assert.equal(run.status, 1, say(run));
  assert.equal(p.states()[2], "OPEN", say(run));
  assert.ok(say(run).split(/\r?\n/).some((line) => /UNKNOWN/.test(line) && /#2\b/.test(line)), `the stop line names PR #2 and UNKNOWN:\n${say(run)}`);
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), p.heads[1], "no Version commit pushed on PR 2's branch");
  assert.deepEqual(p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean), ["refs/tags/v0.1.2", "refs/tags/v0.1.2-dev.1"], "no tag");
});

test("single dev merge (trickster merge <pr>): a branch behind the base is merged up to date before its Version commit and merges", { timeout: 300000 }, (t) => {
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
test("behind the base: a PR whose head is green re-runs only the lane of the base's change (B), not its own lane A", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { behind: true });
  require("../helpers/saved-green").savedGreen(p, p.heads[0], ["A"]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.deepEqual(p.ran(), ["B"], "base changed B/base.txt: lane B only");
  assert.ok(p.logs()[0].seen.includes("base.txt"), "B ran on the tip, with the base's change");
});

// #375 fix round 1 (card review S1), round 2 (S3): every PR of a group reuses its head's green unless the base or another
// PR of the group changed its lanes' files; the clone keeps one green per commit. PR 1 changes A, PR 2 docs, the base B
const laneGreen = (p, head, name) => require("../helpers/saved-green").savedGreen(p, head, [name]);
test("behind the base, a group of two green PRs re-runs only the lane of the base's change (B)", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, { files: { "docs/pr2.md": "change 2\n" } }], { behind: true });
  laneGreen(p, p.heads[0], "A"); laneGreen(p, p.heads[1], "docs");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" }, say(run));
  assert.deepEqual(p.ran(), ["B"], say(run));
});

test("ship A, ship B, merge A behind the base: A's green, saved before B's, is reused: only B (the base's lane) runs", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, { files: { "docs/pr2.md": "change 2\n" } }], { behind: true });
  laneGreen(p, p.heads[0], "A"); laneGreen(p, p.heads[1], "docs"); // each ship saves its head's green
  const run = p.run("merge", ["1"], { env: p.env });
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.ran(), ["B"], say(run));
});

// #375 fix round 1 (card review S2): on channel dev the Version commit's gate reuses the green of the first gate's temp
// merge (the same tree as the bump's merge): lane A (the PR's own, green) never runs, B (the base's) runs once
test("single dev merge behind the base: the PR's green lane A never runs, the base's B runs once", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { dev: true, behind: true });
  require("../helpers/saved-green").savedGreen(p, p.heads[0], ["A"]);
  const run = p.run("merge", ["1"], { env: p.env });
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" }, say(run));
  assert.deepEqual(p.ran(), ["B"], say(run));
});

// The merge train's journeys, races (#291, docs/specs/merge-train.md): the base or a PR's head moves while a train runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { train, say, baseHas } = require("../helpers/merge-train");

const TIMEOUT = { timeout: 300000 };
const remoteRefs = (p) => p.remoteGit("for-each-ref", "--format=%(refname) %(objectname)").split("\n").filter((line) => line && !line.startsWith("refs/heads/main "));

test("races: the base moved by another merge before the next merge: the rest is rebuilt on the new base and gated", TIMEOUT, (t) => {
  const p = train(t, [{}, {}, {}]);
  const run = p.train([], { FAKE_GH_FOREIGN_AFTER: "1" });
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED", 3: "MERGED" }, say(run));
  assert.equal(p.gates(), 2, "the first tip, then the rest rebuilt on the moved base");
  for (const file of ["foreign.txt", "A/pr1.txt", "A/pr2.txt", "A/pr3.txt"]) assert.ok(baseHas(p, file), file);
  const heads = p.merges().map((one) => one.head);
  assert.deepEqual(heads.filter((head) => p.heads.includes(head)), p.heads, "each PR merged at its tested head, in order");
});

test("races: the base moved while the dev Version commit was certified: that PR is not merged, the line names the commit", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { dev: true });
  const run = p.train([], { FAKE_GH_FOREIGN_ON_STATUS: "main" }); // the status post of the Version commit lets another merge land
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0]], "nothing merged after the base moved");
  assert.ok(baseHas(p, "foreign.txt"), "the other merge landed");
  const version = p.remoteGit("rev-parse", "refs/heads/feature/pr2");
  assert.equal(p.remoteGit("log", "-1", "--format=%s", version), "Version 0.1.3-dev.1", "the certified Version commit stays on PR 2's branch");
  assert.equal(p.remoteGit("rev-parse", `${version}^`), p.heads[1]);
  assert.ok(say(run).split(/\r?\n/).some((line) => /moved/.test(line) && line.includes(version.slice(0, 7))), `a line names the pushed Version commit:\n${say(run)}`);
  const tags = p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean);
  assert.deepEqual(tags, ["refs/tags/v0.1.2", "refs/tags/v0.1.2-dev.1"], "no tag for a group that did not merge whole");
  assert.deepEqual(p.left(), { worktrees: [], refs: [] });
  assert.equal(run.status, 1, "a train stopped before its last merge is not a success");
  const runs = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "train");
  assert.deepEqual(runs.map((one) => one.status), ["stopped"], "the runs log says stopped, as a stopped check does");
  const records = fs.readdirSync(path.join(p.state, "checks")).filter((name) => name.includes("-train-")).map((name) => JSON.parse(fs.readFileSync(path.join(p.state, "checks", name), "utf8")));
  assert.deepEqual(records.map((one) => one.lanes.map((lane) => lane.status)), [["stopped"]], "the Running now record is not green");
});

test("races: a PR pushed while in the train leaves it, the rest restart and merge; nothing unmerged is pushed", TIMEOUT, (t) => {
  const pending = { "A/pr2.txt": "change 2\n" };
  const p = train(t, [{}, { files: pending }, {}]);
  // PR 2's head is pushed while its train runs (gate-lane.js, file move-head): written once the remote's path is known
  gitIn(p.wt, "checkout", "-q", "feature/pr2");
  fs.writeFileSync(path.join(p.wt, "move-head"), JSON.stringify({ remote: p.remote, branch: "feature/pr2" }));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "PR 2: move its head while gated");
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/feature/pr2");
  const head2 = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "checkout", "-q", "feature/x");
  p.remoteGit("update-ref", "refs/pull/2/head", head2);
  p.fact(2, "approved", "reviewer", { sha: head2 }); // approved at the head the PR has when the train starts (#702)
  const prs = JSON.parse(fs.readFileSync(p.file, "utf8"));
  prs[1].headRefOid = head2;
  fs.writeFileSync(p.file, JSON.stringify(prs));
  const statuses = JSON.parse(fs.readFileSync(`${p.file}.statuses`, "utf8"));
  statuses[head2] = [{ context: "local checks", state: "success" }];
  fs.writeFileSync(`${p.file}.statuses`, JSON.stringify(statuses));
  const before = remoteRefs(p).filter((line) => !line.startsWith("refs/heads/feature/pr2 "));
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "MERGED" }, say(run));
  const moved = fs.readFileSync(path.join(p.main, ".git", "moved-head"), "utf8").trim();
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), moved, "PR 2's branch is as its author pushed it");
  assert.ok(!baseHas(p, "A/pr2.txt") && !baseHas(p, "move-head"), "PR 2 never reaches the base");
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[2]]);
  // #877: the merged PRs 1 and 3 lose their branches to the merge's cleanup; nothing else moves
  assert.deepEqual(remoteRefs(p).filter((line) => !line.startsWith("refs/heads/feature/pr2 ")), before.filter((line) => !/^refs\/heads\/feature\/pr[13] /.test(line)), "no other ref on the remote moved or appeared");
  assert.ok(p.gates() >= 2, "the rest is gated again without PR 2");
});

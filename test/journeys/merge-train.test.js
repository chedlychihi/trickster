// The merge train's journeys (#291, docs/specs/merge-train.md, Test plan 1, 3-8): `trickster merge --train` on a project
// with N open PRs (test/helpers/merge-train.js: fake gh making real merge commits on a bare remote, gate-lane.js lanes;
// PRs change A/ so one gate run is one run of lane A). Effects are checked: PR states, the remote's merge commits, tags,
// facts, gate runs, comments, what is left behind; wording only where the spec fixes it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { until } = require("../helpers/ship");
const { train } = require("../helpers/merge-train");
const { deadPid } = require("../helpers/merge-gate");

const TIMEOUT = { timeout: 300000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const RUNNING = /a merge is running \(PR/;
const goAway = (p) => { p.git("config", "--local", "trickster.mode", "away"); p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString()); };
const remoteRefs = (p) => p.remoteGit("for-each-ref", "--format=%(refname) %(objectname)").split("\n").filter((line) => line && !line.startsWith("refs/heads/main "));
const baseHas = (p, file) => p.remoteGit("ls-tree", "-r", "--name-only", "refs/heads/main").split("\n").includes(file);

test("ready: a PR without its approved fact, Look OK, green local status or tests-written is not picked", TIMEOUT, (t) => {
  const p = train(t, [
    { story: { look: true } },
    { story: { look: true, approved: false } },
    { story: { look: true }, status: false },
    { story: { look: true, kind: "feature" } }, // a feature story with no tests-written fact
    {}, // no Look OK
  ], { ui: { lookStep: true } });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "OPEN", 4: "OPEN", 5: "OPEN" });
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0]]);
});

test("build: a PR conflicting with an earlier one leaves with red naming it; the rest merge; no checkout touched", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/input.txt": "one from PR 1\n" } }, {}, { files: { "A/input.txt": "one from PR 3\n" } }]);
  const before = { main: p.git("rev-parse", "HEAD"), mainStatus: p.git("status", "--porcelain"), wt: gitIn(p.wt, "rev-parse", "HEAD"), wtStatus: gitIn(p.wt, "status", "--porcelain") };
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED", 3: "OPEN" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[1]]);
  const red = p.facts("red").filter((one) => String(one.story) === "3");
  assert.equal(red.length, 1, JSON.stringify(p.facts("red")));
  assert.equal(red[0].data.pr, 3);
  assert.equal(red[0].data.reason, "conflicts with PR #1");
  const runs = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "train");
  assert.deepEqual(runs.map((one) => one.status), ["red"], "a PR left for conflicts makes the run red (#312)");
  assert.equal(p.gates(), 1, "PR 3 left before the gate: one run for 1 and 2");
  assert.deepEqual({ main: p.git("rev-parse", "HEAD"), mainStatus: p.git("status", "--porcelain"), wt: gitIn(p.wt, "rev-parse", "HEAD"), wtStatus: gitIn(p.wt, "status", "--porcelain") }, before, "the tip is built without a checkout");
  assert.deepEqual(p.left().refs, []);
});

test("green: 3 PRs, one gate run, 3 merge commits in order, the Version commit on the last PR only, one tag, 3 merged facts", TIMEOUT, (t) => {
  const p = train(t, [{}, {}, {}], { dev: true });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.gates(), 1, `one gate run for the whole train: ${JSON.stringify(p.ran())}`);
  const merges = p.merges();
  assert.equal(merges.length, 3);
  assert.deepEqual(merges.slice(0, 2).map((one) => one.head), p.heads.slice(0, 2), "PR 1 and 2 merge at their own heads");
  assert.equal(p.remoteGit("log", "-1", "--format=%s", merges[2].head), "Version 0.1.3-dev.1", "the last PR merges with the Version commit");
  assert.equal(p.remoteGit("rev-parse", `${merges[2].head}^`), p.heads[2], "on the last PR's own head");
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr1"), p.heads[0], "no Version commit on PR 1");
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), p.heads[1], "no Version commit on PR 2");
  const tags = p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean);
  assert.deepEqual(tags.sort(), ["refs/tags/v0.1.2", "refs/tags/v0.1.3-dev.1"], "one tag for the group");
  assert.equal(p.remoteGit("rev-parse", "refs/tags/v0.1.3-dev.1^{commit}"), merges[2].sha, "the tag on the last merge");
  const merged = p.facts("merged");
  assert.deepEqual(merged.map((one) => [String(one.story), one.data.pr, one.data.train]).sort(), [["1", 1, 3], ["2", 2, 3], ["3", 3, 3]]);
  assert.match(run.stdout, /Train: PR #1, #2, #3: green, merged as v0\.1\.3-dev\.1/);
  // #342 (docs/specs/board-redesign.md, In flight band): the train's record carries its steps for the band's graph
  const records = fs.readdirSync(path.join(p.state, "checks")).filter((name) => name.includes("-train-")).map((name) => JSON.parse(fs.readFileSync(path.join(p.state, "checks", name), "utf8")));
  assert.deepEqual(records.map((one) => (one.steps || []).map((step) => [step.name, step.status])),
    [[["sync", "green"], ["merge gate", "green"], ["merge", "green"], ["tag", "green"]]], "sync, merge gate, merge, tag, each done");
  assert.deepEqual(records.map((one) => one.prs), [[1, 2, 3]], "the record names the PRs it holds (the board drops them from needs you, #363)");
  assert.deepEqual(p.left(), { worktrees: [], refs: [] }, "refs and worktrees gone after green");
});

test("red: PR 2 of 4 breaks a lane: halves rebuilt, 1, 3 and 4 merge, PR 2 gets red, a needs-you line and a comment", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "A/pr2.txt": "BROKEN\n" } }, {}, {}]);
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "MERGED", 4: "MERGED" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[2], p.heads[3]], "in order, each on the base after the half before");
  assert.ok(!baseHas(p, "A/pr2.txt"), "the red PR's change never reaches the base");
  const red = p.facts("red").filter((one) => String(one.story) === "2");
  assert.equal(red.length, 1, JSON.stringify(p.facts("red")));
  assert.equal(red[0].data.pr, 2);
  assert.equal(red[0].data.lane, "A");
  assert.ok("tests" in red[0].data, "the failing tests are recorded");
  assert.ok(p.facts("red").every((one) => String(one.story) === "2"), "no other PR is red");
  const comments = p.comments();
  assert.equal(comments.length, 1, JSON.stringify(comments));
  assert.equal(comments[0].pr, 2);
  assert.match(comments[0].body, /\bA\b/, "the comment names the lane");
  assert.ok(say(run).split(/\r?\n/).some((line) => /needs you/i.test(line) && /#2\b/.test(line)), `a needs-you line for PR #2:\n${say(run)}`);
  assert.ok(p.gates() <= 5, `gate runs ${p.gates()} (at most 5)`);
  assert.deepEqual(p.left(), { worktrees: [], refs: [] }, "refs and worktrees gone after red");
});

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
  assert.deepEqual(tags, ["refs/tags/v0.1.2"], "no tag for a group that did not merge whole");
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
  assert.deepEqual(remoteRefs(p).filter((line) => !line.startsWith("refs/heads/feature/pr2 ")), before, "no other ref on the remote moved or appeared");
  assert.ok(p.gates() >= 2, "the rest is gated again without PR 2");
});

test("lock: a second train or a single merge while a train runs is refused; the lock goes with the train", TIMEOUT, async (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "change 1\n", hold: "kept running\n" } }, {}]);
  const common = path.join(p.main, ".git");
  const first = p.start("merge", ["--train"]);
  await until(() => fs.existsSync(path.join(common, "lane-held")) || first.child.exitCode !== null);
  assert.ok(fs.existsSync(path.join(common, "lane-held")), "the first train reached its gate");
  const second = p.train();
  assert.equal(second.status, 1, say(second));
  assert.match(say(second), RUNNING);
  const single = p.run("merge", ["2"]);
  assert.equal(single.status, 1, say(single));
  assert.match(say(single), RUNNING);
  fs.writeFileSync(path.join(common, "lane-release"), "go");
  const done = await first.done;
  assert.equal(done.code, 0, done.output);
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  assert.doesNotMatch(say(p.train()), RUNNING, "the finished train left no lock");
});

test("lock: a train that throws leaves no ref, no worktree and no lock", TIMEOUT, (t) => {
  const p = train(t, [{}, {}]);
  p.noApprovals(); // the gate's lanes are unapproved: the gate throws once the tip is built
  const run = p.train();
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /Agents never approve/, "the train reached its gate, past the tip's build");
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "OPEN" });
  assert.deepEqual(p.left(), { worktrees: [], refs: [] });
  assert.doesNotMatch(say(p.train()), RUNNING, "the lock went with the error");
});

test("lock: a dead process's merge lock and private ref are cleared at the next start; the train runs", TIMEOUT, (t) => {
  const p = train(t, [{}, {}]);
  const dead = deadPid();
  fs.mkdirSync(path.dirname(p.lockFile()), { recursive: true });
  fs.writeFileSync(p.lockFile(), JSON.stringify({ pid: dead, prs: "#7", startedAt: new Date().toISOString() }));
  p.git("update-ref", `refs/trickster-merge/${dead}`, p.base);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  assert.ok(!fs.existsSync(p.lockFile()), "the lock went with the train");
  assert.deepEqual(p.left(), { worktrees: [], refs: [] }, "the dead process's ref is gone");
});

test("away: a single merge is still refused, a train merges", TIMEOUT, (t) => {
  const p = train(t, [{}, {}]);
  goAway(p);
  const single = p.run("merge", ["1"]);
  assert.equal(single.status, 1);
  assert.match(say(single), /Away never merges/);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
});

// #389 (docs/specs/remote-refs.md): a tag named origin/main (here on a commit conflicting with PR 1's A/pr1.txt) is never
// the base the train builds on or the tree it tags against: origin's main is
const shadowBase = (p) => {
  p.git("checkout", "-q", "--detach", p.base);
  fs.mkdirSync(path.join(p.main, "A"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "A", "pr1.txt"), "from the tag\n");
  p.git("add", "-A"); p.git("commit", "-qm", "the tag's commit"); p.git("tag", "origin/main"); p.git("checkout", "-q", "main");
};

test("tag: a tag named origin/main is not the base the train builds on: PR 1 merges", TIMEOUT, (t) => {
  const p = train(t, [{}]);
  shadowBase(p);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0]]);
});

test("tag: dev train with a tag named origin/main: merged and tagged v0.1.3-dev.1 on the gated tree", TIMEOUT, (t) => {
  const p = train(t, [{}], { dev: true });
  shadowBase(p);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, /green, merged as v0\.1\.3-dev\.1/, say(run));
  assert.equal(p.remoteGit("rev-parse", "refs/tags/v0.1.3-dev.1^{commit}"), p.merges().at(-1).sha);
});

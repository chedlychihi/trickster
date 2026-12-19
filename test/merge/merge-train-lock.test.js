// The merge train's journeys, the lock, Away and a tag shadowing the base (#291, #389; docs/specs/merge-train.md).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { until } = require("../helpers/ship");
const { autoMergeOn } = require("../helpers/switch");
const { train, say } = require("../helpers/merge-train");
const { deadPid } = require("../helpers/merge-gate");

const TIMEOUT = { timeout: 300000 };
const RUNNING = /a merge is running \(PR/;
const goAway = (p) => { p.git("config", "--local", "trickster.mode", "away"); p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString()); };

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
  assert.equal(single.status, 0, say(single)); // #756 value 3: a single merge on a held lock queues and returns
  assert.match(say(single), /queued behind PR 1/);
  fs.writeFileSync(path.join(common, "lane-release"), "go");
  const done = await first.done;
  assert.equal(done.code, 0, done.output);
  assert.match(done.output, /queued merge 2: already merged/, "the train takes the queue");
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

test("away with work.awayMerge train: a single merge is still refused, a train merges", TIMEOUT, (t) => {
  const p = train(t, [{}, {}], { work: { awayMerge: "train" } });
  goAway(p);
  autoMergeOn(p);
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

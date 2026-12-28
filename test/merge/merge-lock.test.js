// The merge lock and the private refs after a merge that died or threw (moved from the merge train's lock cases, #1483).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train, say } = require("../helpers/merge-train");
const { deadPid } = require("../helpers/merge-gate");

const TIMEOUT = { timeout: 300000 };

test("lock: a merge that throws leaves no ref, no worktree and no lock", TIMEOUT, (t) => {
  const p = train(t, [{}]);
  p.noApprovals(); // the gate's lanes are unapproved: the gate throws
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /Agents never approve/);
  assert.deepEqual(p.states(), { 1: "OPEN" });
  assert.deepEqual(p.left(), { worktrees: [], refs: [] });
  assert.ok(!fs.existsSync(p.lockFile()), "the lock went with the error");
});

test("lock: a dead process's merge lock and private ref are cleared at the next start", TIMEOUT, (t) => {
  const p = train(t, [{}]);
  const dead = deadPid();
  fs.mkdirSync(path.dirname(p.lockFile()), { recursive: true });
  fs.writeFileSync(p.lockFile(), JSON.stringify({ pid: dead, prs: "#7", startedAt: new Date().toISOString() }));
  p.git("update-ref", `refs/trickster-merge/${dead}`, p.base);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.ok(!fs.existsSync(p.lockFile()), "the lock went with the merge");
  assert.deepEqual(p.left(), { worktrees: [], refs: [] }, "the dead process's ref is gone");
});

// Story #742 (docs/specs/parallel-builds.md, Contract 3, Test plan row 11): the catch-up polls origin/<base> for the merged
// sha until merge.syncTimeoutSeconds (an injected clock, no real wait), at most merge.syncMax branches are caught up per
// merge, and merge.syncScope=touching (default) skips a branch with no file in common while "all" syncs it. Every test
// fails today: the command is unknown (and the merge.* keys are unknown to the config schema).
const test = require("node:test");
const assert = require("node:assert/strict");
const { parallel } = require("../helpers/parallel-builds");
const { gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const OPEN = { state: "OPEN" };
const touching = (id) => ({ files: ["A/c.txt"], branch: `feature/a-${id}-touch`, changed: { [`A/ok ${id}.txt`]: "x\n" }, pr: OPEN });
const apart = (id) => ({ files: ["docs/x.md"], branch: `feature/a-${id}-apart`, changed: { "docs/x.md": "d\n" }, pr: OPEN });
const isIn = (dir, sha) => { try { gitIn(dir, "merge-base", "--is-ancestor", sha, "HEAD"); return true; } catch { return false; } };

test("row 11: the base never holds the sha: after syncTimeoutSeconds on the injected clock exit 1, nothing synced", T, (t) => {
  const p = parallel(t, { merge: { syncTimeoutSeconds: 5 } });
  p.clock();
  const one = p.story(touching(1));
  const before = p.head(one);
  p.git("checkout", "-q", "-B", "ghost", "main");
  p.git("commit", "-q", "--allow-empty", "-m", "never pushed");
  const sha = p.git("rev-parse", "HEAD").trim();
  p.git("checkout", "-q", "main");
  const run = p.catchUp(sha);
  assert.equal(run.status, 1, p.say(run));
  assert.equal(p.head(one), before, "nothing synced");
  assert.match(run.stderr, new RegExp(`main|${sha.slice(0, 9)}`), "the error names the base or the sha it waited for (today: an unknown command)");
});

test("row 11: syncMax=1 syncs the oldest branch and names the other", T, (t) => {
  const p = parallel(t, { merge: { syncMax: 1 } });
  const [one, two] = [p.story(touching(1)), p.story(touching(2))];
  const before = p.head(two);
  const sha = p.land({ "A/c.txt": "theirs\n" });
  const run = p.catchUp(sha);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(isIn(p.trees[one], sha), true, "oldest first");
  assert.equal(p.head(two), before);
  assert.match(run.stdout, /#2/, "the rest are named");
  assert.doesNotMatch(run.stdout, /\(#2\) updated/);
});

test("row 11: the default scope (touching) skips a branch with no file in common with the merge", T, (t) => {
  const p = parallel(t);
  const apartId = p.story(apart(1));
  const before = p.head(apartId);
  const run = p.catchUp(p.land({ "A/c.txt": "theirs\n" }));
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.head(apartId), before, "a branch with no shared file gains nothing from an early catch-up");
});

test("row 11: syncScope=all syncs that branch too (key unknown today)", T, (t) => {
  const p = parallel(t, { merge: { syncScope: "all" } });
  const apartId = p.story(apart(1));
  const sha = p.land({ "A/c.txt": "theirs\n" });
  const run = p.catchUp(sha);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(isIn(p.trees[apartId], sha), true);
});

test("#866: syncScope=none prints the skip line and merges nothing into any open branch (key value unknown today)", T, (t) => {
  const p = parallel(t, { merge: { syncScope: "none" } });
  const touchId = p.story(touching(1));
  const before = p.head(touchId);
  const run = p.catchUp(p.land({ "A/c.txt": "theirs\n" }));
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /skipped: syncScope none/);
  assert.equal(p.head(touchId), before, "even a touching branch is left alone");
});

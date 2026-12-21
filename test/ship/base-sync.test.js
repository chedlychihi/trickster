// Story #742 (docs/specs/parallel-builds.md, Contract 2, Test plan row 9): `syncBase(root, base, { abort })`. Without the
// option a conflicting merge stays open for the builder (ship exit 3 relies on it): this default must not change (the
// first test proves it and passes today). With { abort: true } the merge ends with `git merge --abort`, the worktree
// is as before and the conflicted files are returned (fails today: the option is ignored, the merge stays open).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel, put } = require("../helpers/parallel-builds");
const { gitIn } = require("../helpers/project");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const syncBase = (...args) => require(path.join(ROOT, "scripts", "ship", "base.js")).syncBase(...args);
const quiet = (work) => { const log = console.log; console.log = () => {}; try { return work(); } finally { console.log = log; } };

/** the base and the worktree both added A/c.txt differently: a conflicting merge */
function conflicting(t) {
  const p = parallel(t);
  put(path.join(p.wt, "A", "c.txt"), "mine\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "mine");
  p.land({ "A/c.txt": "theirs\n" });
  p.before = gitIn(p.wt, "rev-parse", "HEAD").trim();
  return p;
}
const mergeHead = (p) => gitIn(p.wt, "rev-parse", "--git-path", "MERGE_HEAD").trim();

test("row 9 (default unchanged, passes today): a conflicting merge stays open and returns the files", T, (t) => {
  const p = conflicting(t);
  const result = quiet(() => syncBase(p.wt, "main"));
  assert.deepEqual(result, { behind: 1, conflicts: ["A/c.txt"] });
  assert.ok(fs.existsSync(path.resolve(p.wt, mergeHead(p))), "the merge is left open for the builder");
  assert.match(gitIn(p.wt, "status", "--porcelain"), /^(UU|AA) A\/c\.txt/m);
});

test("row 9: { abort: true } ends the conflicting merge: git status clean, same head, the files returned", T, (t) => {
  const p = conflicting(t);
  const result = quiet(() => syncBase(p.wt, "main", { abort: true }));
  assert.deepEqual(result, { behind: 1, conflicts: ["A/c.txt"] });
  assert.equal(gitIn(p.wt, "status", "--porcelain").trim(), "", "worktree as before");
  assert.equal(fs.existsSync(path.resolve(p.wt, mergeHead(p))), false, "no merge left in progress");
  assert.equal(gitIn(p.wt, "rev-parse", "HEAD").trim(), p.before, "head unchanged");
});

test("row 9: { abort: true } on a clean merge still merges the base (abort only ends a conflict)", T, (t) => {
  const p = parallel(t);
  p.land({ "A/other.txt": "base\n" });
  const result = quiet(() => syncBase(p.wt, "main", { abort: true }));
  assert.deepEqual(result, { behind: 1 });
  assert.ok(fs.existsSync(path.join(p.wt, "A", "other.txt")));
});

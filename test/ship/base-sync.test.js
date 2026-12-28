// Story #742 (docs/specs/parallel-builds.md, Contract 2, Test plan row 9): `syncBase(root, base)`. A conflicting merge stays
// open for the builder (ship exit 3 relies on it).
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

test("row 9: a conflicting merge stays open and returns the files", T, (t) => {
  const p = conflicting(t);
  const result = quiet(() => syncBase(p.wt, "main"));
  assert.deepEqual(result, { behind: 1, conflicts: ["A/c.txt"] });
  assert.ok(fs.existsSync(path.resolve(p.wt, mergeHead(p))), "the merge is left open for the builder");
  assert.match(gitIn(p.wt, "status", "--porcelain"), /^(UU|AA) A\/c\.txt/m);
});

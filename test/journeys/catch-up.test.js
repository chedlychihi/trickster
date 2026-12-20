// Story #742 (docs/specs/parallel-builds.md, Contract 3, Test plan rows 10, 12, 15, 16 skip): `trickster story catch-up
// --merged <sha>` brings each open story branch (its worktree) up to the base with `syncBase(..., { abort: true })`,
// never pushes, and reports one line per story. Real git folders (spaces, non-ASCII letters), fake gh (open and closed
// PRs). Every test fails today: the command is unknown.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel, put } = require("../helpers/parallel-builds");
const { gitIn, ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const OPEN = { state: "OPEN" };
const clean = (id) => ({ files: ["A/c.txt"], branch: `feature/a-${id}-clean`, changed: { [`A/ok ${id}.txt`]: "x\n" }, pr: OPEN });
const conflicting = (id) => ({ files: ["A/c.txt"], branch: `feature/a-${id}-clash`, changed: { "A/c.txt": "mine\n" }, pr: OPEN });
const isIn = (dir, sha) => { try { gitIn(dir, "merge-base", "--is-ancestor", sha, "HEAD"); return true; } catch { return false; } };
const pushedBranches = (p) => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/a-*").trim();

test("row 10: a clean and a conflicting branch: new head and a line for the first, the conflict named for the second, exit 0, nothing pushed", T, (t) => {
  const p = parallel(t);
  const [one, two] = [p.story(clean(1)), p.story(conflicting(2))];
  const before = [p.head(one), p.head(two)];
  const sha = p.land({ "A/c.txt": "theirs\n" });
  const run = p.catchUp(sha);
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, new RegExp(`[^\\n]*\\(#${one}\\) updated ${before[0].slice(0, 9)}\\.\\.[0-9a-f]{9}`));
  assert.match(run.stdout, /[^\n]*\(#2\) conflict: A\/c\.txt/);
  assert.match(run.stdout, /base moved: 1 branch(es)? updated, 1 conflict/);
  assert.equal(isIn(p.trees[one], sha), true, "the clean branch holds the merged commit");
  assert.equal(p.head(two), before[1], "the conflicting branch keeps its head");
  assert.equal(gitIn(p.trees[two], "status", "--porcelain").trim(), "", "and a clean worktree (merge aborted)");
  assert.equal(pushedBranches(p), "", "nothing pushed");
});

test("row 12: after a clean catch-up, syncBase reports behind 0 (ship merges the base once, not twice)", T, (t) => {
  const p = parallel(t);
  const one = p.story(clean(1));
  const sha = p.land({ "A/c.txt": "theirs\n" });
  assert.equal(p.catchUp(sha).status, 0);
  const log = console.log; console.log = () => {};
  try { assert.deepEqual(require(path.join(ROOT, "scripts", "ship", "base.js")).syncBase(p.trees[one], "main"), { behind: 0 }); } finally { console.log = log; }
});

test("row 10: a merge in progress and a closed PR are skipped with their lines, heads unchanged", T, (t) => {
  const p = parallel(t);
  const busy = p.story(clean(1));
  const closed = p.story({ ...clean(2), pr: { state: "CLOSED" } });
  gitIn(p.trees[busy], "checkout", "-qb", "side");
  put(path.join(p.trees[busy], "A", "side.txt"), "s\n");
  gitIn(p.trees[busy], "add", "-A"); gitIn(p.trees[busy], "commit", "-qm", "side");
  gitIn(p.trees[busy], "checkout", "-q", "feature/a-1-clean");
  gitIn(p.trees[busy], "merge", "--no-commit", "--no-ff", "side");
  const before = [p.head(busy), p.head(closed)];
  const run = p.catchUp(p.land({ "A/c.txt": "theirs\n" }));
  assert.match(run.stdout, /[^\n]*\(#1\) skipped: merge in progress/);
  assert.match(run.stdout, /[^\n]*\(#2\) skipped: PR closed/);
  assert.deepEqual([p.head(busy), p.head(closed)], before);
});

test("row 10: a dirty worktree is left alone and the exit is non-zero; the other branch is still synced", T, (t) => {
  const p = parallel(t);
  const dirty = p.story(clean(1)), fine = p.story(clean(2));
  put(path.join(p.trees[dirty], "scratch é.txt"), "mine\n");
  const before = p.head(dirty);
  const sha = p.land({ "A/c.txt": "theirs\n" });
  const run = p.catchUp(sha);
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /#1/);
  assert.equal(p.head(dirty), before);
  assert.ok(fs.existsSync(path.join(p.trees[dirty], "scratch é.txt")), "the dirty file is untouched");
  assert.equal(isIn(p.trees[fine], sha), true, "the rest are still synced");
});

test("row 10 and 16: a branch with no worktree prints '#<id> skipped: no worktree'; the other branch is synced", T, (t) => {
  const p = parallel(t);
  p.story({ ...clean(1), tree: false });
  const fine = p.story(clean(2));
  const sha = p.land({ "A/c.txt": "theirs\n" });
  const run = p.catchUp(sha);
  assert.match(run.stdout, /[^\n]*\(#1\) skipped: no worktree/);
  assert.equal(isIn(p.trees[fine], sha), true);
});

test("row 15: a Part story's PR targets its parent's story branch: catch-up reads that base from gh pr list and fetches it", T, (t) => {
  const p = parallel(t);
  const part = p.story({ ...clean(1), pr: { state: "OPEN", base: "story/a-9-parent" } });
  const sha = p.land({ "A/c.txt": "from the parent branch\n" }, "story/a-9-parent");
  const run = p.catchUp(sha);
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /[^\n]*\(#1\) updated /);
  assert.equal(isIn(p.trees[part], sha), true, "merged from origin/story/a-9-parent, not origin/main");
  const listed = p.calls().filter((args) => args[0] === "pr" && args[1] === "list");
  assert.ok(listed.some((args) => /baseRefName/.test(args.join(" ")) && /state/.test(args.join(" "))), "the base and the state come from one pr list");
});

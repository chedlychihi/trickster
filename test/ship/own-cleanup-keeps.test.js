// #877 part 1 (docs/specs/own-cleanup.md, value 3 at the merge; journeys own-cleanup 3 and 5): what the merge must NOT
// remove, each condition alone, with its reason in the `Kept #1: <what> (<reason>)` line, and an ignored `.env` that
// goes with its folder. A failed or unreadable GitHub keeps everything and never makes the merge red.
// Fixture: test/helpers/own-cleanup.js (temp repositories, a bare remote, the fake gh; `afterMerge` acts right after gh merged).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { read } = require("../helpers/ship");
const { cleaning, J } = require("../helpers/own-cleanup");

/** the merge ran green, the PR is merged, and no router step failed */
const merged = (p) => {
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.equal(p.routerError(), "", "the fixture's own step");
  return run;
};
const kept = (what, reason) => new RegExp(`^Kept #1: [^\\n]*${what}[^\\n]*${reason}`, "m");
const stays = (p) => assert.ok(p.branches().includes("feature/pr1") && p.remoteBranches().includes("feature/pr1"), "both branches");

test("a changed file in the folder: the folder and its change stay, with the reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  fs.writeFileSync(path.join(p.tree, "A", "pr1.txt"), "unfinished work é\n");
  const run = merged(p);
  assert.equal(fs.readFileSync(path.join(p.tree, "A", "pr1.txt"), "utf8"), "unfinished work é\n");
  assert.match(run.stdout, kept("worktree", "changed"));
  assert.doesNotMatch(run.stdout, /^Cleaned up #1:[^\n]*worktree/m);
});

test("a commit made after the merge: the branch and the folder stay with the commit, with the reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.afterMerge('git("-C", tree, "commit", "--allow-empty", "-qm", "late work");');
  const run = merged(p);
  assert.equal(p.git("log", "-1", "--format=%s", "feature/pr1").trim(), "late work", "the commit is still on its branch");
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
  assert.match(run.stdout, kept("branch", "moved since the merge"));
});

test("a push after the merge: the GitHub branch stays at the pushed commit, with the reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.afterMerge(`git("--git-dir", remote, "update-ref", "refs/heads/feature/pr1", ${J(p.base)});`);
  const run = merged(p);
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr1"), p.base);
  assert.match(run.stdout, kept("GitHub branch", "moved since the merge"));
});

test("a listed agent younger than 12 hours works on the story: the folder stays, with the reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  assert.equal(p.hold().status, 0);
  const run = merged(p);
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
  assert.match(run.stdout, kept("worktree", "an agent works on it"));
});

test("another open PR builds on the branch: the folder and both branches stay, with the reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.addPrs({ number: 3, state: "OPEN", title: "Stacked", body: "", headRefName: "feature/stacked", headRefOid: p.base, baseRefName: "feature/pr1",
    url: "https://example.test/pr/3", isCrossRepository: false, createdAt: "2026-11-01T09:00:00.000Z" });
  const run = merged(p);
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
  stays(p);
  assert.match(run.stdout, kept("branch", "open PR"));
});

test("a teammate's merged branch with this story's number in its name is neither named nor touched", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.git("branch", "feature/b-1-theirs", p.base);
  p.git("push", "-q", "origin", "feature/b-1-theirs");
  const at = "2026-11-02T08:00:00.000Z";
  p.addPrs({ number: 2, state: "MERGED", title: "Theirs", body: "", headRefName: "feature/b-1-theirs", headRefOid: p.base, baseRefName: "main",
    url: "https://example.test/pr/2", isCrossRepository: false, createdAt: at, mergedAt: at, closedAt: at, mergeCommit: { oid: p.base } });
  const run = merged(p);
  assert.match(run.stdout, /^Cleaned up #1:/m, "this clone's own story is cleaned");
  assert.ok(p.branches().includes("feature/b-1-theirs") && p.remoteBranches().includes("feature/b-1-theirs"));
  assert.doesNotMatch(p.say(run), /b-1-theirs/);
});

test("a squash or rebase merge (the head is not in the base): everything stays and the line says to remove it by hand", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.afterMerge('const main = git("--git-dir", remote, "rev-parse", "refs/heads/main");'
    + 'git("--git-dir", remote, "update-ref", "refs/heads/main", git("--git-dir", remote, "commit-tree", main + "^{tree}", "-p", main + "^1", "-m", "squash"));');
  const run = merged(p);
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
  stays(p);
  assert.match(run.stdout, /merged as a new commit, remove by hand/);
});

test("GitHub cannot be read after the merge: nothing goes, the line says why, the merge stays green", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.afterMerge(`fs.writeFileSync(${J(`${p.file}.down`)}, "1");`);
  const run = merged(p);
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
  stays(p);
  assert.match(run.stdout, /^Kept #1:[^\n]*cannot be read/m);
});

test("an ignored .env goes with the folder and the line counts it; the linked folder is no ignored file", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  fs.writeFileSync(path.join(p.tree, ".env"), "SECRET=1\n");
  const run = merged(p);
  assert.equal(fs.existsSync(p.tree), false);
  assert.match(run.stdout, /^Cleaned up #1:[^\n]*\b1 ignored file/m);
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n");
});

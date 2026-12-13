// #877 part 1 (docs/specs/own-cleanup.md, values 1, 2 and 9; journeys own-cleanup 1, 2 and the `local` and `off` of 4):
// `trickster worktree add` makes a story's folder, `trickster merge` cleans up after itself, the knob says how far.
// What must stay is in test/journeys/own-cleanup-keeps.test.js and own-cleanup-remove.test.js. Temp repositories with
// a bare remote and the fake gh (test/helpers/own-cleanup.js); no test touches this repository's branches or remote.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { read } = require("../helpers/ship");
const { cleaning } = require("../helpers/own-cleanup");

const norm = (text) => String(text).replace(/[\\/]+/g, "/");
/** The folder a run printed, by its real name: the temp folder can have two (8.3 short names, a junction) */
const printed = (run) => fs.realpathSync.native(/^Worktree of #\d+: (.+) \(/m.exec(run.stdout)?.[1] ?? "nothing printed");

test("worktree add: a story's folder with its branch checked out and the project's linked folder in it, the path printed", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { worktree: false });
  const folder = path.join(p.dir, "elsewhere é", "one");
  const run = p.run("worktree", ["add", "1", "--at", folder]);
  assert.equal(run.status, 0, p.say(run));
  assert.ok(norm(run.stdout).includes(norm(folder)), run.stdout);
  assert.ok(fs.statSync(path.join(folder, ".git")).isFile(), "a worktree, not a clone");
  assert.equal(gitIn(folder, "branch", "--show-current").trim(), "feature/pr1");
  assert.ok(fs.lstatSync(path.join(folder, "node_modules")).isSymbolicLink(), "devEnv.linkDirs is linked");
  assert.equal(fs.readFileSync(path.join(folder, "node_modules", "marker.txt"), "utf8"), "main's own\n");
});

test("worktree add: without --at the folder is devEnv.worktreeRoot/<ref>-<name>; a second add prints the same folder and makes nothing", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { worktree: false });
  const first = p.run("worktree", ["add", "1"]);
  assert.equal(first.status, 0, p.say(first));
  const folder = printed(first);
  assert.equal(path.dirname(folder), fs.realpathSync.native(path.join(p.dir, "trees é")), first.stdout);
  assert.match(path.basename(folder), /^1-/, "named by its ref");
  assert.ok(fs.existsSync(path.join(folder, ".git")));
  const before = p.trees();
  const second = p.run("worktree", ["add", "1", "--at", path.join(p.dir, "another é")]);
  assert.equal(second.status, 0, p.say(second));
  assert.equal(printed(second), folder, "the first folder is printed");
  assert.equal(p.trees(), before, "no second worktree");
  assert.equal(fs.existsSync(path.join(p.dir, "another é")), false);
});

test("worktree add: a branch that does not exist is made from the freshly fetched base", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { worktree: false });
  assert.equal(p.run("story", ["add", "New one", "--kind", "chore", "--branch", "feature/new-one"]).status, 0);
  const sha = p.commit("B/late.txt", "after the last fetch\n", "base moved on GitHub"); // on feature/x; the remote's main moves to it
  gitIn(p.wt, "push", "-q", "origin", `${sha}:refs/heads/side`);
  p.remoteGit("update-ref", "refs/heads/main", sha);
  const run = p.run("worktree", ["add", "2", "--at", path.join(p.dir, "new é")]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.git("rev-parse", "feature/new-one").trim(), sha, "from origin/main as it is now, not as it was fetched last");
});

test("worktree add: refuses a path over 180 characters and makes nothing", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { worktree: false });
  const folder = path.join(p.dir, "a".repeat(100), "b".repeat(90));
  const before = p.trees();
  const run = p.run("worktree", ["add", "1", "--at", folder]);
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /180/);
  assert.equal(fs.existsSync(path.join(p.dir, "a".repeat(100))), false);
  assert.equal(p.trees(), before);
});

test("worktree add: prints devEnv.perWorktree when the project has one", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { worktree: false, config: { devEnv: { linkDirs: ["node_modules"], perWorktree: "npm run per-tree" } } });
  const run = p.run("worktree", ["add", "1", "--at", path.join(p.dir, "per é")]);
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /npm run per-tree/);
});

test("merge: the story's folder, local branch and GitHub branch go; the linked folder's contents stay; the line says so (journey 2)", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.match(run.stdout, /^Cleaned up #1: worktree, branch, GitHub branch$/m);
  assert.equal(fs.existsSync(p.tree), false, "the folder");
  assert.ok(!p.branches().includes("feature/pr1"), "the local branch");
  assert.ok(!p.remoteBranches().includes("feature/pr1"), "the GitHub branch");
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n", "never through a link");
  assert.ok(fs.existsSync(path.join(p.wt, ".git")), "the folder the command ran from");
  assert.ok(p.branches().includes("feature/x") && p.branches().includes("main"));
});

test("knob local: the folder and the local branch go, the GitHub branch stays and the line says why", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { config: { work: { profiles: { normal: { cleanup: "local" } } } } });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.existsSync(p.tree), false);
  assert.ok(!p.branches().includes("feature/pr1"));
  assert.ok(p.remoteBranches().includes("feature/pr1"), "GitHub branches stay");
  assert.match(run.stdout, /^Kept #1: GitHub branch \([^)\n]*cleanup/m);
});

test("knob off: a merge removes nothing and prints no cleanup line", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { config: { work: { profiles: { normal: { cleanup: "off" } } } } });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")), "the folder");
  assert.ok(p.branches().includes("feature/pr1") && p.remoteBranches().includes("feature/pr1"));
  assert.doesNotMatch(p.say(run), /Cleaned up|Kept #1/);
});

// #1351 part A (docs/specs/merge-cleanup-loop.md, value 4): journey sweep-retries 4 and 5 (stale lock, deleted files) and
// the two rules, asked of judgeTree directly. Temp repositories with a bare remote and the fake gh only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { read, put } = require("../helpers/ship");
const { J } = require("../helpers/own-cleanup");
const { sweeping } = require("../helpers/own-sweep");
const { judgeTree, listTrees } = require("../../scripts/story/worktree-rule");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const LIMIT = { timeout: 120000 };
const DELETED = "only deleted files in it (a removal or checkout stopped halfway): restore or delete it by hand";
const copied = (t, opts = {}) => sweeping(t, { template: tpls, ...opts });
const say = (p, run) => assert.equal(run.status, 0, p.say(run));
const write = put;
/** git's lock on `folder` as a killed `git worktree add` leaves it, its `locked` file `minutes` old */
function lock(p, folder, reason = "initializing", minutes = 120) {
  p.git("worktree", "lock", "--reason", reason, folder);
  const at = new Date(Date.now() - minutes * 60000);
  fs.utimesSync(lockFile(folder), at, at);
}
const lockFile = (folder) => path.join(gitIn(folder, "rev-parse", "--absolute-git-dir").trim(), "locked");
const ready = (p) => { p.mergedOn(1); p.age(); };

// journey sweep-retries 4: locks
for (const [name, command] of [["sweep", (p) => p.sweep()], ["worktree remove", (p) => p.run("worktree", ["remove", "1"])]]) {
  test(`${name}: a clean folder under a 2 hours old "initializing" lock goes, without a record`, LIMIT, (t) => {
    const p = copied(t);
    ready(p);
    lock(p, p.tree);
    const run = command(p);
    say(p, run);
    assert.equal(fs.existsSync(p.tree), false, p.say(run));
  });
}

// the other locks (young, another reason) are asked of the rule below
test("sweep: a changed file under a stale lock keeps the folder, still locked", LIMIT, (t) => {
  const p = copied(t);
  p.mergedOn(1);
  write(p.tree, "A/pr1.txt", "unfinished\n");
  p.age();
  lock(p, p.tree);
  const run = p.sweep();
  say(p, run);
  assert.ok(fs.existsSync(lockFile(p.tree)), p.say(run));
  assert.match(run.stdout, /a changed file in it/);
});

test("sweep: a stale lock on a story one commit behind without a record stays locked", LIMIT, (t) => {
  const p = copied(t);
  const sha = p.teammate(1); // the PR's last commit: the local branch does not have it
  put(p.dir, "github.json", J(read(p.file).map((pr) => ({ ...pr, state: "MERGED", headRefOid: sha }))));
  p.remoteGit("update-ref", "refs/heads/main", sha);
  p.age();
  lock(p, p.tree);
  const run = p.sweep();
  say(p, run);
  assert.ok(fs.existsSync(lockFile(p.tree)), p.say(run));
  assert.match(run.stdout, /local branch moved since the merge/);
});

test("sweep: a loose folder under a stale lock goes; one holding a commit no branch has stays locked", LIMIT, (t) => {
  const p = copied(t, { worktree: false });
  const clean = path.join(p.dir, "loose é"), own = path.join(p.dir, "own commit é");
  for (const folder of [clean, own]) p.git("worktree", "add", "-q", "--detach", folder, p.base);
  gitIn(own, "commit", "--allow-empty", "-qm", "only here");
  for (const folder of [clean, own]) { p.age(folder); lock(p, folder); }
  const run = p.sweep();
  say(p, run);
  assert.equal(fs.existsSync(clean), false, p.say(run));
  assert.ok(fs.existsSync(lockFile(own)), p.say(run));
  assert.match(run.stdout, /commit no branch has/);
});

// journey sweep-retries 5
test("sweep: a folder whose only changes are deleted files stays and says so", LIMIT, (t) => {
  const p = copied(t);
  ready(p);
  fs.rmSync(path.join(p.tree, "A", "pr1.txt"));
  const run = p.sweep();
  say(p, run);
  assert.ok(fs.existsSync(path.join(p.tree, ".git")) && p.branches().includes("feature/pr1"), p.say(run));
  assert.ok(run.stdout.includes(DELETED), p.say(run));
});

// the rules, asked directly (judgeTree only reads)
/** one folder on a branch, judged as the sweep judges it */
function folder(t) {
  const p = copied(t);
  p.judge = (held = {}) => {
    const trees = listTrees(p.main), found = trees.find((one) => one.branch === "feature/pr1");
    return judgeTree({ root: p.main, state: p.state }, { ...found, ...held }, trees[0].path, { story: {}, facts: [], wait: false, trees });
  };
  return p;
}

test("rule stale lock: only the exact reason `initializing` with a readable `locked` file over 1 hour old; judging unlocks nothing", LIMIT, (t) => {
  const p = folder(t);
  assert.equal(p.judge({ locked: "initializing" }).why, "it is locked: initializing", "no `locked` file to read");
  lock(p, p.tree, "initializing", 59);
  assert.equal(p.judge().why, "it is locked: initializing", "59 minutes");
  const at = new Date(Date.now() - 61 * 60000);
  fs.utimesSync(lockFile(p.tree), at, at);
  assert.equal(p.judge().go, true, "61 minutes");
  assert.ok(fs.existsSync(lockFile(p.tree)));
  assert.equal(p.judge({ locked: "owner keeps it" }).why, "it is locked: owner keeps it");
  for (const reason of ["", "initializing by hand", "Initializing"]) assert.equal(p.judge({ locked: reason }).go, false, `reason "${reason}"`);
});

test("rule deleted-only: deletions alone, staged or not, get their own reason; any other change does not", LIMIT, (t) => {
  const p = folder(t);
  const file = path.join(p.tree, "A", "pr1.txt");
  fs.rmSync(file);
  assert.equal(p.judge().why, DELETED, "not staged");
  gitIn(p.tree, "add", "-A", "A");
  assert.equal(p.judge().why, DELETED, "staged");
  write(p.tree, "new é.txt", "mine\n");
  assert.equal(p.judge().why, "an untracked file in it");
  fs.rmSync(path.join(p.tree, "new é.txt"));
  const other = gitIn(p.tree, "ls-files").split(/\r?\n/).filter(Boolean)[0];
  fs.appendFileSync(path.join(p.tree, other), "edited\n");
  assert.equal(p.judge().why, "a changed file in it");
});

test("rule own folder: a story path that is a link, has no .git or belongs to another repository stays", LIMIT, (t) => {
  const p = folder(t);
  const other = path.join(p.dir, "other story é"), link = path.join(p.dir, "linked é"), plain = path.join(p.dir, "plain é"), foreign = path.join(p.dir, "foreign é");
  p.git("worktree", "add", "-q", "--detach", other, p.base);
  fs.symlinkSync(other, link, "junction");
  fs.mkdirSync(plain);
  fs.mkdirSync(foreign);
  gitIn(foreign, "init", "-q");
  assert.equal(p.judge({ path: link }).why, "it is a link");
  for (const at of [plain, foreign]) assert.equal(p.judge({ path: at }).why, "it is not a worktree of this repository", at);
  assert.equal(p.judge({ path: other }).go, true, "a worktree of this repository");
  // the main checkout's git folder somewhere else (also a submodule): git lists that folder itself as the main one
  p.git("init", "-q", "--separate-git-dir", path.join(p.dir, "git folder é"));
  p.git("worktree", "repair", other);
  const main = listTrees(p.main)[0].path;
  assert.equal(judgeTree({ root: p.main, state: p.state }, { path: other }, main, { story: {}, facts: [] }).go, true, "a separate git folder");
});

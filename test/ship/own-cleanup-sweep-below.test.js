// #918 fix round (docs/specs/own-cleanup.md, values 3 and 4): work below an ignored folder, a running agent's folder, a locked
// worktree and an origin/<base> that cannot be read. judgeTree (worktree-rule.js) is one rule for the merge, `trickster cleanup`
// and the sweep; the printed lines are described at the top of own-cleanup-sweep.test.js. Temp repositories and the fake gh only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { sweeping } = require("../helpers/own-sweep");

const ready = (p) => { p.mergedOn(1); p.age(); };
const ignore = (p, ...names) => fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), `${names.join("\n")}\n`);
const ID = ["-c", "user.name=t", "-c", "user.email=t@example.test"];
/** a repository of its own at `dir` with one commit of a tracked file `f.txt`; with `remote`: pushed to a bare one beside it */
function clone(dir, { remote = null } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  gitIn(dir, "init", "-q");
  fs.writeFileSync(path.join(dir, "f.txt"), "one\n");
  gitIn(dir, "add", "f.txt");
  gitIn(dir, ...ID, "commit", "-qm", "only here");
  if (remote) {
    gitIn(path.dirname(remote), "init", "-q", "--bare", remote);
    gitIn(dir, "remote", "add", "origin", remote);
    gitIn(dir, "push", "-q", "origin", "HEAD:refs/heads/main");
  }
}
const kept = (run, what) => assert.match(run.stdout, new RegExp(`^  kept [^\\n]*: [^\\n]*${what}`, "m"));

test("a worktree registered below an ignored folder, with a changed file: the story's folder, branches and that file stay", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, ".claude/");
  const inner = path.join(p.tree, ".claude", "worktrees", "inner");
  p.git("worktree", "add", "-q", "-b", "feature/inner", inner, p.base);
  const file = gitIn(inner, "ls-files").split(/\r?\n/)[0];
  fs.appendFileSync(path.join(inner, file), "unsaved\n");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.match(fs.readFileSync(path.join(inner, file), "utf8"), /unsaved/);
  kept(run, "inside");
});

test("an ignored folder holds a clone at any depth with a commit no remote has: everything of the story stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, "tmpx/");
  clone(path.join(p.tree, "tmpx", "clone é"));
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.ok(fs.existsSync(path.join(p.tree, "tmpx", "clone é", ".git")));
  kept(run, "commit no remote has");
});

test("the same clone, all pushed, with one changed file: everything of the story stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, "tmpx/");
  const where = path.join(p.tree, "tmpx", "clone é");
  clone(where, { remote: path.join(p.dir, "bare é.git") });
  fs.appendFileSync(path.join(where, "f.txt"), "two\n");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.match(fs.readFileSync(path.join(where, "f.txt"), "utf8"), /two/);
  kept(run, "changed");
});

test("the same clone, all pushed and clean: the story goes with it", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, "tmpx/");
  clone(path.join(p.tree, "tmpx", "clone é"), { remote: path.join(p.dir, "bare é.git") });
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.gone();
});

test("a loose worktree with such a clone below an ignored folder stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { worktree: false });
  ignore(p, "tmpx/");
  const loose = path.join(p.dir, "loose é");
  p.git("worktree", "add", "-q", "--detach", loose, p.base);
  clone(path.join(loose, "tmpx", "clone é"));
  p.age(loose);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(path.join(loose, "tmpx", "clone é", ".git")));
  assert.match(run.stdout, /^worktrees: 0 removed, [1-9]\d* kept$/m);
});

test("`trickster merge`: the same clone keeps the folder, and the Kept line says so", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, "tmpx/");
  clone(path.join(p.tree, "tmpx", "clone é"));
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(path.join(p.tree, "tmpx", "clone é", ".git")));
  assert.match(run.stdout, /^Kept #1: [^\n]*worktree[^\n]*commit no remote has/m);
});

test("a listed agent of the story younger than 12 hours keeps the folder and the local branch; its entry stays, a second sweep removes nothing", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  p.listAgents([{ role: "builder", job: "#1 PR 1 change", since: p.hoursAgo(1) }]);
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(p.tree) && p.branches().includes("feature/pr1"));
  kept(run, "agent");
  assert.equal(p.agents().length, 1, "the entry goes only when no folder of its story stands");
  const again = p.sweep();
  assert.match(again.stdout, /^worktrees: 0 removed, [1-9]\d* kept$/m);
  assert.match(again.stdout, /^agents: 0 removed, 1 kept$/m);
  assert.equal(p.agents().length, 1);
  assert.ok(fs.existsSync(p.tree));
});

test("a list of agents that cannot be read keeps the folder and the local branch", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  fs.writeFileSync(path.join(p.state, "agents-active.json"), "{ not json");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(p.tree) && p.branches().includes("feature/pr1"));
  assert.equal(fs.readFileSync(path.join(p.state, "agents-active.json"), "utf8"), "{ not json");
});

test("a locked worktree stays with its reason", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  p.git("worktree", "lock", "--reason", "on a stick", p.tree);
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")) && p.branches().includes("feature/pr1"));
  kept(run, "locked");
  assert.ok(fs.existsSync(path.join(p.tree, "node_modules", "marker.txt")), "its links are still in place");
});

test("an origin/<base> that cannot be read removes no saved version", { timeout: 120000 }, (t) => {
  const p = sweeping(t, { worktree: false });
  const names = Array.from({ length: 8 }, (_, at) => `0.1.4-dev.${at + 1}`);
  p.saveVersions(names, { current: names[7] });
  p.git("update-ref", "-d", "refs/remotes/origin/main");
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.versions(), [...names].sort());
  kept(run, "cannot be read");
});

/** a clean clone, all pushed, at <tree>/tmpx/clone é; the folder is ignored by the story's worktree and `inside` by the clone */
function pushed(p, inside) {
  ignore(p, "tmpx/");
  const where = path.join(p.tree, "tmpx", "clone é");
  clone(where, { remote: path.join(p.dir, "bare é.git") });
  fs.appendFileSync(path.join(where, ".git", "info", "exclude"), `${inside}/\n`);
  return where;
}

test("a clean pushed clone that holds, in a folder it ignores, a repository with a commit no remote has: everything stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  const where = pushed(p, "deep");
  clone(path.join(where, "deep", "inner é"));
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  kept(run, "commit no remote has");
});

test("a clean pushed clone that holds, in a folder it ignores, a worktree of itself with an unsaved file: everything stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  const where = pushed(p, "wt");
  const wt = path.join(where, "wt", "w1");
  gitIn(where, "worktree", "add", "-q", "-b", "side", wt);
  fs.appendFileSync(path.join(wt, "f.txt"), "unsaved\n");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.match(fs.readFileSync(path.join(wt, "f.txt"), "utf8"), /unsaved/);
});

test("a `.git` folder without HEAD answers for the folder around it: the folder stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, "tmpx/");
  const fake = path.join(p.tree, "tmpx", "fake é");
  fs.mkdirSync(path.join(fake, ".git"), { recursive: true });
  fs.writeFileSync(path.join(fake, "precious.txt"), "mine\n");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  assert.ok(fs.existsSync(path.join(fake, "precious.txt")));
  kept(run, "cannot be read");
});

test("a bare repository below an ignored folder with a commit no remote has: everything stays", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  ignore(p, "tmpx/");
  const source = path.join(p.dir, "source é");
  clone(source);
  const bare = path.join(p.tree, "tmpx", "store é.git");
  fs.mkdirSync(path.dirname(bare), { recursive: true });
  gitIn(path.dirname(bare), "init", "-q", "--bare", bare);
  gitIn(source, "push", "-q", bare, "HEAD:refs/heads/main");
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  p.stays();
  kept(run, "commit no remote has");
});

test("a listed agent whose time cannot be read counts as young and keeps the folder", { timeout: 120000 }, (t) => {
  const p = sweeping(t);
  p.listAgents([{ role: "builder", job: "#1 PR 1 change", since: "not a time" }]);
  ready(p);
  const run = p.sweep();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(fs.existsSync(p.tree) && p.branches().includes("feature/pr1"));
  kept(run, "agent");
});

// Git hooks chained, never replaced (#42): when the project has its own hooks (a core.hooksPath such as .githooks, or
// hooks in .git/hooks), trickster's hook runs first and then the project's hook of the same name, with the same
// arguments and stdin; a refusal by either refuses. The project's other hooks keep running. Without --chain an
// install over the project's own hooks is refused, naming them. Git runs the stubs through sh on Windows too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, saveCopy, gitIn, tryGit, bareRemote, ROOT } = require("../helpers/project");

const lib = () => require("../../scripts/lib/git-hooks");
const hooksPath = (cwd) => tryGit(cwd, "config", "--get", "core.hooksPath").stdout.trim();
const cli = (cwd, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
const log = (p) => (fs.existsSync(path.join(p.dir, "chain.log")) ? fs.readFileSync(path.join(p.dir, "chain.log"), "utf8") : "");

/** A project whose own hooks live in .githooks (core.hooksPath): each records its name and arguments in ../chain.log */
function withOwnHooks(t, { refuse = [] } = {}) {
  const p = project(t);
  const own = path.join(p.main, ".githooks");
  fs.mkdirSync(own);
  for (const hook of ["pre-commit", "commit-msg", "pre-push"]) {
    const body = hook === "pre-push" ? 'cat > ../pushed.txt\n' : "";
    fs.writeFileSync(path.join(own, hook), `#!/bin/sh\n${body}echo "${hook} $#" >> ../chain.log\nexit ${refuse.includes(hook) ? 1 : 0}\n`, { mode: 0o755 });
  }
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-q", "-m", "own hooks");
  gitIn(p.wt, "merge", "-q", "main"); // a relative core.hooksPath is read in each worktree
  gitIn(p.main, "config", "core.hooksPath", ".githooks");
  saveCopy(p.main);
  return p;
}
const commit = (p, cwd, name) => { fs.writeFileSync(path.join(cwd, name), name); gitIn(cwd, "add", name); return tryGit(cwd, "commit", "-q", "-m", name); };

test("over the project's own hooks, install without --chain is refused naming them; nothing changed", async (t) => {
  const p = withOwnHooks(t);
  await assert.rejects(lib().installGitHooks(p.wt, { out: () => {} }), /\.githooks.+pre-commit.+--chain/s);
  assert.equal(hooksPath(p.wt), ".githooks");
  const run = cli(p.wt, ["doctor", "--git-hooks"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /--chain/);
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "githooks")), false);
});

test("chained: both hooks run with the same arguments, the project's other hooks keep running", async (t) => {
  const p = withOwnHooks(t);
  assert.equal(await lib().installGitHooks(p.wt, { chain: true, out: () => {} }), true);
  assert.match(hooksPath(p.wt), /githooks$/);
  const done = commit(p, p.wt, "a.txt");
  assert.equal(done.status, 0, done.stderr);
  assert.match(log(p), /^pre-commit 0$/m);
  assert.match(log(p), /^commit-msg 1$/m, "a hook trickster does not own still runs, with its argument");
  const onMain = commit(p, p.main, "b.txt");
  assert.notEqual(onMain.status, 0, "trickster's guard still refuses a commit on main");
});

test("chained: the project's hook refusing refuses; pre-push stdin reaches the project's hook unchanged", async (t) => {
  const p = withOwnHooks(t, { refuse: ["pre-commit"] });
  bareRemote(p);
  assert.equal(await lib().installGitHooks(p.wt, { chain: true, out: () => {} }), true);
  assert.notEqual(commit(p, p.wt, "a.txt").status, 0, "the project's refusal refuses");
  fs.writeFileSync(path.join(p.wt, ".githooks", "pre-commit"), "#!/bin/sh\nexit 0\n"); // the worktree's own copy runs
  const done = commit(p, p.wt, "c.txt");
  assert.equal(done.status, 0, done.stderr);
  const pushed = tryGit(p.wt, "push", "-q", "origin", "feature/x");
  assert.equal(pushed.status, 0, pushed.stderr);
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const stdin = fs.readFileSync(path.join(p.dir, "pushed.txt"), "utf8");
  assert.match(stdin, new RegExp(`^refs/heads/feature/x ${head} refs/heads/feature/x 0{40}\\n$`));
  assert.match(log(p), /^pre-push 2$/m, "remote name and URL");
});

test("chained: a project hook that is not executable is skipped, as git skips it", { skip: process.platform === "win32" && "Windows has no executable bit" }, async (t) => {
  const p = withOwnHooks(t);
  fs.chmodSync(path.join(p.wt, ".githooks", "pre-commit"), 0o644);
  assert.equal(await lib().installGitHooks(p.wt, { chain: true, out: () => {} }), true);
  const done = commit(p, p.wt, "a.txt");
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(log(p), /^pre-commit/m);
});

test("the pre-push stub removes its stdin file even when killed (a trap)", async (t) => {
  const p = withOwnHooks(t);
  assert.equal(await lib().installGitHooks(p.wt, { chain: true, out: () => {} }), true);
  assert.match(fs.readFileSync(path.join(hooksPath(p.wt), "pre-push"), "utf8"), /^trap 'rm -f "\$input"' EXIT/m);
});

test("a re-run keeps the chain; a project without own hooks gets trickster's alone", async (t) => {
  const p = withOwnHooks(t);
  assert.equal(await lib().installGitHooks(p.wt, { chain: true, out: () => {} }), true);
  assert.equal(await lib().installGitHooks(p.wt, { out: () => {} }), true, "trickster's own path is not the project's hooks");
  commit(p, p.wt, "a.txt");
  assert.match(log(p), /^pre-commit 0$/m, "still chained after the re-run");
  const q = project(t);
  saveCopy(q.main);
  assert.equal(await lib().installGitHooks(q.wt, { out: () => {} }), true);
  const stub = fs.readFileSync(path.join(hooksPath(q.wt), "pre-commit"), "utf8");
  assert.doesNotMatch(stub, /githooks"?\/pre-commit|\.git\/hooks/, "no chain");
  assert.equal(fs.existsSync(path.join(hooksPath(q.wt), "commit-msg")), false);
});

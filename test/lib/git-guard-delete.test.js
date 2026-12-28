// #1483 (docs/specs/ship-simpler.md, value 3): a branch on GitHub is deleted only when the base holds all its commits.
// The guard's pre-push, given the line git sends for a delete. Lasting (owner rule #869): every test here.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, bareRemote, ROOT } = require("../helpers/project");

test("deleting a merged branch passes; an unmerged one and a failed fetch are refused; story/x alike", { timeout: 120000 }, (t) => {
  const p = project(t);
  const remote = bareRemote(p);
  const git = (...args) => String(p.git(...args)).trim();
  const old = git("rev-parse", "HEAD");
  const tips = {};
  for (const name of ["feature/done", "story/done", "feature/open", "story/open"]) {
    git("switch", "-q", "-c", name, "main");
    git("commit", "-q", "--allow-empty", "-m", name);
    tips[name] = git("rev-parse", "HEAD");
    git("push", "-q", "origin", name);
    git("switch", "-q", "main");
  }
  git("merge", "-q", "--no-ff", "-m", "merge", "feature/done", "story/done");
  git("push", "-q", "origin", "main");
  git("update-ref", "refs/remotes/origin/main", old); // this clone has not fetched the merges
  const remove = (name, url = remote) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "git-guard.js"), "pre-push", "origin", url], {
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, input: `(delete) ${"0".repeat(40)} refs/heads/${name} ${tips[name]}\n`,
  });

  for (const name of ["feature/done", "story/done"]) {
    const run = remove(name);
    assert.equal(run.status, 0, `${name}: ${run.stderr}`);
  }
  for (const name of ["feature/open", "story/open"]) {
    const run = remove(name);
    assert.equal(run.status, 1, `${name} holds commits main does not`);
    assert.ok(run.stderr.includes(name), run.stderr);
  }
  git("update-ref", "refs/remotes/origin/main", old);
  const gone = path.join(p.dir, "no such remote");
  git("remote", "set-url", "origin", gone);
  const run = remove("feature/done", gone);
  assert.equal(run.status, 1, "main was not fetched, so nothing says it holds the branch");
});

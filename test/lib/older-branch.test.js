// Journey older-branch (#1212, value 8): a branch from before trickster has no config; its commits are refused with the way
// out, before and after the setup merge, and pass once the main branch is merged into it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, minimalConfig, projectTemplate, saveCopy, tryGit } = require("../helpers/project");

const template = projectTemplate({ config: null });
test.after(() => template.dispose());
const WAY_OUT = /Setup pull request not merged yet\? Merge it on GitHub first\. Then: git merge origin\/trunk/;

const write = (dir, file, text) => fs.writeFileSync(path.join(dir, file), text);
const commitIn = (dir, git, file, text) => { write(dir, file, text); git(dir, "add", file); return git(dir, "commit", "-q", "-m", file); };

/** A project on `trunk`; feature/x (in p.wt) starts before trickster; chore/setup holds the config and the git hooks run */
async function older(t) {
  const p = template.copy(t);
  p.git("branch", "-m", "main", "trunk");
  const g = (dir, ...args) => { const run = tryGit(dir, ...args); assert.equal(run.status, 0, `${args.join(" ")}: ${run.stderr}`); return run; };
  commitIn(p.wt, g, "work.txt", "theirs\n");
  p.git("branch", "feature/y", "feature/x"); // a second one, without the clash
  commitIn(p.wt, g, "shared.txt", "from the branch\n");
  p.git("update-ref", "refs/remotes/origin/trunk", "trunk");
  p.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk");
  p.git("switch", "-q", "-c", "chore/setup");
  write(p.main, "trickster.config.json", minimalConfig({ branches: { base: "trunk", live: "trunk" } }));
  saveCopy(p.main);
  await require("../../scripts/lib/git-hooks").installGitHooks(p.main, { out: () => {} });
  commitIn(p.main, g, "shared.txt", "from setup\n");
  p.git("add", "trickster.config.json", ".claude/settings.json");
  p.git("commit", "-q", "-m", "set up");
  p.merge = () => {
    p.git("switch", "-q", "trunk");
    p.git("merge", "-q", "--ff-only", "chore/setup");
    p.git("update-ref", "refs/remotes/origin/trunk", "trunk");
  };
  p.g = g;
  return p;
}
const refused = (p, name) => {
  write(p.wt, name, name);
  p.g(p.wt, "add", name);
  const run = tryGit(p.wt, "commit", "-q", "-m", name);
  assert.notEqual(run.status, 0, "refused");
  assert.match(run.stderr, WAY_OUT);
};

test("a commit on a branch from before trickster is refused with the way out, and passes after the main branch is merged in", { timeout: 120000 }, async (t) => {
  const p = await older(t);
  refused(p, "before.txt");
  p.merge();
  refused(p, "after.txt");
  p.g(p.wt, "rm", "-qf", "before.txt", "after.txt");
  const merged = tryGit(p.wt, "merge", "--no-edit", "origin/trunk"); // shared.txt conflicts
  assert.notEqual(merged.status, 0);
  write(p.wt, "shared.txt", "both\n");
  p.g(p.wt, "add", "shared.txt");
  p.g(p.wt, "commit", "--no-edit");
  commitIn(p.wt, p.g, "next.txt", "on\n");
  p.g(p.wt, "switch", "-q", "feature/y");
  p.g(p.wt, "merge", "--no-edit", "origin/trunk"); // a clean merge commit, through pre-merge-commit
  commitIn(p.wt, p.g, "more.txt", "on\n");
});

test("the guard called directly in a checkout without a config says the same way out", { timeout: 120000 }, async (t) => {
  const p = await older(t);
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "git-guard.js"), "pre-commit"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(run.status, 1);
  assert.match(run.stderr, WAY_OUT);
});

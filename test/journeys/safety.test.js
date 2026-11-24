const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig, saveCopy, gitIn, tryGit } = require("../helpers/project");

test("journey safety: a config secret refuses an actual commit through the pinned pre-commit hook", async (t) => {
  const p = project(t);
  saveCopy(p.main);
  const { installGitHooks } = require("../../scripts/lib/git-hooks");
  assert.equal(await installGitHooks(p.wt, { isTTY: true, ask: async () => "yes", out: () => {}, err: () => {} }), true);
  const before = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const secret = `ghp_${"j".repeat(36)}`;
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), minimalConfig({ project: { brief: secret } }));
  gitIn(p.wt, "add", "trickster.config.json");
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), minimalConfig());
  const ran = tryGit(p.wt, "commit", "-m", "accidental config credential");
  assert.notEqual(ran.status, 0);
  assert.match(ran.stdout + ran.stderr, /trickster.config.json:\d+.*github/i);
  assert.equal((ran.stdout + ran.stderr).includes(secret), false);
  assert.equal(gitIn(p.wt, "rev-parse", "HEAD").trim(), before);
  gitIn(p.wt, "add", "trickster.config.json");
  fs.writeFileSync(path.join(p.wt, "safe.txt"), "safe\n");
  gitIn(p.wt, "add", "safe.txt");
  assert.equal(tryGit(p.wt, "commit", "-qm", "safe change").status, 0);
});

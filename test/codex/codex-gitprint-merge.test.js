// #888: a real commit or merge in the job clone writes COMMIT_EDITMSG, MERGE_*, ORIG_HEAD and AUTO_MERGE; none changes the git print.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { gitPrint } = require("../../scripts/codex/tree");

test("gitPrint ignores git's own bookkeeping after a real merge", { timeout: 120000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gitprint é "));
  try {
    const repo = path.join(dir, "job clone");
    fs.mkdirSync(repo);
    const g = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo, encoding: "utf8", windowsHide: true });
    g("init", "-q", "-b", "main");
    fs.writeFileSync(path.join(repo, "a.txt"), "a\n"); g("add", "-A"); g("commit", "-qm", "one");
    g("switch", "-q", "-c", "side"); fs.writeFileSync(path.join(repo, "b.txt"), "b\n"); g("add", "-A"); g("commit", "-qm", "side");
    g("switch", "-q", "main"); fs.writeFileSync(path.join(repo, "c.txt"), "c\n"); g("add", "-A"); g("commit", "-qm", "main");
    const before = gitPrint(repo);
    g("merge", "-q", "--no-ff", "-m", "Merge side", "side");
    g("reset", "-q", "--hard", "HEAD~1"); // leaves ORIG_HEAD
    g("merge", "-q", "--no-ff", "side");
    assert.ok(fs.existsSync(path.join(repo, ".git", "COMMIT_EDITMSG")) || fs.existsSync(path.join(repo, ".git", "ORIG_HEAD")));
    assert.equal(gitPrint(repo), before);
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

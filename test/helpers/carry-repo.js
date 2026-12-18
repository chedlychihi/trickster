const T = { timeout: 120000 };
// The throwaway git repo of the approval-carry rule tests (#611 Part 1): a bare origin and a clone, folders with spaces and non-ASCII letters.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { gitIn } = require("./project");

const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const manifest = (extra = {}) => `${JSON.stringify({ name: "shop", version: "1.0.0", ...extra }, null, 2)}\n`;

/** origin (bare), a clone `work` on feature/x: the base has docs, a shared file and the two version files; the PR (head H) adds src/pr.txt and edits src/f.txt line 1 */
function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster carry é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const origin = path.join(dir, "origin é.git"), work = path.join(dir, "work tree");
  gitIn(dir, "init", "-q", "--bare", "-b", "main", origin);
  fs.mkdirSync(work);
  const git = (...args) => gitIn(work, ...args).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com"); git("config", "user.name", "T"); git("config", "core.autocrlf", "false");
  git("remote", "add", "origin", origin);
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(work, file)), { recursive: true }); fs.writeFileSync(path.join(work, file), text); };
  const commit = (message, ...files) => { git("add", "-A", ...files); git("commit", "-q", "-m", message); return git("rev-parse", "HEAD"); };
  put("docs/readme.md", lines("doc")); put("src/f.txt", lines("f")); put("src/app.js", "// app\n");
  put("package.json", manifest()); put(".claude-plugin/plugin.json", manifest()); put(".github/workflows/ci.yml", lines("step"));
  commit("base"); git("push", "-q", "origin", "main");
  git("switch", "-q", "-c", "feature/x");
  put("src/pr.txt", "pr change\n"); put("src/f.txt", lines("f").replace("f 1\n", "f 1 by the PR\n"));
  const H = commit("PR change");
  const r = { dir, origin, work, git, put, commit, H };
  /** a commit on main (pushed); back on the PR branch */
  r.onMain = (message, files) => {
    git("switch", "-q", "main");
    for (const [file, text] of Object.entries(files)) put(file, text);
    const sha = commit(message); git("push", "-q", "origin", "main"); git("switch", "-q", "feature/x");
    return sha;
  };
  /** the PR branch merges origin/main (what Update branch and `git merge origin/main` do) → the merge commit */
  r.mergeIn = () => { git("fetch", "-q", "origin"); git("merge", "-q", "--no-edit", "origin/main"); return git("rev-parse", "HEAD"); };
  /** the PR head on GitHub: refs/pull/1/head on origin */
  r.publish = (sha = git("rev-parse", "HEAD")) => { git("push", "-q", "-f", "origin", `${sha}:refs/pull/1/head`); return sha; };
  r.publish(H);
  r.pr = (sha) => ({ number: 1, headRefOid: sha, headRefName: "feature/x", baseRefName: "main" });
  /** the carry of `role` to `sha`; verdictShas default: both roles approved at H */
  r.carry = (sha, { role = "card", verdictShas = { card: H, security: H }, pr = r.pr(sha) } = {}) => require("../../scripts/ship/approval-carry").carryOf(
    { root: work, config: { branches: { base: "main" } } }, { root: work, base: "main", headSha: sha, pr, role, verdictShas });
  r.refused = (got, rule) => assert.deepEqual([got.carried, got.rule], [false, rule], JSON.stringify(got));
  return r;
}

module.exports = { repo, T, lines, manifest };

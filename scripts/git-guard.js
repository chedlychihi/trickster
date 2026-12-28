#!/usr/bin/env node
// The check behind the git safety hooks (spec "Who can do what"): no commit (pre-commit), local merge commit
// (pre-merge-commit) or push (pre-push) on a guarded branch: the config's live and base branches and `protected`.
// `node scripts/git-guard.js <hook> [git's arguments]`, run from the SHA-verified pinned copy by `hooks/pinned.js
// --git` (the stubs `trickster doctor --git-hooks` writes: scripts/lib/git-hooks.js). Exit 0 lets git go on; 1
// refuses, with the reason. Fail closed: a missing or invalid config, or any error of the check itself, refuses too,
// and the stub refuses when this script crashes or is gone.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { loadConfig, CONFIG_FILE } = require("./lib/config");
const { branches } = require("./lib/branches");

const HOOKS = ["pre-commit", "pre-merge-commit", "pre-push"];
const git = (...args) => execFileSync("git", args, { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();

function currentBranch() {
  try { return git("symbolic-ref", "-q", "HEAD").replace(/^refs\/heads\//, ""); } catch { return ""; } // the full ref: --short prints "heads/x" when a tag x exists. Detached HEAD (a rebase): no branch to guard
}

const hasCommit = () => { try { git("rev-parse", "--verify", "-q", "HEAD^{commit}"); return true; } catch { return false; } };

/** A branch from before trickster has no config (#1212, value 8); hooks/pinned.js says the same */
function wayOut() {
  let main;
  try { main = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD"); } catch { main = "origin/<your main branch>"; } // no origin/HEAD
  return `Setup pull request not merged yet? Merge it on GitHub first. Then: git merge ${main}.`;
}

/** The remote at `url` was read and holds no branch (tags do not count). No URL, an error or a timeout: false */
function noBranches(url) {
  if (!url) return false;
  try {
    return !execFileSync("git", ["ls-remote", "--heads", "--", url], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 20000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
  } catch { return false; } // not rethrown: the message would print a URL that can hold a token
}

/** Does one of `names`, fetched now from `url` (a time limit, no prompt), hold `tip`? A failed fetch or an unknown tip says nothing */
function held(url, names, tip) {
  const run = (args) => execFileSync("git", args, { windowsHide: true, stdio: "ignore", timeout: 20000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  return [...new Set(names)].some((name) => {
    try {
      run(["fetch", "--quiet", "--no-tags", "--", url, `refs/heads/${name}`]);
      run(["merge-base", "--is-ancestor", tip, "FETCH_HEAD"]);
      return true;
    } catch { return false; } // not held, or not there: the other branch still counts
  });
}

/** The refusal for this hook, or null when git may go on; `input` is pre-push's stdin, `url` where git pushes */
function refusal(hook, input, url) {
  const top = git("rev-parse", "--show-toplevel");
  if (hook === "pre-commit") {
    const { scanSecrets, hitLine, skippedLine } = require("./checks/secrets");
    const hits = scanSecrets(top);
    for (const file of hits.skipped) process.stderr.write(`trickster check-secrets: ${skippedLine(file)}\n`);
    if (hits.length) return `Commit refused by check-secrets:\n${hits.map(hitLine).join("\n")}`;
  }
  const config = loadConfig(top);
  if (!config) return `Refused: no ${CONFIG_FILE} in ${top}, so trickster cannot tell the protected branches. ${wayOut()} Else restore it, or leave trickster with \`git config --unset core.hooksPath\` in your own terminal.`;
  const { base, live, protected: guarded, prefixes } = branches(config);
  const names = guarded.join(", ");
  if (hook === "pre-push") {
    for (const line of input.split(/\r?\n/)) {
      const [, sha = "", , tip = ""] = line.trim().split(/\s+/);
      const remoteRef = line.trim().split(/\s+/)[2] || "";
      const branch = remoteRef.startsWith("refs/heads/") ? remoteRef.slice("refs/heads/".length) : "";
      // A new project's first push (#791): only the base branch, only while the remote has no branch.
      if (guarded.includes(branch) && !(branch === base && noBranches(url))) return `Push refused: ${branch} is protected (${names}) and changes only through a pull request. Push your own branch and open a PR into ${base}.`;
      // #1483: a branch is deleted only when the base or live branch on the remote holds all its commits
      if (branch && /^0+$/.test(sha) && !held(url, [base, live], tip)) return `Delete refused: ${branch} has commits that ${base} does not hold, or ${base} could not be fetched. The owner deletes it on GitHub.`;
    }
    return null;
  }
  const branch = currentBranch();
  // #697: setup's first commit, on the base while no commit exists yet (every later commit there is refused)
  const unborn = hook === "pre-commit" && branch === base && !hasCommit();
  if (!guarded.includes(branch) || unborn) return hook === "pre-commit" ? require("./checks/staged-lint").stagedLint(top) : null;
  if (hook === "pre-merge-commit") return `Merge refused: you are on ${branch}, which is protected (${names}). Merge through a pull request instead.`;
  return `Commit refused: you are on ${branch}, which is protected (${names}). Start a branch: git switch -c ${prefixes[0] || "feature"}/<name> origin/${base}, then open a PR.`;
}

function main([hook, , url]) {
  if (!HOOKS.includes(hook)) { process.stderr.write(`trickster git-guard: refused, not a guarded hook: ${hook || "(none)"}\n`); return 1; }
  try {
    const reason = refusal(hook, hook === "pre-push" ? fs.readFileSync(0, "utf8") : "", url);
    if (!reason) return 0;
    process.stderr.write(`trickster: ${reason}\n`);
  } catch (error) {
    process.stderr.write(`trickster ${hook}: refused, the check failed: ${error.message}\n`);
  }
  return 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { HOOKS, refusal };

// What a worktree's folder may hold that `git status` of it does not show (value 3 of docs/specs/own-cleanup.md): git
// repositories of their own below an ignored folder, at any depth, and the list of running agents. Read only; a link or
// junction is never followed. Used by worktree-rule.js (judgeTree). Tests: test/ship/own-cleanup-sweep-below.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { gitWith } = require("../ship/context");

const git = gitWith(20000);

const real = (dir) => { try { return fs.realpathSync.native(dir).toLowerCase(); } catch (error) { return path.resolve(dir).toLowerCase(); } };

/** The folders at or below `dir` that hold a `.git` (a folder or a file) or are bare repositories (HEAD, objects and refs), links never followed; the search goes on below a repository, past its `.git`. Throws when a folder cannot be read */
function reposBelow(dir, found = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const names = new Set(entries.map((entry) => entry.name));
  if (names.has("HEAD") && names.has("objects") && names.has("refs") && !names.has(".git")) { found.push(dir); return found; } // a bare repository has nothing of ours below it
  if (names.has(".git")) found.push(dir);
  for (const entry of entries) if (entry.isDirectory() && !entry.isSymbolicLink() && entry.name !== ".git") reposBelow(path.join(dir, entry.name), found);
  return found;
}

/** Why a repository of its own holds work that only this folder has, or null: a commit no remote has, a changed, untracked or stashed file, or it cannot be read */
function repoHolds(repo) {
  try {
    const bare = !fs.existsSync(path.join(repo, ".git")); // a bare one: no work tree, so no status, stash or top folder to ask
    if (!bare && real(git(repo, "rev-parse", "--show-toplevel")) !== real(repo)) return "cannot be read"; // a `.git` without HEAD: git answers for the folder around it
    if (git(repo, "rev-list", "--all", "--not", "--remotes", "--max-count=1")) return "a commit no remote has";
    if (bare) return null;
    if (git(repo, "status", "--porcelain", "--untracked-files=all")) return "a changed or untracked file";
    if (git(repo, "stash", "list")) return "a stash";
  } catch (error) { return "cannot be read"; }
  return null;
}

/** The entries of <state>/agents-active.json: a list, `[]` without the file, null when it cannot be read (never moved aside) */
function agentsOf(ctx) {
  const file = path.join(ctx.state, "agents-active.json");
  // #1184: only a missing file is "no agents"; any other failed read is null
  try { const list = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); return Array.isArray(list) ? list : null; } catch (error) { return error.code === "ENOENT" ? [] : null; }
}

module.exports = { reposBelow, repoHolds, agentsOf };

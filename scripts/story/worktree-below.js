// What a worktree's folder may hold that `git status` of it does not show (value 3 of docs/specs/own-cleanup.md): git
// repositories of their own below an ignored folder, at any depth, and the list of running agents. Read only; a link or
// junction is never followed. Used by worktree-rule.js (judgeTree). Tests: test/journeys/own-cleanup-sweep-below.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { gitWith } = require("../ship/context");

const git = gitWith(20000);

/** The folders at or below `dir` that hold a `.git` (a folder or a file), links never followed; a repository is not searched further. Throws when a folder cannot be read */
function reposBelow(dir, found = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  if (entries.some((entry) => entry.name === ".git")) { found.push(dir); return found; }
  for (const entry of entries) if (entry.isDirectory() && !entry.isSymbolicLink()) reposBelow(path.join(dir, entry.name), found);
  return found;
}

/** Why a repository of its own holds work that only this folder has, or null: a commit no remote has, a changed, untracked or stashed file, or it cannot be read */
function repoHolds(repo) {
  try {
    if (git(repo, "rev-list", "--all", "--not", "--remotes", "--max-count=1")) return "a commit no remote has";
    if (git(repo, "status", "--porcelain", "--untracked-files=all")) return "a changed or untracked file";
    if (git(repo, "stash", "list")) return "a stash";
  } catch (error) { return "cannot be read"; }
  return null;
}

/** The entries of <state>/agents-active.json: a list, `[]` without the file, null when it cannot be read (never moved aside) */
function agentsOf(ctx) {
  const file = path.join(ctx.state, "agents-active.json");
  if (!fs.existsSync(file)) return [];
  try { const list = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")); return Array.isArray(list) ? list : null; } catch (error) { return null; }
}

module.exports = { reposBelow, repoHolds, agentsOf };

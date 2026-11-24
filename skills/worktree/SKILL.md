---
name: worktree
description: Use whenever an agent needs its own checkout of a branch in the scratchpad, and when finishing one.
---

# Worktree

Create (in the scratchpad or `devEnv.worktreeRoot`, never the main checkout):
1. `git fetch origin`, then `git worktree add -b <branch> <scratchpad>/<name> origin/<base>` (`<base>`: the config's
   `branches.base`; a hotfix: `branches.live`). An existing branch: `git worktree add <scratchpad>/<name> <branch>`.
2. The folders of `devEnv.linkDirs` (e.g. `node_modules`) as junctions to the main checkout's copy, from inside the
   worktree: `node -e "require('fs').symlinkSync('<main>/node_modules','node_modules','junction')"` (`<main>`: `git
   rev-parse --path-format=absolute --git-common-dir`, its parent folder).
3. `devEnv.perWorktree` (the project's per-worktree setup) runs only after the user approved it in this clone
   (phase 5); unapproved: stop and name the command.
4. Never copy secrets (`.env`) into a worktree.
5. Keep the path under 240 characters (Windows).

Remove:
1. Unlink each junction first (`cmd /c rmdir <wt>\node_modules`); never a recursive delete: it empties the real folder.
2. Then `git worktree remove <wt>`; the branch stays until its PR merged (skill `project-cleanup`).

No `git stash` (shared by every worktree): a WIP commit instead. Shell traps: skill `windows-shell`.

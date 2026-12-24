---
name: project-cleanup
description: Use when the user asks to clean up, tidy, free space or remove temp files, old runs, worktrees or merged branches.
user-invocable: false
---

# Project cleanup

Show what would go first (one list, sizes), then remove only what the user approves. Never a story, a fact or a
hand-off (they never expire); never another person's branch.

1. **Worktrees of merged stories**: a merge already removes its own story's worktree, local branch and GitHub branch
   (`work.profiles.<name>.cleanup`: on, local, off) and prints `Cleaned up #<id>` or `Kept #<id>` with the reason. For a
   leftover: `trickster worktree remove <story>` (it unlinks the links first and says why it keeps a worktree with
   changes, a working agent or an unmerged PR). A worktree it keeps is named, never forced.
2. **Merged branches**: never `git branch -d` (it lets an unfinished branch go when it was pushed), `-D` or a forced
   removal; a branch the merge kept is named with its reason, and the owner removes it by hand. Never a protected
   branch, never the current one.
3. **Old runs**: check results, runs, screenshots and logs in `.trickster/` older than `state.retentionDays`
   (default 30; the automatic cleanup comes with the runs in phase 5).
4. **Temp files** in the scratchpad of past sessions: only what this project wrote there.
5. `trickster doctor` first; repair each folder it names as lost with `trickster worktree repair <folder>`; `git worktree prune` only when it names none (it would forget them); then one line per kind: what went, what stayed and why.

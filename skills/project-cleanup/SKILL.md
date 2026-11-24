---
name: project-cleanup
description: Use when the user asks to clean up, tidy, free space or remove temp files, old runs, worktrees or merged branches.
---

# Project cleanup

Show what would go first (one list, sizes), then remove only what the user approves. Never a story, a fact or a
hand-off (they never expire); never another person's branch.

1. **Worktrees of merged stories**: `git worktree list`; a worktree whose branch's PR merged (`gh pr list --state
   merged --head <branch>`) and has no uncommitted change: unlink each junction first (skill `worktree`), then
   `git worktree remove <wt>`. A worktree with changes: named, kept.
2. **Merged branches**: `git branch --merged origin/<base>` (never a protected branch, never the current one):
   `git branch -d <branch>`; a remote branch of yours only with the user's OK (`git push origin --delete <branch>`).
3. **Old runs**: check results, runs, screenshots and logs in `.trickster/` older than `state.retentionDays`
   (default 30; the automatic cleanup comes with the runs in phase 5).
4. **Temp files** in the scratchpad of past sessions: only what this project wrote there.
5. `git worktree prune`, then one line per kind: what went, what stayed and why.

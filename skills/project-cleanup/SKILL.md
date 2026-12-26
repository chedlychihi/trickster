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
   changes, a working agent or an unmerged PR). Every removal first moves `.trickster/handoffs`, every profile's `handoffDir` and top-level `handoff` to the main checkout's current hand-off folder, never over a file or through a link; a failed move keeps the folder and local branch.
   A worktree it keeps is named, never forced.
2. **Merged branches**: never `git branch -d` (it lets an unfinished branch go when it was pushed), `-D` or a forced
   removal. A merge writes `<state>/cleanup-kept.json` before cleanup, and a later sweep retries recorded leftovers with the merge's `head`/`from` allowance only while GitHub's merged head still matches; its 2-hour wait stays on.
   The record goes when cleanup finishes (`local`: the GitHub branch does not count); `off` records nothing. An unrecorded story keeps the existing exact-tip rule; never a protected branch or the current one.
3. **Old runs**: check results, runs, screenshots and logs in `.trickster/` older than `state.retentionDays`
   (default 30; the automatic cleanup comes with the runs in phase 5).
4. **Temp files** in the scratchpad of past sessions: only what this project wrote there.
5. `trickster doctor` first; repair each folder it names as lost with `trickster worktree repair <folder>`; `git worktree prune` only when it names none (it would forget them); then one line per kind: what went, what stayed and why.

| Condition | Behavior |
|---|---|
| Lock exactly `initializing`, readable and over 1 hour old | Rechecked and unlocked just before removal, after all other checks, also without a cleanup record |
| Any other lock | Stays with its reason |
| Only deleted files | Stays: restore or delete it by hand; a removal or checkout may have stopped halfway |
| Worktree add or remove, including review copies | 10-minute time limit |

The old backlog and story branches on GitHub still await the owner's decision in part B of `docs/specs/merge-cleanup-loop.md`.

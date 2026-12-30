---
name: worktree
description: Use whenever an agent needs its own checkout of a branch, and when finishing one.
user-invocable: false
---

# Worktree

Create: `trickster worktree add <story> [--at <folder>]` (no `--at`: `devEnv.worktreeRoot`; never a temp folder or the
scratchpad, a temp clean-up empties it). It
fetches the base, makes the story's branch from it (or checks the existing branch out), links `devEnv.linkDirs`,
refuses a path over 180 characters and prints the folder. A branch already checked out elsewhere: that folder is
printed, no second one is made. Then:
1. `devEnv.perWorktree` (the project's per-worktree setup, printed by the command) runs only after the user approved it
   in this clone (phase 5); unapproved: stop and name the command.
2. Never copy secrets (`.env`) into a worktree.

Remove: `trickster worktree remove <story>`. It preserves hand-offs, then unlinks the links (never a recursive delete: it would empty the
real folder), then removes the folder, and refuses with its reason for a changed or untracked file, a file changed in
the last 2 hours, an agent working on the story, a Claude session active in the folder in the last 12 hours, a PR not merged, the main folder or the folder it runs from. The branch
stays. A merge removes its own story's worktree and both branches by itself (`work.profiles.<name>.cleanup`, skill
`project-cleanup`).

Before removing, it moves hand-offs from `.trickster/handoffs`, every profile's `handoffDir` and top-level `handoff` into the main checkout's current hand-off folder, never over a file or through a link. Each move is printed; a failed move keeps the folder and local branch.

| Condition | Behavior |
|---|---|
| Lock exactly `initializing`, readable and over 1 hour old | Rechecked and unlocked just before removal, after all other checks |
| Any other lock | Folder stays with the lock's reason |
| Only deleted files | Folder stays: restore or delete it by hand; a removal or checkout may have stopped halfway |
| Worktree add or remove, including review copies | 10-minute time limit |

Review copy: `trickster worktree add <story> --review <sha> --as <role> [--lens <name>]` makes a detached folder of your
own, so the builder can commit meanwhile; `worktree remove` with the same flags removes it (kept only for changed files or
a commit no branch has).

A merge records cleanup before starting it; the sweep retries recorded leftovers with the same commit allowance and its usual 2-hour wait. An unrecorded story keeps the existing exact-tip rule, with only the stale-lock exception above.

No `git stash` (shared by every worktree): a WIP commit instead. Shell traps: rule `agent-traps`.

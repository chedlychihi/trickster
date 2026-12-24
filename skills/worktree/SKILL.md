---
name: worktree
description: Use whenever an agent needs its own checkout of a branch in the scratchpad, and when finishing one.
user-invocable: false
---

# Worktree

Create: `trickster worktree add <story> [--at <folder>]` (no `--at`: `devEnv.worktreeRoot`, never the main checkout). It
fetches the base, makes the story's branch from it (or checks the existing branch out), links `devEnv.linkDirs`,
refuses a path over 180 characters and prints the folder. A branch already checked out elsewhere: that folder is
printed, no second one is made. Then:
1. `devEnv.perWorktree` (the project's per-worktree setup, printed by the command) runs only after the user approved it
   in this clone (phase 5); unapproved: stop and name the command.
2. Never copy secrets (`.env`) into a worktree.

Remove: `trickster worktree remove <story>`. It unlinks the links first (never a recursive delete: it would empty the
real folder), then removes the folder, and refuses with its reason for a changed or untracked file, a file changed in
the last 2 hours, an agent working on the story, a Claude session active in the folder in the last 12 hours, a PR not merged, the main folder or the folder it runs from. The branch
stays. A merge removes its own story's worktree and both branches by itself (`work.profiles.<name>.cleanup`, skill
`project-cleanup`).

Review copy: `trickster worktree add <story> --review <sha> --as <role> [--lens <name>]` makes a detached folder of your
own, so the builder can commit meanwhile; `worktree remove` with the same flags removes it (kept only for changed files or
a commit no branch has).

No `git stash` (shared by every worktree): a WIP commit instead. Shell traps: rule `agent-traps`.

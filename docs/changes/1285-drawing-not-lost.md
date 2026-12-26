# Removing a worktree asks before it can lose a drawing (#1285)

Git calls a worktree clean when only ignored files are left in it. A story's drawing is such a file, so
`git worktree remove` deleted one that was never saved, and trickster's allow list let it run without a question.

| Change | Result |
|---|---|
| Allow list | `git worktree remove *` is no longer offered: git's own removal asks first. |
| `trickster worktree remove <story>` | Unchanged and still allowed: it keeps the folder and names the drawing. |
| Projects already set up | The old rule stays: trickster cannot tell it from one you wrote. To be asked again, delete `Bash(git worktree remove *)` and `PowerShell(git worktree remove *)` from `.claude/settings.json`. |

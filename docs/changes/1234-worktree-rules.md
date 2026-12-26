# The update names the worktrees whose rules are older (#1234)

A terminal session in an older worktree runs without the newest ask and deny rules.

| Change | Result |
|---|---|
| `trickster update` | Its last line counts the other worktrees and names the first five whose `.claude/settings.json` lacks a rule trickster writes (or has no readable one). |
| What to do | Merge the base branch into those branches. |
| Files in a worktree | None is written. |

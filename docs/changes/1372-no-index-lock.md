# Looking at another folder no longer blocks its git (#1372)

Trickster often asks git what changed in other agents' folders. Git then briefly locked that folder.

| Before | Now |
|---|---|
| An agent's `git add` or commit could fail with "index.lock: File exists". | Trickster's own looks take no lock. |
| A stopped look could leave the lock behind. | A look leaves no lock behind. |

Trickster sets `GIT_OPTIONAL_LOCKS=0` for the git it starts. A value you set yourself is kept. Writing commands such
as `git add` and `git commit` lock as before. Test lanes and Codex do not get the value.

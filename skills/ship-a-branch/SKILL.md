---
name: ship-a-branch
description: Use when a branch is built and ready for its PR (main conversation or pr-shipper), or when asked to open or update a PR.
---

# Ship a branch

The ship script and its queue (one command for the steps below, in the background) come in phase 5; until then, by
hand. A conflict or a red check: the `pr-shipper` agent.

1. `git fetch origin`. Before pushing to an existing PR: `gh pr view <n> --json state` (the user merges fast).
2. Behind `origin/<base>`: merge it in (never a rebase of a pushed branch, never a force-push).
3. The local check once per commit (`prGate.localCheck`; a green result of the same commit is reused). Red: fix, the
   affected tests, the check again.
4. Push: `git push -u origin <branch>`. The branch carries the story's ref (`trickster story pr-name <id>` prints
   the branch and title: `<clone>-<n>` so the other clone's watcher finds it).
5. The PR body in a file (skill `pr-format`), then `gh pr create --title "<title>" --body-file <body.md>`
   (hook pr-format checks it against the template).
6. Record it: `trickster story fact <id> shipped --data '{"pr":<n>}'`; its merge moves the story by itself
   (`trickster story watch`).
7. Before merging: `gh pr view <n> --json state,mergeable,statusCheckRollup`. Merge only your own PR, only when its
   `prGate.status` status is green and `git config --get trickster.autoMerge` prints `true`; a UI story waits for
   the user's Look OK (`ui.lookStep`). Otherwise report it green, ready to merge.
8. The merge carries the PR description: `gh pr view <n> --json body -q .body > <scratchpad>/pr-<n>.md`, then
   `gh pr merge <n> --merge --body-file <scratchpad>/pr-<n>.md`.

Shell traps (paths, CRLF, quoting): skill `windows-shell`.

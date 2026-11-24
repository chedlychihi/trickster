---
name: ship-a-branch
description: Use when a branch is built and ready for its PR (main conversation or trickster:pr-shipper), or when asked to open or update a PR.
---

# Ship a branch

Outside Light, `trickster:pr-shipper` owns this flow, including a conflict or a red check.

1. Start from a clean, built, approved work branch carrying the story's ref (`trickster story pr-name <id>` prints
   the branch and title: `<clone>-<n>` so the other clone's watcher finds it).
2. Write the PR body to a file (skill `pr-format`), then run (`--title` and `--body` are required):

   ```sh
   trickster ship --title "<title>" --body <body.md> --story <id>
   ```

3. The ship command queues the job, syncs the base by merge, runs or reuses the local check, pushes, opens or reuses
   the PR and posts the `local checks` status. A conflict or red check: `trickster:pr-shipper` fixes it, runs the
   affected tests and retries trickster ship. Never rebase a pushed branch or force-push.
4. A PR opened with plain `gh pr create` fails the merge gate because it lacks the `local checks` status.
5. Record it: `trickster story fact <id> shipped --data '{"pr":<n>}'`; its merge moves the story by itself
   (`trickster story watch`).
6. Before merging: `gh pr view <n> --json state,mergeable,statusCheckRollup`. Merge only your own PR, only when its
   `prGate.status` status is green and `git config --get trickster.autoMerge` prints `true`; a UI story waits for
   the user's Look OK (`ui.lookStep`). Otherwise report it green, ready to merge.
7. `trickster merge <n>` checks the merge gate and carries the PR description into the merge commit.

Shell traps (paths, CRLF, quoting): skill `windows-shell`.

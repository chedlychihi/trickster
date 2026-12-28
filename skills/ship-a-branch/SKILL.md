---
name: ship-a-branch
description: Use when a branch is built and ready for its PR (main conversation or trickster:pr-shipper), or when asked to open or update a PR.
user-invocable: false
---

# Ship a branch

With `builders` above 0, trickster starts the ship itself: at a built head on the GitHub route, at an approved, green one on the
local route. It opens the PR then, a feature's too; reviewers start on the shipped head. `trickster:pr-shipper` takes a
stopped ship, a conflict or a red check. The steps below are what it does, and what you do when you start one yourself. On GitHub a PR opens green: it stays a draft until its pushed commit has a green GitHub check; the ship never waits for it, and reviews start on the shipped draft.

1. Start from a clean, built, approved work branch carrying the story's ref (`trickster story pr-name <id>` prints
   the branch and title: `<clone>-<n>` so the other clone's watcher finds it).
2. Write the PR body to a file (skill `pr-format`), then run (`--title` and `--body` are required; a part ships
   with `--part <letter>` to the story's one draft PR; keep the earlier parts in the body):

   ```sh
   trickster ship --title "<title>" --body <body.md> --story <id>
   ```

3. The ship command queues the job, syncs the base by merge, runs or reuses the local check, pushes, opens or reuses
   the PR (found by its branch, never created twice) and posts the `local checks` status. A conflict or red check:
   `trickster:pr-shipper` fixes it, runs the affected tests and retries trickster ship. Never rebase a pushed branch or
   force-push.
   Exit 5 lists unapproved lanes, each with its `node "<path>/bin/trickster.js" approve <lane>` line, before any lane
   runs or push: the main conversation runs each line (Claude Code's Allow prompt is the owner's approval) and ships
   again; an agent never approves, it reports the list and ends. Many lanes: the main conversation runs
   `trickster lanes --unapproved`, puts the printed list in the chat, and the owner's reply `approve lanes` (or `approved`) approves exactly that list (#972).
4. A PR opened with plain `gh pr create` fails the merge gate because it lacks the `local checks` status. Nothing takes a
   draft out of draft around the ship: the reader of the green run does. A hotfix follows skill `hotfix`.
5. trickster ship recorded the PR's fact (never `story fact`); its merge moves the story by itself
   (`trickster story watch`).
6. Before merging: `gh pr view <n> --json state,mergeable,statusCheckRollup` (a red generated run outside `prGate.requiredChecks` never blocks). Merge only your own PR, only when its
   `prGate.status` status is green and the owner's autoMerge switch is on (`trickster merge <pr> --auto` checks it and holds a risky PR by day unless riskyMerge is on); a UI story waits for
   the user's Look OK (`ui.lookStep`; they say it in the chat after you ran `trickster story look-shown <id>`, the typed `trickster story fact <id> look-ok --by you` is the fallback). Otherwise report it green, ready to merge. With `trickster switch autoLook` on and the picture check approving the head: run no `look-shown`, ask no Look and no proposal; after the merge send the pictures and the open proposals, also in the return report, as "your standing yes, not a look you gave". A merge refused with "(auto look did not apply: …)" takes the normal Look again: pictures, `look-shown`, their typed Look OK.
7. `trickster merge <n>` checks the merge gate, then runs the local merge gate on the PR's head (the base's lanes,
   docs-only PRs included, and `doctor --audit`: a changed file with more findings than the base blocks), then carries the
   PR description into the merge commit. A red gate names the lane or finding; the base's own lanes unapproved in this
   clone are approved from a checkout of the base.

Shell traps (paths, CRLF, quoting): rule `agent-traps`.

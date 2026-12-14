<!-- template: spec v3 -->
# Fix spec: one full check per merge, the version number starts no second one (#953)

Goal: on the dev channel `trickster merge` adds a "Version …" commit to the PR. On the GitHub route that commit starts the whole check
again and the merge waits for it, about 5 minutes, or cancels the PR's own check when the merge starts early. The local route has
carried the parent's result since #642. The owner, 14-12: "Didn't we fix this check restart?", then "yes, build it" to: "if the PR's
check is green and only the version number changed since, the merge goes through without a second check. Any other change is still
checked in full."

This replaces one rule of `ci-route.md`, value 5: "a green on the old head never counts".

## Spec values

1. GitHub route with proof `ci`, dev channel: the merge first waits for the required checks on the PR's own head, with the one wait there
   is (`waitChecks`). Only when they are green does it push the version commit. A red, missing or timed-out check refuses as today, and
   nothing was pushed.
2. The version commit carries that green when `versionParent` of it is exactly the head whose checks were just read as green. Then the merge
   does not wait again. `versionParent` is the rule that stands: one parent, only the version files, and in them only `version` differs.
3. In every other case the merge waits for the new head's own checks, as today: main had to be merged in first, the version files changed in
   another way, or the head is not the one that was read.
4. The last read before the merge stays, on the exact new head: a required check that is pending or not there yet counts as green only
   under value 2; any check of any name that is red or cancelled refuses.
5. The other guards stay as they are and run after the push: the head did not move, the base is judged again (`merge.behindOk`), the
   merge is pinned to the new head.
6. The check GitHub started on the version commit is cancelled after the merge, as a help only: it frees the machines for the check on
   main. When that fails, one line says so and the merge counts as done.
7. A merge that stopped after its push is run again: the head is now the version commit. Its own checks decide, as today.
8. Unchanged: the local route, the fallback route (workflow or config changes with a local gate), the merge train, projects without
   a dev channel, the approvals. No new setting.
9. One line tells what happened: `Version commit <sha>: checks carried from <sha>, only the version number changed`.

## Touches

- `scripts/ship/dev-release.js` (`devHead`, `publish`), `scripts/ship/merge.js` (the final read), `scripts/ship/ci-merge.js` (`finalChecks`).
- Old tests that hold the old rule: `test/ci-route-merge.test.js` ("the version commit waits for its own green", "the old head's green never
  counts for the version commit"), `test/journeys/behind-ok-merge.test.js`, `test/gates-read-profile-ci.test.js`.
- `docs/specs/ci-route.md` (value 5 and its test line), `docs/checks.md` (the two lines on the dev channel), `docs/changes/953-one-check-per-merge.md`.

## Alternatives and non-goals

- `[skip ci]` in the version commit's message: refused, a merge that has to wait for that head after all would wait for ever.
- Counting the version without a commit (only the tag): refused here, the version files are what an install reads.
- Main moved and was merged in: still a full check. That is another change than the version number.

## Design probe

Relies on it: the check on main after the merge runs as before and shows a break the version number itself would cause.
Uncovered: several PRs merged one after another. Each merge changes the version files on main, so the next PR gets main merged in and checks in
full; the merge train is the way for those.
General form: a result belongs to a tree; a tree that differs only in a number no check judges has the same result.
Wins: about 5 minutes per merge, and no cancelled check that looks like a failure.
Cost: the green is one commit older than the head that merges.
Changeability: one function decides what carries.

## Rollout

Nothing to set. It works from the first merge after an update. Undo: `trickster update --rollback`.

## Contract

Exit codes and the record of a merge keep their form.

## Test plan

Threat model: a version commit that carries more than the version, or a green that belongs to another head.
1. PR green at its head: one wait on that head, the version commit is pushed, its checks stay pending, the merge goes through pinned to it; the
   line of value 9 is printed.
2. PR pending when the merge starts: nothing is pushed until it is green; then as 1. Red: refused, nothing pushed.
3. The version commit changes a version file in a second place, or another file: it waits for its own checks.
4. Main changed its version files meanwhile: main is merged in, the new head waits for its own checks.
5. A check on the version commit is red or cancelled at the last read: refused.
6. The PR's head moves between the wait and the push: refused, nothing merged.
7. A merge run again after its push: waits for the checks of the version commit.
8. Cancelling the leftover check fails: the merge is done, exit 0, one line.
9. Fallback route, local route and the train: their old tests stay as they are.

## Critique

Scope: the owner's yes of 14-12.

## Status

Draft 14-12.

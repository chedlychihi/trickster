<!-- template: spec v4 -->
# Fix spec: one full check per merge, the version number starts no second one (#953)

Goal: on the dev channel `trickster merge` adds a "Version …" commit to the PR. On the GitHub route that commit starts the whole check
again and the merge waits for it, about 5 minutes, or cancels the PR's own check when the merge starts early. The local route has
carried the parent's result since #642. The owner, 14-12: "Didn't we fix this check restart?", then "yes, build it" to: "if the PR's
check is green and only the version number changed since, the merge goes through without a second check. Any other change is still
checked in full." Later that day, "ok" to: a merge also skips the second check when main only moved in files the PR does not touch.

Who: everyone whose project merges on the GitHub route with a dev channel.

This replaces one rule of `ci-route.md`, value 5: "a green on the old head never counts".

## Use cases

- The owner wants a green PR in at once when only the version number was added → Spec value 2
- The owner wants the next PR in fast when main moved in other files → Spec value 1
- A maintainer wants any other change checked in full before it merges → Spec value 3

## User journeys

First and daily:
- 1. a PR is green and approved 2. `trickster merge` adds the version commit 3. it merges without a second wait and says whose checks it carried → test: one-check-merge
Failure and recovery:
- 1. the PR's check is red 2. the merge refuses, nothing was pushed → test: one-check-merge
- 1. a merge stops after its push 2. it is run again and waits for the new head's checks → test: one-check-merge-2
Another person or machine:
- 1. another clone pushes first 2. the merge refuses, nothing is merged → test: one-check-merge-2
Leaving and off: none, no setting; with `merge.behindOk` off a PR behind main is refused as today

## Spec values

1. Where: the GitHub route with proof `ci` on the dev channel, and not the fallback route. The merge builds the version commit on this PC
   first and asks whether it can carry the result of the PR's own head. It can in two cases:
   a. `versionParent` of it is exactly the PR's head. `versionParent` is the rule that stands: one parent, only the version files, and
      in them only `version` differs.
   b. Main bumped its version files, so main is merged in first: `acceptBehind` (`merge.behindOk`, #866) accepts the PR's head as it
      stands (a clean merge, no shared file, no risky file changed on main, the limit of merges without a green main run not reached),
      and `versionParent` is a merge commit whose two parents are exactly the PR's head and the main commit `acceptBehind` judged. The
      merge-in uses that judged commit, never a main read at another moment. With `merge.behindOk` off there is no case b.
2. It can carry: the merge waits for the required checks on the PR's own head, with the one wait there is (`waitChecks`), and pushes the
   version commit only when they are green. Then it does not wait again. A red, missing or timed-out check refuses as today, and nothing
   was pushed. When main moved during that wait, the version
   commit is built and judged again, once, before the push. Still case a or b: the green already read on the PR's head counts. No longer
   one of them, or main moved a second time: value 3, not a refusal.
3. It cannot carry (a clean merge that shares a file with main's changes, a version file changed in another way): no wait on the old
   head; push, then wait for the new head's own checks, as today. 
   In case b the merge itself writes the mark of a PR merged behind main (`behind-marks`) before the push: the pushed head contains main, so
   the later check for "behind" never would. Then the limit of merges without a green main run counts it. A mark that cannot be
   written refuses the merge, and nothing was pushed.
4. The last read before the merge stays, on the exact new head. Under value 2 a required check that is listed there and pending counts as
   green; one that is not listed yet is waited for, as the local route does (`settled`). Any check of any name that is red or cancelled
   refuses.
5. That last read takes the carried names as an option of `decideChecks`, empty by default. The review gate and the merge train read the same function
   and never carry.
6. `--no-wait` with the PR's head not green yet: refused at once, nothing pushed.
7. The other guards stay and run after the push: the head did not move, the base is judged again (`merge.behindOk`), the merge is pinned
   to the new head. Main moved after the push: as today, `acceptBehind` or a refusal.
8. A merge that stopped after its push is run again: the head is now the version commit, and its own checks decide. When its number was
   taken meanwhile, a second version commit goes on top; it carries only what was read as green on the first.
9. Unchanged: the local route, the fallback route, the merge train, projects without a dev channel, the approvals. No new setting.
10. One line tells what happened: `Version commit <sha>: checks carried from <sha>, only the version number changed`; in case b it ends
   `, main merged in (no shared file)`.

## Touches

- `scripts/ship/dev-release.js` (`devHead`, `publish`), `scripts/ship/merge.js` (the final read), `scripts/ship/ci-merge.js` (`decideChecks`,
  `finalChecks`).
- Old tests that hold the old rule: `test/ci-route-merge.test.js` ("the version commit waits for its own green", "the old head's green never
  counts for the version commit"), `test/gates-read-profile-ci.test.js`, `test/journeys/behind-ok-merge.test.js`.
- Old tests on the same path, run with the change: `test/version-only-checks.test.js`, `test/version-only-checks-2.test.js`, `test/dev-pin-merge.test.js`,
  `test/merge/dev-ordinary.test.js`, `test/merge/merge-wait.test.js`, with `test/helpers/version-only.js`.
- `docs/specs/ci-route.md` (value 5 and its test line), `docs/checks.md` (the two lines on the dev channel), `docs/changes/953-one-check-per-merge.md`.

## Alternatives and non-goals

- `[skip ci]` in the version commit's message: refused, a merge that has to wait for that head after all would wait for ever.
- Cancelling the check GitHub starts on the version commit: refused, it needs one more right and one more failure path for a run that harms nobody.
- Counting the version without a commit (only the tag): refused, the version files are what an install reads.

## Design probe

Relies on it: the check on main after the merge runs as before and shows a break the version number itself would cause.
Uncovered: two changes that share no file and still break each other show on main's check after the merge; `merge.behindOk` accepts that today.
General form: a result belongs to a tree; a tree that differs only in a number no check judges has the same result.
Wins: about 5 minutes for almost every merge, and no cancelled check that looks like a failure.
Cost: the green is one commit older than the head that merges.
Changeability: one function decides what carries.

## Rollout

Nothing to set. It works from the first merge after an update. Undo: `trickster update --rollback`.

## Contract

Exit codes and the record of a merge keep their form. New: the option of `decideChecks` (value 5) and the line of value 10.

## Test plan

Threat model: a version commit that carries more than the version, or a green that belongs to another head.
Journey one-check-merge (`test/journeys/one-check-merge.test.js`): tests 1, 2 and 4.
Journey one-check-merge-2 (`test/journeys/one-check-merge-2.test.js`): tests 5 to 10.
1. PR green at its head: the version commit is pushed, its checks stay pending, the merge goes through pinned to it; the line of value 10.
2. PR pending when the merge starts: nothing is pushed until it is green; then as 1. Red: refused, nothing pushed. With `--no-wait`: refused
   at once, nothing pushed.
3. The version commit changes a version file in a second place, or another file: it waits for its own checks.
4. Main changed its version files and other files the PR does not touch: main is merged in, the green carries, the mark of a PR behind main
   is left. The same with a file both changed, and with `merge.behindOk` off: no wait on the old head, the new head waits for its own checks.
   Main moves during the wait: judged again before the push; a second time: pushed, and the new head waits for its own checks.
   The mark that cannot be written: refused, nothing pushed. The limit of merges without a green main run counts a case b merge.
5. A check on the version commit is red or cancelled at the last read: refused. A required check not listed yet: waited for.
6. The PR's head moves between the wait and the push, or another clone pushes first: refused, nothing merged.
7. A merge run again after its push: waits for the checks of the version commit; the same with its number taken meanwhile.
8. The review gate and the train at a version commit with pending checks: not green, as today.
9. A PR that edits the workflow: no wait on the old head before its local gate.
10. A security approval at the PR's head, case b: the merge passes, and so does a run again after its push.

## Critique

Scope: the owner's yes of 14-12.
Critic: spec-reviewer 14-12 at 94a9f6570, 9 findings
- the wait on the old head is lost when the commit cannot carry → Spec values 1 to 3
- a check not listed yet must not count as green → Spec value 4
- the review gate and the train read the same function → Spec value 5
- cancelling the leftover check is more than needed → dropped
- the win holds only for a PR that holds the newest main → the owner's second answer, Spec value 1 case b
- `--no-wait` was not named → Spec value 6
- a merge started twice, a number taken meanwhile → Spec value 8, tests 6 and 7
- old tests missing from the list → Touches
- where the fallback route splits off → Spec value 1, test 9
Second read: spec-reviewer 14-12 at 88a67367a, 4 findings
- case b never wrote the mark → Spec value 3, test 4
- which merge and which main were judged → Spec value 1 case b
- main moving during the wait → Spec value 2, test 4
- the approval over a merge-in holds, only a test was missing → test 10
Owner: agreed 14-12, values 4e7e8063, main d0c70181c

## Status

Agreed 14-12, both critic reads worked in. Built. The security review of 14-12: case b carries only a main commit that `acceptBehind` accepted, also when main moves during the wait.

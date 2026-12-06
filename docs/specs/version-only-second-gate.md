<!-- template: spec -->
# Fix spec: one merge gate on the Version commit (story #733)

Route: risky (a merge gate: the order of gate and push). Needs the security-reviewer's APPROVED at the PR head.
No config key. Nothing changes inside `scripts/ship/merge-gate.js`. This replaces the narrowed second run with a
certificate (dropped 06-12: two review rounds found holes in its proof machinery; history at ce7176c9).

## Bug
On the dev channel `trickster merge <pr>` runs the full local gate twice. `merge.js:140` gates the PR head; then
`devHead` (`merge.js:143`, `dev-release.js:122-130`) builds the Version commit and at `:128` gates it again,
whenever a local gate runs: the local route (`prGate.ci` not github) and the GitHub fallback.
The fallback keeps no lane evidence (`merge-gate.js:142`), so every lane runs twice. PR 255, 06-12: 9 lanes at
ab94a47, 9 lanes at fd7a7be, about 30 minutes lost. Nothing requires the PR head to be gated first: the dev channel
was added to the existing flow (3c411caf), and #278 only requires that a red gate pushes nothing. The merge train
already does it right: `train.js:105-116` builds the Version commit inside the gated tip and gates once.

## Spec values
1. On the dev channel, when a local gate runs (local route, GitHub fallback) and the PR head is not already a
   Version commit, `merge.js` does not gate the PR head. It fetches the base, calls `versionCommit` (as the train
   does: the branch is merged up to date with the base first, then "Version <v>" on top, local only, #312, #278),
   and runs `localGate(..., { local: true })` once on that head (the call `devHead` makes today at `:128`).
2. Green: `publish` as today (push, `shown`, status or CI waits, carried checks); the merge and the tag as today.
3. Red: nothing is pushed and the PR's head is as it was. The Version commit is an unreferenced local commit: no
   ref to delete. The usual red record (`redGate`) names the PR; the lane's red message names the PR head next to
   the unpushed sha: `... failed on <v7> (the Version commit of PR #<n> at <head7>, not pushed) ...`.
4. A conflict with the base (`upToDate`, `dev-release.js:30-37`) keeps its retro record: the error it throws
   carries `conflict: { base, files }` (files from `merge-tree --name-only`), as `tempMerge` does
   (`merge-gate.js:70-78`), so `redGate` records `merge-conflict`; the message text is unchanged.
5. A GitHub route without fallback is unchanged (no local gate: `CI.auditHead` on the head, then `devHead`
   pushes and `publish` waits for CI). The train is unchanged and never calls this path.
6. A retry whose head already is the Version commit (`dev-release.js:127`: a merge that stopped after its push)
   gates that head once, as now. A branch that already carries the version (`bump` returns the merged parent) is
   gated as built, once.
7. `ready()`, the final checks, `parentGreen`, the tag and `released` are untouched. The refusals that come from
   `versionCommit` (a fork, a protected branch, a head that moved) now come before the gate, not after.
8. Lane evidence on the local route works as today: `findGreens` reuses the PR head's greens on the Version
   commit by key (the version is blanked). The Version commit's plan includes the version files, so the lane they
   select (the fallback) runs once, as it does today on the second gate.

## Touches
`scripts/ship/merge.js` (`:136-143`: the dev-channel order), `scripts/ship/dev-release.js` (`devHead` keeps the
publish; `upToDate`'s error gets `conflict`; the base fetch is shared), tests: `test/setup-install-part3.test.js:
133-160` (comments and wording; the lane counts stay A once, B once), `test/dev-pin-merge.test.js` and
`test/ci-route-merge.test.js` (to confirm: no assert change expected). About +15/-8 lines. Lanes: `ship`, `merge`.

## Alternatives and non-goals
- The narrowed second run with an in-process certificate: dropped (see the top).
- Lane reuse on the GitHub fallback: not needed: one run needs no reuse.

## Rollout
A normal dev release; no config or state change, no migration.

## Contract
Printed lines that change: the red lane line of value 3 (the PR head named); one `Merge gate: PR #<n> at <v7>` line
instead of two.

## Test plan
`test/setup-install-part3.test.js` (fake gh, a real git fixture, a lane run counter that appends to a log):
1. Red today: a dev merge on the GitHub fallback runs each lane once (today twice for the lanes the PR selects);
   the same on the local route with the PR head's green saved: each lane once, the version lane once.
2. Kept (#278 row): a red gate pushes nothing, the PR's head SHA as it was; the message names the PR head.
3. Behind the base: the branch is merged up to date, the Version commit on it, one gate; a conflicting base is
   refused with the `merge-conflict` retro record and nothing pushed.
4. Retry: a head that already is the Version commit is gated once, merged, tagged.
5. Train unchanged (`test/merge-train.test.js` stays green); the GitHub route without fallback: no local gate.

## Status
Specced 06-12 (replaces the narrowing; no open question). Next: failing tests first, then the code.

<!-- template: spec v3 -->
# Fix spec: a broken main shows red (#952)

Goal: since #837 a red lane passes when the merge base has the same red. On main itself the merge base is the commit that runs, so main
is compared with itself: every lasting red passes as "already red on main", the run ends with success and the failing test is not
printed. Run 49229074225 (main, 14-12): three lanes red (one on Ubuntu, two on Windows), all jobs "success".

## Spec values

1. When the merge base is the commit the check runs on and the working tree has no change, a red lane is not replayed: it stays red,
   its failures are printed as for any red lane, and the check exits 1. One line says so: `<lane>: red on main itself`.
2. With changes in the working tree on top of that commit, and on every branch or PR with commits of its own, the replay is as today.
3. `check.replayRedOnBase: false` stays as it is. No new setting.

## Touches

- `scripts/lanes/replay-red.js`, `test/replay-red-lane.test.js`.
- `docs/specs/replay-red-lane.md`, `docs/checks.md`, `docs/changes/952-main-red-shows.md`.

## Alternatives and non-goals

- Comparing main with its previous commit: refused, a red that is two merges old would still pass.
- A setting in the CI workflow that turns the replay off on main: refused, a local `check --all` before a release has the same hole.
- Repairing the tests that are red under it: their own changes, named when they show.

## Design probe

Uncovered: a test that fails only sometimes was red on main before and is red again; that is the truth.
General form: a comparison needs two different things; with one it has no answer, and no answer keeps the red.
Wins: main's result, the nightly run and the release check can be trusted again.
Cost: one condition before the replay.
Changeability: one place decides what is comparable.

## Rollout

Nothing to set. Main may turn red at once, with reasons it had before.

## Contract

The run row keeps its form: `status` red, no `redOnBase` entry for such a lane.

## Test plan

1. On the base branch itself, clean, a failing file: exit 1, the failing test named, the new line printed, no replay, no `redOnBase`.
2. The same commit with an uncommitted change and a failing file that also fails without it: the replay passes it as before.
3. A branch one commit ahead: as before (the existing tests stay).

## Status

Draft 14-12. Next: the critic.

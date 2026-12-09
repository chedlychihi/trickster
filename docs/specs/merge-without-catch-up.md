<!-- template: spec v3 -->
# Merges need no catch-up: a behind branch merges when it is clean and does not overlap main (#864, #866)

Goal: one merge into main no longer restarts the CI run and the review of every open PR. Flow assessment of 09-12: 114 CI
runs in a day, 77 cancelled; main merged into each open PR 3 to 8 times (PR 374: 8 times, 6 h 15 from open to merge).
Owner 09-12: all nine fixes; this spec is fixes 1 and 2. Fix 3 (Windows off the PR path) is #865, fix 4 is #705.

## Spec values

1. `merge.syncScope` takes a third value `"none"`: `story catch-up` (scripts/ship/base-sync.js) merges main into no open
   branch after a merge and prints one line `skipped: syncScope none`. `"touching"` stays the product default; this repo
   sets `"none"` once value 2 has landed (a branch that nobody syncs must still be mergeable).
2. A new setting `merge.behindOk` (`"off"` default, `"clean"`): with `"clean"` the merge gate no longer refuses a PR
   whose head is behind its base (`upToDate`, scripts/ship/ci-merge.js) when ALL of these hold, read from git by the gate:
   a. `git merge-tree --write-tree --no-messages <base> <head>` exits 0 (no conflict);
   b. no path the PR changes (`base...head`) is also changed on the base since the merge base (`merge-base..base`), by
      path, with renames off (the same rule 2d of docs/specs/one-proof-per-tree.md);
   c. the PR's required CI run is green at its own head, and the approvals stand at that head (no merge-in, so nothing to
      carry);
   d. none of the files the base changed is a strict file (the safety paths of `prGate.profiles.strict`) or the CI workflow.
   Any other case keeps today's refusal `behind <base>: merge it in, CI runs again`. A failed or timed-out git read is
   "behind" (fail closed, 8 s bound).
3. The merge prints one line when it accepts a behind head: `behind <base> accepted: clean merge, <n> PR files, none
   changed on <base> since <sha7>`; the merged result is the PR head merged into main by GitHub, tested only on main
   afterwards (the accepted trade-off: a semantic clash between two clean, non-overlapping changes shows on main's run).
4. Main's own run after the merge is the net: a red run on main is reported by the dashboard and `trickster status` as
   "main red after #<pr>" naming the last accepted-behind merge (so the clash is traced at once).
5. Safety gates stay as they are: the strict profile, `--no-verify`, the secret scan, the pinned-copy check and the merge
   gate's other checks are untouched; `behindOk` is a config key of the gate, owner-only like `approvalCarry`.

## Touches

- `scripts/ship/ci-merge.js` (`upToDate`), `scripts/ship/base-sync.js` (`none`), `scripts/lib/config-merge.js` (the enum
  and the new key), `scripts/ship/behind-ok.js` (new, one module for value 2), `scripts/ship/merge.js` (one call).
- `scripts/story/status.js` or the dashboard reader for value 4 (the smallest place that already shows main's run).
- `docs/specs/parallel-builds.md` (value 7), `docs/specs/one-ci-loop.md`, `docs/checks.md`, `docs/changes/864-behind-ok.md`.
- Tests: `test/unit/behind-ok.test.js`, `test/journeys/behind-ok-merge.test.js`.

## Alternatives and non-goals

- Syncing only touching branches (today's `touching`): kept as the default; PRs that share `trickster.config.json` still
  cascade, which is the measured case.
- Always merge main in at merge time: needs a push, restarts CI and voids reviews unless #860 carries them; value 2 avoids
  the push altogether.
- Non-goals: skipping the required run, changing review rules, a branch-protection ruleset on GitHub.

## Design probe

Uncovered: two clean changes that break each other without touching a common path (a helper's callers); only main's run
  catches it, the PR's run was green at the old base.
General form: a proof (green run, approval) about a PR head stays true at a newer base when the PR's inputs and main's
  changes are provably disjoint; this is the same rule as the approval carry (#860) applied to CI.
Wins: one merge restarts up to 7 runs today; with `clean` it restarts none, and a PR waits for its own run only.
Cost: one module (about 90 lines) and one key; a new trust path: the disjointness read from git.
Changeability: `behindOk` is one switch; value 2d (strict paths) is a list in the config, narrowing or widening it needs
  no code.

## Rollout

- Default `merge.behindOk: "off"`, `merge.syncScope: "touching"`: no change for other projects. This repo turns on
  `behindOk: "clean"` first, then `syncScope: "none"` in a second step after one week of data (merges accepted behind,
  reds on main after them).
- No migration step: the keys are optional with defaults; a config naming them validates.

## Contract

- `behindOk(ctx, { base, head })` → `{ ok: true, files, since }` or `{ ok: false, why }`; never throws; argument arrays;
  8 s bound; fails closed.
- The gate keeps the refusal text of `upToDate` for every `ok: false`.

## Test plan

1. Unit: disjoint clean PR → ok; shared path → not ok (names it); merge-tree conflict → not ok; a strict file on main →
   not ok; unreadable git → not ok; mode change; a rename on main of a PR path.
2. Journey: a PR behind main with a disjoint change merges with `behindOk: clean` and prints the accepted line; the same
   PR with an overlapping path is refused with today's text; `off` refuses as today.
3. `syncScope: none`: catch-up prints the skip line and merges nothing.
4. Main red after an accepted-behind merge is named in the status line.

## Status

Spec written 09-12 from the owner's "all 9 steps" and the flow assessment; no Q&A round yet on 2d (which paths count as
strict) and the 100 percent rule for approvals; tests not written, nothing built.

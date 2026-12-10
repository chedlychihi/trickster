<!-- template: spec -->
# Fix spec: update pulls the main checkout first (story #885)

## Problem
The main checkout sat on older code. The update command migrated its old `trickster.config.json` (format 12 to 15)
and regenerated `.github/workflows/trickster-ci.yml` in place instead of pulling the base first. Main went dirty and
every later post-merge pull (`afterMerge`, `scripts/install/latest.js`) was skipped.

## Decision (owner)
When update runs in the main checkout (on the config's base branch, with an `origin` remote), it first fetches
`origin <base>` and acts before any migration, config, settings, playbook or workflow write:
- clean and behind: fast-forward (`git merge --ff-only origin/<base>`), then migrate what is still needed;
- dirty and not all of it equals the base: write no tracked file, change nothing, refuse (exit 1) naming the files,
  the command to rerun after they are committed or stashed, and save a cause record (command `update`);
- diverged (not a fast-forward), or the fetch fails: the same refusal, with that reason;
- every dirty tracked file has the exact bytes of the base's version (an earlier update left them): save the diff
  of those changes, then reset them and fast-forward.
No `origin`, main not on the base branch, or a run from a feature worktree: unchanged behaviour.

## Spec values
1. Fetch and fast-forward only; never a merge commit, rebase or force.
2. Dirty means tracked changes (`git status --porcelain --untracked-files=no -z`); at most 10 names, then `and N more`.
3. Reset backup: `<git common dir>/trickster/update-reset/<timestamp>.diff`, the `git diff HEAD` taken before the reset.
4. Reset only when every dirty file equals `origin/<base>:<path>` byte for byte; one other change refuses all.
5. Refusal exit code 1; cause record command `update`, `reason` names the files (or the diverged/fetch reason).

## Test plan
1. Behind-and-clean main (old config format): after update HEAD is the base's tip, the config is the base's, status clean.
2. Dirty main (one other tracked file edited): exit 1, file named, config, HEAD and status unchanged, one cause record.
3. Main whose only change equals the base's config: reset, fast-forwarded, status clean, one diff backup under
   `update-reset` naming the config.
4. Diverged main (also with leftovers equal to the base) and a failing fetch refuse without a tracked write or reset;
   each CLI refusal saves a cause record with command `update`.
5. Staged binary leftovers, byte mismatches, failed backup writes, deleted base files and renamed sources; the ten-name
   limit; no origin, a different branch and a feature worktree preserve their existing behaviour.

## Reuse
Extends `scripts/install/update.js:updateNow` (a step before `CI.update` and the migrations) and reuses
`scripts/install/latest.js:dirtyFiles` (move it to a shared module, with its tests) and `scripts/lib/causes.js`
(`main` of update.js already saves the cause on a refusal). Shared step: `scripts/install/pull-first.js`.
Tests: `test/unit/update-pulls-first.test.js`; `test/journeys/update.test.js` runs from a worktree without an origin.

## Status
Implemented: pull first, re-read the config, refuse dirty/diverged/unreachable main, and back up matching leftovers
before resetting them. The 12 pull-first tests and 48 existing update/dev-pin tests pass; regression tests were
verified failing before implementation. `trickster doctor --audit` has pre-existing findings outside the changed
files. The owner's main-checkout real run remains pending (this job is workspace-only and offline).

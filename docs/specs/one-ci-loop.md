<!-- template: spec -->
# One CI loop (#636)

Owner decisions, night 03-12. The Windows CI matrix took about 30 minutes and failed on temp paths the local check
passes, so CI keeps one Ubuntu run and the local `trickster check` covers Windows.

## Spec values

- 07-12 (#749): the owner's per-clone switch `localGate off` (`trickster switch`, `docs/specs/local-gate-switch.md`) ends the local fallback of a config, workflow or risky-path PR: its required check decides.
- 10-12 (#866): with `merge.behindOk: "clean"` in the base's config the merge gate accepts a PR head behind its base when git shows a clean merge sharing no path (`scripts/ship/behind-ok.js`, `docs/specs/merge-without-catch-up.md`): one merge restarts no other PR's run; main's own run is the net.

- 05-12 (#672): replaced. `.github/workflows/trickster-ci.yml` (generated) runs `ubuntu-latest` and `windows-latest`;
  this repo's `prGate.requiredChecks` is `["check (ubuntu-latest)"]`. Windows is not a gate: its run is not waited
  for, nothing checks a local Windows run (#673). 09-12 (#865): Windows no longer runs on PRs (only pushes to main, nightly,
  by hand); its result is shown, never enforced, so a red Windows run blocks nothing. The legacy `test.yml` (Ubuntu only, the old required
  `["test (ubuntu-latest)"]`) was removed in #722.
- New optional config key `runtime.shortTemp` (boolean, default false). On win32, when true,
  `trickster check`'s lanes (and its custom local check) run with `TEMP` and `TMP` set to the 8.3 short form of the temp
  folder, read through `cmd /d /s /c for %A in ("<dir>") do @echo %~sA` (an argument array, no shell string). A folder
  with no short name keeps its long path and prints one note line. Off win32 the key does nothing.
- An optional key with a default needs no migration step (`scripts/lib/migrations.js` is unchanged).
- Code: `scripts/lanes/short-temp.js`, wired in `scripts/lanes/check.js`. The merge gate's own lane runs are not changed.

### Part 2 (#445, owner 03-12: "skip CI on version commits")

A version-only commit is the one `versionParent` (`scripts/ship/merge-gate.js`) names: one parent, and the diff
touches only the version files, and in each the parsed JSON equals the parent's once `version` is removed (today
only the names are compared; this also tightens the lane reuse). Such a head carries its parent's results.

1. **Checks.** In `publish` (`scripts/ship/dev-release.js`), when the version commit is version-only on the PR's
   checked head and that head's required checks were all green (`before`), the merge does not wait for CI on the
   version commit. It waits only until every required name is listed on the head, then refuses any red or
   cancelled check of any name; a pending one does not. The final read in `merge.js` and the train applies the same rule: a required name pending on a
   version-only head counts as green when it was green on the parent. A parent that was not green waits, as today.
2. **Approvals.** `ready()`'s risky-route verdict: at a version-only head, the security-reviewer's verdict at the
   parent counts (`verdictAt` on the head, else on `versionParent`). Two steps back never count. #611 Part 1 replaces this by
   `approval-carry.js`: a chain of clean merges of the base may end in one version-only commit, for both roles.
3. **Reviewer head.** `headOf` (`scripts/hooks/review-gate.js`) reads `refs/heads/<branch>` and
   `refs/remotes/origin/<branch>`; when one is an ancestor of the other, the newer one is the head. Unrelated refs
   keep the local one. The merge's pushed version commit is then the head a verify pass is recorded on. (The start of a reviewer asks no green since #715: docs/specs/reviews-beside-check.md.)
4. **Train.** Right before each `mergePr`, the train reads the PR's checks once more and refuses on the same rule as
   `merge.js` (`refusal(..., { anyRed: true })`); the PR leaves the train, named and red, and the later members are rebuilt and gated again.
5. `docs/specs/ship-merge.md`: "this repo's CI runs only by hand since 28-11" becomes "CI runs Ubuntu on every PR
   (#636)".

## Test plan

`test/short-temp.test.js`: config accepts true and false and refuses a non-boolean; the win32 lane env gets the short
path (compared through `fs.realpathSync.native`; skipped off win32); shortTemp off leaves the env unchanged; the
generated workflow (since #672) runs both systems and the repo config requires only `check (ubuntu-latest)`.

Part 2, fake gh: a version-only head with a green parent merges with its required check pending, and is refused
when any check on it is red; a non-version-only commit still waits; a parent not green waits. The risky gate accepts
the parent's APPROVED at a version-only head and refuses it two commits back or after a code change. `headOf` returns
the origin ref when it is ahead of the local one, and the local ref when the two have diverged. The train leaves out a
PR whose check turned red between its gate and its merge, and merges the others.

## Status

Built on `fix/a-636-one-ci-loop` after tests-first commit `44971e8`. This repo cannot set `shortTemp: true` yet: the
installed plugin's config check refuses an unknown key. One line in `trickster.config.json` after the plugin update.
Part 2 (#445): specced 03-12, building.

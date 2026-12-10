<!-- template: spec v3 -->
# Merges need no catch-up: a behind branch merges when it is clean and does not overlap main (#864, #866)

Goal: one merge into main no longer restarts the CI run and the review of every open PR. Flow assessment of 09-12: 114 CI
runs in a day, 77 cancelled; main merged into each open PR 3 to 8 times (PR 374: 8 times, 6 h 15 from open to merge).
Owner 09-12: all nine fixes; this spec is fixes 1 and 2. Fix 3 (Windows off the PR path) is #865, fix 4 is #705.

## Spec values

1. `merge.syncScope` takes a third value `"none"`: `story catch-up` (scripts/ship/base-sync.js) returns before its wait and
   merges main into no open branch, printing `skipped: syncScope none`. `"touching"` stays the product default. The
   re-ship (scripts/ship/ship.js, `syncBase`) also skips its merge-in when `behindOk` is on and the head is behind
   cleanly. The orchestrate notice and the team playbook say what `none` means.
2. `merge.behindOk` (`"off"` default, `"clean"`), a config key (the project-wide default, changed by a PR on the risky
   route; the base's config judges the merge) plus a per-clone owner switch `behindOk` (onoff, default on, owner-only,
   stricter: off only) like `approvalCarry` for a blocker. With `clean`, `upToDate` (scripts/ship/ci-merge.js) accepts a
   head behind its base when ALL hold, read from git, 8 s bound, any failure = behind:
   a. the merge-tree of base and head (write-tree, no messages) exits 0 (no conflict);
   b. from the result tree R: a no-renames diff-tree of head against R touches no path the PR changes (path, mode and
      blob compared; covers renames, directory renames and attributes); version files (`package.json`,
      `.claude-plugin/plugin.json`) are ignored: the dev Version commit bumps them on every merge;
   c. the required CI run is green at the PR's own head and the approvals stand at that head;
   d. no file main changed since the merge base matches `riskyHit` (scripts/story/route.js: `LIGHT_EXCLUDED`,
      `runtime.protected`, `router.riskyPaths`) or `^\.github/` or `trickster.config.json` (ci-merge.js:56).
   Otherwise today's refusal stays. The work lives only in `ci-merge.upToDate`, called at both sites (before and after
   the wait, `after: true`); each call re-judges against the base sha it fetched; `headMoved` propagates unchanged.
3. Dev channel: on accept, `devHead` (scripts/ship/dev-release.js) bumps the version with `onto: null` on the PR head
   (no merge of the base into it), so no merge-in push and no restart of CI beyond the Version commit's own. Only when main did not change the
   version files since the merge base (its own Version bump would clash with ours); else today's merge-in.
4. One line when a behind head is accepted, printed once from the `after` call: `behind <base> accepted: clean merge,
   <n> PR files, base <sha7>`. The sha judged is pinned and printed.
5. The net is main's own run: depends on #865 (the workflow also runs on push to main). The accepted-behind merge is
   recorded as a `merged` fact field `behind: true` (clone-local); `lastFinished` (scripts/ship/ci-result.js) read with
   `--branch main --event push` names it when main goes red ("main red after PR <n>, merged behind <base>").
6. Safety gates stay: strict profile, `--no-verify`, the secret scan, the pinned-copy check, the other merge gate checks.
   Threat model: a sloppy agent merging a PR whose green is stale. Bug classes: overlap by rename, directory rename,
   mode, strict file on main, base moved during the wait, head moved, unreadable git failing open, a fork PR,
   `behindOk` set in the PR's own config (the base's config judges).

7. Streak limit (owner Q&A 09-12): after 3 behind merges in a row with no green run on main since, the next PR waits
   for a green main run (`behind: true` facts counted since the last green push run). Then the counter resets.
   Review round 2: a green main run clears a behind merge only when the PR's merge commit (the mark's `sha`, written after the merge, or the
   `merged` fact's `data.sha`) is an ancestor of the run's head (`lastFinished` raw returns `headSha`; `git merge-base --is-ancestor`, bounded, fail
   closed). No time comparison. A mark with no merge sha, or no readable green run, is not cleared.

## Touches

- `scripts/ship/ci-merge.js` (`upToDate`), `scripts/ship/behind-ok.js` (new), `scripts/ship/base-sync.js`,
  `scripts/ship/ship.js` (`syncBase`), `scripts/ship/dev-release.js`, `scripts/lib/config-merge.js`,
  `scripts/lib/switches.js`, `scripts/ship/ci-result.js` (reuse), the merged-fact writer; also built: `scripts/ship/merge.js` (one statement on the `mergePr` line; #730 also declares this file and is not in flight), `scripts/story/behind-marks.js` (new), `scripts/story/watcher.js` (reads the marks), `docs/specs/merge-without-catch-up.md`.
- Old tests: `test/parallel-builds-config.test.js` (defaults deepEqual, enum list), `test/journeys/catch-up-wait.test.js`, `test/local-gate-switch-registry.test.js` (the registry names `behindOk`), helper `test/helpers/fake-gh.js` (answers `isCrossRepository: false`).
- Docs: `docs/specs/parallel-builds.md` (value 7), `docs/specs/one-ci-loop.md`, `docs/checks.md`,
  `skills/orchestrate/notice.md`, `docs/rules/team-playbook.md`, `docs/changes/864-behind-ok.md`.
- New tests: `test/unit/behind-ok.test.js`, `test/journeys/behind-ok-merge.test.js` (lane `files` entries).
- In flight: #860 (PR #383, merge.js and approval-carry; lands first), #865 (workflow), #705.

## Alternatives and non-goals

- Syncing only touching branches (today's `touching`): kept as the default; PRs that share `trickster.config.json` still
  cascade, which is the measured case.
- Always merge main in at merge time: needs a push, restarts CI and voids reviews unless #860 carries them; value 2 avoids
  the push altogether.
- Non-goals: skipping the required run, changing review rules, a branch-protection ruleset on GitHub.

## Design probe

Uncovered: [accepted as the trade-off] two clean changes that break each other without touching a common path (a helper's callers); only main's run
  catches it, the PR's run was green at the old base.
General form: a proof (green run, approval) about a PR head stays true at a newer base when the PR's inputs and main's
  changes are provably disjoint; this is the same rule as the approval carry (#860) applied to CI.
Wins: one merge restarts up to 7 runs today; with `clean` it restarts none, and a PR waits for its own run only.
Cost: one module (about 90 lines) and one key; a new trust path: the disjointness read from git.
Changeability: `behindOk` is one switch; value 2d (strict paths) is a list in the config, narrowing or widening it needs
  no code.

## Rollout

- Owner Q&A 09-12: accept a behind PR when clean and no shared file; forced merge-in for risky paths, the CI workflow
  and trickster.config.json only (package.json and the lockfile do not force one); both `behindOk: "clean"` and
  `syncScope: "none"` are set in this repo at once; the product defaults stay `off` and `touching` for other projects.
- No migration step: the keys are optional with defaults; a config naming them validates.

## Contract

- `behindOk(ctx, { base, head })` → `{ ok: true, files, since }` or `{ ok: false, why }`; never throws; argument arrays;
  8 s bound; fails closed.
- The gate keeps the refusal text of `upToDate` for every `ok: false`.

## Test plan

1. Unit: a rename and a directory rename on main of a PR path; a mode change; disjoint clean PR → ok; shared path → not ok (names it); merge-tree conflict → not ok; a strict file on main →
   not ok; unreadable git → not ok; mode change; a rename on main of a PR path.
2. Journey: a PR behind main with a disjoint change merges with `behindOk: clean` and prints the accepted line; the same
   PR with an overlapping path is refused with today's text; `off` refuses as today.
3. `syncScope: none`: catch-up prints the skip line and merges nothing.
4. Main red after an accepted-behind merge is named (fact field, lastFinished on main).
5. Races: main moves during the wait (re-judged, one accepted line); head moves (headMoved, not behind).
6. Dev channel: an accepted behind head gets its Version commit with no merge-in when main did not change the version files; when it did, the merge-in stays. A fork PR and a PR-own config setting behindOk are refused.

Tests (owner rule #869: lasting = keeps proving the rule; transitional = proves only the migration, none here):
- lasting: `test/unit/behind-ok.test.js` (rows 1; the module's inputs: `behindOk(ctx { root, config, state }, { base, head })`, streak read from `state` facts), `test/journeys/behind-ok-merge.test.js` (rows 2, 5, 6; the net, row 4, is not tested here: the fact writer and `lastFinished` on main come with #865), `syncScope none` in `test/journeys/catch-up-wait.test.js`, and the defaults/enum rows in `test/parallel-builds-config.test.js` (rewritten, same checks).
- transitional: none. Not covered: row 5's "main moves onto a shared path during the wait" (the fake wait moves main by an empty commit only); the fork refusal passes today (guard).

## Status

Spec reviewed 09-12 (3 must-fix applied: dev route, the net via #865, real strict set from riskyHit). Owner Q&A done 09-12 (gate loosening yes, forced files, both at once, streak 3). Value 3 limited (owner/coordinator 10-12): no merge-in on the dev channel only when the version files do not clash (main's own Version bump conflicts with the PR's); else today's merge-in. Built 10-12 (#866): `scripts/ship/behind-ok.js`, `acceptBehind` in `ci-merge.js`, the `behindOk` switch, `syncScope none`; the merged fact's `behind` comes from the clone's marks (`scripts/story/behind-marks.js`) read by the watcher. A green main run is the last finished push run read through `lastFinished`.

Review round 1 (10-12): the streak counts the clone's marks (`behind-prs.json` in the state folder, written at the accepted merge) as well as the `merged` facts, one per PR number; an unreadable or malformed marks file is not ok. The marks file lives in the state folder, which no guard protects beyond the clone's own permissions: a sloppy agent could delete it (accepted, same trust as facts.jsonl). Paths compare lowercased; a missing `isCrossRepository` counts as a fork.
Deferred step: this repo's own `merge: { "behindOk": "clean", "syncScope": "none" }` (one `merge` block after `heavySlots`) is not in trickster.config.json: the pinned schema does not know the keys yet. It is kept in C:\Users\chihi\AppData\Local\Temp\claude\s\877653297000\scratchpad\config.new; apply it in a follow-up commit once the pin knows the keys.
Later (review lows c-f, not taken): see the review notes of #866.
Review round 2 (10-12): clearing is by ancestry, not by time (a green run of an earlier main commit finishing later cleared a mark wrongly); `mark` and `marked` build on `all()` (no rename aside) and `mark` throws on an unreadable file, which refuses the merge; a failed mark write refuses the merge before it runs. Test plan row 7: unit rows for ancestry, an earlier green head, a mark without sha, no green run, a malformed marks file.
Later: the leftover mark of a PR whose merge failed after the mark overcounts and fails closed (it waits for a green run that contains a later merge; it has no merge sha, so only a rewrite of the marks file clears it).

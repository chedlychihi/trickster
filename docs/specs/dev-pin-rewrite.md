<!-- template: spec -->
# A dev update leaves a canonical workflow pin alone (story #720)

Feature: bug fix. On the dev channel every `trickster update` rewrites the pin in the generated CI workflow.
Goal: a dev-channel project tags a dev version at each merge, so each update leaves the main checkout dirty, the
  merge's own update is then skipped ("the main checkout has uncommitted changes"), and the PR that commits the
  bump makes the next tag. The merge never needed the bump: it accepts a base workflow generated for any saved
  pin. Second trap: a plain `trickster update` by an older plugin moved a clone's pin back without a word.
Who: every project with `prGate.ci: "github"`; the move-back refusal: every project.
Reuse: `savedPins`, `currentPin`, `generate` (`scripts/install/ci-workflow.js`); `update`'s `owned` test and race
  check (`scripts/install/ci-file.js`); `compareVersions` (`scripts/lib/dev-version.js`); `updateNow`'s `from`.
Not included: a count of dev tags behind; a nightly reader; a plain update started in a worktree reading that
  worktree's config; plugins older than this fix (Rollout).
Open questions: (1) should a dev-channel project moving to a release version rewrite the pin too (here: no, the
  channel decides)? (2) the flag names `--workflow` and `--to`.

## Spec values

1. **When update rewrites the workflow.** "Canonical for a saved pin": the file equals `generate(<commit>)` (line
   ends aside, as today) and that commit is one of `savedPins` in this clone. Both `save` calls of `update` follow:
   - channel `release`: unchanged. A version move rewrites: `Rewrote the pin in <file>: commit it in a PR`.
   - channel `dev`, canonical for a saved pin other than the current one: left alone (bytes, time stamp), one line:
     `<file>: left on the pin of trickster <held version> (commit <12 chars>); this clone is on <version>. To move
     it: trickster update --workflow, then commit it in a PR`. Already on the current pin: no line, as today.
   - channel `dev`, and this update also writes `trickster.config.json` (a format step or a repair): rewritten,
     today's line: the config needs its PR anyway, and the held pin must read it. (This spec's decision.)
   - `trickster update --workflow`, any channel: rewritten to the current pin, today's line. With `prGate.ci` not
     `github`: `--workflow: prGate.ci is not "github", no workflow to rewrite`, exit 0.
   - generated text for a commit not saved in this clone (a fresh clone of a dev project): rewritten as today;
     the merge would refuse it otherwise. (This spec's decision.)
   - absent, hand-edited or changed during the run: no write, with or without the flag, today's line:
     `<file>: absent|hand-edited or changed; left unchanged, run trickster setup/update`.
   The closing line (`… commit <config> and .claude/settings.json and <file> in a PR`) names the workflow only
   when its bytes changed. A dev update that changes no committed file leaves `git status` clean.
2. **Setup.** An existing file that is generated text for another commit is rewritten to the current pin:
   `Rewrote the pin in <file>: commit it in the setup PR` (before: refused, the usual case on dev after value 1).
   Other text keeps `<file> already exists and differs: left unchanged; restore the generated file before setup`.
3. **The CI runs an older trickster than the clone** (this spec's decisions): yes, on the dev channel, by any
   number of dev tags; no "at most N behind" rule. The runner (`approve --all`, `check`, the lane selection) is
   the held pin's, the tests are the PR's own; a runner fix reaches the CI only after `update --workflow` and its
   PR. Acceptable: the merge gate runs in the clone on the current version and already trusts every saved pin; the
   workflow still verifies one exact commit; the held pin always reads the committed config (value 1, third row);
   the update line names the held pin each time. A count would bring the bump PR back every N merges.
   **The nightly run** uses the same file, so the pin held on the base branch: no own pin, no own rule.
4. **No silent move back.** `update` compares its own version with the clone's pin (`from`: `current.json` on
   the dev pin, the config's `trickster` otherwise) with `compareVersions`. Older and not named: refused before
   recovery, staging and every write, exit 1: `refused: this plugin is trickster <version>, older than this
   clone's pin <from>: a plain update never moves the pin back. Reload the plugin or run /trickster:update. To
   go back on purpose: trickster update --from-chat <version>. Nothing changed.`
   Named: `trickster update --to <v>`, `<v>` this plugin's version (else `--to <v>: this plugin is trickster
   <version>`, exit 1); `update --from-chat <version>` passes it to the update it starts. Equal or newer: unchanged.

## Touches

**Files and callers**: `scripts/install/ci-file.js` `update` (callers `scripts/install/update.js:98`,
  `test/ci-route-setup.test.js:249`) and `setup` (`scripts/install/setup.js:162`); `scripts/install/update.js`
  `updateNow` (`:98`, `:103`, `:114`, `:171`, `:187`) and `main` (`:223`; 241 lines, stays under 260);
  `scripts/install/plugin-update.js` `defaultUpdate` (`:86`); `scripts/install/ci-workflow.js` (a saved commit's
  version); `bin/trickster.js` help; `docs/checks.md`; `trickster.config.json` (`install` lane); `docs/changes/`.
**Old tests**: all kept. `test/ci-route-setup.test.js`: "setup never overwrites an existing trickster-ci workflow",
  "update rewrites the workflow's pin…" (its stale commit is not saved), "Pin move: update names and leaves…", the
  CRLF rows. `test/dev-pin-merge.test.js` busy rows. `test/journeys/update.test.js` "reverting the pin…".
**Lanes**: `install`, `merge`, `ship`.
**Build items**: 5 (the rewrite rule, setup, the flag, the move-back refusal, docs).
**In flight**: story #673 part B (`docs/specs/required-ci-run-part-b.md`, B8) edits the same `update` and `setup`
  in `ci-file.js`: the second to land rebases; its legacy text counts as generated text here.

## Alternatives and non-goals

Commit the bump automatically: a PR per merge, each making the next tag. Leave the workflow out of the merge's
busy test: the checkout stays dirty and the "commit it" line returns each time. A tag count: value 3. All rejected.

## Rollout

No config or state format change, no migration; the pinned copy reads everything as before. Value 4 lives in the
update that runs: a plugin older than this fix still moves a pin back in silence and ignores `--to`. Undo: revert
the PR; a workflow left on an older saved pin stays valid for the merge. The move-back refusal has two narrow
skips: a state format newer than this plugin reads, on the dev channel only (the revert path); and a dev channel
with no `current.json` yet (nothing to compare; with one, it is compared even if the config holds an exact pin). The
merge's own update never moves the pin back: a tagged version not newer than the pin is skipped with one line.

## Contract

- New: `trickster update --workflow`; `trickster update --to <version>`; the left-alone line; value 4's two
  refusals; setup's rewrite line.
- Changed: on the dev channel `Rewrote the pin in <file>: commit it in a PR` prints only in the rows of value 1;
  the closing line names the workflow only when it changed; setup no longer refuses generated text for another pin.
- Kept: the absent or hand-edited line; setup's refusal of other text; `savedPins`; `workflowCheck` (the merge).

## Test plan

Journey dev pin rewrite (`test/dev-pin-rewrite.test.js`; row 7 in `test/dev-pin-merge.test.js`):
  1. Dev project, workflow committed on saved pin A, update to B → bytes and time stamp unchanged, the
     left-alone line names A's version and `--workflow`, `git status --porcelain` is empty.
  2. Release project, update from A to B → the workflow holds B's commit, today's line.
  3. Row 1's project, `update --workflow` → the current pin's commit, today's line; `prGate.ci` local → its line.
  4. Refused: dev project, hand-edited or absent workflow, with and without `--workflow` → today's line, bytes
     unchanged. Generated text for an unsaved commit → rewritten.
  5. Refused: clone on dev B, a plugin of dev A runs a plain update → exit 1, the message names both versions;
     `current.json`, the config and the saved copies unchanged. The same on the release channel (config pin B).
  6. Clone on B, plugin A, `update --to A` → the pin is A; `--to` another version → exit 1; `--from-chat A` passes it.
  7. Dev project on the github route, two merges in a row → the second merge's update runs (`Updated this clone
     to <version>`), never `Update skipped: the main checkout has uncommitted changes`.
  8. Dev update that migrates the config → rewritten, the closing line names it.
  9. Setup on generated text for another pin → rewritten with its line; on other text → today's refusal.
Rules (unit tests): none; the rows run the commands.
Test files: `test/dev-pin-rewrite.test.js`, `test/dev-pin-merge.test.js`

## Status

06-12: written from the story and the code on `origin/main` (5a6217b0). No Q&A round held: the decisions marked
"this spec's" and the open questions wait for the owner. Next: the owner's answers, then tests first.

tests first: 185a1f8f. Built on branch fix/a-720-dev-pin-rewrite (update, ci-file, setup, --from-chat).

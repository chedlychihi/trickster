<!-- template: spec -->
# Parts and touches: the merge train on the GitHub CI route (story #702)

## Spec values
Spec: `github-merge-train.md` (steps named by number).

## Test plan
Tests: `github-merge-train-tests.md`.

## Status
Part 1 ships and works alone: a killed run then leaves a named branch and a state file that Part 2 cleans up (until then the owner deletes them).

## Part 1: the run (steps 1-11)
Build, tip checks, push, wait, merge, facts, tag, split, own cleanup. About 300 lines of code in four files:
- new `scripts/ship/train-github.js` (~190): steps 1-11, the rebuild cap, the split.
- new `scripts/ship/train-github-own.js` (~80): the state file (read, write, validate), the one ownership proof
  ("is this branch and PR ours": name pattern, `headRefOid` = tip, base, same repo, state OPEN) and `mergedProof`
  (merge commit tree = tip tree, every member head an ancestor, required checks green at head = tip by `decideChecks`);
  called from steps 5, 8, 11 and 12. Part 1 has no recover: a state file at start gives one needs-you line, no start. Branch deletion only through it (`git push --force-with-lease=refs/heads/<b>:<tip> origin :refs/heads/<b>`).
- `scripts/ship/dev-release.js` `bump` (`:43`): its lower half takes a sha (~15).
- `scripts/ship/merge.js` `ready` (`:66`): `stands` instead of `hasFact` for `approved` (M1, ~8; also the local train and
  `merge <pr>`), the `trickster-train/*` head refusal (any case, ~3), `isDraft` in `PR_FIELDS` (`:18`).
- `scripts/hooks/review-settle.js`: export `stands` (`:57`, now `module.exports = { greenAt, settle }` at `:100`).
- `scripts/ship/pr-checks.js` `waitChecks` (`:80`): the red throw carries `.red = { lane, tests: [] }` (~3); new `runHead`
  (~10): run id from the check `link`, `gh run view <id> --repo <repo> --json headSha`.
- `scripts/ship/train.js`: `:213` dispatches to `train-github.js`; export `runRecord` (`:180`) (~3).
Tests: `test/journeys/github-merge-train.test.js` (new, J1), rules in `test/merge-train.test.js` (R, exists).

## Part 2: recovery (step 12)
About 90 lines: new `scripts/ship/train-github-recover.js` (~90), run at the start of every train under the lock.
Tests: `test/journeys/github-merge-train-recover.test.js` (new, J2).

State file `<state>/train-github.json`: `{branch, tip, pr, base, version, members: [{pr, story, head}]}`. No pid: the
machine lock proves no other run lives here. Before any action it is validated:
- `branch` matches `^trickster-train/\d+-[0-9a-f]{8}$`; `version` matches the `dev-version.js` TAG (`:4`); `base` is the
  config base; `tip` is a 40-hex sha. Else: no action, one needs-you line, file kept.
- `pr` null: the push may or may not have happened. `ls-remote` the branch: absent: remove the file. At `tip`: no PR
  was made: delete the branch (lease on `tip`), remove the file. Elsewhere: not ours any more, needs-you line, file kept.
- `pr` set: `pr view` must show our proof (`train-github-own.js`); else no action, one needs-you line, file kept.

Recover table (PR state from `pr view`, after validation):
- OPEN: close it with a comment, delete the branch (lease on `tip`), remove the file.
- CLOSED, not merged: delete the branch (lease), remove the file.
- MERGED: tag `v<version>` and write the missing `merged` facts only when `mergedProof` holds (tree equals the `tip`
  tree, each member head an ancestor of the merge commit, required checks green at head = tip); a fact already there is not doubled; a tag already there is kept.
  Any part failing: one needs-you line "train PR #n was merged without the train's own gate", no tag, no facts. Then delete
  the branch (lease only), remove the file.
- A branch `trickster-train/*` with no state file, or an unreadable file: never deleted, one needs-you line.
- Branch moved (an extra commit after our push): the lease refuses the delete, their commit stays, one needs-you line.

## Rejected, and one open point
Rejected: GitHub merge queue (needs a `merge_group` trigger, a widened `isRun`, no Version or tag hook, no split of ours);
serial merges over a clean base merge (the check must run on each new content). Not verified: whether CI `check` runs a
repo file outside config lanes (hooks, extensions); if so, its paths join the tip diff gate (4).

## Touches (all)
Code as above. Docs: `docs/specs/ci-route.md` (value 7 points here), `skills/orchestrate/modes.md`, the spec's `## Status`.
Config: `trickster.config.json` lane `merge`: add both new journey files to its `command` and to its `files` list (the
lane list names test files one by one). Config key `merge.trainRebuilds` (default 2, the rebuild cap; its migration step exists), no new dependency. Review round 1: the new journey file `test/journeys/github-merge-train-review.test.js` joins the `merge` lane too.

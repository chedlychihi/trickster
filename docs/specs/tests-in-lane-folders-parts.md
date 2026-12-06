<!-- template: spec -->
# Tests in lane folders: the two PRs (story #667)

The second file of `docs/specs/tests-in-lane-folders.md` (values 1-6, fallback answer, Touches). It holds the
transitional lane form and the details of PR 1 and PR 2. Test rows: `docs/specs/tests-in-lane-folders-tests.md`.

## Spec values

None of its own: values 1-6 are in the main file.

## Why two PRs, and the transitional form (no code change)

The gate runs the BASE's lanes on the head's tree (`ci-route.md:37`, `merge-gate.js:157`) and counts audit findings
  per path against the base's baselines (`merge-gate.js:116-125`). One PR that moves files and swaps the lanes
  would run old paths that no longer exist (red, `approval.js:46`). So the base must already accept the new layout.
  A lane takes `command` test names and `testGlob` together, but the names are dropped: `expandLane` runs
  `testParts(command).head` plus the glob matches only (`globs.js:30-33`). `testGlob` may be a list, and an item
  with no wildcard is a valid glob (`config-workflow.js:5`). So the transitional lane needs no code:

    { "name": "ship", "command": "node --test --test-timeout=300000",
      "testGlob": ["test/ship-approvals.test.js", "...every old path of the lane...", "test/ship/**/*.test.js"],
      "files": ["scripts/ship/**", "test/ship/**", "test/helpers/**", "...as today, old test entries kept..."] }

Matching is over tracked files: the old paths now, the new folder after PR 2 (1 to 400, `globs.js:21-23`; refuses
  only an empty union). A mistyped path is dropped silently: the script prints a parity check.
PR 1 also writes `"releaseRunsAll": true`: the first `testGlob` lane would flip it to false (`config.js:205-206`)
  and release runs would reuse the cache. This is a spec decision; owner confirms.

## PR 1: transitional config

- Content: the 9 lanes above, generated from the map; `releaseRunsAll`; the 3 test-quality findings fixed
  (`journeys/setup` temp-not-removed x2, `journeys/state` and `phase3-stories` child-not-stopped), baseline
  emptied; the three readers of value 6 rewritten. Nothing moves. The list is regenerated at the PR's last commit.
- Tests first (commit 1): the guard (value 6) and (a) every lane has `testGlob` and no test path in `command`; (b)
  `test-quality.json` is `{}`. The old-set parity cannot be a repository test (the old `command` is gone): the
  script prints it against the map.
- Its gate: the base is main's old config (approved); the head tree is unchanged, so the old commands pass. It
  edits the config, so it falls back to the local gate (once, the last time).
- Approvals: the owner runs the 9 approvals on the branch before its own `check` (`check.js:62`, else red
  `unapproved`); the key is the head and the `testGlob` text (`approval.js:36`), so it holds after the merge. The
  prompt prints the whole list (101 paths for unit): accepted. Agents and briefs: no `trickster approve`, never
  `--all` (`approve-cli.js:25-50`); the gate prints the list (`merge-gate.js:175`).
- A test added to main between the list and the merge changes the list (new key, re-approval) or runs nowhere: cut
  PR 2 and merge it right after PR 1; new tests wait; the guard fails on an unlisted one.

## PR 2: the move

- Content: the script (scratchpad, never committed; re-run on a fresh main): `git mv` by the map, requires and path
  text rewritten, `-journey` renames, lanes cut to the final `testGlob` (old paths leave `testGlob` and the old
  test entries leave `files`), `test:tools` dropped from `package.json`.
- Tests first (commit 1): (c) each lane's `testGlob` is its folder and each folder is a lane's, red on PR 1's
  config. The gate journey (base = PR 1's lanes, head = moved tree; marker files prove the moved tests ran, as in
  `lane-glob.test.js`) passes today: it characterises code, so it is a test, not the failing one.
- Its gate: the base's lanes find the moved files by `test/<lane>/**`; no audit finding (baseline empty).
- Approvals: the final `testGlob` text is a new key: the owner approves the 9 on this branch before its `check`; no
  round after the merge. Two rounds in all (one per PR text). A later new test needs no approval and no config
  edit.
- Then: one full `npm test`, and one with `TEMP`/`TMP` at an 8.3 path (CLAUDE.md), before the push.


## Test plan

Every row, per PR: `docs/specs/tests-in-lane-folders-tests.md`.

## Status

Companion of the main file; not built. See its Status.

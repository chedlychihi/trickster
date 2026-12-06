<!-- template: spec -->
# Spec: this repo's tests in one folder per lane (story #667)

Feature: the 305 test files of this repo move from flat `test/`, `test/journeys/` and `test/tools/` into
  `test/<lane>/`, one folder per lane (docs, dashboard, codex, story, ship, merge, install, lib, unit). Each lane
  drops its file list from `command` and selects its tests with `testGlob` (story #438: `scripts/lanes/globs.js`,
  [workflow-simplify-part2](workflow-simplify-part2.md) "Fix 5", tests `test/lane-glob.test.js`). A new test file
  then edits no line of `trickster.config.json`. `test/helpers/` and `test/fixtures/` stay, shared.
Goal: a PR that edits `trickster.config.json` takes the 30-minute local gate (`ci-merge.js:43`). Every feature adds
  a test file named in a lane `command`, so every PR edits the config: 0 of 7 PRs took the fast route in one night,
  and PRs conflict on lane lines.
Owner decisions (06-12, fixed): one folder per lane, `test/<lane>/**`; journeys and tools tests move into their
  lane's folder; two PRs (below), after the open PRs (#251-#255) merge.

## Spec values
1. The map is generated, never typed. A lane's files are the `test/...` words of its `command` (`testParts`,
   `scripts/lanes/approval.js:27`); each goes to `test/<lane>/<basename>`. Read at `02be0556`: 305 files, each in
   exactly one lane; none in two, none missing, none unlisted. The script prints the full map; none is committed.

   | lane | files | folder | lane | files | folder |
   |---|---|---|---|---|---|
   | docs | 14 | `test/docs/` | install | 29 | `test/install/` |
   | dashboard | 34 | `test/dashboard/` | lib | 22 | `test/lib/` |
   | codex | 8 | `test/codex/` | unit | 101 | `test/unit/` |
   | story | 60 | `test/story/` | ship | 16 | `test/ship/` |
   | merge | 21 | `test/merge/` | total | 305 | |

2. Name clashes: 5 basenames exist both flat and in `test/journeys/`, each pair inside one lane: `merge-train`
   (merge), `picture-steps` and `planner` (unit), `story-branches` and `work-router` (story). The `journeys/` one
   becomes `<name>-journey.test.js`. The script stops on any other clash.
3. Config after the move: each of the 9 lanes has `command` = `node --test --test-timeout=300000` and `testGlob` =
   `test/<lane>/**/*.test.js`. `files` keep the source globs, `test/helpers/**` and `test/<lane>/**` (the
   test-quality audit credits `--test-timeout` by raw `lane.files`, `test-quality.js:122-128`; the explicit old
   test entries leave). `expandLane` adds the glob (`globs.js:33`), so `plan.js` and `cache.js:61` see the same
   set.
4. Requires: a flat test is one level deeper; `test/journeys/*` and `test/tools/*` keep their depth. The script
   rewrites in the flat tests: `./helpers/` to `../helpers/`; `../scripts/`, `../hooks/` to `../../`; every `ROOT`
   form; `path.join(__dirname, "helpers", ...)` (fake-claude, fake-gh, fake-reg-preload, red-lane); `__dirname,
   "..", "agents"|"docs"|"scripts"`. Also by hand: `testSources(__dirname)` in `lanes-fixture-cleanup.test.js:61`
   walks `ROOT/test`, else it narrows to its lane folder and still passes. 30 files use `__dirname`.
5. Path text: the script applies the old-to-new map to tracked text outside `docs/specs/` and `CHANGELOG.md`: 165
   `scripts/` comments (`Tests: test/x.test.js`), helpers and 103 test files naming another test. A fixture text
   equal to a real name would be rewritten wrongly: the script lists every hit. The 80 files in `docs/specs/` stay
   (history). The script ends with two printed checks: (a) every `test/...test.js` token in that text exists in
   `git ls-files`; (b) the count of tests run per lane before and after (305 plus what #251-#255 add).
6. The guard, written first in PR 1 (fails today on `command`-less lanes): "every tracked `*.test.js`, outside
   `helpers/` and `fixtures/`, is in exactly one lane's `expandLane` set". It replaces three readers of `command`
   text, which PR 1 would break or silence: `merge-train.test.js:96-104`, `faster-ship.test.js:72` and the doctor
   note `laneNotes` (`scripts/checks/doctor.js:84-91`, product code, no gate). It holds on both layouts and stays
   the standing guard against a test left outside a lane. PR 2 adds: (c) each lane's `testGlob` is its folder.

## Fallback (the central question)

Answer: no, a PR that only adds `test/<lane>/new.test.js` no longer falls back. `route()` (`ci-merge.js:43`) sets
  `fallback` for two reasons only: a diff path matching `^\.github\/` or `^trickster\.config\.json$`, or a diff
  that cannot be read (`:39`); `ci-route.md:31-35` says the same. Neither holds. CI finds the file through `git
  ls-files` (`globs.js:20`) and the lane's glob. A PR that edits the config for any other reason still falls back
  (`route()` ignores that `prGate` keys select no lane, `ci-route-reuse.md:52`): a follow-up, not this story.
Known limits (unchanged: `import.js:13`, `rule-churn.js:33`): an untracked test is skipped silently by a glob lane
  (`check` selects the lane, the file is not listed); a follow-up can print untracked `*.test.js` under a lane
  folder.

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

## Status

Spec written 06-12, owner answers and review round 1 in; not built. Read at `02be0556`.

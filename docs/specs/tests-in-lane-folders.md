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
6. The regression guard (`test/lane-guard.test.js`, row 1): "every tracked `*.test.js`, outside `helpers/` and
   `fixtures/`, is in exactly one lane's `expandLane` set". It passes today (305 files, one lane each); it is not
   tests-first. The file sits in a lane's list and runs for every PR: the standing guard against a test left
   outside a lane. It replaces three readers of `command` text that PR 1 would break or silence:
   `merge-train.test.js:96-104`, `faster-ship.test.js:72`, the doctor note `laneNotes`
   (`scripts/checks/doctor.js:84-91`, product code, no gate). PR 2 adds: each lane's `testGlob` is its folder.

## Fallback (the central question)

Answer: no, a PR that only adds `test/<lane>/new.test.js` no longer falls back. `route()` (`ci-merge.js:43`) sets
  `fallback` for two reasons only: a diff path matching `^\.github\/` or `^trickster\.config\.json$`, or a diff
  that cannot be read (`:39`); `ci-route.md:31-35` says the same. Neither holds. CI finds the file through `git
  ls-files` (`globs.js:20`) and the lane's glob. A PR that edits the config for any other reason still falls back
  (`route()` ignores that `prGate` keys select no lane, `ci-route-reuse.md:52`): a follow-up, not this story.
Known limits (unchanged: `import.js:13`, `rule-churn.js:33`): an untracked test is skipped silently by a glob lane
  (`check` selects the lane, the file is not listed); a follow-up can print untracked `*.test.js` under a lane
  folder.


## Why two PRs

The merge gate runs the base's lanes on the head's tree, so one PR that moves files and swaps lanes goes red. PR 1
  makes the base accept both layouts, no code change (a `testGlob` list: old exact paths plus `test/<lane>/**`); PR
  2 moves. The form, both PRs' content, gates and approvals (two rounds of 9, each on its own branch before its
  check; PR 2 merges right after PR 1): `docs/specs/tests-in-lane-folders-parts.md`.

## Touches

Touches: `trickster.config.json`, `package.json`, `scripts/checks/doctor.js` (`laneNotes`),
  `test/merge-train.test.js`, `test/faster-ship.test.js`, `test/lanes-fixture-cleanup.test.js`,
  `.trickster-baselines/test-quality.json`, `docs/rules/team-playbook.md`. Moved: all 305 tests (the map, value 1)
  with their requires; `test/helpers/` and `test/fixtures/` stay. The PRs and what each edits: the parts file.
  Lanes: all 9, each run cold once per PR.

## Test plan

Rows per PR, the three rewritten guards, the dead-path pass and the per-lane count:
  `docs/specs/tests-in-lane-folders-tests.md`.

## Status

Spec written 06-12, owner answers and review round 1 in; not built. Read at `02be0556`.

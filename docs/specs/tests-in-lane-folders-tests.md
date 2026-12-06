<!-- template: spec -->
# Tests in lane folders: the test plan (story #667)

The third file of `docs/specs/tests-in-lane-folders.md` and `tests-in-lane-folders-parts.md`. Rows are numbered
  across both PRs; a value number names the value of the main file a row guards. No new product behaviour: the rows
  prove the layout and the guards.

## Spec values

None of its own: values 1-6 are in the main file.

## Test plan

Repository tests run in temp projects with a space and a non-ASCII letter in the folder; no real `codex`.

PR 1 (transitional config):
  1. Regression guard (value 6), `test/lane-guard.test.js`: every tracked `*.test.js` outside `test/helpers/` and
     `test/fixtures/` is in exactly one lane's `expandLane` set (this repo's config and tracked files). Passes
     today (305 files, one lane each): not tests-first. Its file is in a lane's list and runs for every PR; it is
     the coverage guard (row 5 is weak).
  2. Rule (tests-first, red today): each lane has `testGlob` and no `test/` word in `command`; `releaseRunsAll`
     is `true` (value 3).
  3. Rule (tests-first, red today): `.trickster-baselines/test-quality.json` is `{}`.
  4. Rewritten `merge-train.test.js:96-104`: row 1's rule, its per-command check removed.
  5. Rewritten `faster-ship.test.js:72`: each lane's expanded paths exist (not the `command` words).
  6. (tests-first, red today) Rewritten `laneNotes` (`doctor.js:84-91`) and its test: the note lists tracked tests
     in no lane's expanded
     set and is silent when every test is in one (for a `command` lane and a `testGlob` lane).
  7. `test/lane-glob.test.js`: a list of an exact path and a folder glob selects both a flat and a nested file.
  8. Script print (not a repository test): each lane's expanded set equals the old `command` set from the map. PR 2
     (the move):
  9. Rule (tests-first, red on PR 1's config): each lane's `testGlob` is `test/<lane>/**/*.test.js`, each folder
     under `test/` except `helpers` and `fixtures` is a lane's, no `*.test.js` sits outside.
 10. Journey, merge gate in a fake repo (own commit, regression guard): base = PR 1's transitional lanes, head =
     the moved tree; marker files prove the moved tests ran (as `lane-glob.test.js`). Passes today.
 11. `lanes-fixture-cleanup.test.js` (tests-first): `testSources` walks `ROOT/test`, so its source count is the
     same as before. Red only on the moved tree while it uses `__dirname` (on the unmoved tree it passes): checked
     red by running it on the moved tree before its fix; the commit message says so.
 12. Dead-path pass (script print): every `test/...test.js` token in tracked text outside `docs/specs/` and
     `CHANGELOG.md` exists in the tracked files.
 13. Per-lane count (script print): tests run per lane before and after are equal (305 plus #251-#255's). Then
     one full `npm test`, and one with `TEMP`/`TMP` at an 8.3 path.

## Status

Companion of the main file; not built. See its Status.

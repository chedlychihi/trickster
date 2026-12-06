<!-- template: spec -->
# Spec: this repo's tests in one folder per lane (story #667)

Feature: the 305 test files of this repo move from flat `test/`, `test/journeys/` and `test/tools/` into
  `test/<lane>/`, one folder per lane (docs, dashboard, codex, story, ship, merge, install, lib, unit). Each lane
  drops its file list from `command` and selects its tests with `testGlob` (story #438: `scripts/lanes/globs.js`,
  [workflow-simplify-part2](workflow-simplify-part2.md) "Fix 5", tests `test/lane-glob.test.js`). A new test file
  then edits no line of `trickster.config.json`. `test/helpers/` and `test/fixtures/` stay, shared.
Goal: a PR that edits `trickster.config.json` falls back to the 30-minute local gate (`ci-merge.js:43`).
  Every feature adds a test file and each lane names its files in `command`, so every PR edits the config: 0 of 7
  PRs took the fast route in one night, and parallel PRs conflict on the lane lines.
Who: the owner and every builder agent of this repo. Product code is not touched: `testGlob` exists.
Owner decisions (06-12, fixed): one folder per lane, `test/<lane>/**`; journeys and tools tests move into their
  lane's folder; one PR, after the open PRs (#251-#255) merge. Replaces "a journey keeps its folder, takes a
  lane prefix" (`workflow-simplify-part2.md:24-26`, never built, line 189).
Open questions: 3, at the end; the first changes the order of work.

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
3. Config after the move: each of the 9 lanes has `command` = `node --test --test-timeout=300000` and
   `testGlob` = `test/<lane>/**/*.test.js`. `files` keep the source globs and `test/helpers/**` (a helper change
   selects every lane, as today); the test entries leave `files`, and `expandLane` adds the glob (`globs.js:33`),
   `plan.js` and `cache.js:61` see the same set. `npm test` (`test/**/*.test.js`) needs no change.
4. Requires: a flat test is one level deeper; `test/journeys/*` and `test/tools/*` keep their depth. The script
   rewrites in the flat tests `./helpers/` to `../helpers/`, `../scripts/` to `../../scripts/`, `../hooks/` to
   `../../hooks/`, and `ROOT = path.join(__dirname, "..")` (7 files) to `"..", ".."`. 30 files use `__dirname`.
5. Path text: the script applies the old-to-new map to tracked text outside `docs/specs/` and `CHANGELOG.md`: 165
   `scripts/` files (comments `Tests: test/x.test.js`), helpers, and 103 test files that name another test (as
   `retro-intake-sizes.test.js:14`). The 80 files in `docs/specs/` name test paths: they stay (history, a spec
   describes its day). Docs outside specs, skills, rules and agents name none.
6. The test that proves the new state (written first, fails today): `merge-train.test.js:96` asserts "every test
   file is named by a lane's command". It becomes: (a) every `*.test.js` under `test/`, outside `helpers/` and
   `fixtures/`, sits in `test/<lane>/` of a lane of the config; (b) no lane of this repo has a test path in
   `command`; (c) each lane's `testGlob` is its folder and each folder is a lane's.

## Fallback (the central question)

Answer: no, a PR that only adds `test/<lane>/new.test.js` no longer falls back. `route()` (`ci-merge.js:43`) sets
`fallback` for two reasons only: a diff path matching `^\.github\/` or `^trickster\.config\.json$`, or a diff that
cannot be read (`:39`); `ci-route.md:31-35` says the same. Neither holds. CI finds the file through `git ls-files`
(`globs.js:20`) and the lane's glob. Caveats:
- A file must be tracked (`git add`) before `trickster check` runs it; an untracked test is not run, silently.
- A test outside a lane folder, or a new lane, fails value 6 (a) and still edits the config.
- A PR that edits the config for any other reason still falls back (`route()` ignores that `prGate` keys select no
  lane, `ci-route-reuse.md:52`). Narrowing that is a follow-up, not this story.

## Touches and what breaks

1. Merge gate on the move PR (high risk). The gate runs the BASE's lanes on the head's tree (`ci-route.md:37`,
   `merge-gate.js:157`). The base's `command` names old paths absent in the head, so those lanes go red ("not
   tracked", `approval.js:46`). The audit also counts findings per path against the base's baselines
   (`merge-gate.js:116-125`), so a moved file with a finding is a new finding. Open question 1.
2. Baselines: `.trickster-baselines/test-quality.json` has 3 keys with test paths (`journeys/setup`,
   `journeys/state`, `phase3-stories`); the other 3 baselines name none. Fix the 3 findings in a small PR before
   the move, so the baseline is empty and nothing is keyed by a test path.
3. Approvals (owner): a `testGlob` lane saves its key from head text and glob (`approval.js:35-36`), not the
   old `test-files` key. All 9 lanes need `trickster approve <lane>`, once per clone, after the config is on that
   clone; any order. Agents never approve; the gate prints the list (`merge-gate.js:175`). A later new test file
   needs no approval.
4. Per-file cache and lane reuse keys (`cache.js:58-97`) hold paths and the lane entry: every lane and file runs
   once, cold, after the move. No code change. `testParts` sees `<head> <files>` after expansion, so the pick of
   changed tests (`faster-stories-part5.md`) is unchanged.
5. Ubuntu CI: folder names are lower case; `pathProblem` allows letters, digits and `._-/` (`approval.js:44`), so
   case is no risk. `trickster-ci.yml` runs lanes, not paths; `test.yml` runs `npm test` (#254 removes it).
6. `testGlob` limits (`globs.js:21-23`): 1 to 400 tracked files, no links. `unit` (101) is largest.
7. Other readers of test paths: `test/helpers/import.js:13` (`test/fixtures/...`, unchanged), `rule-churn.js:33`
   (matches by basename under `test/`, unchanged), `package.json` `test:tools` (`test/tools/**`: drop it; one
   file runs with `node --test <file>`).

## Order of work

1. Before: the 3 baseline fixes (Touches 2). Open PRs merge first. Start the move on a fresh `origin/main` the day
   it lands; the script makes a re-run cheap.
2. Tests first (commit 1, `Tests first: ...`, verified failing): value 6, and the gate journey of open question 1.
3. The script (scratchpad, never committed): reads the config, builds the map, runs `git mv`, rewrites requires and
   path text, writes the 9 lanes, stops on a clash it does not know.
4. One full `npm test`, plus one with `TEMP`/`TMP` at an 8.3 path (CLAUDE.md); then the owner approves the 9 lanes.

## Test plan

- Value 6 (a), (b), (c): one small file, red on today's tree, green after.
- `test/lane-glob.test.js` stays green; one added case: a nested file matches `test/x/**/*.test.js`.
- Gate journey (fake repo): a PR that moves tests and swaps `command` for `testGlob` passes the merge gate.
- The full suite after the script: every moved test passes with its assertions unchanged.

## Open questions

1. The gate cannot run the move PR with the base's old commands (Touches 1). (a) One PR, with a gate change: a base
   lane whose files are missing in the head is judged by the head's `testGlob` entry (gate code, trust-sensitive).
   (b) Two PRs: first a transitional config (`testGlob` list = the old paths plus `test/<lane>/**`), then the move.
   Recommendation: (b); it touches no safety gate, but it costs "one PR" and one more approval round.
2. Leave the 80 specs' old paths as history? Recommendation: yes; a line in the team playbook says so.
3. Clash suffix `-journey` (value 2) or a `journeys/` subfolder per lane? Recommendation: the suffix; a subfolder
   keeps two layers and a second glob.

## Status

Spec written 06-12, not built. Read-only research at `02be0556`; no test moved, no `npm test` run.

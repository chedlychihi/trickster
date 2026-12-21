<!-- template: spec v4 -->
# Feature spec: test suite clean-up, the remaining work (story #64)

## Goal
Story #64 asked for a suite that passes alone and under load, in one folder per area. Read at `origin/main` aae817d8 (21-12):
28 of 34 board steps are done; the child stories split as follows. This spec covers ONLY what is still open.

| Done (not in this spec) | Evidence |
|---|---|
| Load-sensitive tests to rule `test-quality`, lane lock, audit ratchets | #462-#465, #472, #473, #323, #63; `trickster doctor --audit` shows 0 findings for literal-delay, child-not-stopped, temp-not-removed, no-timeout; `.trickster-baselines/test-quality.json` is `{}` |
| Long test files split under 100 s, fixture once per file, lanes side by side | #708, #711, #706 |
| Test-writer rules "extend before you add" | `agents/test-writer.md:17`, `skills/reuse-first/SKILL.md:26` |
| Card tests list what a change breaks elsewhere | `skills/orchestrate/job-card.md:17` (steps 36, 40 duplicate) |
| `phase2-config.test.js` over 260 lines | now 215 lines (step 41 done) |
| Codex timeout key (#340 cause 4) | `codex.timeoutMinutes` read at `scripts/codex/jobs.js:54` |
| Lane glob (PR 1 of #667): every lane selects tests by `testGlob`, `releaseRunsAll`, lane guard | PR 268; `test/lane-guard.test.js` |
| Dead-pid lane locks reaped | `reapLaneLocks`, `test/lane-locks-reap.test.js` (step 14) |

| Still open | Story / step | State |
|---|---|---|
| The move to `test/<lane>/` (PR 2 of #667): 465 of 619 test files still flat (238), in `test/journeys/` (222) or `test/tools/` (5) | step 20 part 2, step 30, #667 PR 2 | spec written 06-12, "not built" |
| Hard-killed lane worker leaves its processes | #340 (To do) | not in this spec: built once under #340, `docs/specs/worker-reaper.md` |
| Card review misses `test/** except ...` and "every other file under ..." in Don't touch | steps 38/39/42/43 | `scripts/story/cards.js:193` `review()`, no `except` handling |
| Transitional tests dropped once proven | #869 (Inbox) | no rule text yet |
| Fewer process starts per check | #709 (Inbox) | not built; a perf feature with its own design, left out (Q4) |

Root cause of the open move: the gate runs the BASE's lanes on the head's tree, so PR 1 (done) made every lane accept both layouts; PR 2 only has to move the files. Full design, values and test rows: `docs/specs/tests-in-lane-folders.md` (values 1-6), `docs/specs/tests-in-lane-folders-parts.md` (PR 2 content and commit order), `docs/specs/tests-in-lane-folders-tests.md` (rows 9-13). This spec does not repeat them; it splits PR 2 into builder jobs and adds the other two items (#340 is its own spec, below).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Tests first for the move: row 9 (each lane's `testGlob` is `test/<lane>/**/*.test.js`, no `*.test.js` outside lane folders), red today; row 10 gate journey (own commit, passes today) | 2 |
| B | The move: script in the scratchpad (never committed) builds the map from each lane's exact `testGlob` items, `git mv` of 465 files, `-journey` renames for clashing names, requires rewritten | 1 |
| C | After the move: lanes cut to the final `testGlob`, old test entries leave `files`, `test:tools` dropped from `package.json`, `testSources` walks `ROOT/test` (row 11), tracked-text path pass and dead-path check (rows 12-13) | 2 |
| D | Card review reads `except` and "every other file" in Don't touch | 2 |
| E | #869: tests marked transitional are dropped once proven (rule text and marker) | 1 |

Order: A, B, C are one PR (the move; A is its first commit, tests first). D and E are two separate small PRs, in any order, none depends on the move.

#340 (a hard-killed lane worker's processes) is not a part here: it is built once, under `docs/specs/worker-reaper.md`.

## Use cases
- A builder adds a test: it goes into `test/<lane>/`, no config line changes → Spec value 1
- A reviewer or script finds a test by lane folder → Spec value 1
- The merge gate (base lanes, head tree) runs a PR that moves 465 files → Spec value 2
- A card says "Don't touch: `test/**` except `test/unit/x.test.js`" and the builder edits only that file → Spec value 3
- A one-off migration test is written, proven, then removed → Spec value 4

## User journeys
First and daily:
- 1. the owner approves the 9 lanes on the PR branch 2. `trickster check` runs every lane on its moved files 3. the gate passes; one full `npm test` and one with `TEMP`/`TMP` at an 8.3 path → test: lane-folder-move
- 1. `trickster story card review` runs on a diff touching only the excepted file 2. no `forbidden` line → test: card-review-except
Failure and recovery: none: a hard-killed worker is #340's journey (`docs/specs/worker-reaper.md`), not this spec's.
Another person or machine:
- 1. a new flat test lands before the move merges 2. the move script stops and names it 3. re-run on a fresh main → test: lane-folder-move
Leaving and off:
- 1. a marked transitional test whose drop story is Done 2. `doctor --audit` prints a note, never red → test: transitional-note

## Behaviour
| Rule | Behaviour |
|---|---|
| R1 | Row 9 passes only when each lane's `testGlob` is exactly `test/<lane>/**/*.test.js` (the `-journey` and `tools` files included), every folder under `test/` except `helpers` and `fixtures` is a lane's, and no `*.test.js` sits outside; tracked files only |
| R2 | The move maps each file by the lane whose exact `testGlob` item names it; a tracked test in no lane's list stops the script; `test/hooks/*` and any folder with no lane stop it too (Q2) |
| R3 | Name clashes (5 known: `merge-train`, `picture-steps`, `planner`, `story-branches`, `work-router`; the script re-derives them) give the `test/journeys/` one the suffix `-journey`; any other clash stops the script |
| R4 | No test body changes except requires and `__dirname` paths; the test count per lane before and after is equal (printed) |
| R5 | `review()` treats `<path> except <path...>` and "every other file under <dir>" in Don't touch as: barred = barred paths minus the named exceptions; the allowed set (Files, Build, Tests) is unchanged; an exception outside the barred path is ignored |
| R6 | A test marked `// transitional: <reason>, drop after <story or PR>` at its file head is listed by `doctor --audit` as a note once its drop story is Done; never a finding, never red (Q3) |

## Spec values
1. Move map, counts read at aae817d8: 619 files; 238 flat, 222 in `journeys/`, 5 in `tools/` to move; 154 already in lane folders (unit 90, dashboard 18, story 14, merge 9, install 9, lib 8, docs 3, hooks 2, codex 1). The script prints the full map; none is committed.
2. Lane `command` stays `node --test --test-timeout=<n>` per lane (today's values: 300000, 900000, 1200000). Only `testGlob` and `files` change.
3. Exception words in Don't touch: `except`, `other than`, "every other file under". Nothing else is a new keyword.
4. Marker comment form (E): `// transitional: <why>; drop after #<story>` on one of the first 5 lines.

## Touches
Verified at aae817d8.
| Part | Paths |
|---|---|
| A | `test/lane-folders.test.js` (new, row 9), `test/lane-guard.test.js` (exists; row 10 journey in a new `test/merge/lane-folder-gate.test.js` (new)), model `test/lane-glob.test.js` |
| B | scratchpad script; every `test/*.test.js`, `test/journeys/*`, `test/tools/*` |
| C | `trickster.config.json` (9 lanes), `package.json` (`test:tools`), `test/lanes-fixture-cleanup.test.js` (`testSources`), `scripts/` comments naming `test/x.test.js`, `docs/rules/team-playbook.md`, `CLAUDE.md` (the "one file" line), `.trickster-baselines/*.json` (per-path counts), `scripts/checks/doctor.js` `laneNotes` read-only check |
| D | `scripts/story/cards.js` (`review`, `pathsIn` use at :193), `test/story/card-review-except.test.js` (new); model: tests that already call `review()` |
| E | `docs/rules/test-quality.md` or `rules/test-quality.md` (the rule), `agents/test-writer.md`, `scripts/audit/` (the note), `docs/specs/tests-in-lane-folders-tests.md` row 10 gets the first marker |
In flight: none read on these files. Lanes: all 9 for the move (each run cold once); D story, E docs and unit.
Reuse: `copyTree`/`git mv` (never `fs.cpSync`), `expandLane` (`scripts/lanes/globs.js`).

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Move in several PRs per lane | no: the gate needs one consistent head tree; two rounds of approvals per PR; PR 2 is one move |
| #709 fewer process starts | not here (Q4) |
| Moving `test/helpers/` or `test/fixtures/` | no, they stay shared |
| Changing any test's behaviour | non-goal (R4) |

## Threat model
| Item | Note |
|---|---|
| Move script | runs `git mv` and rewrites text in tracked files only; never touches the pinned copy `.trickster/pkg/`; no network |
| Approvals | the 9 lane approvals stay the owner's; no agent runs `trickster approve` |
| D | `except` can only narrow a barred set, never widen the allowed set |

## Design probe
Screens: none, no screen.
Uncovered: a project whose own lanes have other names (the script reads each lane's exact `testGlob`); a test that sits in two lanes' lists.
General form: every lane owns exactly one folder under `test/`; shared code stays in `helpers` and `fixtures`.
Wins: a test is found by its lane; no config edit per new test.
Cost: one large move PR; history needs `git log --follow`.
Changeability: the move map is a script run once; the lane glob is one config value per lane.

## Rollout
| Step | What |
|---|---|
| 1 | PR "the move" (A, B, C): owner approves the 9 lanes, one `npm test`, one at an 8.3 TEMP, CI green, merge; merge it right after nothing else lands (a new flat test in the window stops the script; re-run on a fresh main) |
| 2 | D, E: one PR each, normal route |
| 3 | Close the old duplicate steps 36-43 on #64 when their parts merge; the story's "Done when" closes with the move |
Config format: no change (testGlob keys already exist), so no migration step.

## Contract
Lane `testGlob` = `test/<lane>/**/*.test.js`; `test:tools` leaves `package.json`; Don't touch words `except`, `other than`, "every other file under"; marker `// transitional: <why>; drop after #<story>`; no config format change.

## Test plan
Journey lane-folder-move (`test/merge/lane-folder-gate.test.js`): rows 9 to 13 below.
Journey card-review-except (`test/story/card-review-except.test.js`): part D rows.
Journey transitional-note (`test/unit/transitional-note.test.js`): part E rows.
| Part | Tests |
|---|---|
| A | Row 9 red today (the move is missing); row 10 gate journey in a fake repo, base = transitional lanes, head = moved tree, marker files prove the moved tests ran (passes today) |
| B/C | Script prints: per-lane count before = after (R4), every `test/...test.js` token in tracked text outside `docs/specs/` and `CHANGELOG.md` exists (row 12), then row 11: `testSources` sees tests from at least two lane folders; `lane-guard.test.js` stays green |
| D | `test/** except test/unit/x.test.js`: editing x passes, editing another test file is `forbidden`; "every other file under `scripts/`" the same; exception outside barred ignored; old Don't touch lines unchanged |
| E | A marked file whose drop story is Done is noted by the audit, an unmarked one is not; the rule text names the marker (agents name the rule) |
New tests are written first in each part's branch as the `Tests first: ...` commit, verified failing, except the regression guards named above.

## Critique

- 1 taken: part D (#340) is the same work as `docs/specs/worker-reaper.md`; it shrinks to one pointer line under the Parts table and is built once under #340.
- 2 taken: D's rows go: the old R5 and R6 (tree record, reap in `acquireLane`), values 3 and 6, the D Touches row, the D threat row, the job-object and timer alternatives, the `lane-worker-orphan` journey and its test row, the tree-record Contract entry.
- 3 taken: renumbered: parts E, F are now D, E; R7, R8 are R5, R6; values 4, 5 are 3, 4; Parts table, Order, Rollout and Status updated; build items 10 become 8.
- 4 taken: everything else (parts A to C, the move, the other values) is unchanged; the owner kept all six parts.

## Status

Draft 21-12, critic next. Open questions answered (owner 21-12, recommended taken): parts A-C one move PR; test/hooks goes to the unit lane; #869 is a note only, never red; #709 left out for its own spec. #340 is not part of this spec: it builds once, under docs/specs/worker-reaper.md (revised 21-12 as a runner-side kill). Build items: 8 (A 2, B 1, C 2, D 2, E 1). Board facts read at origin/main aae817d8. The move (parts A-C) is specified in the three tests-in-lane-folders*.md files and not built.

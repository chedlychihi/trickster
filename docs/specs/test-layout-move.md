<!-- template: spec v4 -->
# Feature spec: test suite clean-up, the remaining work (story #64)

## Goal
Story #64 asked for a suite that passes alone and under load, in one folder per area. Read at `origin/main` aae817d8 (21-12): 28 of 34 board steps are done; this spec covers only the rest.

| Done (not in this spec) | Evidence |
|---|---|
| Load-sensitive tests, lane lock, audit ratchets; long files split, fixture once, lanes side by side | #462-#465, #472, #473, #323, #63, #708, #711, #706; `trickster doctor --audit` shows 0 findings |
| Test-writer and card rules (extend before you add; list what a change breaks) | `agents/test-writer.md:17`, `skills/reuse-first/SKILL.md:26`, `skills/orchestrate/job-card.md:17` |
| `phase2-config.test.js` under 260 lines; Codex timeout key; dead-pid lane locks | 215 lines; `scripts/codex/jobs.js:54`; `reapLaneLocks` |
| Lane glob (PR 1 of #667): every lane selects tests by `testGlob`, `releaseRunsAll`, lane guard | PR 268; `test/lane-guard.test.js` |

| Still open | Story / step | State |
|---|---|---|
| The move to `test/<lane>/` (PR 2 of #667): 467 of 619 test files: flat (238), `test/journeys/` (222), `test/tools/` (5), `test/hooks/` (2) | step 20 part 2, step 30, #667 PR 2 | spec written 06-12, "not built" |
| Hard-killed lane worker leaves processes | #340 | built under `docs/specs/worker-reaper.md` |
| Card review misses `test/** except ...` and "every other file under ..." in Don't touch | steps 38/39/42/43 | `scripts/story/cards.js:193` `review()` |
| Transitional tests dropped once proven | #869 (Inbox) | no rule text yet |
| Fewer process starts per check | #709 (Inbox) | own design, left out (Q4) |

Root cause of the open move: the gate runs the BASE's lanes on the head's tree, so PR 1 (done) made every lane accept both layouts; PR 2 only moves the files. Full design: `docs/specs/tests-in-lane-folders.md`, `-parts.md` (PR 2 content, commit order) and `-tests.md` (rows 9-13). This spec splits PR 2 into builder jobs and adds the other two items.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Tests first: lane-folder rule and gate journey | 2 |
| B | The move: dry-run map reviewed, then git mv and rewrites | 1 |
| C | After the move: final testGlob, old entries out, path checks | 2 |
| D | Card review reads except in Don't touch | 2 |
| E | Transitional tests dropped once proven (#869) | 1 |

Part details:
- A: row 9 in `test/unit/lane-folders.test.js` (see R1), red today; row 10 gate journey (own commit, passes today).
- B: a scratchpad script (never committed) builds the map from each lane's exact `testGlob` items and ends after the dry-run print (map, clash list, per-lane counts); the orchestrator and the owner review it; a second run does the `git mv` of 467 files, the 10 `-journey` renames and the 5 rewrite classes (R4).
- C: lanes cut to the final `testGlob`, old entries and the 2 dead story entries leave, `test:tools` dropped from `package.json`, `testSources` walks `ROOT/test` (row 11), tracked-text path pass and dead-path check (rows 12-13).

Order: A, B, C are one PR (the move; A is its first commit, tests first). D and E are two separate small PRs, in any order, none depends on the move.

#340 is not a part here: it is built once, under `docs/specs/worker-reaper.md`.

## Use cases
- A builder adds a test: it goes into `test/<lane>/`, no config line changes → Spec value 1
- A reviewer or script finds a test by lane folder → Spec value 1
- The merge gate (base lanes, head tree) runs a PR that moves 467 files → Spec value 2
- A card says "Don't touch: `test/**` except `test/unit/x.test.js`" and the builder edits only that file → Spec value 3
- A one-off migration test is written, proven, then removed → Spec value 4

## User journeys
First and daily:
- 1. after the C commit and before the push, the owner approves the 9 lanes; a later glob change voids it 2. `trickster check` runs every lane on its moved files 3. the gate passes; one full `npm test` and one with `TEMP`/`TMP` at an 8.3 path → test: lane-folder-move
- 1. `trickster story card review` runs on a diff touching only the excepted file 2. no `forbidden` line → test: card-review-except
Failure and recovery: none (see #340).
Another person or machine:
- 1. a new flat test lands before the move merges 2. the move script stops and names it 3. re-run on a fresh main → test: lane-folders
Leaving and off:
- 1. a marked transitional test whose drop story is Done 2. `doctor --audit` prints a note, never red → test: transitional-note

## Behaviour
| Rule | Behaviour |
|---|---|
| R1 | Row 9 passes only when each lane's `testGlob` is exactly `test/<lane>/**/*.test.js` (the `-journey` and `tools` files included), every folder under `test/` except `helpers` and `fixtures` is a lane's, and no `*.test.js` sits outside, and each tracked `test/**/*.test.js` file is in exactly one `expandLane` result (set membership: none in no lane, none in two); the counts adding up to the tracked total (619 today) is the second check; tracked files only |
| R2 | The move maps each file by the lane whose exact `testGlob` item names it; a tracked test in no lane's list stops the script. `test/hooks/*` (2 files, both in `unit`'s exact list today) has a map entry hooks -> unit (`git mv`, part B); without it the cut to `test/unit/**` would put them in no lane (Q2). Any other folder with no lane stops the script |
| R3 | Name clashes (10, same destination folder and name; the script re-derives them) give the `test/journeys/` file the suffix `-journey` in every case: 5 against a flat file (`merge-train` into merge; `picture-steps`, `planner` into unit; `story-branches`, `work-router` into story) and 5 against a file already in `test/unit/` (`chat-titles`, `ci-systems`, `code-map`, `lost-worktree`, `mechanical-check`); any other clash stops the script. A split part follows its source's new name |
| R4 | No test body changes except five rewrite classes: (a) `require` paths; (b) `__dirname` and `..` depth (a flat file gains one level, a `journeys/` or `tools/` file keeps its depth); (c) hard-coded `test/...test.js` strings; (d) the `SPLIT` list in `test/lane-guard.test.js`; (e) header comments naming tests. Proof: the file count per lane is equal before and after (docs 21, dashboard 49, codex 15, story 129, ship 36, merge 55, install 51, lib 47, unit 216; sum 619) and all 9 lanes are green on a cold run |
| R5 | `review()` treats `<path> except <path...>` and "every other file under <dir>" in Don't touch as: barred = barred paths minus the named exceptions; the allowed set (Files, Build, Tests) is unchanged; an exception outside the barred path is ignored |
| R6 | A test marked `// transitional: <reason>, drop after <story or PR>` at its file head is listed by `doctor --audit` as a note once its drop story is Done; never a finding, never red (Q3) |

## Spec values
1. Move map, counts read at aae817d8: 619 files; 238 flat, 222 in `journeys/`, 5 in `tools/` to move; 154 already in lane folders (unit 90, dashboard 18, story 14, merge 9, install 9, lib 8, docs 3, hooks 2, codex 1); the 2 hooks files move to unit, so 467 `git mv` in all. The 10 name clashes (R3) get `-journey`. The script prints the full map; none is committed.
2. Lane `command` stays `node --test --test-timeout=<n>` per lane (today's values: 300000, 900000, 1200000). Only `testGlob` and `files` change.
3. Exception words in Don't touch: `except`, `other than`, "every other file under". Nothing else is a new keyword.
4. Marker comment form (E): `// transitional: <why>; drop after #<story>` on one of the first 5 lines.

## Touches
| Part | Paths |
|---|---|
| A | `test/unit/lane-folders.test.js` (new, unit lane, row 9), `test/merge/lane-folder-gate.test.js` (new, merge lane, row 10 journey); `test/lane-guard.test.js` exists (SPLIT list moves in B); model `test/lane-glob.test.js` |
| B | scratchpad script; every flat `test/*.test.js`, `test/journeys/*`, `test/tools/*`, `test/hooks/*` (2, to unit) |
| C | `trickster.config.json` (9 lanes: `testGlob`, `files`; the dead story entries `test/tools/story-id.test.js` and `test/no-old-model.test.js` go), `package.json` (`test:tools`), `test/lanes-fixture-cleanup.test.js` (`testSources`), the tracked-text pass: 185 tracked files outside `test/` and `docs/specs/` name a moving test (180 in `scripts/`, 3 in `hooks/`, 1 in `dashboard-src/`, the config), mostly header comments; 7 name a test that no longer exists (`installer`, `phase6-dashboard`, `board-redesign`, `story-id`) and are fixed. `scripts/checks/doctor.js` `laneNotes` is read-only. `.trickster-baselines/*.json`, `CLAUDE.md` and `docs/rules/team-playbook.md` hold no `test/...test.js` path: untouched |
| D | `scripts/story/cards.js` (`review`, `pathsIn` use at :193), `test/story/card-review-except.test.js` (new); model: tests that already call `review()` |
| E | `docs/rules/test-quality.md` or `rules/test-quality.md` (the rule), `agents/test-writer.md`, `scripts/audit/` (the note), `docs/specs/tests-in-lane-folders-tests.md` row 10 gets the first marker |
Lanes: all 9 for the move (each run cold once); D story, E docs and unit.
Reuse: `copyTree`/`git mv` (never `fs.cpSync`), `expandLane` (`scripts/lanes/globs.js`).

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Move in several PRs per lane | no: the gate needs one consistent head tree |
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
Uncovered: a project whose own lanes have other names (the script reads each lane's exact `testGlob`); a test that sits in two lanes' lists.
General form: every lane owns exactly one folder under `test/`; shared code stays in `helpers` and `fixtures`.
Wins: a test is found by its lane; no config edit per new test.
Cost: one large move PR; history needs `git log --follow`.
Changeability: the move map is a script run once; the lane glob is one config value per lane.

## Rollout
| Step | What |
|---|---|
| 1 | PR "the move" (A, B, C): push once, when the builder's cold run of all 9 lanes, one `npm test` and one at an 8.3 TEMP are green. The owner approves the 9 lanes after the C commit and before the push; a later glob change voids it |
| 1a | Window: the orchestrator holds open PRs that add or change a test from the dry-run review to the merge; the dry run is re-run on fresh main before the push and the reviewer checks its clash list against R3; open branches (PR 566 and others) rebase afterwards; a new flat test in the window stops the script |
| 1b | Time: the cold run is unmeasured (lane `timeoutMinutes` 30 to 60 bound it); the builder prints it in the PR text |
| 1c | Merge gate: the PR edits `trickster.config.json`, so `localGate` on would fall back to the local gate; the owner's is off, so the Ubuntu check alone decides and the builder's cold run is the only all-lane proof |
| 2 | D, E: one PR each, normal route |
| 3 | Close the old duplicate steps 36-43 on #64 when their parts merge; "Done when" closes with the move |
Config format: no change, no migration step.

## Contract
Lane `testGlob` = `test/<lane>/**/*.test.js`; `test/hooks/*` goes to unit; 10 `-journey` renames; `test:tools` leaves `package.json`; Don't touch words `except`, `other than`, "every other file under"; marker `// transitional: <why>; drop after #<story>`; no config format change.

## Test plan
Journey lane-folders (`test/unit/lane-folders.test.js`): row 9, set membership plus the sum.
Journey lane-folder-move (`test/merge/lane-folder-gate.test.js`): row 10; rows 11 to 13 below.
Journey card-review-except (`test/story/card-review-except.test.js`): part D rows.
Journey transitional-note (`test/unit/transitional-note.test.js`): part E rows.
| Part | Tests |
|---|---|
| A | Committed: `test/unit/lane-folders.test.js` row 9, red today, with the set-membership assert plus the sum (619 today; green today, fails once the cut drops hooks without its map entry); `test/merge/lane-folder-gate.test.js` row 10, a fake repo with base = transitional lanes, head = moved tree, marker files prove the moved tests ran (passes today) |
| B | Script prints only, no test: the dry-run map, the stop on a flat test or an unmapped folder, the 10 clashes, per-lane file count before = after (R4) |
| C | Committed: row 11, `testSources` sees tests from at least two lane folders, and `lane-guard.test.js` stays green with its `SPLIT` paths moved. Script prints only: row 12, every `test/...test.js` token in tracked text outside `docs/specs/` and `CHANGELOG.md` exists; row 13, no lane `testGlob` item names a missing file |
| D | `test/** except test/unit/x.test.js`: editing x passes, editing another test file is `forbidden`; "every other file under `scripts/`" the same; exception outside barred ignored; old Don't touch lines unchanged |
| E | A marked file whose drop story is Done is noted by the audit, an unmarked one is not; the rule text names the marker |
New tests are the `Tests first: ...` commit of each part's branch, verified failing, except the guards named above.

## Critique

- 1 taken: #340 built once under `worker-reaper.md`.
- 2 taken: D's rows removed.
- 3 taken: parts renumbered.
- 4 taken: parts A to C unchanged.
- 5 taken: all 10 clashes listed.
- 6 taken: hooks -> unit map entry, sum assert.
- 7 taken: gate test in the unit lane.
- 8 taken: script-only rows marked.
- 9 taken: five rewrite classes named.
- 10 taken: Touches corrected, 185 files.
- 11 taken: Rollout steps added.
- 12 taken: script ends at the dry run.
- 13 taken: approval after C, before push.
- 14 taken: row 9 set membership plus sum.
- 15 taken (low): clash list checked.
Owner: agreed 21-12, values f7b0ede0, main aae817d87

## Decisions
Owner Q&A 21-12: PRs that add or change a test wait during the move, then rebase; part B is one Codex job that ends after the dry-run print, reviewed by the orchestrator and the owner, then a second run does the `git mv`; the owner approves the new `testGlob` per lane (`approve lanes`) after the C commit and before the one push (a later glob change voids it); `test/hooks/` (2 tests) moves into `test/unit/`.

## Status
Draft 21-12, revised after the critic (round 3). Owner answers 21-12 (recommended taken): parts A-C one move PR; hooks to unit; #869 a note only; #709 left out. Build items: 8 (A 2, B 1, C 2, D 2, E 1). Not built.

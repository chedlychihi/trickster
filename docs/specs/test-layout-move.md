<!-- template: spec v4 -->
# Feature spec: test suite clean-up, the remaining work (story #64, #1135)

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
| What | Paths |
|---|---|
| The move: lane folders and the old places (new guard tests included) | `test/docs/**`, `test/dashboard/**`, `test/codex/**`, `test/workflow-gaps/**`, `test/story/**`, `test/ship/**`, `test/merge/**`, `test/install/**`, `test/lib/**`, `test/unit/**`, `test/journeys/**`, `test/tools/**`, `test/hooks/**`, `test/*.test.js` |
| Module budget: the dependency stop and the red replay load only when used, because check.modules was red on main | `scripts/lanes/check.js` |
| Paths and test names after the move: dashboard-src board | `dashboard-src/board/Board.jsx` |
| Paths and test names after the move: docs specs | `docs/specs/test-layout-move.md` |
| Paths and test names after the move: hooks band | `hooks/band/band.test.tsx`, `hooks/band/draw.mjs`, `hooks/band/rows.mjs` |
| Paths and test names after the move: top level | `package.json`, `trickster.config.json` |
| Paths and test names after the move: scripts audit | `scripts/audit/baseline.js`, `scripts/audit/doc-lines.js`, `scripts/audit/doc-sizes.js`, `scripts/audit/doc-templates.js`, `scripts/audit/docs-hygiene.js`, `scripts/audit/near-copies.js`, `scripts/audit/run.js`, `scripts/audit/smells.js` |
| Paths and test names after the move: scripts checks | `scripts/checks/setup.js`, `scripts/checks/tool-facts.js` |
| Paths and test names after the move: scripts codex | `scripts/codex/partial.js` |
| Paths and test names after the move: scripts hooks | `scripts/hooks/agent-gates.js`, `scripts/hooks/agents-status-recover.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/chat-titles.js`, `scripts/hooks/checkpoint.js`, `scripts/hooks/context-size.js`, `scripts/hooks/fact-guard.js`, `scripts/hooks/guided-collab.js`, `scripts/hooks/known-errors.js`, `scripts/hooks/lane-ok-chat.js`, `scripts/hooks/look-ok-chat.js`, `scripts/hooks/pr-format.js`, `scripts/hooks/review-gate.js`, `scripts/hooks/review-reads.js`, `scripts/hooks/review-settle.js`, `scripts/hooks/setup-check.js`, `scripts/hooks/setup-runner.js`, `scripts/hooks/shell-gates.js`, `scripts/hooks/story-state.js`, `scripts/hooks/trust-guard.js`, `scripts/hooks/verdict-head.js`, `scripts/hooks/welcome.js` |
| Paths and test names after the move: scripts install | `scripts/install/analyse.js`, `scripts/install/backup.js`, `scripts/install/latest.js`, `scripts/install/plugin-update.js`, `scripts/install/repo-state.js`, `scripts/install/rtk-fetch.js`, `scripts/install/rtk-hook.js`, `scripts/install/rtk-step.js`, `scripts/install/setup.js`, `scripts/install/shim-run.js`, `scripts/install/shim.js`, `scripts/install/source.js`, `scripts/install/suggested.js`, `scripts/install/update.js` |
| Paths and test names after the move: scripts lanes | `scripts/lanes/approve-cli.js`, `scripts/lanes/base-worktree.js`, `scripts/lanes/file-times.js`, `scripts/lanes/lanes-cli.js`, `scripts/lanes/log-writer.js`, `scripts/lanes/schedule.js`, `scripts/lanes/screenshots.js`, `scripts/lanes/slowest.js`, `scripts/lanes/unapproved.js`, `scripts/lanes/version-proof.js` |
| Paths and test names after the move: scripts lib | `scripts/lib/agent-runs.js`, `scripts/lib/artifacts.js`, `scripts/lib/away-back.js`, `scripts/lib/background.js`, `scripts/lib/branches.js`, `scripts/lib/browser-steps.js`, `scripts/lib/browser.js`, `scripts/lib/check-runs.js`, `scripts/lib/config-ci.js`, `scripts/lib/config-handoff.js`, `scripts/lib/config-learn.js`, `scripts/lib/config-merge.js`, `scripts/lib/config-pages.js`, `scripts/lib/config-planner.js`, `scripts/lib/config-router.js`, `scripts/lib/config-tools.js`, `scripts/lib/config.js`, `scripts/lib/coordinator.js`, `scripts/lib/dev-version.js`, `scripts/lib/gh.js`, `scripts/lib/git-hooks.js`, `scripts/lib/known-errors-config.js`, `scripts/lib/main-checkout.js`, `scripts/lib/migrations.js`, `scripts/lib/not-the-user.js`, `scripts/lib/overrides.js`, `scripts/lib/own-temp.js`, `scripts/lib/parent-watch.js`, `scripts/lib/priority.js`, `scripts/lib/retention.js`, `scripts/lib/settings-deny.js`, `scripts/lib/source.js`, `scripts/lib/stale.js`, `scripts/lib/story-id.js`, `scripts/lib/switches.js`, `scripts/lib/transcript.js`, `scripts/lib/traps.js`, `scripts/lib/usage-limit.js`, `scripts/lib/workflow-mode.js` |
| Paths and test names after the move: scripts map | `scripts/map/answers.js` |
| Paths and test names after the move: scripts ship | `scripts/ship/approval-carry.js`, `scripts/ship/auto-merge.js`, `scripts/ship/auto-ship.js`, `scripts/ship/base-sync.js`, `scripts/ship/behind-ok.js`, `scripts/ship/bring-in.js`, `scripts/ship/dev-release.js`, `scripts/ship/look-gate.js`, `scripts/ship/merge-gate.js`, `scripts/ship/pr-checks.js`, `scripts/ship/train-github-own.js`, `scripts/ship/train-github.js`, `scripts/ship/train.js` |
| Paths and test names after the move: scripts story | `scripts/story/agent-pulse.js`, `scripts/story/batch.js`, `scripts/story/call-log.js`, `scripts/story/cards.js`, `scripts/story/changes.js`, `scripts/story/check-invariants.js`, `scripts/story/check-story.js`, `scripts/story/checkpoint.js`, `scripts/story/cleanup-kinds.js`, `scripts/story/cleanup.js`, `scripts/story/cli-cards.js`, `scripts/story/cli-more.js`, `scripts/story/cli-moves.js`, `scripts/story/cli-status.js`, `scripts/story/cli.js`, `scripts/story/clone.js`, `scripts/story/cloud.js`, `scripts/story/copies-log.js`, `scripts/story/copies.js`, `scripts/story/design-probe.js`, `scripts/story/draft-read.js`, `scripts/story/estimates.js`, `scripts/story/extras.js`, `scripts/story/fact-check.js`, `scripts/story/fact-lines.js`, `scripts/story/facts.js`, `scripts/story/first-use.js`, `scripts/story/goal-steps.js`, `scripts/story/handoffs.js`, `scripts/story/history.js`, `scripts/story/learn-apply.js`, `scripts/story/learn-messages.js`, `scripts/story/learn.js`, `scripts/story/lessons.js`, `scripts/story/links.js`, `scripts/story/list-notes.js`, `scripts/story/log-types.js`, `scripts/story/memory.js`, `scripts/story/migrate-steps.js`, `scripts/story/migrate-types.js`, `scripts/story/moves.js`, `scripts/story/needs-you.js`, `scripts/story/next-list.js`, `scripts/story/next.js`, `scripts/story/orchestrate.js`, `scripts/story/overlap.js`, `scripts/story/owner-ideas.js`, `scripts/story/parent-repair.js`, `scripts/story/pictures.js`, `scripts/story/plan-computed.js`, `scripts/story/planner.js`, `scripts/story/print.js`, `scripts/story/probe-section.js`, `scripts/story/ready-check.js`, `scripts/story/related.js`, `scripts/story/reopen.js`, `scripts/story/restore.js`, `scripts/story/retro-lenses.js`, `scripts/story/retro-log.js`, `scripts/story/retro-record.js`, `scripts/story/retro.js`, `scripts/story/round-cap.js`, `scripts/story/route.js`, `scripts/story/rules.js`, `scripts/story/shared-branch.js`, `scripts/story/short.js`, `scripts/story/spec-parts.js`, `scripts/story/specs.js`, `scripts/story/stages.js`, `scripts/story/status-print.js`, `scripts/story/status-state.js`, `scripts/story/status.js`, `scripts/story/steps.js`, `scripts/story/store.js`, `scripts/story/stories.js`, `scripts/story/sweep-apply.js`, `scripts/story/sweep.js`, `scripts/story/sync.js`, `scripts/story/text.js`, `scripts/story/tracks.js`, `scripts/story/typed-set.js`, `scripts/story/upkeep.js`, `scripts/story/verdict.js`, `scripts/story/view.js`, `scripts/story/waits.js`, `scripts/story/watcher.js`, `scripts/story/workflow-lines.js`, `scripts/story/worktree-below.js`, `scripts/story/worktree-do.js`, `scripts/story/worktree-rule.js`, `scripts/story/worktrees.js` |
| Paths and test names after the move: test helpers | `test/helpers/agent-pulse.js`, `test/helpers/band-view.js`, `test/helpers/carry-merge.js`, `test/helpers/cause-lane.js`, `test/helpers/checked-waits.js`, `test/helpers/checkpoint.js`, `test/helpers/ci-clock.js`, `test/helpers/ci-faked.js`, `test/helpers/ci-hosted.js`, `test/helpers/dev-pin.js`, `test/helpers/fact-refusals.js`, `test/helpers/facts-kept.js`, `test/helpers/fake-gh-draft.js`, `test/helpers/fixture-budget.js`, `test/helpers/gate-lane.js`, `test/helpers/git-flags.js`, `test/helpers/guardrails.js`, `test/helpers/lane-reuse.js`, `test/helpers/learn.js`, `test/helpers/legacy-phase3-1.js`, `test/helpers/legacy-phase3-2.js`, `test/helpers/legacy-phase3-3.js`, `test/helpers/legacy-phase3-4.js`, `test/helpers/mechanical.js`, `test/helpers/neutral.js`, `test/helpers/node-app.js`, `test/helpers/one-check.js`, `test/helpers/outside.js`, `test/helpers/plan-world.js`, `test/helpers/planner-specs.js`, `test/helpers/profile.js`, `test/helpers/replay-red.js`, `test/helpers/retro-intake.js`, `test/helpers/review-gate.js`, `test/helpers/review-hook.js`, `test/helpers/rtk-setup.js`, `test/helpers/rtk-step.js`, `test/helpers/session-settings.js`, `test/helpers/source-five-calls.js`, `test/helpers/story-mgmt.js`, `test/helpers/switch.js`, `test/helpers/ui-project.js`, `test/helpers/version-only.js`, `test/helpers/workflow-map.js` |

Lanes: all of them for the move, each run cold once. Parts D and E are separate PRs and declare their own files.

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

## In flight
#1135 merges first; #830, #934 and #1150 take it in from main.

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

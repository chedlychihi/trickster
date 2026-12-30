<!-- template: spec -->
# Reviews get simpler: open steps and old tests

Part of `reviews-simpler.md`.

## The open steps of the story

| Step | On current main | Do, part |
|---|---|---|
| 1 record a result (#1480) | no reproduction; lens refusals go | A; rest to Inbox |
| 2 report asks only its job (#1479) | known cases: probe line, step 13 | C, G |
| 3 open questions stay open (#1419) | not verified, title only | reproduce and fix, else Inbox; F |
| 4 `answered()` takes any answer (#1449) | within the stated limit of #1406 | drop |
| 5 unread time passes (#1450) | true: `spec-agree.js` passes NaN | `at >= read`; F |
| 8 approval before green (#1229) | `merge.js:91-92` settles a held approval and throws without one, before the CI wait | drop: the change would make `merge --auto` refuse where it waits; the merge still waits |
| 10 security reading list (#1459) | true: `SECOND` lacks `steps*.js` | it takes in every `GATE_FILES` entry and every `scripts/story/steps*.js`; F |
| 11 wrong story number (#1486) | moving a verdict is new | Inbox |
| 12 hand-off in review copy (#1500) | true: both reviewer texts ask it | drop it, the hook saves the report; G |
| 13 green check for a part (#1509) | true: later parts' tests are red | commit a part's tests when it starts; G |
| 14 risky by what it does (#1428) | reversed by you 29-12 | drop |
| 16 half instructions (#1238) | hotfix says `gh pr create`, "phase 5"; `PARTIAL`, `NEEDS_CONTEXT` unrouted | hotfix steps, a line per status; G |
| 17 cap after approval | true: only a merge closes it | the user said yes 29-12; closed as no ruling, so the round count is not reset; H |
| 18 finding keeps its file | true: `verdict-lows.js` passes none | `files`, `gap` to `Inbox.idea`; H |

| Note | Root cause | Smallest fix (part E) |
|---|---|---|
| Approval before the builder's report is lost | `sinceBuilt` cuts by line order | an earlier yes counts for a built line only if no earlier built line names that commit, and its commit is or holds the built one (`contains`, as `partState`) |
| Approval before the PR fact stays held | `ship.js` writes the fact, settles nothing | settle the head after it |
| One build of several parts ticks one | built line takes one part | `part=A,B` on one line; one approval ticks each |
| Numbered parts are refused | two readers: `old-parts.js` letters, `spec-parts.js` any word | one reader in `spec-parts.js` |

## Feedback issues (read 29-12)

| Issue | Concern | Settled |
|---|---|---|
| #750, #671 point 3 | a small finding loses its place, has no date | step 18 (the date partly) |
| #648 item 11 | the cap question outlives its answer | step 17 |
| the other 11 | none here (openings read) | no |

## Old tests

| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/refinement-round.test.js` | drop | the second read is gone | B |
| `test/unit/design-probe-config.test.js` | drop | the `kinds` key is gone | C |
| `test/codex/codex-job-kinds.test.js` | keep | proves a saved `codexPromptPaths` is ignored | B |
| `test/unit/stale-specs.test.js` | update | no `warn` | B |
| `test/unit/stale-specs-more.test.js` | update | no `warn` | B |
| `test/unit/spec-use-cases.test.js` | update | no `warn` | B |
| `test/unit/spec-use-cases-card.test.js` | update | no `warn` | B |
| `test/docs/spec-ready-docs.test.js` | update | no `Pass: builder` text | G |
| `test/story/gaps-23-12-ready.test.js` | update | no `Pass: builder` line | B |
| `test/story/guardrails-answers.test.js` | update | the question closes by itself | H |
| `test/story/guardrails-rounds.test.js` | update | no `fixRounds` key | C |
| `test/story/phase4-tests-first.test.js` | update | C: no card or start refusal (lines 76-160), commit order stays; G: no module agent (line 199) | C, G |
| `test/story/phase4-tiny-route.test.js` | update | no card refusal | C |
| `test/story/work-router.test.js` | update | lens rules test (lines 153-168) goes; round tests stay | G |
| `test/story/agents-per-profile.test.js` | update | no lens lines | A |
| `test/story/open-steps.test.js` | update | no lens lines | A |
| `test/story/watch-green-once.test.js` | update | no lens lines | A |
| `test/story/gaps-run-22-12-loops.test.js` | update | no lens lines | A |
| `test/story/gaps-run-22-12-starts.test.js` | update | no lens lines | A |
| `test/story/gaps-run-22-12-unattended.test.js` | update | no lens lines | A |
| `test/story/push-first.test.js` | update | no lens lines | A |
| `test/story/review-notes.test.js` | update | no lens lines | A |
| `test/story/reviewers-once.test.js` | update | no lens lines | A |
| `test/story/watch-alive.test.js` | update | no lens lines | A |
| `test/story/facts-kept.test.js` | update | no lens lines | A |
| `test/ship/verdict-head-local.test.js` | update | no lens lines | A |
| `test/unit/workflow-map-events.test.js` | update | no lens lines | A |
| `test/unit/design-probe-followup.test.js` | update | no `--probe` | C |
| `test/unit/design-probe-text.test.js` | update | no `--probe` | C |
| `test/dashboard/status-handoff-folder.test.js` | update | no module agent | G |
| `test/docs/phase4b-docs-targets.test.js` | update | no module agent | G |
| `test/docs/phase4b-docs.test.js` | update | no module agent | G |
| `test/docs/switch-part-f.test.js` | update | no module agent | G |
| `test/unit/agents-band-rules.test.js` | keep | old runs of the role are still shown | G |
| `test/unit/agents-per-profile.test.js` | update | role gone | G |
| `test/unit/cost-time.test.js` | keep | old runs still count as review | G |
| `test/unit/workflow-map.test.js` | update | role gone from the map | G |
| `test/story/design-polish.test.js` | keep | UX lenses are not lens reviews | A |
| `test/unit/ready-sets-rules.test.js` | update | gone keys leave the sets | B |
| `test/unit/work-profiles.test.js` | update | gone keys leave the defaults | B |
| `test/unit/typed-setting-base.test.js` | update | use another looser key | B |
| `test/unit/typed-setting-chat.test.js` | update | use other knobs | B |
| `test/story/ready-check.test.js` | update | no `warn` | B |
| `test/story/spec-ready-journeys.test.js` | update | no `warn`, no `refinement` | B |
| `test/story/spec-ready-light.test.js` | update | no `warn` | B |
| `test/story/idea-joins-story.test.js` | update | no `warn` | B |
| `test/story/spec-ready-facts.test.js` | keep | `specReady` there is the function | B |
| `test/story/hook-questions.test.js` | keep | `fixRounds` there is an argument | C |
| `test/ship/approval-carry-merge.test.js` | keep | `fixRounds` there is an argument | C |
| `test/lib/ready-sets.test.js` | update | no `refinement` knob | B |

## Spec values

- In `reviews-simpler.md`.

## Test plan

- In `reviews-simpler.md`.

## Status

- Draft; no test run.

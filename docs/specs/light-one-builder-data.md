<!-- template: spec -->
# Light and the extra place: refusals, places, old tests (#1078)

Belongs to `light-one-builder.md`.

## Spec values
In `light-one-builder.md`.

## Refusals
| When | Line |
|---|---|
| A card saved `--for codex` and Codex can take it | `#<id> is saved for Codex and its place is free: trickster codex run <id>.` |
| All places a builder may use are taken | `<n> builder places are taken: <job> (no sign for <m> min; free at <hh:mm> if it stays silent). Start it when one is done.` |
| The same with `codex` | the line above + `The extra place takes Codex only (work.profiles.<p>.extraPlace).` |
| Codex run with `off` | `The extra place is off (work.profiles.<p>.extraPlace): no Codex job starts; give #<id> to a builder.` |
| Codex run while the extra builder runs | `The extra place is taken by a builder: <job> (no sign for <m> min; free at <hh:mm> if it stays silent). Start it when one is done.` |

- Any other card that passes while Codex's place is free gets the note `Codex could take this`.
- The idle line adds `Idle slot: #<id> is ready for Codex` when the extra place is free and a ready story's card is saved for Codex.

## Per place
The numbers live once, in `DEFAULTS`. The sentence on Light and on the places lives in `skills/orchestrate/modes.md`; other texts repeat neither.
"No builder agent" means `builders` 0 and `extraPlace` not `codex-else-builder`: one function, asked wherever the answer matters.

| Place | Becomes |
|---|---|
| `lib/config-work.js` | light `builders` 1; knob `extraPlace` with value 4's defaults; value 7's reading of a saved number |
| `hooks/agent-slots.js` | counts builder and ci-fixer together, then the extra place; the card rule; today's Light refusal only where no builder agent |
| `codex/jobs.js:run` | reserves the place, records a refused or failed start, checks the extra place beside the running-job check |
| `story/planner.js:idleLines`, `story/orchestrate.js:202` | the same count as the start |
| `settings/ready-table.js`, `ready.js:119,184-190` | the two questions and the real number |
| `checks/tool-facts.js:light` | records `tests-written` and `built` only where no builder agent (not by the Light name) |
| `ship/auto-ship.js`, `story/watch-results.js`, `story/open-steps.js:75` | ask the same function |
| `story/workflow-map-events.js` | its `LIGHT` list applies where no builder agent, not at `builders` 0 alone |
| `story/workflow-map-kinds.js`, `workflow-map-steps.js:23-24` | the profile lines; `extraPlace` among the settings |
| `skills/orchestrate/modes.md` | the model in one place; Light: 1 builder, plus Codex; the hotfix exception; "Codex jobs at low priority"; no longer than today |
| `skills/orchestrate/SKILL.md:8`, `notice.md:5,7,12,45`, `plan.md:43` | no Light exception, no number; `notice.md:7` names both knobs |
| `skills/where`, `feature-build:52`, `ship-a-branch:9`, `ci-failure:45`, `codex`, `docs/rules/team-playbook.md:54` | no "outside Light", no "main conversation builds" |
| `rules/feature-spec.md:47` | "Where no builder agent runs ..."; no net growth |
| `docs/specs/work-profiles.md`, `agents-per-profile.md` values 5 and 6, `spec-ready.md:84` | one line each: replaced by this spec |
| `docs/changes/1078-light-one-builder.md` | new change note |

Unchanged: `lib/heavy-slot.js` (a Light session runs one heavy job), `hooks/built-gate.js:46` (Light asks no After picture at the builder's stop), `lib/workflow-mode.js` night handling, one Codex job per project.
None found in `README.md`, `docs/onboarding.md` or the session start texts.
Running agents finish; the new count applies to the next start.

## Test plan
| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/work-profiles.test.js` | update | the defaults table; `extraPlace` | A, B |
| `test/unit/agents-per-profile.test.js`, `test/story/agents-per-profile.test.js` | update | Light's builder; places and lines | A, B |
| `test/story/story-facts-by-check.test.js` | update | its project has no builder agent | A |
| `test/unit/workflow-map-events.test.js` | update | "no builder agent", not `builders` 0 alone | A |
| `test/unit/workflow-self-fixes.test.js` | update | the notice no longer says "outside Light" | C |
| `test/install/setup-asks.test.js` | update | the settings words and the number at once | C |
| `test/lib/ready-sets.test.js`, `test/unit/ready-sets-rules.test.js`, `test/story/ready-list.test.js` | update | the two questions and words | C |
| `test/unit/work-profiles-cap.test.js`, `test/ship/next-step-local.test.js` | update | comments and names on Light | A |
| `test/codex/codex-job-kinds.test.js`, `test/ship/ship-gates.test.js`, `test/story/review-release.test.js`, `test/story/spec-ready-light.test.js`, `test/story/workflow-map.test.js` | keep | run them: a start or ship may now count differently | B |

## Status
In `light-one-builder.md`.

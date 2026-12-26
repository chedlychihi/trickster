<!-- template: spec -->
# Light and the extra place: counting, settings, refusals, old tests (#1078)

Belongs to `light-one-builder.md`.

## Spec values
In `light-one-builder.md`.

## Counting the places
| Start | Place | Rule |
|---|---|---|
| `trickster:builder`, first build or fix round | builder | counts while its entry is live (as today: 30 minutes without a sign frees it) |
| `trickster:ci-fixer` | builder | counts, never refused by the places; still one per story (as today). In Light it takes the only builder place |
| A resumed agent, or a message to one | builder | never refused, but counts (as today) |
| A Codex run | extra | its reservation (value 11); collect and a Codex review take no place |
| test-writer, reviewers, pr-shipper, spec agents (#1415's preparing agent too) | none | their own numbers, as today |

- The extra place holds one taker: a Codex job, or one builder over `builders`. Cloud agents count nowhere, as today.
- A builder start passes while builder places in use are below `builders`.
- At `builders` it passes only with `codex-else-builder` and the extra place free.
- With `codex-else-builder`, builder places in use over `builders` take the extra place, however they got there (a ci-fixer too).
- Codex can take a story: Codex on, `extraPlace` not `off`, the extra place free, and the story's latest Codex job not red and no `codex-refused` since the card was saved. The card rule (value 10) is checked before the count, also when a builder place is free. A story whose Codex job was collected passes: its fix rounds go to a builder.
- A refused start saves no job today (`codex/jobs.js:run` throws). For value 10's four cases it now records `codex-refused` on the story.
- A new card save ends it: the fact counts only when newer than the card's `at`. `codex-red` is not reused (it shows `check red`).
- A builder place frees by value 13's earliest time. `quietMinutes` 0 reads as 10, as today.
- A Codex run is refused with `off`, while a Codex job runs (as today), or with `codex-else-builder` while the extra builder runs.
- The reservation sits in its own small file beside `agents-active.json`, so no reader of that list changes.
- Both starts check and write under the lock of the running agents' list, so two at once get one place.

## Who takes this card
One function, in `hooks/agent-slots.js`, asked by the start hook, `can-start`, the call line (`steps-plan.js:textOf`, row `card-saved`) and the idle line.

| Card | Answer |
|---|---|
| `--for codex`, Codex can take it | `trickster codex run <id>`; a builder start is refused |
| `--for codex`, still needs its `tests-written` fact | the line names the test-writer |
| `--for codex`, Codex cannot take it | a builder |
| `--for builder` | a builder, never `codex run` |
| `--for either` | a builder (`codex run` is allowed); with Codex's place free, the note `Codex could take this` |

## In /trickster:settings
The questions come from `settings/ready-table.js`; `skills/settings/SKILL.md` keeps no copy.

| Question | Answers |
|---|---|
| `How many stories may be built at the same time?` (the `pace` question, reworded) | as today |
| `May one more be built beside them?` (new, id `extraPlace`, topic pace) | `Yes, by Codex or one more agent`, `Only by Codex`, `No` |

- With Codex not on, the second question adds: `Codex is not on here: "Only by Codex" leaves the place empty.`
- `extraPlace` changes only the profile in use, and is refused in Light and Night like `pace`; a typed `set work.profiles.light.extraPlace` still works.
- The set lines state the real number at once: 2 builders with `codex-else-builder` is 3; with `codex` it is 3 with Codex on, else 2; with `off` it is 2.
- `careful` sets `codex` (question 2).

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
| `lib/config-work.js`, `lib/settings.js` | light `builders` 1; knob `extraPlace` with value 4's defaults; value 7's reading, by a `buildersSet` marker like `storiesSet` |
| `hooks/agent-slots.js` | counts builder and ci-fixer together, then the extra place; the card rule; today's Light refusal only where no builder agent; the free times; "who takes this card" |
| `hooks/start-list.js:canStart`, `story/steps-plan.js:textOf` | ask the same function |
| `story/facts.js` | kind `codex-refused` |
| `codex/jobs.js:run` | reserves the place, records `codex-refused` (value 10's four), checks the extra place beside the running-job check |
| `story/planner.js:idleLines`, `story/orchestrate.js:202` | the same count as the start; no Away cap at 1 |
| `settings/ready-table.js`, `ready.js:119,184-190` | the two questions and the real number; writes `extraPlace` whenever it writes `builders` (the choice in force, else the answer) |
| `checks/tool-facts.js:light` | records `tests-written` and `built` only where no builder agent (not by the Light name) |
| `ship/ship.js` | records `built` for a head `hotfixOf` accepts that has none |
| `ship/auto-ship.js`, `story/watch-results.js`, `story/open-steps.js:75` | ask the same function |
| `story/workflow-map-events.js` | its `LIGHT` list applies where no builder agent, not at `builders` 0 alone |
| `story/workflow-map-kinds.js`, `workflow-map-steps.js:23-24` | the profile lines; `extraPlace` among the settings |
| `skills/orchestrate/modes.md` | the model in one place; Light: 1 builder, plus Codex; the hotfix rule (places full); "next specs" on its own line (#1415's); a ci-fixer takes Light's builder place; "Codex jobs at low priority"; no longer than today |
| `skills/orchestrate/SKILL.md:8`, `notice.md:5,7,12,45`, `plan.md:43` | no Light exception, no number; `notice.md:7` names both knobs |
| `skills/where`, `feature-build:52`, `ship-a-branch:9`, `ci-failure:45`, `codex`, `docs/rules/team-playbook.md:54` | no "outside Light", no "main conversation builds" |
| `rules/feature-spec.md:47` | "Where no builder agent runs ..."; no net growth |
| `docs/specs/work-profiles.md`, `agents-per-profile.md` values 5 and 6, `spec-ready.md:84` | one line each: replaced by this spec |
| `docs/changes/1078-light-one-builder.md` | new change note |

Unchanged: `lib/heavy-slot.js` (a Light session runs one heavy job), `hooks/built-gate.js:46` (Light asks no After picture at the builder's stop), `lib/workflow-mode.js` night handling, one Codex job per project.
None found in `README.md`, `docs/onboarding.md` or the session start texts.
Running agents finish; the new count applies to the next start.

## Files and callers
- `workflow-mode.js:profileOf` → agent-slots, codex jobs and kinds, orchestrate, auto-ship, open-steps.
- `agent-slots.js:take` ← `hooks/agents-status.js`; `wouldTake`, `placeFor` ← `start-list.js:canStart`, `steps-plan.js`.
- `steps-plan.js:textOf` ← `callLines` (`trickster next`, session start).
- `tool-facts.js` ← `lanes/check.js` (which ship runs); `codex/jobs.js:run` ← `codex/cli.js`.
- `story/facts.js:KINDS` gets `codex-refused`.
- `story/workflow-map-events.js:rowsOf` ← `open-steps.js` (builds its snapshot).

## Test plan
| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/work-profiles.test.js` | update | the defaults table; `extraPlace` | 1, 6 |
| `test/unit/agents-per-profile.test.js`, `test/story/agents-per-profile.test.js` | update | Light's builder; places and lines | 3, 6 |
| `test/story/story-facts-by-check.test.js` | update | its project has no builder agent | 2 |
| `test/unit/workflow-map-events.test.js` | update | "no builder agent", not `builders` 0 alone | 2 |
| `test/unit/workflow-self-fixes.test.js` | update | the notice no longer says "outside Light" | 7 |
| `test/install/setup-asks.test.js` | update | the settings words and the number at once | 7 |
| `test/lib/ready-sets.test.js`, `test/unit/ready-sets-rules.test.js`, `test/story/ready-list.test.js` | update | the two questions and words | 7 |
| `test/unit/work-profiles-cap.test.js`, `test/ship/next-step-local.test.js` | update | comments and names on Light | 6 |
| `test/codex/codex-job-kinds.test.js`, `test/ship/ship-gates.test.js`, `test/story/review-release.test.js`, `test/story/workflow-map.test.js` | keep | run them: a start or ship may now count differently | 3 |
| `test/story/spec-ready-light.test.js` | update | red with Light at 1 (the builder's read ran it): its project has no builder agent | 6 |
| `test/story/start-list.test.js` | update | the pinned `builder runs: #2` line (read) | 3 |
| `test/story/story-list-safety-rules.test.js` | update | the idle lines pinned for Light 0 and Away 1 (read) | 3, 6 |

## Status
In `light-one-builder.md`.

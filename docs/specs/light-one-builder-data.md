<!-- template: spec -->
# Light and the Codex place: counting, refusals, old tests (#1078)

Belongs to `light-one-builder.md`.

## Spec values
In `light-one-builder.md`.

## Counting the places
| Start | Place | Rule |
|---|---|---|
| `trickster:builder`, first build or fix round | builder | counts while its entry is live (as today: 30 minutes without a sign frees it) |
| `trickster:ci-fixer` | builder | counts, never refused by the places; still one per story (as today). In Light it takes the only builder place |
| A resumed agent, or a message to one | builder | never refused, but counts (as today) |
| A Codex run | Codex | one running job per project; running while its `runnerPid` lives (`pidAlive`, `scripts/lib/parent-watch.js`) and it is younger than its timeout plus 10 minutes. `codex/jobs.js:run` keeps its own exact check (`runs`: pid and start time). Collect and a Codex review take no place |
| test-writer, reviewers, pr-shipper, spec agents (#1415's preparing agent too) | none | their own numbers, as today |

- A builder start passes while builder places in use are below `builders`. Cloud agents count nowhere, as today.
- Checked first, for any card: this story's own job runs, or is `done` and not collected. Nobody takes the story (Refusals).
- The card rule is for the first build only: a story with a `built` fact, or an `agent-started` fact of role `builder` newer than the card's save, goes to a builder.
- Codex can take a story: first build; Codex on; no Codex job running; and no job of this story and no `codex-refused` newer than the card's save. So a crashed job of this story leaves it to a builder.
- A job saves its `timeoutMinutes` (new field: `--timeout-minutes` can raise it); a job without it uses `codex.timeoutMinutes`, else 45.
- The card rule and the own-job check (value 8) come before the count, also when a builder place is free.
- A refused start saves no job today (`codex/jobs.js:run` throws). For value 8's four cases it now records `codex-refused` on the story.
- A new card save ends it: the fact counts only when newer than the card's `at`. `codex-red` is not reused (it shows `check red`).
- A builder place frees by value 10's earliest time. `quietMinutes` 0 reads as 10, as today.
- A job is saved only after its clone (`codex/jobs.js:run`): until then a second card saved for Codex is still sent to Codex, and that run is refused by `codex.lock` (not tried).

## Who takes this card
One function, in `hooks/agent-slots.js`, asked by the start hook, `can-start`, the call line (`steps-plan.js:textOf`, row `card-saved`) and the idle line.

| Card | Answer |
|---|---|
| Any, this story's job running or not collected | nobody; the line says wait, or collect |
| Any, not a first build | a builder |
| `--for codex`, Codex can take it | `trickster codex run <id>`; a builder start is refused |
| `--for codex`, still needs its `tests-written` fact | the line names the test-writer |
| `--for codex`, Codex cannot take it | a builder |
| `--for builder` | a builder, never `codex run` |
| `--for either` | a builder (`codex run` is allowed); with Codex free, the note `Codex could take this`; builder places full and Codex free: the line `trickster codex run <id>` |

Choosing `--for`: with Codex on and free, the conversation saves the next card, then asks `trickster codex kind <id>` (it reads the saved card). On `takes`, it saves that card `--for codex`.

## Refusals
| When | Line |
|---|---|
| A builder start, this story's job runs | `#<id> is being built by Codex: wait for it.` |
| A builder start, this story's job is not collected | `#<id> has a Codex job to collect: trickster codex collect <id>.` |
| A card saved `--for codex` and Codex can take it | `#<id> is saved for Codex and Codex is free: trickster codex run <id>.` |
| All builder places are taken | `<n> builder places are taken: <job> (no sign for <m> min; free at <hh:mm> if it stays silent). Start it when one is done.` |
| `builders` 0 | today's line, unchanged |
| A second Codex job | today's line, unchanged |

- Any other card that passes while Codex is free gets the note `Codex could take this`.
- The idle line adds `Idle slot: #<id> is ready for Codex` when Codex is free and a ready story's card is saved for Codex.

## Per place
The numbers live once, in `DEFAULTS`. The sentence on Light and on the places lives in `skills/orchestrate/modes.md`; other texts repeat neither.

| Place | Becomes |
|---|---|
| `lib/config-work.js` | light `builders` 1 |
| `hooks/agent-slots.js` | counts builder and ci-fixer together; the card rule; the free times; "who takes this card" |
| `hooks/start-list.js:canStart`, `story/steps-plan.js:textOf` | ask the same function |
| `story/facts.js` | kind `codex-refused` |
| `codex/jobs.js:run` | records `codex-refused` (value 8's four); saves `timeoutMinutes` on the job |
| `skills/orchestrate/job-card.md` | the one home of: Codex on and free, kind `takes`, save `--for codex` |
| `story/planner.js:idleLines`, `story/orchestrate.js:202` | the same count as the start; no Away cap at 1 |
| `checks/tool-facts.js:light` | records only in Light with `builders` 0 (today: Light alone) |
| `ship/ship.js` | records `built` for a head `hotfixOf` accepts that has none |
| `story/workflow-map-kinds.js` | the profile lines |
| `skills/orchestrate/modes.md` | the model in one place; Light: 1 builder, plus Codex; the hotfix rule (places full); "next specs" on its own line (#1415's); a ci-fixer takes Light's builder place; "Codex jobs at low priority"; no longer than today |
| `skills/orchestrate/SKILL.md:8`, `notice.md:5,7,12,45`, `plan.md:43` | no Light exception, no number |
| `skills/where`, `feature-build:52`, `ship-a-branch:9`, `ci-failure:45`, `codex`, `docs/rules/team-playbook.md:54` | no "outside Light", no "main conversation builds" |
| `rules/feature-spec.md:47` | "Where no builder agent runs ..."; no net growth |
| `docs/specs/work-profiles.md`, `agents-per-profile.md` values 5 and 6, `spec-ready.md:84` | one line each: replaced by this spec |
| `docs/changes/1078-light-one-builder.md` | new change note |

Unchanged: `ship/auto-ship.js`, `story/watch-results.js`, `story/open-steps.js`, `story/workflow-map-events.js` (all ask `builders` 0), `settings/`, `lib/settings.js`, `lib/heavy-slot.js` (a Light session runs one heavy job), `hooks/built-gate.js:46` (Light asks no After picture at the builder's stop), `lib/workflow-mode.js` night handling.
None found in `README.md`, `docs/onboarding.md` or the session start texts.
Running agents finish; the new count applies to the next start.

## Files and callers
- `workflow-mode.js:profileOf` → agent-slots, codex jobs and kinds, orchestrate, auto-ship, open-steps.
- `agent-slots.js:take` ← `hooks/agents-status.js`; `wouldTake`, `placeFor` ← `start-list.js:canStart`, `steps-plan.js`.
- `steps-plan.js:textOf` ← `callLines` (`trickster next`, session start).
- `tool-facts.js` ← `lanes/check.js` (which ship runs); `codex/jobs.js:run` ← `codex/cli.js`.
- `story/facts.js:KINDS` gets `codex-refused`.

## Test plan
| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/work-profiles.test.js` | update | the defaults table | 3 |
| `test/unit/agents-per-profile.test.js`, `test/story/agents-per-profile.test.js` | update | Light's builder; places and lines | 1, 3 |
| `test/story/story-facts-by-check.test.js` | update | its project sets `builders` 0 | 3 |
| `test/unit/workflow-self-fixes.test.js` | update | the notice no longer says "outside Light" | 4 |
| `test/unit/work-profiles-cap.test.js`, `test/ship/next-step-local.test.js` | update | comments and names on Light | 3 |
| `test/codex/codex-job-kinds.test.js`, `test/ship/ship-gates.test.js`, `test/story/review-release.test.js`, `test/story/workflow-map.test.js`, `test/unit/workflow-map-events.test.js`, `test/install/setup-asks.test.js`, `test/lib/ready-sets.test.js` | keep | run them: a start, ship or Light default may now read differently | 1, 3 |
| `test/story/spec-ready-light.test.js` | update | red with Light at 1 (the builder's read ran it): its project sets `builders` 0 | 3 |
| `test/story/start-list.test.js` | update | the pinned `builder runs: #2` line (read) | 1 |
| `test/story/story-list-safety-rules.test.js` | update | the idle lines pinned for Light 0 and Away 1 (read) | 1, 3 |

## Status
In `light-one-builder.md`.

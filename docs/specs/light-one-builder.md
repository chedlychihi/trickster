<!-- template: spec v4 -->
# Builder places and one extra place, in every mode (#1078)

Feature: each work profile has a number of builders and one extra place for Codex or one more builder
Goal: the user decides how much is built side by side, and in Light the chat stays free.
Concepts: problem hard-coded special case; code configuration default, single source of truth
What it is: Two simple settings say how much runs side by side in every way of working.
Why: in Light the main conversation builds itself, and Codex runs beside the builders without a place anyone chose.
How it works for you: you set how many builders run and what may take the one extra place.
What changes: Light keeps your chat free, and Normal can use the extra place for Codex or a builder.
Who: every user of trickster; the conversation that starts agents and Codex jobs.
Flow:
  1. The user sets Light (`trickster work light`) → one `trickster:builder` builds; a job that fits goes to Codex.
  2. The user picks the extra place in `/trickster:settings` → the next start counts it.
  3. A start past the places is refused with who holds them and what to do (Refusals).
Who can do what: the conversation starts agents and Codex jobs; only the user changes the two settings.
Created / changed: the key `work.profiles.<name>.extra`; this clone's `trickster.nightFrom` while the night profile is on.
Ends / cleanup: `trickster.nightFrom` goes when the night ends; a place frees when its agent or job ends.
Settings: `builders` (as today) and `extra`, per work profile (Spec values 2 to 4).
Notifications: none new.
Reuse: extends `config-work.js:DEFAULTS` and `knobs`, `agent-slots.js:take` and `running` (count under the list's lock), `codex/jobs.js:run` (its one-running-job check), `codex/kinds.js:kindOf` (fit), `planner.js:idleLines`, `settings/ready-table.js:QUESTIONS`
Not included: more than one Codex job; a place for test-writers, reviewers or pr-shipper; `heavy`, `priority`, `stories`; a Codex setting.
Open questions: see "Questions for the owner" under Status.

## Use cases
- A user wants the chat free while the work goes on → Spec value 1
- A user with or without Codex chooses what the extra place takes → Spec value 3
- A clone that saved its own number wants it kept → Spec value 7
- A user starts a night and wants the places they work with → Spec value 6
- A user needs a small text fix or an urgent hotfix in Light → Spec value 8

## User journeys
First and daily:
- 1. The user sets Light 2. one builder starts 3. Codex takes a second story that fits 4. the builder's head is shipped by trickster. → test: light-one-builder
- 1. In Normal two builders run 2. a third story that fits Codex goes to it; one that does not gets the third builder. → test: extra-place
Failure and recovery:
- 1. A start past the places is refused and says why 2. a job ends 3. the start passes. → test: extra-place
- 1. A Codex runner or an agent dies 2. its place is free again. → test: extra-place
Another person or machine:
- 1. A clone with a saved `builders` number updates 2. the number is the same. → test: light-own-number
Leaving and off:
- 1. The user sets the extra place off 2. no Codex job starts and no extra builder. → test: extra-place

## Spec values
1. Owner, 26-12: "light mode : one builder . no main conversation build , + codex when codex is enabled in profile". For every user.
2. One model for every mode: `builders` (a number) and `extra`, one extra place with three choices. Owner, 26-12.
3. `extra`: `codex-else-builder` (Codex when the job fits, else one more builder), `codex` (Codex only), `off`. The orchestrator picks the job for Codex.
4. Defaults:

   | Profile | builders | extra |
   |---|---|---|
   | light | 1 | `codex`, used whenever a job fits and Codex is on |
   | normal | the user's (ships 2) | the user's choice (ships `codex-else-builder`) |
   | turbo | 3 | `codex` (today's behaviour) |
   | night | of the mode it started in | of the mode it started in |

5. Codex on is today's `codex.enabled` (`true`, or `auto` with `codex` on PATH). No new Codex setting.
6. A night run keeps the clone's profile, as today. The night work profile saves the profile it came from (`trickster.nightFrom`, else `work.default`) and uses its two values; a night value saved by the user wins.
7. A saved `builders` number (clone or team config) stays; `extra` is then the mode's default. 0 stays valid.
8. The conversation does not build where a builder place exists. It still does what it does in every profile: the direct path (docs, rules, skill text, `notice.md`) and its own steps. Hotfix: Status, question 1.

## Counting the places
| Start | Place | Rule |
|---|---|---|
| `trickster:builder`, first build or fix round | builder | counts while its entry is live (as today: 30 minutes without a sign frees it) |
| `trickster:ci-fixer` | builder | counts with the builders; still one per story |
| A resumed agent, or a message to one | builder | never refused, but counts (as today) |
| A Codex run | extra | state `running` with a live runner; collect and a Codex review take no place |
| test-writer, reviewers, pr-shipper | none | their own numbers, as today |

- The extra place holds one taker: a Codex job, or one builder over `builders`. Cloud agents count nowhere, as today.
- A builder or ci-fixer start passes while builder places in use are below `builders`.
- At `builders` it passes only with `codex-else-builder`, no Codex job running, and a job that does not fit Codex.
- Fit: a first build (no `built` fact), Codex on, a complete card for `codex` or `either`, a kind not in `codexNever`, no earlier Codex job of the story. A fix round and ci-fixer never fit.
- A Codex run is refused with `off`, while a Codex job runs (as today), or with `codex-else-builder` while the extra builder runs.
- Both starts check and write under the lock of the running agents' list, so two at once get one place.

## Refusals
| When | Line |
|---|---|
| All places a builder may use are taken | `<n> builder places are taken: <job> (<m> min). Start it when one is done.` |
| `codex`: builders full, the job fits, extra free | the line above + `Codex's place is free: trickster codex run <id>.` |
| `codex`: builders full, the job does not fit | the first line + `The extra place takes Codex only (work.profiles.<p>.extra).` |
| `codex-else-builder`: builders full, the job fits | `The extra place takes Codex first and #<id> fits: trickster codex run <id>.` |
| Codex run with `off` | `The extra place is off (work.profiles.<p>.extra): no Codex job starts; give #<id> to a builder.` |
| Codex run while the extra builder runs | `The extra place is taken by a builder: <job> (<m> min). Start it when one is done.` |

The idle line adds `Idle slot: #<id> is ready for Codex` when the extra place is free and a ready story fits.

## In /trickster:settings
The questions come from `settings/ready-table.js`; `skills/settings/SKILL.md` keeps no copy.

| Question | Answers |
|---|---|
| `How many builders may run at the same time?` (the `pace` question, reworded) | as today |
| `Beside the builders there is one more place. What may take it?` (new, id `extra`, topic pace) | `Codex when the job fits, else one more builder`, `Codex only`, `nothing` |

- With Codex not on, the question adds: `Codex is not on here: "Codex only" leaves the place empty.`
- `extra` changes only the profile in use, and is refused in Light and Night like `pace`; a typed `set work.profiles.light.extra` still works.
- Set lines say both, such as `2 builders, plus Codex or one more builder`. `careful` sets `codex` (question 3).

## Per place
The numbers live once, in `DEFAULTS`. The sentence on Light and on the places lives in `skills/orchestrate/modes.md`; other texts repeat neither.
"No builder agent" means `builders` 0 and `extra` not `codex-else-builder`: one function, asked wherever the answer matters.

| Place | Becomes |
|---|---|
| `lib/config-work.js` | light `builders` 1; knob `extra` with value 4's defaults; night ships neither number |
| `lib/workflow-mode.js:profileOf`, `setProfile`, `endAway` | night takes the two values from `nightFrom`; saved and cleared |
| `hooks/agent-slots.js` | counts builder and ci-fixer together, then the extra place; today's Light refusal only where no builder agent |
| `codex/jobs.js:run` | checks the extra place beside the running-job check |
| `story/planner.js:idleLines`, `story/orchestrate.js:202` | counts both places; the Away cap of 1 does not apply to the night profile |
| `settings/ready-table.js`, `ready.js:119,184-190` | the new question and words |
| `checks/tool-facts.js:light` | records `tests-written` and `built` only where no builder agent (not by the Light name) |
| `ship/auto-ship.js`, `story/watch-results.js`, `story/open-steps.js:75` | ask the same function |
| `story/workflow-map-kinds.js`, `workflow-map-steps.js:23-24` | the profile lines; `extra` among the settings |
| `skills/orchestrate/modes.md` | the model in one place; Light: 1 builder, Codex whenever a job fits; Night: the places of the mode it started in; "Codex jobs at low priority" (question 2); no longer than today |
| `skills/orchestrate/SKILL.md:8`, `notice.md:5,7,12,45`, `plan.md:43` | no Light exception, no number; `notice.md:7` names both knobs |
| `skills/where`, `feature-build:52`, `ship-a-branch:9`, `ci-failure:45`, `codex`, `docs/rules/team-playbook.md:54` | no "outside Light", no "main conversation builds" |
| `rules/feature-spec.md:47` | "Where no builder agent runs ..."; no net growth |
| `docs/specs/work-profiles.md`, `agents-per-profile.md` values 5 and 6, `spec-ready.md:84` | one line each: replaced by this spec |
| `docs/changes/1078-light-one-builder.md` | new change note |

Unchanged: `lib/heavy-slot.js` (a Light session runs one heavy job), `hooks/built-gate.js:46` (Light asks no After picture at the builder's stop), one Codex job per project.
None found in `README.md`, `docs/onboarding.md` or the session start texts.
Running agents finish; the new count applies to the next start.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Light's builder and the records that follow it | 1, 2 |
| B | The extra place: setting, counting, refusals, idle line | 3, 4 |
| C | Night takes the places it started with | 5 |
| D | Plain words: settings, texts, notes | 6, 7 |

**Build items:** 1 Light default · 2 no-builder function · 3 `extra` key · 4 the count at both starts · 5 night · 6 settings question · 7 texts

## Touches
**Files and callers**:
- `workflow-mode.js:profileOf` → agent-slots, codex jobs and kinds, orchestrate, auto-ship, open-steps.
- `agent-slots.js:take` ← `hooks/agents-status.js`; `wouldTake`, `placeFor` ← the start and call lines.
- `tool-facts.js` ← `checks/cheap-gates.js:32`, `lanes/check.js:191`; `codex/jobs.js:run` ← `codex/cli.js`.

**Gone or changed**: changed `light builders 0` (A); changed `Light mode: recorded ...` lines (A); changed `<n> builders run` (B); changed `night builders 2` (C).

**Old tests** (read by search, none run: not tried): [light-one-builder-data.md](light-one-builder-data.md).


**Lanes**: those the files select (not tried). **Build items**: 7.
**In flight**:
- #1406 (`feature/a-1406-first-round`, spec only so far): shares `modes.md`, `feature-build`, `rules/feature-spec.md`; other lines.
- #1415 (`feature/a-1415-night-by-the-hour`, no commit yet): shares `modes.md` ("Night run") and may plan by the number of places: it must read the two knobs.
- Whichever merges second takes main in; `modes.md` is over its size limit, so none may add length.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| `builders` plus one `extra` choice | taken: the owner's model |
| Codex counted as a builder, or a `codexSlot` flag | rejected: the owner wants one place with three choices |
| A start that never looks at Codex fit | rejected: no start would hold to "Codex when the job fits" |

## Design probe
Uncovered: a builder's own test runs are not lowered in priority: follow-up, question 2.
General form: places are two knobs of a profile; no code asks for a profile's name to count them.
Wins: one count for agents and Codex; Light ships and fixes like Normal.
Cost: Normal may run one builder more, and Light pays a builder start; both are one setting away from less.
Changeability: the numbers in `DEFAULTS`, the count in one function.
Loop: a start takes a place; the agent's stop or the job's end frees it; a silent one frees after 30 minutes or with its dead runner.

## Rollout
- A new optional key, no format step. An older pinned copy may refuse a team config that names `extra`: move the pin first (not tried).
- At the next update: Light starts a builder; Normal may run one builder over its number. Undo: set the profile's `extra` to `codex`.

## Contract
| What | Change |
|---|---|
| `work.profiles.<name>.extra` | new: `codex-else-builder`, `codex`, `off` |
| `work.profiles.light.builders` | default 0 → 1 |
| `work.profiles.night.builders` | no shipped value: from the mode it started in |
| `Light mode: recorded ...` lines | `no builder agent: recorded ...` |
| `<n> builders run: ...` | `<n> builder places are taken: ...`, and the lines under Refusals |

## Test plan
Journey light-one-builder (`test/story/agents-per-profile.test.js`):
1. A user in Light starts a builder → it passes; a second → refused; a Codex job → starts.
2. A green check in Light records no `built` fact of its own; a stopped ship names `trickster:pr-shipper`.
Journey extra-place (`test/story/extra-place.test.js`):
1. Normal, two builders: a third whose job fits Codex → refused with the command; one that does not fit → passes; then a Codex run → refused.
2. `codex`: a third builder refused; `off`: a Codex run refused with its line.
3. A ci-fixer beside full builders and a taken extra place → refused; a fix round counts the same.
4. Two at once (a builder and a Codex job for the last place) → exactly one.
5. A dead runner or a silent agent → the place is free.
6. The night profile chosen from Light → 1 and `codex`; back → the mark is gone.
Journey light-own-number (`test/story/story-facts-by-check.test.js`):
1. A clone with `builders: 0` in Light → builder refused; the check records `tests-written` and `built`.
Rules (unit tests): the defaults per profile; a saved number stays; an unknown `extra` is refused; the settings words.
Test files: `test/story/agents-per-profile.test.js`, `test/story/extra-place.test.js`, `test/story/story-facts-by-check.test.js`, `test/unit/agents-per-profile.test.js`, `test/unit/work-profiles.test.js`, `test/lib/ready-sets.test.js`

## Status
- 26-12: drafted from the owner's answer, then widened to their second one (every mode, two values). Next: critic, then the Q&A. Nothing run: not tried.

Questions for the owner:

| # | Question | Recommended |
|---|---|---|
| 1 | An urgent hotfix comes while Light's one builder is busy: may the conversation build it? | Yes, this is the one case it writes code; a broken live system does not wait. |
| 2 | Light's text promises low priority for agents' work, but the code lowers only Codex jobs (`codex/jobs.js:112`). | Say what is true here; lowering a builder's own runs is a follow-up story. |
| 3 | What does the `careful` set put in the extra place? | `Codex only`: it is what careful does today; `nothing` would be stricter. |

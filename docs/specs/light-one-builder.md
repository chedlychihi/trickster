<!-- template: spec v4 -->
# Builder places and one extra place, in every mode (#1078)

Feature: each work profile has a number of builders and one extra place for Codex or one more builder
Goal: the user decides how much is built side by side, and in Light the chat stays free.
Concepts: problem hard-coded special case; code configuration default, single source of truth
What it is: Two simple settings say how much runs side by side in every way of working.
Why: in Light the main conversation builds itself, and Codex runs beside the builders without a place anyone chose.
How it works for you: you set how many builders run and whether one more story is built beside them.
What changes: Light keeps your chat free, and Normal can use the extra place for Codex or a builder.
Who: every user of trickster; the conversation that starts agents and Codex jobs.
Flow:
  1. The user sets Light (`trickster work light`) → one `trickster:builder` builds; a card saved for Codex goes to Codex.
  2. The user picks the extra place in `/trickster:settings` → the next start counts it.
  3. A start past the places is refused with who holds them and what to do (Refusals).
Who can do what: the conversation starts agents and Codex jobs; only the user changes the two settings.
Created / changed: the key `work.profiles.<name>.extraPlace`; Codex's reservation of its place (Spec value 11).
Ends / cleanup: a place frees when its agent or job ends; the reservation also when the clone fails.
Settings: `builders` (as today) and `extraPlace`, per work profile (Spec values 2 to 7).
Notifications: none new.
Reuse: extends `config-work.js:DEFAULTS` and `knobs`, `agent-slots.js:take` and `running` (count under the list's lock), `codex/jobs.js:run` (its one-running-job check), `planner.js:idleLines`, `steps-plan.js:textOf`, `checks/hotfix.js:hotfixOf`, `settings/ready-table.js:QUESTIONS`
Not included: more than one Codex job; a place for test-writers, reviewers or pr-shipper; `heavy`, `priority`, `stories`; a Codex setting.
Open questions: see "Questions for the owner" under Status.

## Use cases
- A user wants the chat free while the work goes on → Spec value 1
- A user with or without Codex chooses what the extra place takes → Spec value 3
- A clone that saved its own number wants it kept → Spec value 7
- A user starts a night and wants the places they work with → Spec value 6
- A user needs a small text fix or an urgent hotfix in Light → Spec value 9

## User journeys
First and daily:
- 1. The user sets Light 2. one builder starts 3. Codex takes a second story whose card is saved for it 4. the builder's head is shipped by trickster. → test: light-one-builder
- 1. In Normal two builders run 2. a third card goes to Codex if saved for it, else to a third builder. → test: extra-place
Failure and recovery:
- 1. A start past the places is refused and says why 2. a job ends 3. the start passes. → test: extra-place
- 1. Light's builder dies silently 2. the refusal says the last sign and when the place frees 3. it frees. → test: light-one-builder
- 1. A Codex start fails 2. a builder may take the story. → test: extra-place
Another person or machine:
- 1. A clone with a saved `builders` number updates 2. the number stays true. → test: light-own-number
Leaving and off:
- 1. The user sets the extra place off 2. no Codex job starts and no extra builder. → test: extra-place

## Spec values
1. Owner, 26-12: "light mode : one builder . no main conversation build , + codex when codex is enabled in profile". For every user.
2. One model for every mode: `builders` (a number) and one extra place (`extraPlace`) with three choices. Owner, 26-12.
3. `extraPlace`: `codex-else-builder` (Codex, else one more builder), `codex` (Codex only), `off`. The orchestrator picks the job for Codex.
4. Defaults:

   | Profile | builders | extraPlace |
   |---|---|---|
   | light | 1 | `codex` |
   | normal | the user's (ships 2) | the user's choice (ships `codex-else-builder`, the user's choice) |
   | turbo | 3 | `codex` (today's behaviour) |
   | night | 2 (as shipped today) | `codex` |

5. Codex on is today's `codex.enabled` (`true`, or `auto` with `codex` on PATH). No new Codex setting.
6. A night run keeps the clone's mode, as today. The `night` work profile keeps 2 builders and gets the fixed extra place `codex`.
7. The settings command writes `extraPlace` whenever it writes `builders`. Any other saved `builders` number (any layer) with no saved `extraPlace` reads as `codex`, so it stays true. `builders: 0` keeps meaning "the main conversation builds".
8. The conversation does not build where a builder place exists. It still does what it does in every profile: the direct path (docs, rules, skill text, `notice.md`) and its own steps. Exception: value 9.
9. Hotfix: only while the builder places are full, the conversation may build what `hotfixOf` (`scripts/checks/hotfix.js`) accepts, and runs `trickster ship` itself. This is a rule in `skills/orchestrate/modes.md`; ship refuses nothing. Ship records `built` for a head `hotfixOf` accepts, so the reviewer is still called.
10. "Fits Codex" means only: the card was saved `--for codex`. The start hook computes nothing else. A builder start for such a card is refused while Codex can take it; a red Codex job or a recorded refused start frees the story for a builder. Recorded: a never-kind, `codex` missing, an incomplete card, a failed clone; no other refusal. Other cards pass, with the note `Codex could take this`.
11. Codex reserves its place before the clone, by a short synchronous write under the running agents' list lock (story, pid, time). It is removed when the clone fails or the job ends. A dead pid frees it, and so does the job's timeout plus 10 minutes.
12. `ci-fixer` counts as a builder, but its start is never refused by the places: a red main or pull request must not wait.
13. A refusal for a place held by a builder says its last sign and when the place frees (`no sign for 12 min; free at 14:32 if it stays silent`), by the earliest that applies: a start that never ran 5 minutes, one stopped without a report `quietMinutes`, else 30. The idle line and the start use the same count, in Away too (no cap at 1).
14. The key is `extraPlace`. `/trickster:settings` asks "How many stories may be built at the same time?" and "May one more be built beside them?" with `Yes, by Codex or one more agent`, `Only by Codex`, `No`. Its answer states the real number of stories at once.

Counting the places, the settings questions, the refusal lines and the per-place changes: [light-one-builder-data.md](light-one-builder-data.md).

## Parts
One pull request, built in this order, each step its own commit with its tests green.

| Part | One concern | Build items |
|---|---|---|
| 1 | `extraPlace`, defaults, the saved-number marker; Light stays 0 | 1 |
| 2 | the no-builder function and its readers | 1 |
| 3 | the count, with the free times | 1 |
| 4 | Codex's reservation and `codex-refused` | 1 |
| 5 | "who takes this card": start hook, `can-start`, call line, idle line | 1 |
| 6 | Light to 1, with the hotfix `built` record | 1 |
| 7 | settings questions, then texts | 1 |

Why one: a step shipped alone gives a setting that counts nothing, or texts that are untrue.

## Touches
**Files and callers**: `workflow-mode.js:profileOf`, `agent-slots.js`, `start-list.js`, `steps-plan.js`, `codex/jobs.js`, `tool-facts.js`, `ship.js`; callers in the data file.

**Gone or changed**: changed `light builders 0` (6); changed `Light mode: recorded ...` lines (2); changed `<n> builders run` (3).

**Old tests** (read; the builder's read ran some, this writer none): [light-one-builder-data.md](light-one-builder-data.md).

**Lanes**: those the files select (not tried). **Build items**: 7.
**In flight**:
- #1406 (`feature/a-1406-first-round`) ships first: shares `steps-plan.js`, `start-list.js`, `modes.md`, `feature-build`, `rules/feature-spec.md`. This story takes main in.
- #1415 (`feature/a-1415-night-by-the-hour`, spec at 063b745f6): shares `modes.md`, `config-work.js`, `orchestrate.js`.
  - In the Light bullet #1078 owns the builder wording, #1415 the "next specs" wording, on separate lines.
  - The knobs `stock` and `extraPlace` stay apart. #1415's preparing agent takes no builder place.
  - The hotfix sentence stays out of "Night run" and "Unattended".
- `modes.md` is over its size limit: no story may add length.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| `builders` plus one `extraPlace` choice | taken: the owner's model |
| Codex counted as a builder, or a `codexSlot` flag | rejected: the owner wants one place with three choices |
| A start that works out Codex fit | rejected: the card's `--for codex` says it |
| Night takes the places of the mode it started in | dropped: night keeps the clone's mode, the night profile is fixed |

## Design probe
Uncovered: only Codex jobs run at low priority (`codex/jobs.js`), not a builder's tests: follow-up, a new story.
General form: places are two knobs of a profile; no code asks for a profile's name to count them.
Wins: one count for agents and Codex; Light ships and fixes like Normal.
Cost: Normal may run one builder more, and Light pays a builder start; both are one setting away from less.
Changeability: the numbers in `DEFAULTS`; the count and "who takes this card" in one function each.
Loop: a start takes a place; the agent's stop or the job's end frees it; a silent builder frees by value 13's times, a Codex place by value 11; the refusal shows who holds it.

## Rollout
- A new optional key and a new fact kind (`codex-refused`), no format step. How an older pinned copy reads the kind: not tried.
- An older pinned copy may refuse a team config that names `extraPlace`: move the pin first (not tried).
- A friend on Light: an agent writes the code and the chat stays free; one more agent start per story; trickster ships; with Codex on a second story may run.
- A friend on Normal without Codex, with no saved number, gets one more builder (question 1). Undo: set the profile's `extraPlace` to `codex`.
- A clone with a saved `builders` number: the number stays.

## Contract
| What | Change |
|---|---|
| `work.profiles.<name>.extraPlace` | new: `codex-else-builder`, `codex`, `off` |
| `work.profiles.light.builders` | default 0 → 1 |
| `Light mode: recorded ...` lines | `no builder agent: recorded ...` |
| Fact `codex-refused` | new; never shown as `check red` |
| Call line of a saved card | names what the start hook allows |
| `<n> builders run: ...` | `<n> builder places are taken: ...`, and the lines under Refusals |
| A builder start for a card saved `--for codex` | new refusal while Codex can take it |

## Test plan
Journey light-one-builder (`test/story/agents-per-profile.test.js`):
1. A user in Light starts a builder → it passes; a second → refused; a Codex job → starts.
2. A green check in Light records no `built` fact of its own; a stopped ship names `trickster:pr-shipper`.
3. Light crash: the builder gives no sign → the refusal and the idle line count it, with when it frees; after 30 minutes → the start passes.
Journey extra-place (`test/story/extra-place.test.js`):
1. Normal: a builder for a card saved `--for codex` → refused with the command; another card → passes with the note; then, with builders full plus one, a Codex run → refused.
2. A red job, or each recorded refusal → a builder passes, no `check red`; a new card save → Codex again. Another refusal (Away, a running job) records nothing.
3. A ci-fixer beside full builders and a taken extra place → passes, and counts: the next builder is refused.
4. `codex`: a third builder refused; `off`: a Codex run refused with its line.
5. Two at once (a builder and a Codex job for the last place) → exactly one.
6. Clone fails: the place is free. A dead Codex pid, or its timeout plus 10 minutes → free.
7. Hook, `can-start`, call line and idle line name the same taker for each card (`--for`, tests written or not, Codex on or off, place taken).
8. Away: idle lines equal the free places. A never-run start frees at 5 minutes, a stopped one at `quietMinutes`.
Journey light-own-number (`test/story/story-facts-by-check.test.js`):
1. A clone with `builders: 0` in Light → builder refused; the check records `tests-written` and `built`.
Journey hotfix-full (`test/ship/hotfix.test.js`):
1. Light, the builder place full, a branch `hotfixOf` accepts → the conversation's `trickster ship` goes through (no missing fact stops it: not tried).
2. That ship records `built`: the reviewer is called and no second ship starts.
3. A branch `hotfixOf` rejects → ship records no `built`.
Rules (unit tests): the defaults per profile, night included; a saved number reads as `codex`; an unknown `extraPlace` is refused; the settings words and the real number.
Test files (old ones to update: data file): `test/story/agents-per-profile.test.js`, `test/story/extra-place.test.js`, `test/story/story-facts-by-check.test.js`, `test/ship/hotfix.test.js`, `test/unit/agents-per-profile.test.js`, `test/unit/work-profiles.test.js`, `test/lib/ready-sets.test.js`, `test/unit/workflow-self-fixes.test.js`, `test/install/setup-asks.test.js`, `test/unit/workflow-map-events.test.js`, `test/story/spec-ready-light.test.js`, `test/story/start-list.test.js`, `test/story/story-list-safety-rules.test.js`

## Critique
- 1: "fits Codex" asked the start hook to work out too much, and a failed Codex start could block a story → Spec value 10
- 2: the shipped default would make a saved `builders` number untrue → Spec value 7
- 3: two starts could both get the place while Codex is still cloning → Spec value 11
- 4: a full house would keep `ci-fixer` from a red main or pull request → Spec value 12
- 5: night taking the starting mode's places added a mark and a second pull request → Spec value 6
- 6: a silent builder's refusal did not say when the place frees, and the idle line counted differently → Spec value 13
- 7: a hotfix had no way while the builder places are full → Spec value 9
- 8: places were missed and the key and questions were not in plain words → Spec value 14

The builder's read of f7cfda107 (6 findings):
- 9: the hotfix exception had no gate or text and lost its review → Spec value 9
- 10: "a refused start is recorded" named no fact and no list → Spec value 10
- 11: the call line contradicts the start hook → Spec value 10
- 12: places were counted wrong (free times, Away, a reused pid) → Spec value 13
- 13: the settings answer could silently turn the extra builder off → Spec value 7
- 14: old tests were missed → declined: no value changes; added to the old tests

## Status
- 26-12: drafted from the owner's answers; the critic's 8 findings are taken (Critique).
- 26-12: the builder's 6 findings are taken; seven build steps, one pull request. Next: the Q&A. This writer ran nothing: not tried.

Questions for the owner:

| # | Question | Recommended |
|---|---|---|
| 1 | Without Codex, a friend on Normal now gets one more builder. Is that wanted? | Yes: `codex-else-builder` stays the shipped Normal default. |
| 2 | Does the `careful` set put `codex` in the extra place? | Yes: it is what careful does today; `off` would be stricter. |

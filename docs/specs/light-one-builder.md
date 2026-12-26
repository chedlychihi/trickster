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
Reuse: extends `config-work.js:DEFAULTS` and `knobs`, `agent-slots.js:take` and `running` (count under the list's lock), `codex/jobs.js:run` (its one-running-job check), `planner.js:idleLines`, `checks/hotfix.js:hotfixOf`, `settings/ready-table.js:QUESTIONS`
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
- 1. In Normal two builders run 2. a third card saved for Codex goes to it; another card gets the third builder. → test: extra-place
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
7. A saved `builders` number (clone or team config) with no saved `extraPlace` reads as `codex`, so the saved number stays true. `builders: 0` keeps meaning "the main conversation builds".
8. The conversation does not build where a builder place exists. It still does what it does in every profile: the direct path (docs, rules, skill text, `notice.md`) and its own steps. Exception: value 9.
9. Hotfix: only while the builder places are full, the conversation may build what `hotfixOf` (`scripts/checks/hotfix.js`) accepts, and runs `trickster ship` itself.
10. "Fits Codex" means only: the card was saved `--for codex`. The start hook computes nothing else. A builder start for such a card is refused while Codex can take it; a red, refused or failed Codex start (also `codex` not on PATH) frees the story for a builder. Other cards pass, with the note `Codex could take this`.
11. Codex reserves its place before the clone, by a short synchronous write under the running agents' list lock (story, pid, time). It is removed when the clone fails or the job ends. The hook checks the pid only.
12. `ci-fixer` counts as a builder, but its start is never refused by the places: a red main or pull request must not wait.
13. A refusal for a place held by a builder says its last sign and when the place frees (`no sign for 12 min; free at 14:32 if it stays silent`). The idle line and the start use the same count.
14. The key is `extraPlace`. `/trickster:settings` asks "How many stories may be built at the same time?" and "May one more be built beside them?" with `Yes, by Codex or one more agent`, `Only by Codex`, `No`. Its answer states the real number of stories at once.

## Counting the places
| Start | Place | Rule |
|---|---|---|
| `trickster:builder`, first build or fix round | builder | counts while its entry is live (as today: 30 minutes without a sign frees it) |
| `trickster:ci-fixer` | builder | counts, never refused by the places; still one per story (as today) |
| A resumed agent, or a message to one | builder | never refused, but counts (as today) |
| A Codex run | extra | its reservation with a live pid; collect and a Codex review take no place |
| test-writer, reviewers, pr-shipper | none | their own numbers, as today |

- The extra place holds one taker: a Codex job, or one builder over `builders`. Cloud agents count nowhere, as today.
- A builder start passes while builder places in use are below `builders`.
- At `builders` it passes only with `codex-else-builder` and the extra place free.
- With `codex-else-builder`, builder places in use over `builders` take the extra place, however they got there (a ci-fixer too).
- Codex can take a story: Codex on, `extraPlace` not `off`, the extra place free, and the story's latest Codex start not red, refused or failed. The card rule (value 10) is checked before the count, also when a builder place is free. A story whose Codex job was collected passes: its fix rounds go to a builder.
- A refused or failed start saves no job today (`codex/jobs.js:run` throws): it now records the failure on the story, which the hook reads.
- A Codex run is refused with `off`, while a Codex job runs (as today), or with `codex-else-builder` while the extra builder runs.
- The reservation sits in its own small file beside `agents-active.json`, so no reader of that list changes.
- Both starts check and write under the lock of the running agents' list, so two at once get one place.

The refusal lines and the per-place changes: [light-one-builder-data.md](light-one-builder-data.md).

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

## Parts
One pull request.

| Part | One concern | Build items |
|---|---|---|
| A | Light's builder, the records that follow it, the hotfix exception | 2 |
| B | The extra place: setting, counting, refusals, idle line | 2 |
| C | Plain words: settings, texts, notes | 2 |

**Build items:** A: 1 Light default, 2 no-builder function and hotfix exception. B: 3 `extraPlace` key and saved numbers, 4 the count at both starts. C: 5 settings questions, 6 texts.

## Touches
**Files and callers**:
- `workflow-mode.js:profileOf` → agent-slots, codex jobs and kinds, orchestrate, auto-ship, open-steps.
- `agent-slots.js:take` ← `hooks/agents-status.js`; `wouldTake`, `placeFor` ← the start and call lines.
- `tool-facts.js` ← `checks/cheap-gates.js:32`, `lanes/check.js:191`; `codex/jobs.js:run` ← `codex/cli.js`.
- `story/workflow-map-events.js:rowsOf` ← `open-steps.js` (builds its snapshot).

**Gone or changed**: changed `light builders 0` (A); changed `Light mode: recorded ...` lines (A); changed `<n> builders run` (B).

**Old tests** (read by search, none run: not tried): [light-one-builder-data.md](light-one-builder-data.md).

**Lanes**: those the files select (not tried). **Build items**: 6.
**In flight**:
- #1406 (`feature/a-1406-first-round`, spec only so far): shares `modes.md`, `feature-build`, `rules/feature-spec.md`; other lines.
- #1415 (`feature/a-1415-night-by-the-hour`, no commit yet): shares `modes.md` ("Night run") and may plan by the number of places: it must read the two knobs.
- Whichever merges second takes main in; `modes.md` is over its size limit, so none may add length.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| `builders` plus one `extraPlace` choice | taken: the owner's model |
| Codex counted as a builder, or a `codexSlot` flag | rejected: the owner wants one place with three choices |
| A start that works out Codex fit (kind, card, facts) | rejected: the card's `--for codex` already says it |
| Night takes the places of the mode it started in | dropped: night keeps the clone's mode, the night profile is fixed |

## Design probe
Uncovered: a builder's own test runs are not lowered in priority (only Codex jobs are, `codex/jobs.js`): follow-up, a new story.
General form: places are two knobs of a profile; no code asks for a profile's name to count them.
Wins: one count for agents and Codex; Light ships and fixes like Normal.
Cost: Normal may run one builder more, and Light pays a builder start; both are one setting away from less.
Changeability: the numbers in `DEFAULTS`, the count in one function.
Loop: a start takes a place; the agent's stop or the job's end frees it; a silent builder frees after 30 minutes, a Codex place with its dead pid; the refusal shows who holds it.

## Rollout
- A new optional key, no format step. An older pinned copy may refuse a team config that names `extraPlace`: move the pin first (not tried).
- A friend on Light: the chat no longer writes the code, an agent does; the chat stays free; each story costs an extra agent start; trickster ships by itself; with Codex on a second story may run.
- A friend on Normal without Codex, with no saved number, gets one more builder (question 1). Undo: set the profile's `extraPlace` to `codex`.
- A clone with a saved `builders` number: the number stays.

## Contract
| What | Change |
|---|---|
| `work.profiles.<name>.extraPlace` | new: `codex-else-builder`, `codex`, `off` |
| `work.profiles.light.builders` | default 0 → 1 |
| `Light mode: recorded ...` lines | `no builder agent: recorded ...` |
| `<n> builders run: ...` | `<n> builder places are taken: ...`, and the lines under Refusals |
| A builder start for a card saved `--for codex` | new refusal while Codex can take it |

## Test plan
Journey light-one-builder (`test/story/agents-per-profile.test.js`):
1. A user in Light starts a builder → it passes; a second → refused; a Codex job → starts.
2. A green check in Light records no `built` fact of its own; a stopped ship names `trickster:pr-shipper`.
3. Light crash: the builder gives no sign → the refusal and the idle line count it, with when it frees; after 30 minutes → the start passes.
Journey extra-place (`test/story/extra-place.test.js`):
1. Normal: a builder for a card saved `--for codex` → refused with the command; another card → passes with the note; then, with builders full plus one, a Codex run → refused.
2. A red, refused or failed Codex start (also `codex` not on PATH) → a builder for that story passes.
3. A ci-fixer beside full builders and a taken extra place → passes, and counts: the next builder is refused.
4. `codex`: a third builder refused; `off`: a Codex run refused with its line.
5. Two at once (a builder and a Codex job for the last place) → exactly one.
6. Clone fails: the place is free. A dead Codex pid → free.
Journey light-own-number (`test/story/story-facts-by-check.test.js`):
1. A clone with `builders: 0` in Light → builder refused; the check records `tests-written` and `built`.
Journey hotfix-full (`test/ship/hotfix.test.js`):
1. Light, the builder place full, a branch `hotfixOf` accepts → the conversation's `trickster ship` goes through (no missing fact stops it: not tried).
2. Refused: a branch `hotfixOf` rejects, or a free builder place → the line sends it to a builder.
Rules (unit tests): the defaults per profile, night included; a saved number reads as `codex`; an unknown `extraPlace` is refused; the settings words and the real number.
Test files: `test/story/agents-per-profile.test.js`, `test/story/extra-place.test.js`, `test/story/story-facts-by-check.test.js`, `test/ship/hotfix.test.js`, `test/unit/agents-per-profile.test.js`, `test/unit/work-profiles.test.js`, `test/lib/ready-sets.test.js`, `test/unit/workflow-self-fixes.test.js`, `test/install/setup-asks.test.js`, `test/unit/workflow-map-events.test.js`

## Critique
- 1: "fits Codex" asked the start hook to work out too much, and a failed Codex start could block a story → Spec value 10
- 2: the shipped default would make a saved `builders` number untrue → Spec value 7
- 3: two starts could both get the place while Codex is still cloning → Spec value 11
- 4: a full house would keep `ci-fixer` from a red main or pull request → Spec value 12
- 5: night taking the starting mode's places added a mark and a second pull request → Spec value 6
- 6: a silent builder's refusal did not say when the place frees, and the idle line counted differently → Spec value 13
- 7: a hotfix had no way while the builder places are full → Spec value 9
- 8: places were missed and the key and questions were not in plain words → Spec value 14

## Status
- 26-12: drafted from the owner's answers; the critic's 8 findings are taken (Critique). Next: the Q&A. Nothing run: not tried.

Questions for the owner:

| # | Question | Recommended |
|---|---|---|
| 1 | Without Codex, a friend on Normal now gets one more builder. Is that wanted? | Yes: `codex-else-builder` stays the shipped Normal default. |
| 2 | Does the `careful` set put `codex` in the extra place? | Yes: it is what careful does today; `off` would be stricter. |

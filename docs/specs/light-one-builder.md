<!-- template: spec v4 -->
# Builder places and one Codex job beside them, in every mode (#1078)

Feature: each work profile has a number of builders, and Codex, when on, takes one job beside them
Goal: the user decides how much is built side by side, and in Light the chat stays free.
Concepts: problem hard-coded special case; code configuration default, single source of truth
What it is: The number of builders is a setting, and Codex adds one job beside them in every way of working.
Why: in Light the main conversation builds itself, and Codex runs beside the builders without a rule on who takes a story.
How it works for you: you set how many builders run; with Codex on, one more story is built by Codex.
What changes: Light keeps your chat free, and a story saved for Codex goes to Codex.
Who: every user of trickster; the conversation that starts agents and Codex jobs.
Flow:
  1. The user sets Light (`trickster work light`) → one `trickster:builder` builds; a card saved for Codex goes to Codex.
  2. A second builder start is refused with who holds the place (Refusals).
Who can do what: the conversation starts agents and Codex jobs; only the user changes the settings.
Created / changed: the default of `work.profiles.light.builders`; the fact `codex-refused`.
Ends / cleanup: a place frees when its agent or job ends.
Settings: `builders` per work profile and `codex.enabled`, both as today; no new setting.
Notifications: none new.
Reuse: extends `config-work.js:DEFAULTS`, `agent-slots.js:take` and `running`, `codex/jobs.js:run` (its one-running-job check), `planner.js:idleLines`, `steps-plan.js:textOf`, `checks/hotfix.js:hotfixOf`
Not included: more than one Codex job; an extra builder where Codex is off; Codex on or off per work profile; a place for test-writers, reviewers or pr-shipper; `heavy`, `priority`, `stories`.
Open questions: none (the owner's answers are under Status).

## Use cases
- A user wants the chat free while the work goes on → Spec value 1
- A user with or without Codex knows how many stories are built at once → Spec value 2
- A clone that saved its own number wants it kept → Spec value 4
- A user starts a night and wants the places they work with → Spec value 5
- A user needs a small text fix or an urgent hotfix in Light → Spec value 7

## User journeys
First and daily:
- 1. The user sets Light 2. one builder starts 3. Codex takes a second story whose card is saved for it 4. the builder's head is shipped by trickster. → test: light-one-builder
- 1. In Normal two builders run 2. a third card goes to Codex if saved for it, else waits. → test: codex-place
Failure and recovery:
- 1. A start past the places is refused and says why 2. a builder ends 3. the start passes. → test: codex-place
- 1. Light's builder dies silently 2. the refusal says the last sign and when the place frees 3. it frees. → test: light-one-builder
- 1. A Codex start fails 2. a builder may take the story. → test: codex-place
Another person or machine:
- 1. A clone with `builders: 0` in Light updates 2. the main conversation still builds. → test: light-own-number
Leaving and off:
- 1. Codex is off 2. no Codex job starts, no extra builder, and a card saved for Codex goes to a builder. → test: codex-place

## Spec values
1. Owner, 26-12: "light mode : one builder . no main conversation build , + codex when codex is enabled in profile". For every user.
2. One model for every mode: `builders` builder places, plus one place for a Codex job when Codex is on. Owner, 26-12: "B because for builders they have the setting number!". The `careful` set too (owner: Codex only).
3. No `extraPlace` setting: with "one more builder" gone it could only say Codex or off, and `codex.enabled` says that (`true`, or `auto` with `codex` on PATH). It is set for the whole project in `trickster.config.json`, not per work profile.
4. Builders: Light ships 1 (today 0); Normal 2, Turbo 3 and the `night` profile 2 as today. A saved number counts builders only, so it stays true; `builders: 0` keeps meaning "the main conversation builds".
5. A night run has the places of the mode it started in (it keeps the clone's mode, as today).
6. The conversation does not build where `builders` is above 0. It still does what it does in every profile: the direct path (docs, rules, skill text, `notice.md`) and its own steps. Exception: value 7.
7. Hotfix: only while the builder places are full, the conversation may build what `hotfixOf` (`scripts/checks/hotfix.js`) accepts, and runs `trickster ship` itself. This is a rule in `skills/orchestrate/modes.md`; ship refuses nothing. Ship records `built` for a head `hotfixOf` accepts, so the reviewer is still called.
8. "Fits Codex" means only: the card was saved `--for codex`. The start hook computes nothing else. A builder start for such a card is refused while Codex can take it, and for any card while this story's own Codex job runs or waits for collect. The card rule holds for the first build only: a story with a `built` fact, or a builder start newer than the card's save, goes to a builder. A red Codex job or a recorded refused start frees the story for a builder. Recorded: a never-kind, `codex` missing, an incomplete card, a failed clone; no other refusal. Other cards pass, with the note `Codex could take this`. With Codex on and free and `trickster codex kind` saying `takes`, the conversation saves the next card `--for codex`.
9. `ci-fixer` counts as a builder, but its start is never refused by the places: a red main or pull request must not wait.
10. A refusal for a builder place says the holder's last sign and when the place frees (`no sign for 12 min; free at 14:32 if it stays silent`), by the earliest that applies: a start that never ran 5 minutes, one stopped without a report `quietMinutes`, else 30. The idle line and the start use the same count, in Away too (no cap at 1).

Counting the places, the refusal lines and the per-place changes: [light-one-builder-data.md](light-one-builder-data.md).

## Parts
One pull request, built in this order, each step its own commit with its tests green.

| Part | One concern | Build items |
|---|---|---|
| 1 | the builder count: `ci-fixer` included, free times, refusal line, idle line | 1 |
| 2 | `codex-refused` and "who takes this card": start hook, `can-start`, call line, idle line | 1 |
| 3 | Light to 1, with the two fact records (`tool-facts.js`, ship's hotfix `built`) | 1 |
| 4 | texts | 1 |

Why one: a step shipped alone gives texts that are untrue.

## Touches
**Files and callers**: `config-work.js`, `agent-slots.js`, `start-list.js`, `steps-plan.js`, `planner.js`, `codex/jobs.js`, `story/facts.js`, `tool-facts.js`, `ship.js`; callers in the data file.

**Gone or changed**: changed `light builders 0` (4); changed `<n> builders run` (under Refusals).

**Old tests** (read; the builder's read ran some, this writer none): [light-one-builder-data.md](light-one-builder-data.md).

**Lanes**: those the files select (not tried). **Build items**: 4.
**In flight**:
- #1406 (`feature/a-1406-first-round`) ships first: shares `steps-plan.js`, `start-list.js`, `modes.md`, `feature-build`, `rules/feature-spec.md`. This story takes main in.
- #1415 (`feature/a-1415-night-by-the-hour`, spec at 063b745f6): shares `modes.md`, `config-work.js`, `orchestrate.js`.
  - In the Light bullet #1078 owns the builder wording, #1415 the "next specs" wording, on separate lines.
  - #1415's preparing agent takes no builder place.
  - The hotfix sentence stays out of "Night run" and "Unattended".
- `modes.md` is over its size limit: no story may add length.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| `builders` plus Codex on or off (both exist) | taken |
| A new `extraPlace` setting | dropped: two values left, `codex.enabled` says them |
| "Codex, else one more builder" | rejected by the owner |
| A start that works out Codex fit | rejected: the card's `--for codex` says it |
| A night profile with its own places for a night run | rejected: a night keeps the mode it started in |

## Design probe
Uncovered: only Codex jobs run at low priority (`codex/jobs.js`), not a builder's tests: follow-up, a new story.
General form: builder places are one knob of a profile; no code asks for a profile's name to count them.
Wins: one count for builders and ci-fixer; Light ships and fixes like Normal.
Cost: Light pays a builder start; `builders: 0` undoes it. Codex cannot be off for one work profile alone.
Changeability: the numbers in `DEFAULTS`; the count and "who takes this card" in one function each.
Loop: a start takes a place; the agent's stop or the job's end frees it; a silent builder frees by value 10's times; the refusal shows who holds it.

## Rollout
- A new fact kind (`codex-refused`), no new key, no format step. How an older pinned copy reads the kind: not tried.
- A friend on Light: an agent writes the code and the chat stays free; one more agent start per story; trickster ships; with Codex on a second story may run.
- A friend on Normal: as many builders as before; with Codex on, a card saved for Codex goes to Codex.
- A clone with a saved `builders` number: the number stays.

## Contract
| What | Change |
|---|---|
| `work.profiles.light.builders` | default 0 → 1 |
| Fact `codex-refused` | new; never shown as `check red` |
| Call line of a saved card | names what the start hook allows |
| `<n> builders run: ...` | `<n> builder places are taken: ...` |
| A builder start for a card saved `--for codex` | new refusal while Codex can take it |

## Test plan
Journey light-one-builder (`test/story/agents-per-profile.test.js`):
1. A user in Light starts a builder → it passes; a second → refused; a Codex job → starts.
2. A green check in Light records no `built` fact of its own; a stopped ship names `trickster:pr-shipper`.
3. Light crash: the builder gives no sign → the refusal and the idle line count it, with when it frees; after 30 minutes → the start passes.
Journey codex-place (`test/story/codex-place.test.js`):
1. Normal: a builder for a card saved `--for codex` → refused with the command; another card → passes with the note.
2. A red job, or each recorded refusal → a builder passes, no `check red`; a new card save → Codex again. Another refusal (Away, a running job) records nothing.
3. A ci-fixer beside full builders → passes, and counts: the next builder is refused.
4. Codex off, or another story's job running: a card saved `--for codex` → a builder passes; builders full → refused.
5. Hook, `can-start`, call line and idle line name the same taker for each card (`--for`, tests written or not, Codex on or off, job running).
6. Away: idle lines equal the free places. A never-run start frees at 5 minutes, a stopped one at `quietMinutes`.
7. This story's job running, then done and not collected → a builder is refused with the line for each.
8. Codex busy → a builder builds; Codex free → the fix round passes. The same with a `built` fact.
9. A crashed job (`running`, a dead `runnerPid`), or one older than its timeout plus 10 minutes → Codex counts as free; the crashed story's builder passes.
10. An `either` card, builders full, Codex free → the line says `trickster codex run <id>`.
Journey light-own-number (`test/story/story-facts-by-check.test.js`):
1. A clone with `builders: 0` in Light → builder refused; the check records `tests-written` and `built`.
Journey hotfix-full (`test/ship/hotfix.test.js`):
1. Light, the builder place full, a branch `hotfixOf` accepts → the conversation's `trickster ship` goes through (no missing fact stops it: not tried).
2. That ship records `built`: the reviewer is called and no second ship starts.
3. A branch `hotfixOf` rejects → ship records no `built`.
Rules (unit tests): the builders' defaults per profile, night included.
Test files (old ones to update: data file): `test/story/agents-per-profile.test.js`, `test/story/codex-place.test.js`, `test/story/story-facts-by-check.test.js`, `test/ship/hotfix.test.js`, `test/unit/agents-per-profile.test.js`, `test/unit/work-profiles.test.js`, `test/story/spec-ready-light.test.js`, `test/story/start-list.test.js`, `test/story/story-list-safety-rules.test.js`

## Critique
- 1: "fits Codex" asked the start hook to work out too much, and a failed Codex start could block a story → Spec value 8
- 2: the shipped default would make a saved `builders` number untrue → Spec value 4
- 3: two starts could both get the extra place → gone: only Codex takes it, and `codex/jobs.js:run` already allows one job
- 4: a full house would keep `ci-fixer` from a red main or pull request → Spec value 9
- 5: night taking the starting mode's places added a mark and a second pull request → Spec value 5
- 6: a silent builder's refusal did not say when the place frees, and the idle line counted differently → Spec value 10
- 7: a hotfix had no way while the builder places are full → Spec value 7
- 8: places were missed and the key and questions were not in plain words → the key and questions are gone (Spec value 3)

The builder's read of f7cfda107 (6 findings):
- 9: the hotfix exception had no gate or text and lost its review → Spec value 7
- 10: "a refused start is recorded" named no fact and no list → Spec value 8
- 11: the call line contradicts the start hook → Spec value 8
- 12: places were counted wrong → free times and Away: Spec value 10; a reused pid: the job's age limit (data file, Counting the places)
- 13: the settings answer could silently turn the extra builder off → gone with the extra builder
- 14: old tests were missed → declined: no value changes; added to the old tests

The last builder's read of f26ea5230 (4 findings):
- 15: nobody took a story whose own Codex job runs or waits for collect → Spec value 8
- 16: the card rule would refuse a fix round → Spec value 8
- 17: a crashed job would keep Codex busy → data file, Counting the places
- 18: no text made the conversation use Codex → Spec value 8; data file, Who takes this card and Per place
Owner: agreed 26-12, values 616c5290, main f47d7d2de

## Status
- 26-12: drafted from the owner's answers; the critic's 8, the builder's 6 and the last read's 4 findings are taken (Critique).
- 26-12: the owner answered both questions; simplified, four build steps, one pull request. This writer ran nothing: not tried.

| Question | Owner's answer |
|---|---|
| Without Codex, does a friend on Normal get one more builder? | No: "B because for builders they have the setting number!" |
| Does the `careful` set put Codex only in the extra place? | "Yes, Codex only (Recommended)" |

Smaller than f750992a4: no `extraPlace` key, settings question, saved-number marker, no-builder function or Codex reservation; build items 7 → 4.

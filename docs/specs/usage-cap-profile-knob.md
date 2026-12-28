<!-- template: spec v4 -->
# Night cap, day estimate, weekly stop (#1003)

> Superseded for usage limits by [typed-setting-at-night.md, Part B](typed-setting-at-night.md#part-b-one-usage-limit) (#1417): `modes.usageCap` is the one limit, day and night; the day estimate stays and never stops work.
> The night phrase's `cap <50-100|off>` sets that clone setting, which stays after the run; an older stored night cap is ignored without migration.

The design below records #1003 before that replacement.

Feature: three separate usage limits under three names: the night cap, the day estimate and the weekly stop.
Targets: none (no screen change).
Goal: the owner limits one night run, sees where the week stands, and turns the fixed stop off, each on its own.
Who: the clone's owner; the orchestrator reads them before it starts a job.
Not included: a night cap on an Away, on a day session or on the `switch` verb; a day estimate that stops work; a page.

Builds after #934 (`docs/specs/night-run-stays-normal-not-away.md`). Every statement here is about the tree after #934.

## The three
| Name | What it is | Stops work | Set by | Ends |
|---|---|---|---|---|
| night cap | percent of the weekly plan limit for one night run | yes | the night run phrase; none is normal | with that night run |
| day estimate | 12.5% for each day since the weekly reset, the reset day being day 1 | never | nothing to set | each day it moves on |
| weekly stop | percent at which nothing new starts, default 85 | yes, unless off | committed team value; the clone's setting | stays until changed |

## Today
| What | Where |
|---|---|
| The weekly stop is the committed key `modes.usageCap`, 50-100; a clone cannot change or turn it off | `scripts/lib/config.js` |
| No script reads it or shows usage: only skill texts name it | `skills/orchestrate/notice.md`, `modes.md` |
| The night run is the clone switch `nightRun`, a clock time; #934 removes its old cap | `scripts/lib/switches.js`, `scripts/hooks/switch-chat.js` |
| The day estimate is nowhere in the product | none |

## Use cases
- Owner limits tonight's run to 75% → Spec value 1
- Owner starts a night run with no night cap → Spec value 2
- The night run ends and its night cap must not follow into the day → Spec value 3
- Owner wants to see whether the week runs ahead or behind → Spec value 5
- Owner turns the weekly stop off on this clone, or back on → Spec value 7
- A team keeps its committed `modes.usageCap` → Spec value 6
- The orchestrator reads both limits with no permission prompt → Spec value 8
- An agent tries to loosen a limit → Spec value 9
- Owner wants a night cap on the day, with no night run → Not included

## User journeys
First and daily:
- 1. owner types "night run until 12:00, cap 75%" 2. the reply and `trickster story orchestrate --limits` print `night run: until 12:00, night cap 75%` → test: usage-limits
- 1. owner types "night run until 12:00" 2. no night cap is printed → test: usage-limits
- 1. `trickster set modes.usageCap off` 2. `--limits` prints `weekly stop: off (modes.usageCap)` 3. `set --unset` brings back the team value or 85 → test: usage-limits
Failure and recovery:
- A night cap of 0, 101 or a word, or a weekly stop of 49, sets nothing and says why. → test: usage-limits
- A night cap above the weekly stop is stored, and the reply says it never applies. → test: usage-limits
Another person or machine:
- A second clone of the same repository keeps the team's weekly stop. → test: usage-limits
Leaving and off:
- "night run off", or the clock time passing, drops the night cap with the night run. → test: usage-limits

## Behaviour
| Rule | What |
|---|---|
| R1 | The phrase is `night run until HH:MM` with an optional `cap X` (a comma before it and a `%` allowed, also after a space). Anything after `cap` that is not a whole number from 1 to 100 sets nothing: `Switch not set: the night cap is a whole number from 1 to 100`. With the weekly stop on and below the night cap, the reply adds `night cap N% never applies: weekly stop M% stops first` |
| R2 | The `nightRun` entry in `switches.json` gets an optional field `cap`. A new phrase replaces the entry, so no old cap stays; `off` and `--clear` delete it |
| R3 | The switch line reads `night run: until HH:MM, night cap N%`, without the second half when there is none |
| R4 | `modes.usageCap` joins the clone settings like `heavySlots`: `trickster set`, 50-100 or `off`. A wrong value: `modes.usageCap: a whole number from 50 to 100, or off` (a `custom` schema; `union` refuses with other words). The committed key keeps 50-100 only |
| R5 | `trickster story orchestrate` prints, before anything that can stop it (idea expiry, the coordinator lock): `weekly stop: N% (modes.usageCap)` or `weekly stop: off (modes.usageCap)`, then the night run line, `night run: off` included; with `--no-status` (the session start, whose text has a budget) it leaves them out. `--limits` prints those two lines and ends |
| R6 | A job is a `trickster:builder`, a `trickster:test-writer`, a Codex job, and each story or build item the main conversation starts itself (Light). Before each one the orchestrator runs `--limits`, never using an earlier reading, and compares the plan usage with each limit: at or over either, nothing new starts; running work finishes |
| R7 | The hand-off says `paused: night cap N% reached` or `paused: weekly stop N% reached` |
| R8 | Wherever the orchestrator reports plan usage it adds one line: `weekly usage N%, day estimate M%` |

## Spec values
1. A night cap is given only with the night run phrase, 1-100 whole percent.
2. A night run without a night cap is normal: only its clock time and the weekly stop apply.
3. A night cap ends with its night run.
4. The night cap and the weekly stop are checked apart; neither replaces or raises the other.
5. Day estimate = day number x 12.5, at most 100; the day number counts from the day of the user's own last weekly reset (day 1). A day ends at 06:00 local, so a reset in the night belongs to the day before. Last reset = next reset minus 7 days. A guide: it never stops work.
6. The committed `modes.usageCap` stays as it is: same key, range and default 85. No config format change.
7. `trickster set modes.usageCap off` turns the weekly stop off for this clone; a number sets it; `--unset` returns to the team value.
8. The orchestrator reads both limits from `trickster story orchestrate --limits`, which does not ask for permission where `trickster *` is allowed.
9. Both are set only by the owner: the phrase from the owner's own message, `trickster set` with its owner check.
10. With no usage tool the orchestrator says so once and goes on; with no reset time it prints no day estimate.
11. A night cap above an active weekly stop never applies, and the reply says so.

Worked example of value 5, for a reset on Friday night:

| Day | Fri | Sat | Sun | Mon | Tue | Wed | Thu | Fri |
|---|---|---|---|---|---|---|---|---|
| Day number | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| Day estimate | 12.5 | 25 | 37.5 | 50 | 62.5 | 75 | 87.5 | 100 |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the night cap on the switch | 2 |
| B | the weekly stop setting and the printed limits | 2 |
| C | texts and notes | 2 |
| D | tests | 2 |

One branch, one PR. Build items:
- A1 `switches.js`: keep `cap` on the entry, print it in the line
- A2 `switch-chat.js`: the phrase takes the night cap, refuses a bad one, says when it never applies
- B1 `settings.js`: register `modes.usageCap` for clones, with `off`
- B2 `orchestrate.js`: the two limit lines first, and `--limits`
- C1 `notice.md` and `modes.md`: R6-R8, the day estimate and its worked table
- C2 the map's night line, `README.md`, spec notes, `docs/changes/1003-usage-limits.md`
- D1 new `test/unit/usage-limits.test.js`
- D2 edit the old test named in Touches

## Product or this repo
| Change | Which |
|---|---|
| `scripts/`, `skills/` | product |
| `docs/`, `README.md`, `test/` | this repo |

## Reuse
| Piece | From |
|---|---|
| Night cap storage, owner proof, lapse | `scripts/lib/switches.js` `write`, `changeFromChat`, `nightOn` |
| Clone setting, owner check | `scripts/lib/settings.js`, as `heavySlots`; `trickster set` |
| Printed lines | `scripts/story/orchestrate.js` `main`, `switchLine`, the clone's loaded config |

## Touches
| What | Files | Also in #934 |
|---|---|---|
| Night cap | `scripts/lib/switches.js`, `scripts/hooks/switch-chat.js` | yes |
| Weekly stop | `scripts/lib/settings.js`, `scripts/story/orchestrate.js` | no |
| Text | `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md`, `README.md` | yes |
| Text | `scripts/story/workflow-map-kinds.js` (night line, "weekly cap") | no |
| Notes | `docs/specs/one-away-mode.md`, `docs/specs/night-run.md`, `docs/specs/night-run-stays-normal-not-away.md`, `docs/changes/1003-usage-limits.md` | yes |
| Tests, edited | `test/attended-away-rules.test.js` (the skill-text test of the old words) | yes |
| Tests, new | `test/unit/usage-limits.test.js` | no |

- With #1135 (PR #575) merged the edited test is `test/lib/attended-away-rules.test.js`. The new test needs no lane edit.
- Old tests that stay green: `test/journeys/switches-from-chat.test.js` (lines without a night cap are unchanged), the `modes.usageCap` config test.
- A test that lists every clone setting key gains `modes.usageCap`.
- Untouched: `scripts/lib/config.js`, `scripts/lib/migrations.js`, `trickster.config.json`.
- Lanes: as `check` selects them.
- Build items: 8.
- In flight: #934 lands first.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Night cap as a field of the `nightRun` entry | taken: it lapses with the switch, no second record |
| Night cap as its own switch | not taken: two records that must end together |
| `--limits` on orchestrate | taken: a read before every job without the full run and its GitHub reads |
| Weekly stop as the old key, settable per clone | taken: committed values keep working, no format step |
| Weekly stop as a switch row, or a new key name | not taken: a switch row holds one type; a new name needs a format step |
| Weekly stop per work profile | not taken: the owner asked for one clone setting |
| Read the limits with `trickster work` or `trickster switch` | not taken: both ask on every call |

Not included: a script that reads plan usage, a gate that enforces a limit, removing `work.profiles.night.weeklyCap`.

## Threat model
Pacing, not safety gates. Loosening either spends the owner's own quota, so both stay owner-only.

## Design probe
Uncovered: a plan whose usage window is not a week: Not included
General form: a limit on an existing switch entry and a row in the clone settings.
Wins: the three stop sharing one number and one word.
Cost: one short command before each job; no update step for the owner.
Changeability: the formula and the pacing rule are text in `notice.md`; the two values are data.

## Rollout
- No config or state format change: no migration, no `REPAIRS` step, merge at any time.
- Until a clone takes the normal update: its pinned copy does not know the phrase with a cap (nothing is set), ignores an entry's `cap`, and lists a `modes.usageCap` clone entry as `ignored:`.
- Undo: revert the PR; the extra field and entry are ignored.

## Contract
| Item | Change |
|---|---|
| phrase `night run until HH:MM[[,] cap N%]` | optional part new |
| `trickster story orchestrate [--limits]` | new flag; two new first lines |
| `modes.usageCap` committed | kept |
| `modes.usageCap` clone setting | new, with `off` |
| `work.profiles.night.weeklyCap` | left accepted and unread, as #934 leaves it |
| `paused at <n>% weekly usage` | replaced by the two `paused:` lines |

## Test plan
Journey usage-limits (`test/unit/usage-limits.test.js`):
  1. Owner's phrase with cap 75 → entry holds it; reply and `--limits` print it; cap 90 over stop 85 → the reply says it never applies
  2. Phrase without a cap after one with → no night cap
  3. Refused: cap 0, 101, `abc`; `set` of 49 (the R4 words) or by an agent → told why, nothing stored
  4. Cleanup: "night run off", or the clock time passed → `night run: off`, no night cap; with the coordinator lock held, both lines still print
  5. `set modes.usageCap off`, then a number, then `--unset` → each printed; committed config unchanged; a second clone unchanged
  6. A committed `modes.usageCap: 70` with no clone entry → `weekly stop: 70%`
Race: none added; both files are written under their lock.
Rules (unit tests): `notice.md` and `modes.md` name the three by these names, the worked table, the job list of R6, both `paused:` lines, and that the day estimate never stops work.
Test files: `test/unit/usage-limits.test.js`, `test/attended-away-rules.test.js`.

## Critique
Critic: spec-reviewer a-1003-spec-reviewer at 0546639, 5 findings
- Finding 1: taken: the limits are printed by `story orchestrate`, which does not ask.
- Finding 2: owner: three separate limits; the night cap ends with its night run, the weekly stop is a clone setting.
- Finding 3: taken: Touches redone; no `migrations.js` or config edit is left, and the new test needs no lane edit.
- Finding 4: taken: the redesign needs no format bump, so no checkout is blocked after the merge.
- Finding 5: declined: no step deletes `weeklyCap` any more, so nothing is deleted silently.
Critic: spec-reviewer a-1003-spec-reviewer at 01e6b60, 5 findings
- Finding 1: taken: R6 names the main conversation's stories and build items as jobs.
- Finding 2: taken: both lines print first, `night run: off` included, and are read before each job (R5, R6).
- Finding 3: taken: the reply says the night cap never applies (R1, value 11); value 4 stays.
- Finding 4: owner (13-12): the reset Friday is day 1, 12.5% each; worked table under value 5.
- Finding 5: taken: the refusal texts are fixed in R1 and R4, and the stop line names its key.
Owner: recommended answers, unattended 22-12, values 212044f3, main 5c943acd5

## Status
Built (#1003), after #934: see `docs/changes/1003-usage-limits.md`.
Recorded under the owner's standing instruction: the committed `modes.usageCap` stays in place as the team value; `night.weeklyCap` stays unread; the two limits are checked apart.
The 06:00 day end in value 5 is this spec's rule, so that a reset just after midnight still counts the owner's Friday as day 1.

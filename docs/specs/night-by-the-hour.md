<!-- template: spec v4 -->
# A night run planned by the hour (#1415)
Feature: A night run is planned by the hour from a stock of ready stories
Targets: none (no screen change)
Goal: the owner gets as many finished stories as the night can hold, with every question asked while they are still there.
Concepts: problem capacity planning by throughput; design ready buffer, definition of ready; implementation none known; code precedence order (`next-start.js`)
What it is: A night plan by the hour, a daytime stock of ready stories, and the questions before the night.
Why: nobody counts stories against hours; preparation and questions come late.
How it works for you: a few questions by day; at night you type the phrase, see the plan, answer what is left, leave.
What changes: the night has enough ready stories; the morning has a report and the next questions.
Who: the owner, by day and each night; the stock is for every user.
Flow:
  1. By day, at a completion notice, ready + waiting for the answer round + being prepared is below the size → a free agent prepares the next one; `Stock: 7 of 12 ready` shows.
  2. Owner types "night run until 12:00" in chat → ready stories start; the plan table: each story's end time, the spares, the stock, what is missing.
  3. The plan's yes is asked as plain text; owner says yes → the chosen stories are above the line.
  4. Once the owner wrote again: first rounds, specs and critiques, one answer session → it says that was the last question and shows the plan again.
  5. From 00:00 it builds only ready stories.
  6. At 11:30 → no new start; last merges, the night report, the questions for the next night written in it.
Who can do what: only the owner starts a night and answers.
Created / changed: specs on story branches by day; builds at the phrase; a marker at the next message; order and line at the yes; answers in the story log.
Ends / cleanup: no stored plan; of the stock the last count and its time; the night ends at its time.
Settings: `work.profiles.night.from` (00:00), `.wrapUp` (30 min), `.spare` (25%); `work.profiles.<name>.stock` (pace × night hours, 0 = off).
Notifications: one plan, first rounds, one answer session, one morning report; by day, rounds of up to 4.
Reuse: `specSources` and `assess({ sources })`, shared as `steps-plan.js` does; #1406's `firstRound`; `startsOf` (order); `rowOf` (ready); `stale-specs.js` `scan`; `night-status.js` `startOf` (one night); `recap.js` `mergedStories`; `estimates.js` `storyEstimate`; `limitLines`; new: `night-plan.js`, `stock.js`.
Not included: typed settings at night; Light mode with Codex; a plan for Away; a stored plan; a dashboard view; merge-rule changes.
Open questions: none.

Rules: `night-by-the-hour-data.md`.

## Use cases
- Owner wants to see what fits first → Spec value 1
- A project has no past runs → Spec value 2
- Owner wants to answer everything first → Spec value 3
- Owner starts early with few ready stories → Spec value 4
- A spec is missing during the night → Spec value 5
- The list is done early → Spec value 6
- Owner wakes up → Spec value 7
- Owner leaves at once → Spec value 10
- Owner approves something before 00:00 → Spec value 11
- Owner wants the night prepared by day → Spec value 13
- A merge touches a prepared story → Spec value 15
- Owner wants no preparation ahead → Spec value 16
- Owner types a setting during the night → Spec value 8
- Owner wants a plan for an Away block → Not included

## User journeys
First and daily:
- 1. a merge by day 2. stock short 3. next story prepared 4. questions in a round 5. the line shows the new count → test: stock
- 1. phrase typed 2. ready builds start 3. plan shown 4. yes 5. what is left is asked 6. report → test: night-plan
Failure and recovery:
- 1. too few ready stories 2. plan names what to ask 3. unanswered ones stay out → test: night-plan
- 1. phrase typed 2. owner leaves without an answer 3. ready stories run, no window waits → test: night-start
- 1. a merge touches a prepared story 2. it leaves the count 3. checked, it counts again → test: stock
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. "night run off" 2. no wrap-up line, asking works as by day → test: night-gate
- 1. `stock` set to 0 2. no line, nothing prepared ahead → test: stock

## Spec values
1. The start shows a full plan by the hour: as many stories as really fit by the pace of the last nights, with spares; the owner says yes.
2. With no pace known yet, the plan uses a default and says so.
3. All questions come before the night: each story's first round, then specs and critiques for all planned stories, then one answer session for all of them, which ends the preparation.
4. A start before 00:00 is preparation; ready stories are built meanwhile.
5. From 00:00 only the ready stock is built. A free agent prepares the next night, only for answered stories.
6. A list done early goes on with the next ready stories.
7. From 11:30: last merges, report, questions for the next night.
8. A setting the owner types during a night works at once, except one that makes a safety check looser; an agent can do neither. It is built as its own story.
9. After the preparation recommended answers are taken, screens too; only loosening a safety check waits.
10. Ready stories start building as soon as the night phrase is typed, also before 00:00 (owner: "Yes, at once"); the plan's yes only settles the line.
11. Until 00:00 questions and approvals work as by day (owner: "Yes, as by day"), from your first message after the phrase: before it no window opens.
12. For every user, a daytime stock: about one night of ready stories (measured pace times the night's hours; here about 12). Ready means first questions answered, spec, critique and answer round done.
13. By day, while ready + waiting for the answer round + being prepared is below the size (checked at every completion notice, a finished spec agent's too), a free agent prepares the next story in plan order, one preparation at a time; questions come in rounds of up to 4 when a few wait, never while the user is writing. A story whose first questions are not answered gets no draft.
14. The night then shows the plan, asks what is left, and starts.
15. It replaces the limit of three specs in advance. Each story keeps its short check against what merged since, right before it is built; a story whose files a merge touched counts as ready only after that check.
16. The number is a setting per work profile, with a default from the pace; 0 = no stock.

## Parts
One pull request each, in this order.

| Part | One concern | Build items |
|---|---|---|
| A | the shared spec read, `orchestrate --plan`, its knobs | 5 |
| C | wrap-up line in `--limits` (with A) | 1 |
| E | the daytime stock (after #1406) | 5 |
| B | the night's line and rules (after #1406) | 2 |
| D | asking as by day before `from` (risky route) | 2 |

## Touches
**Files and callers** (under `scripts/` or `skills/orchestrate/`)

| Part | File | Change | Callers |
|---|---|---|---|
| A | `story/spec-ready.js` `findSpecs`, `readRefusal`, `riskyHeld` | take specs already read | `ready-list.js` `rowOf`; others unchanged |
| A | `story/ready-list.js` `lines`, `rowOf` | one `specSources` read; rows as data | `orchestrate.js`, `night-plan.js` |
| A | `night-plan.js` (new), `orchestrate.js` `main` | the plan, `--plan` | `cli-cards.js` |
| A | `story/next-start.js` `startsOf` | also returns the ordered `free` | `lines`, `steps-plan.js`, unchanged |
| A | `story/night-status.js` `startOf` | the one-night rule shared | `run` |
| A | `lib/config-work.js`, `settings.js` `valueOf` | knobs `from`, `wrapUp`, `spare` | config readers |
| C | `story/orchestrate.js` `limitLines` | the wrap-up line | `--limits` readers |
| E | `story/stock.js` (new), `ready-list.js` `rowOf` | count, order, last count; a reason code per row | `orchestrate.js`, `cli-status.js`, `next-start.js` |
| E | `story/spec-ready.js` `riskyHeld` | the night's rule asked by day | `rowOf`; `cards.js`, `next-start.js` unchanged |
| E | `story/store.js` `asRead` | mark `preparing`, never saved | `one-list.js` |
| E | `one-list.js` `inFlight`, `heldBy` | a `preparing` story takes no place; its build is a new start | `store.js`, `start-list.js`, `next-start.js`, `needs-you.js` |
| E | `next-start.js` `reachedText`, the sort keys | the stock gap, not three | `next-start.js` `lines` |
| E | `orchestrate.js`, `cli-status.js`, `config-work.js` | count, last count, knob `stock` | the user, `trickster settings` |
| E | `modes.md` "Light" ("next specs" line), `plan.md` "The computed part", "The plan in chat", `notice.md` "On every completion notice" | the stock rules; a start check for each story | skill `orchestrate` |
| B | `story/ready-list.js` | `NIGHT_PREPARATION` beside `PREPARATION` (Away) | `guided-collab.js`; `work/cli.js` unchanged |
| B | `skills/orchestrate/preparation.md`, `modes.md` "Night run" | the night's steps | skill `orchestrate` |
| D | `hooks/guided-collab.js` | marks the owner's first message after the phrase | `ask-gate.js` |
| D | `hooks/ask-gate.js` `held`, `modes.md` "Unattended" | nothing held before `from`, once marked | `shell-gates.js` |

**Gone or changed**: changed `PREPARATION` (B), `never approve a lane`, `held` (D); gone `The next 2-3 specs are prepared meanwhile` (E); changed `only the next three` (E); changed `Write the specs of` (E)

**Old tests**: in `night-by-the-hour-data.md`.

**Lanes**: those the files select
**Build items**: 15
**In flight**:
- #1406 (agreed): `rowOf`, `PREPARATION`, `firstRound`. Lands before E and B; A merges with it.
- #1078: owns the Light builder wording; this story the "next specs" line. Both edit `config-work.js` (its `extraPlace` knob may go). `modes.md` may not grow.
- #1412 declares `story/**`, #1199 `story/*`: check both before the build.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Count from prompt text | differs each time |
| Stories placed on lanes, or sized by default minutes | shared review and merge lane; far too many stories |
| Typed settings at night here; knob `stories` as stock size | own story; caps flight, not stock |
| Question window right after the phrase | stops the night if the owner left |

## Design probe
Uncovered: a story filed at night: next plan. A usage stop: printed only. Claude Code's own Allow prompts: Not included.
General form: the plan orders the ready rows, the stock counts them; Away could use both.
Wins: preparation leaves the night; `--ready` gets faster.
Cost: no agent or GitHub call; specs that go stale; the owner's rounds.
Changeability: knobs; rules in `night-plan.js`, `stock.js`.
Loop: a short full count opens the refill, one preparation at a time; the phrase opens the night, the report closes it.

## Rollout
- No migration: four optional knobs, two state files (not tried).
- An older pinned copy has no `--plan` and ignores an unknown clone setting.
- Undo: revert; left `stock.json` and `night-seen.json` are ignored, prepared specs stay on their branches.

## Contract
- New: `story orchestrate --plan [--until]` and its lines; the wrap-up line; the stock line (in `status` with its time); four settings.
- Changed: the night preparation line; before `from` nothing is held once the owner wrote again; `Line reached`; places in flight.
- Kept: `--ready` rows, night phrases, merge rules, subagent refusals.

## Test plan
Journey night-plan (`test/story/night-plan.test.js`):
  1. Past nights and ready stories → end times, range and usual, stock line, limit lines; only the last stock count written
  2. Under 2 past nights → 1 an hour, said so
  3. Too few ready → names only as many stories as fill the gap
  4. A story with an open question → never in the table
  5. Little time left → the long story is not listed to start, a smaller one is
  6. In the last `wrapUp` minutes → `--limits` prints the wrap-up line; night off → none
  7. Many stories with specs → `--ready` rows unchanged, specs read once
Journey night-start (`test/lib/unattended-prep.test.js`):
  1. Phrase typed → the night line: ready stories first, no question window
  2. `work --away <time>` → the Away line
Journey night-gate (`test/unit/night-gate.test.js`, new, fixed clock):
  1. Night on, a message after the phrase, before `from` → the Allow question
  2. Refused: no message since the phrase → today's line
  3. Refused: after `from`, or phrase typed after `from` → today's line
  4. Refused: a subagent → as today
Journey stock (`test/story/stock.test.js`):
  1. Ready stories above and below the line → the line counts both, with the size
  2. Prepared story, branch holds only its spec → counted; risky with an agreed spec, by day → counted
  3. A merge touches its files → not counted; `--still-right` → counted
  4. Open question or unasked → not counted; only those filling the gap wait for first answers
  5. Spec agents ran, no work fact → no place taken, a waiting builder starts; a live builder → one place
  6. `stock` 0 or no open story → no line; few → size = those; no pace → `(default: no nights measured yet)`
  7. `status`, session start → last count and time, or nothing
  8. Count over 5 s → says how many unchecked, no refill
Rules (unit tests): past-night grouping and the 1-hour floor; pace, default and tonight's pace; spares rounding; `from` when already past; stock size unset, set and without pace.
Text only: rounds, refill, moves.
Test files: `test/unit/night-gate.test.js`, `test/unit/usage-limits.test.js`, `test/story/night-plan.test.js`, `test/story/stock.test.js`, `test/story/next-start.test.js`, `test/lib/unattended-prep.test.js`

## Open questions
None.

## Critique
Critic: spec-reviewer 26-12 at eeabfba5e, 8 findings
- 1: the preparation order asked before the specs → Spec value 3
- 2: a phrase then silence built nothing → Spec value 10
- 3: lane placement gave no honest plan → Spec value 1
- 4: thin pace, a new project's plan far too full → Spec value 2
- 5: typed settings too big, their base gone → Spec value 8
- 6: `from` existed only in text → Spec value 11
- 7: a slow PC or a usage stop broke the plan silently → Spec value 1
- 8: order not the start order, stale Touches → Spec value 1
Critic: spec-reviewer 26-12 at 7d2c33eb5, 5 findings
- 9: refill condition → Spec value 13
- 10: count too slow for status → Spec value 12
- 11: preparation blocked a build → Spec value 13
- 12: no order for unprepared → Spec value 15
- 13: size and default → Spec value 16
Critic: spec-reviewer 26-12 at 063b745f6, 8 findings
- 14: a 2 min 48 s list cannot fit a 5 s count → Spec value 12
- 15: `startsOf` misses prepared stories → Spec value 1
- 16: no fact says a story is only prepared → Spec value 13
- 17: a question window or Allow prompt stops an empty-chair night → Spec value 11
- 18: stock groups do not fit #1406's rows → Spec value 13
- 19: night and Away shared one text → Spec value 14
- 20: started specs were not finished first → Spec value 13
- 21: parts could not ship alone → Spec value 1
Owner: agreed 26-12, values eda42309, main f47d7d2de

## Status
Done: all three reads taken, both owner answers in. Not tried: no test or code run.
Next: the Q&A and the yes.
Open: none.

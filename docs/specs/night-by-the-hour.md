<!-- template: spec v4 -->
# A night run planned by the hour (#1415)
Feature: A night run is planned by the hour from a stock of ready stories
Targets: none (no screen change)
Goal: the owner gets as many finished stories as the night can hold, with every question asked while they are still there.
Concepts: problem capacity planning by measured throughput; design ready buffer, definition of ready; implementation none known; code precedence order (`scripts/story/next-start.js`)
What it is: A table of the night by the hour, a stock of ready stories kept by day, and the questions before the night starts.
Why: a night starts with stories nobody counted against the hours, preparation begins only at the night phrase, and questions come late or never.
How it works for you: by day you answer a few questions now and then; at night you type the phrase, see the plan, answer what is left, and leave.
What changes: the night has enough ready stories, and the morning has a report and the next questions.
Who: the owner, by day and once a night; the stock is for every user.
Flow:
  1. By day a story merges and the stock is short → a free agent prepares the next one; `Stock: 7 of 12 ready` shows.
  2. Owner types "night run until 12:00" in chat → ready stories start; the plan table: each story's end time, the spares, the stock, what is missing.
  3. Owner says yes → the chosen stories are above the line.
  4. Main conversation asks what is left: first rounds, then specs and critiques, then one answer session → it says that was the last question and shows the plan again.
  5. From 00:00 it builds only ready stories.
  6. At 11:30 → no new start; last merges, the night report, the questions for the next night written in it.
Who can do what: only the owner starts a night and answers.
Created / changed: by day, specs on the stories' branches; at the phrase, ready builds; at the yes, the order and the line; the answers in the story log.
Ends / cleanup: the plan and the stock are computed and never stored; the night ends at its time.
Settings: `work.profiles.night.from` (00:00), `.wrapUp` (30 minutes), `.spare` (25 percent of the planned stories); `work.profiles.<name>.stock` (pace × night hours, 0 = off).
Notifications: one plan, the first rounds, one answer session, one morning report; by day, rounds of up to 4 questions.
Reuse: `next-start.js` `startsOf` (the order); `ready-list.js` `rowOf` (the definition of ready); `stale-specs.js` `scan` (a merge touched it); the `Start check:` notes (`plan.md`, skill `retro`); the `switch-set` facts, grouped by the one-night rule in `night-status.js` `startOf` (not exported today); `recap.js` `mergedStories`; `estimates.js` `storyEstimate`; `orchestrate.js` `limitLines`; new: `scripts/story/night-plan.js`, `scripts/story/stock.js`.
Not included: typed settings at night (own story); Light mode with Codex; a plan for Away; a stored plan; a dashboard view; a change to merge rules.
Open questions: the two under "Open questions".

The rules of the plan, the night and the stock: `night-by-the-hour-data.md`.

## Use cases
- Owner wants to see what fits before anything is built → Spec value 1
- A project has no past runs → Spec value 2
- Owner wants to answer everything first, then not be asked → Spec value 3
- Owner starts in the evening with few ready stories → Spec value 4
- Night is running and a spec is still missing → Spec value 5
- The list is done early → Spec value 6
- Owner wakes up → Spec value 7
- Owner types the phrase and leaves at once → Spec value 10
- Owner is still there before 00:00 and approves something → Spec value 11
- Owner works by day and wants the night already prepared → Spec value 13
- A merge changes files of a prepared story → Spec value 15
- Owner wants no preparation ahead → Spec value 16
- Owner types a setting during the night → Spec value 8
- Owner wants a plan for an Away block → Not included

## User journeys
First and daily:
- 1. a merge by day 2. stock short 3. next story prepared 4. questions in a round 5. the line shows the new count → test: stock
- 1. phrase typed 2. ready builds start 3. plan shown 4. yes 5. what is left is asked 6. report → test: night-plan
Failure and recovery:
- 1. too few ready stories 2. plan names what to ask 3. unanswered ones stay out → test: night-plan
- 1. phrase typed 2. owner leaves without an answer 3. ready stories start anyway → test: night-start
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
10. Ready builds start at the phrase, before any question; the yes only settles the line. (recommended, open question 2)
11. Before 00:00, asking and approvals work as by day. (recommended, open question 1)
12. For every user, a daytime stock: about one night of ready stories (measured pace times the night's hours; here about 12). Ready means first questions answered, spec, critique and answer round done.
13. By day, when a story merges and the stock is short, a free agent prepares the next story in plan order; questions come in rounds of up to 4 when a few wait, never while the user is writing. A story whose first questions are not answered gets no draft.
14. The night then shows the plan, asks what is left, and starts.
15. It replaces the limit of three specs in advance. Each story keeps its short check against what merged since, right before it is built; a story whose files a merge touched counts as ready only after that check.
16. The number is a setting per work profile, with a default from the pace; 0 = no stock.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `orchestrate --plan` and its knobs | 4 |
| B | the night's rules: start, rounds, done early | 2 |
| C | wrap-up line in `--limits` | 1 |
| D | asking as by day before `from` (risky route) | 1 |
| E | the daytime stock: knob, count line, refill rules | 3 |

A, C and E each ship alone (E's default is 12 until A's pace is there). B needs A and #1406. D needs A's `from` knob.

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/night-plan.js` (new) | the plan | `orchestrate.js` |
| A | `scripts/story/next-start.js` `startsOf` | also returns the ordered `free` stories | `next-start.js` `lines`, other callers unchanged |
| A | `scripts/story/ready-list.js` `lines`, `orchestrate.js` `main` | rows as data; `--plan` | `night-plan.js`, `cli-cards.js` |
| A | `scripts/story/night-status.js` `startOf` | the one-night rule shared | `night-status.js` `run` |
| A | `scripts/lib/config-work.js`, `settings.js` `valueOf` | optional knobs `from`, `wrapUp`, `spare` | config readers |
| B | `scripts/story/ready-list.js` `PREPARATION` | the night line: builds first, `--plan`, the rounds | `guided-collab.js`, `work/cli.js` |
| B | `skills/orchestrate/preparation.md`, `modes.md` "Night run" | the night table | skill `orchestrate` |
| C | `scripts/story/orchestrate.js` `limitLines` | the wrap-up line | `--limits` readers |
| D | `scripts/hooks/ask-gate.js` `held`, `modes.md` "Unattended" | nothing held before `from` | `shell-gates.js` |
| E | `scripts/story/stock.js` (new), `scripts/story/ready-list.js` `rowOf`, `lines` | count over all open stories; risky by the night's rule | `orchestrate.js`, `cli-status.js` |
| E | `scripts/story/orchestrate.js` `main`, `scripts/story/cli-status.js` | the stock line | skill `orchestrate`, the user |
| E | `scripts/lib/config-work.js` | optional knob `stock` | `stock.js`, `trickster settings` |
| E | `skills/orchestrate/modes.md` "Light", `plan.md` "The computed part" and "The plan in chat", `notice.md` "On every completion notice" | the stock rules; the start check for each story, not the next three | skill `orchestrate` |

**Gone or changed**: changed `PREPARATION` (B); changed `Round, at most 4 questions` (B); changed `never approve a lane` (D); changed `held` (D); gone `The next 2-3 specs are prepared meanwhile` (E); changed `only the next three` (E)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/next-start.test.js` | keep | `free` is an added field | A |
| `test/story/ready-list.test.js` | keep | rows unchanged | A, E |
| `test/unit/usage-limits.test.js` | keep | by day no new line | C |
| `test/lib/night-start.test.js`, `unattended-prep.test.js` | update | the night's preparation line | B |
| `test/unit/ask-gate.test.js` | update | the night cases are after `from` | D |

**Lanes**: those the files select
**Build items**: 11
**In flight**: #1406 (agreed, 30fe260aa) changes `ready-list.js` (`rowOf`, `PREPARATION`) and lands first; it also refuses a draft before the first round. #1412 declares `scripts/story/**`, #1199 `scripts/story/*`: check both again before the build.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Prompt text makes the plan or the count | times and counts would differ each time |
| Stories placed on lanes (`estimates.js` `place`) | review, checks and merge share one lane, so builders change nothing and the fit is wrong |
| Default minutes as the size of the night | far more stories than past nights merged |
| Typed settings at night in this spec | a gate change larger than the plan; its own story |
| Knob `stories` as the stock size | it caps stories in flight, another number |

## Design probe
Uncovered: a story filed during the night: the next night's plan. A usage stop: the plan prints it, and does not predict it.
General form: the plan is `ordered ready stories × pace`, the stock a count of the same ready rows; an Away plan could call both later (`awayPlan` in `needs-you.js` stays).
Wins: part E alone moves preparation out of the night; part A shows each evening whether enough is ready.
Cost: the plan and the count are commands, no agent, no GitHub call. The stock costs specs that may go stale and their tokens. The owner's time: the question rounds.
Changeability: the numbers are knobs; the rules sit in `night-plan.js` and `stock.js`.
Loop: a merge opens the refill, a full stock closes it; the phrase opens the night, wrap-up and report close it; a short stock shows in the line, a missing report in `story status --night`.

## Rollout
- No migration: the four knobs are optional and absent from written configs (not tried).
- An older pinned copy has no `--plan` and ignores an unknown clone setting.
- Undo: revert; no state to clean, prepared specs stay on their branches.

## Contract
- New: `story orchestrate --plan [--until]` and its lines; the wrap-up line; the stock line; four settings.
- Changed: the night preparation line; before `from` a night run holds no question.
- Kept: `--ready` rows, the night phrases, merge rules, subagent refusals.

## Test plan
Journey night-plan (`test/story/night-plan.test.js`):
  1. Past nights and ready stories → end times, range and usual, stock line, limit lines; nothing written
  2. Under 2 past nights → 1 an hour, said so
  3. Too few ready → names only as many stories as fill the gap
  4. A story with an open question → never in the table
  5. Little time left → the long story is not listed to start, a smaller one is
  6. In the last `wrapUp` minutes → `--limits` prints the wrap-up line; night off → none
Journey night-start (`test/lib/unattended-prep.test.js`):
  1. Phrase typed, no answer → the line says ready stories start before any question
Journey night-gate (`test/unit/ask-gate.test.js`):
  1. Night on, before `from` → the Allow question, as by day
  2. Refused: after `from` → today's line
  3. Phrase typed after `from` → today's line at once
  4. Refused: a subagent → as today
Journey stock (`test/story/stock.test.js`):
  1. Ready stories above and below the line → the line counts both, with the size
  2. A prepared story whose branch holds only its spec, after its spec agents ran → counted
  3. A risky story with an agreed spec, by day → counted
  4. A merge touches its files → not counted; `--still-right` → counted
  5. A story with an open question → not counted, named as waiting
  6. `stock` 0 → no line
Rules (unit tests): past-night grouping and the 1-hour floor; pace, default and tonight's pace; spares rounding; `from` when already past; stock size unset, set and without pace.
Not tested by code (rule text): the rounds, the refill, moving stories.
Test files: `test/story/night-plan.test.js`, `test/story/stock.test.js`, `test/lib/unattended-prep.test.js`, `test/unit/ask-gate.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | From the phrase until 00:00, may asking and approvals work as by day? | Yes: you are still there; a question left open then waits for you |
| 2 | May ready builds start at the phrase, before your yes on the plan? | Yes: a phrase then silence still builds |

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

## Status
Done: spec changed after the critic; the daytime stock added (values 12 to 16), not read by the critic. Not tried: no test or code run.
Next: a critic read of values 12 to 16, then the Q&A.
Open: the two questions above.

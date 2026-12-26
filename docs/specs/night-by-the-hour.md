<!-- template: spec v4 -->
# A night run planned by the hour (#1415)
Feature: A night run is planned by the hour from a stock of ready stories
Targets: none (no screen change)
Goal: the owner gets as many finished stories as the night can hold, with every question asked while they are still there.
Concepts: problem capacity planning by measured throughput; design ready buffer, definition of ready; implementation none known; code precedence order (`scripts/story/next-start.js`)
What it is: A table of the night by the hour, the stock it needs, and the questions before it starts.
Why: a night starts with stories nobody counted against the hours, and questions come late or never.
How it works for you: you type the night phrase, ready stories start, you see the plan, answer the questions, and leave.
What changes: the night has enough ready stories, and the morning has a report and the next questions.
Who: the owner, once a night.
Flow:
  1. Owner types "night run until 12:00" in chat → ready stories start; the plan table: each story's end time, the spares, the stock, what is missing.
  2. Owner says yes → the chosen stories are above the line.
  3. Main conversation asks each story's first round with the question tool, then writes specs and critiques, then one answer session → it says that was the last question and shows the plan again.
  4. From 00:00 it builds only ready stories.
  5. At 11:30 → no new start; last merges, the night report, the questions for the next night written in it.
Who can do what: only the owner starts a night and answers.
Created / changed: at the phrase, ready builds; at the yes, the order and the line; the answers in the story log.
Ends / cleanup: the plan is computed and never stored; the night ends at its time.
Settings: `work.profiles.night.from` (00:00), `.wrapUp` (30 minutes), `.spare` (25 percent of the planned stories).
Notifications: one plan, the first rounds, one answer session, one morning report.
Reuse: `next-start.js` `startsOf` (the order); `ready-list.js` `rowOf` (the definition of ready); the `switch-set` facts, grouped by the one-night rule in `night-status.js` `startOf` (not exported today); `recap.js` `mergedStories`; `estimates.js` `storyEstimate`; `orchestrate.js` `limitLines`; new: `scripts/story/night-plan.js`.
Not included: typed settings at night (own story); Light mode with Codex; a plan for Away; a stored plan; a dashboard view; a change to merge rules.
Open questions: the one under "Open questions".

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
- Owner types a setting during the night → Spec value 8
- Owner wants a plan for an Away block → Not included

## User journeys
First and daily:
- 1. phrase typed 2. ready builds start 3. plan shown 4. yes 5. first rounds 6. answer session 7. report → test: night-plan
Failure and recovery:
- 1. too few ready stories 2. plan names what to ask 3. unanswered ones stay out → test: night-plan
- 1. phrase typed 2. owner leaves without an answer 3. ready stories start anyway → test: night-start
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. "night run off" 2. no wrap-up line, asking works as by day → test: night-gate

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
10. Ready builds start at the phrase, before any question; the yes only settles the line. (recommended, not yet asked)
11. Before 00:00, asking and approvals work as by day. (recommended, open question 1)

## The plan: `trickster story orchestrate --plan [--until HH:MM]`
The script computes and prints it; the session shows it as it is. It reads only.

| Piece | Rule |
|---|---|
| Window | now until the end (the switch's time, else `--until`, else the night `until`) minus `wrapUp` |
| Past night | one `nightRun` switch-on until its end or "off"; a moved end is the same night; under 1 hour is skipped |
| Pace | merged stories per hour in the last 5 past nights: print lowest to highest and the usual (median) |
| No pace | under 2 past nights: 1 story an hour, and the line says so |
| Tonight's pace | replaces the usual after an hour of building with 2 merges |
| Size of the night | pace × window hours = planned stories; spares = `spare` percent of that, rounded up |
| Ready | a `--ready` row of group `ready` (spec agreed or none needed, no open question, not held, not too big) |
| Order | `startsOf`: above the line first, then below it; ready ones waiting for a story or a file come after |
| End time | story k ends at now + k / pace |
| Too late | a story whose estimate is longer than the time left is not started; a smaller ready one goes first |
| Stock | ready, planned, spares; missing ones: the next stories to ask about (rows `needs your answer`, `spec first`, then below the line), only as many as fill the gap |

```
Night until 12:00, wrap up 11:30
| End by | Story    | Estimate |
| 21:13  | #12 name | 48 min   |
| 22:16  | #14 name | default  |
Stock: 3 ready of 14, plus 4 spares: ask about #31, #32, …
Pace: 0.8 to 2.9 stories an hour, usual 0.95 (last 5 nights)
weekly stop: 85% (modes.usageCap)
night run: until 12:00
```
- `default`: the build phase has under 5 runs of its kind; other phases are not judged.
- The two last lines are `limitLines`: a usage stop can end the night early.
- shortcut: the end time counts stories whatever their size; weigh by estimate if the plan is often off.

## The night

| Time | Main conversation |
|---|---|
| Phrase typed | start every ready story, then run `--plan` and show it |
| Then | one question: yes / change; on yes the chosen stories are moved above the line (`story move <id> above --why`), never the line past unready ones |
| First rounds | each story that needs one (question tool, #1406) |
| Specs | a spec and a critic read for every planned story that passed |
| Answer session | all their points at once; then "that was the last question" and `--plan` again; the preparation ends |
| No answer | #1406 (`docs/specs/first-round.md` values 4 and 7): recommended answers, screens too; loosening a safety check waits; a first round never answered waits |
| Specs not finished by `from` | those stories wait; the ready ones are built |
| From `from` | only the ready stock is built; a free agent drafts for the next night only a story that passed the first round |
| Each merge | run `--plan` again; start only what can still end |
| Planned done, time left | move the next ready story above the line |
| Wrap-up | `orchestrate --limits` prints `night: wrap up from 11:30: start nothing new; merge, report, questions`; a background timer wakes the session |
| Report | `trickster story status --night`, then the open questions as text; asked with the tool at the owner's next message (today's `nightOver`) |

- Changed for a night run only: the one plain message and the 10-minute timer (night start, #1318) give way to these rounds. Away keeps them.

## Before `from`
`from` is its first occurrence after the phrase; when that is not before the end, or the phrase comes later the same night, it is already past.

| Thing | Before `from` | From `from` |
|---|---|---|
| Asking and approvals (`ask-gate.js` `held`; lane approval in `modes.md`) | as by day | as today |
| Merges of approved risky pull requests | as today (the user's switches decide) | as today |
| Everything else of a night run | as today | as today |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `orchestrate --plan` and its knobs | 4 |
| B | the night's rules: start, rounds, stock, done early | 2 |
| C | wrap-up line in `--limits` | 1 |
| D | asking as by day before `from` (risky route) | 1 |

A and C each ship alone. B needs A and #1406. D needs A's `from` knob.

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
| B | `skills/orchestrate/preparation.md`, `modes.md` "Night run" | the table above | skill `orchestrate` |
| C | `scripts/story/orchestrate.js` `limitLines` | the wrap-up line | `--limits` readers |
| D | `scripts/hooks/ask-gate.js` `held`, `modes.md` "Unattended" | nothing held before `from` | `shell-gates.js` |

**Gone or changed**: changed `PREPARATION` (B); changed `Round, at most 4 questions` (B); changed `never approve a lane` (D); changed `held` (D)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/next-start.test.js` | keep | `free` is an added field | A |
| `test/story/ready-list.test.js` | keep | rows unchanged | A |
| `test/unit/usage-limits.test.js` | keep | by day no new line | C |
| `test/lib/night-start.test.js`, `unattended-prep.test.js` | update | the night's preparation line | B |
| `test/unit/ask-gate.test.js` | update | the night cases are after `from` | D |

**Lanes**: those the files select
**Build items**: 8
**In flight**: #1406 (agreed, 30fe260aa) changes `ready-list.js` (`rowOf`, `PREPARATION`) and lands first. #1412 declares `scripts/story/**`, #1199 `scripts/story/*`: check both again before the build.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Prompt text makes the plan | times and counts would differ each night |
| Stories placed on lanes (`estimates.js` `place`) | review, checks and merge share one lane, so builders change nothing and the fit is wrong |
| Default minutes as the size of the night | far more stories than past nights merged |
| Typed settings at night in this spec | a gate change larger than the plan; its own story |

## Design probe
Uncovered: a story filed during the night: the next night's plan. A usage stop: the plan prints it, and does not predict it.
General form: the plan is `ordered ready stories × pace`; an Away plan could call it later (`awayPlan` in `needs-you.js` stays).
Wins: part A alone shows each evening whether enough is ready.
Cost: one command, no agent, no GitHub call. The owner's time: one first round per missing story and one answer session.
Changeability: the numbers are knobs; the rules sit in `night-plan.js`.
Loop: the phrase opens it; wrap-up and report close it; a missing report shows in `story status --night`.

## Rollout
- No migration: the three knobs are optional and absent from written configs (not tried).
- An older pinned copy has no `--plan` and ignores an unknown clone setting.
- Undo: revert; no state to clean.

## Contract
- New: `story orchestrate --plan [--until]` and its lines; the wrap-up line; three settings.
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
Rules (unit tests): past-night grouping and the 1-hour floor; pace, default and tonight's pace; spares rounding; `from` when already past.
Not tested by code (rule text): the rounds, the stock rule, moving stories.
Test files: `test/story/night-plan.test.js`, `test/lib/unattended-prep.test.js`, `test/unit/ask-gate.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | From the phrase until 00:00, may asking and approvals work as by day? | Yes: you are still there; a question left open then waits for you |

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
Done: spec changed after the critic. Not tried: no test or code run.
Next: the Q&A.
Open: the question above.

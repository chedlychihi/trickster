<!-- template: spec v4 -->
# A night run planned by the hour (#1415)
Feature: A night run is planned by the hour from a stock of ready stories
Targets: none (no screen change)
Goal: the owner gets as many finished stories as the night can hold, with every question asked while they are still there.
Concepts: problem capacity planning by measured throughput; design ready buffer, definition of ready; implementation none known; code list scheduling on lanes (`scripts/story/estimates.js`)
What it is: A table of the night by the hour, the questions before it starts, and settings you can still change.
Why: a night starts with stories nobody counted against the hours, questions come late or never, and a setting typed at night is refused.
How it works for you: you type the night phrase, see the plan, say yes, answer all questions, and leave.
What changes: the night has enough ready stories, and the morning has a report and the next questions.
Who: the owner, once a night.
Flow:
  1. Owner types "night run until 12:00" in chat → the plan table: start and end of each story, the spares, the hours covered, what is missing.
  2. Owner says yes → the line ends after the last spare; ready stories start building.
  3. Main conversation asks story by story with the question tool, in rounds → the last round says it was the last.
  4. Until 00:00 it prepares specs of answered stories; from 00:00 it builds only ready ones.
  5. At 11:30 → no new start; last merges, the night report, the questions for the next night written in it.
Who can do what: only the owner starts a night and answers. Only the owner's own message leads to a setting change at night; an agent cannot start one.
Created / changed: nothing before the yes; then the line (`story line after <id> --goal --until`) and the answers in the story log.
Ends / cleanup: the plan is computed and never stored; the night ends at its time.
Settings: `work.profiles.night.from` (00:00), `.wrapUp` (30 minutes), `.spare` (25 percent of the night).
Notifications: one plan, the question rounds, one morning report.
Reuse: `estimates.js` (`storyEstimate`, `place`, `freshLanes`); `ready-list.js` `rowOf` is the definition of ready; `night-status.js` `startOf` and `recap.js` `mergedStories` for past nights; `orchestrate.js` `limitLines`; `switch-chat.js` and `lib/switches.js` for what is looser; skill `questions`; new: `scripts/story/night-plan.js`.
Not included: Light mode with Codex; a plan for Away; a stored plan; a dashboard view; a change to merge rules; a change to who may type a switch.
Open questions: the three under "Open questions".

## Use cases
- Owner wants to see what fits before anything is built → Spec value 1
- A project has no past runs → Spec value 2
- Owner wants to answer everything first, then not be asked → Spec value 3
- Owner starts in the evening with few ready stories → Spec value 4
- Night is running and a spec is still missing → Spec value 5
- The list is done early → Spec value 6
- Owner wakes up → Spec value 7
- Owner types a setting during the night → Spec value 8
- Owner wants a plan for an Away block → Not included

## User journeys
First and daily:
- 1. phrase typed 2. plan shown 3. yes 4. rounds 5. silence 6. report → test: night-plan
Failure and recovery:
- 1. too few ready stories 2. plan names what to ask 3. unanswered ones stay out → test: night-plan
- 1. owner types a looser setting at night 2. refused with the way out → test: night-settings
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. "night run off" 2. no wrap-up line, settings work as by day → test: night-settings

## Spec values
1. The start shows a full plan by the hour: as many stories as really fit by the pace of the last nights, with spares; the owner says yes.
2. With no pace known yet, the plan uses the default minutes and says so.
3. All questions come before the night, story by story, in as many rounds as needed; none until the end.
4. A start before 00:00 is preparation: questions, then specs; ready stories are built meanwhile.
5. From 00:00 only the ready stock is built. A free agent prepares the next night, only for answered stories.
6. A list done early goes on with the next ready stories.
7. From 11:30: last merges, report, questions for the next night.
8. A setting the owner types during a night works at once, except one that makes a safety check looser; an agent can do neither.

## The plan: `trickster story orchestrate --plan [--until HH:MM]`
The script computes and prints it; the session shows it as it is. It reads only.

| Piece | Rule |
|---|---|
| Window | now until the end (the switch's time, else `--until`, else the night `until`) minus `wrapUp` |
| Ready | a `--ready` row of group `ready` (spec agreed or none needed, no open question, not held, not too big) |
| Order | `ready` rows in line order, waits honoured, then ready stories below the line |
| Times | `storyEstimate` placed on lanes; builder lanes = the profile's `builders`, at least 1 |
| Pace of the last nights | merged stories per night hour, median of the last 5 nights of at least 1 hour; used from 2 nights on |
| Cap | planned stories ≤ pace × window hours; the next ready ones are spares |
| Spares | ready stories after the planned ones, until they cover `spare` percent of the night |
| Short | planned or spare hours missing: the next stories to ask about, in list order (rows `needs your answer`, `spec first`, then below the line), only as many as fill the gap |

```
Night until 12:00, wrap up 11:30
| Start | End   | Story       | Estimate |
| 20:10 | 21:00 | #12 name    | 7 runs   |
| 20:10 | 20:55 | #14 name    | default  |
Spares: #20, #21 (2 h 10)
Covered: 11 h 30 of 15 h 20 · short 3 h 50: ask about #31, #32
Pace: 1.4 stories an hour (last 4 nights)
```
Fewer than 2 nights: `Pace: not known yet, default minutes`. An estimate with under 5 runs of its kind reads `default` (today's `few`).

shortcut: the cap counts stories whatever their size; weigh by estimate if the plan is often off.

## The night

| Time | Main conversation |
|---|---|
| Phrase typed | run `--plan`, show it, one question: yes / change |
| Yes | line set after the last spare; ready builds start in the background |
| Then | question rounds (question tool), one story per round, up to 4 questions; answers logged as today (first round: `--first-round`, #1406); short stories are asked first |
| Last round done | say "that was the last question"; run `--plan` again, show the new cover line |
| Until `from` | specs and critic for answered stories |
| From `from` | only the ready stock is built; a free agent drafts for the next night only a story that passes the first round (#1406 refuses the others) |
| Line reached, time left | run `--plan`; move the line after the next ready story |
| Wrap-up | `orchestrate --limits` prints `night: wrap up from 11:30: start nothing new; merge, report, questions`; a background timer wakes the session |
| Report | `trickster story status --night`, then the unanswered and new questions as text; asked with the tool at the owner's next message (today's `nightOver`) |

- A story nobody answered gets no default answer for its first round and stays out.
- Changed for a night run only: the one plain message and the 10-minute timer (night start, #1318) give way to the rounds. Away keeps them.
- A start after `from` has no preparation: the rounds run, then the stock is built.

## Settings typed at night (part D)

| Change | During a night run |
|---|---|
| `switch`, looser: value not the default, row not `stricter`, not `awayOk` (today's Away rule, `switch-chat.js`) | refused |
| `switch`, any other, incl. `nightRun` and `autoMerge` | works |
| `profile`: a check profile of equal or higher rank (`lib/profile.js` `stricter`) | works |
| `profile`: a lower rank, `--proof`, `--ci-parallel`, `--clear`, `--ci` | refused |
| `set`, `unset` (registry of non-gate settings, `lib/settings.js`), `work <profile>`, `work --checks` | works |
| `approve`, `setup`, `merge`, `ship`, `first-push`, `audit`, `work --away <time>` | held as today |

- "Works": a typed switch phrase applies at once; any other change shows today's Allow question.
- That question appears only when the current turn started with the owner's message. `guided-collab.js` saves this for each prompt (same record as #1406's message time).
- A subagent, or the main conversation woken by a notice: today's `Not run: put it in the morning report …`.
- A typed looser switch phrase is applied today; it will answer `Nothing set: it makes a check looser and a night run is on; type "night run off" first`.
- The predicate is one function in `lib/switches.js`, read by `switch-chat.js` and `ask-gate.js`.
- Not tried: whether a background task notice reaches the prompt hook with another sender. The builder checks it first; if it does not, the gate keeps refusing and only typed phrases ship.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `orchestrate --plan` and its three knobs | 3 |
| B | the night's rules: plan, rounds, stock, done early | 2 |
| C | wrap-up line in `--limits` | 1 |
| D | typed settings at night (risky route) | 4 |

A, C and D each ship alone. B needs A and #1406.

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/night-plan.js` (new) | the plan | `orchestrate.js` |
| A | `scripts/story/ready-list.js` `lines` | rows returned as data beside the lines | `orchestrate.js`, `night-plan.js`; `rowOf` unchanged |
| A | `scripts/story/orchestrate.js` `main` | `--plan` | `cli-cards.js` |
| A | `scripts/lib/config-work.js`, `settings.js` `valueOf` | optional knobs `from`, `wrapUp`, `spare` | config readers |
| B | `scripts/story/ready-list.js` `PREPARATION` | the night line names `--plan` and the rounds; Away keeps its text | `guided-collab.js`, `work/cli.js` |
| B | `skills/orchestrate/preparation.md`, `modes.md` "Night run" | the table above | skill `orchestrate` |
| C | `scripts/story/orchestrate.js` `limitLines` | the wrap-up line | `--limits` readers |
| D | `scripts/hooks/ask-gate.js` `held` | the table above | `shell-gates.js` |
| D | `scripts/hooks/switch-chat.js`, `guided-collab.js`, `lib/switches.js` | predicate, turn record | `hooks/hooks.json` |

**Gone or changed**: changed `"one message (never the question tool)"` for a night (B); changed `"Round, at most 4 questions"` (B); changed `"hold every change at night"` (D)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-start.test.js`, `unattended-prep.test.js` | update | the night's preparation line | B |
| `test/story/ready-list.test.js` | keep | rows unchanged | A |
| `test/unit/usage-limits.test.js` | keep | by day no new line | C |
| `test/unit/ask-gate.test.js` | update | night refusals for settings | D |
| `test/unit/switches-from-chat.test.js`, `switch-chat-words.test.js` | update if a night case sets a looser switch (not tried) | refused at night | D |
| `test/lib/night-over-questions.test.js` | keep | same hook | D |

**Lanes**: those the files select
**Build items**: 10
**In flight**: #1406 declares `orchestrate.js`, `ready-list.js`, `guided-collab.js`: it lands first. #1199 declares `scripts/story/*`: check again before the build.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Prompt text makes the plan | times and counts would differ each night |
| Estimates alone | they ignore waiting between steps; the owner asked for the pace of past nights |
| Pace alone | it has no per-story times for the table |
| A new list of safety settings | the switch table, check profile rank and settings registry already say it |

## Design probe
Uncovered: a usage limit that ends the night early: not included, today's stop lines say it. A story filed during the night: the next night's plan.
General form: the plan is `ready rows × estimates × pace`; an Away plan could call it later (`awayPlan` in `needs-you.js` stays).
Wins: part A alone shows each evening whether enough is ready.
Cost: one command, no agent, no GitHub call; the owner's time is the question rounds.
Changeability: the numbers are knobs; the rules sit in `night-plan.js`.
Loop: the phrase opens it; wrap-up and report close it; a missing report shows in `story status --night`.

## Rollout
- No migration: the three knobs are optional and absent from written configs (not tried).
- An older pinned copy has no `--plan` and ignores an unknown clone setting.
- Undo part D: revert; no state to clean, the turn record is overwritten each prompt.

## Contract
- New: `story orchestrate --plan [--until]` and its lines; the wrap-up line; the looser-at-night refusals; three settings.
- Changed: the night preparation line; a setting the owner asks for at night is no longer refused; a looser typed switch is.
- Kept: `--ready` rows, the night phrases, merge rules, subagent refusals.

## Test plan
Journey night-plan (`test/story/night-plan.test.js`):
  1. Two past nights and ready stories → times, spares, cover line, pace; nothing written
  2. No past nights → `not known yet`
  3. Too few ready → `short`, naming only as many as fill the gap
  4. A story with an open question → never in the table
  5. In the last `wrapUp` minutes → `--limits` prints the wrap-up line; night off → none
Journey night-settings (`test/unit/ask-gate.test.js`, `test/unit/switches-from-chat.test.js`):
  1. Night on, owner's turn, `work light` → the Allow question
  2. Refused: looser switch or profile → the looser line, nothing changed
  3. Refused: subagent, or a turn not from the owner → today's line
  4. Race: owner message then notice → the notice's turn is refused
  5. `night run off` → as by day
Rules (unit tests): pace median and its 2-night floor; cap and spares; the looser predicate per switch row.
Not tested by code (rule text): the rounds, the stock rule, moving the line.
Test files: `test/story/night-plan.test.js`, `test/unit/ask-gate.test.js`, `test/unit/switches-from-chat.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | A question round waits until you answer (not tried: no time limit seen). What if you leave in the middle? | Ready builds start before round 1 and go on; the rest waits, no default answers |
| 2 | How many spares? | A quarter of the night |
| 3 | `set` and work-speed changes can turn a spec check from block to warn. At night? | Allow them: they are not safety gates |

## Status
Done: spec drafted from the first-round answers. Not tried: no test or code run.
Next: critic, then the Q&A on the open questions.
Open: the three questions above.

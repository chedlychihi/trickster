<!-- template: spec v4 -->
# A night run planned by the hour (#1415)
Feature: A night run is planned by the hour from a stock of ready stories
Targets: none (no screen change)
Goal: the owner gets as many finished stories as the night can hold.
Concepts: problem capacity planning by throughput; design ready buffer, definition of ready; implementation derived state; code `asRead`, `ready-list.js`
What it is: the ready list shows when each story should be done and how many a usual night still lacks.
Why: nobody counts ready stories against a night, and a prepared story takes a place as if it were being built.
How it works for you: at night the list shows an hour per ready story; by day agents keep a usual night's worth ready.
What changes: a night has enough ready stories, and preparing them blocks no build.
Who: the owner, by day and each night; the stock is for every user.
Flow:
  1. By day, at a completion notice with fewer ready stories than a usual night → a free agent prepares the next story in list order, one at a time.
  2. Owner types the night phrase → the night begins; `--ready` is shown, each ready row with its hour, then the usual-night line.
  3. The list is done before the night ends → the next ready stories move above the line.
  4. 30 min before the end → nothing new starts; last merges, report, questions for the next night.
Who can do what: only the owner starts a night and answers. Created: nothing new is stored. Ends: the night at its time.
Settings: none. Notifications: none new.
Reuse: `ready-list.js:lines` (hour, usual line); `recap.js:mergedStories` (merges); `night-status.js:endOf` (night's end); `store.js:asRead` with `sync.js:startsWork` (prepared story); `spec-ready.js:riskyHeld`.
Not included: typed settings at night (#1417); a stored plan; a new setting, file, command or guard.
Open questions: none.
## Use cases
- Owner wants to see what fits in the night → Spec value 1
- A project with no night measured → Spec value 6
- Owner wants the night prepared by day → Spec value 4
- The list is done early → Spec value 2
- A prepared story waits for its build → Spec value 4
- A merge touches a prepared story → Spec value 7
## User journeys
First and daily:
- 1. phrase typed 2. list with hours 3. ready stories build → test: usual night
- 1. a merge by day 2. fewer ready than a usual night 3. next story prepared 4. it takes no place → test: prepared story
Failure and recovery: none: no new state; a story with no agreed spec still reads `spec first`
Another person or machine: none: same as First and daily above
Leaving and off: none: with the night run off the list shows no hours
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | ready stories: waiting, counted, timed | 3 |
## Spec values
1. The user, 26-12: "A night: normally 00:00 to 12:00. Start: a full plan by the hour, as many stories as really fit by the pace of the last nights, with spares; they say yes."
2. The user, 26-12: "A list done early goes on with the next ready stories."
3. The user, 26-12: "11:30: last merges, report, questions for the next night."
4. The user, 26-12: "about 12 ready stories (about one night at the measured pace); ready = first questions answered, spec, critique, answer round done. By day, when a story merges and the stock is short, a free agent prepares the next one; questions in rounds of up to 4 when a few wait. It replaces the limit of three specs in advance; each story keeps its short check right before it is built."
5. The user, 26-12: "Ready stories start building at the phrase, also before 00:00."
6. The user, 28-12: "The night begins when the user types the phrase, no special time before 00:00; the stock follows the usual night (middle of the last five nights, 12 when nothing is measured), no setting; spares are the ready stories beyond the plan".
7. Agreed 28-12 (recommended answer): a story touched by a merge stays counted and is checked right before its build.
8. The user, 28-12: "Cut done parts per area by questions, and ship the start check line to all projects". The first half is #927; the second is build item 3.
## Build items
### 1. A prepared story is a waiting story
- Prepared: derived stage `doing`, no agent, and no fact that `startsWork` accepts. `store.js:asRead` reads it as `todo`; nothing is written.
- So it counts in no place (`one-list.js:inFlight`), is held by the cap (`heldBy`) and can be `next:` (`next-start.js` `WAITING`).
- `riskyHeld` by day asks the night's question: an agreed spec is not `left out: risky route`. Away stays as it is.
### 2. Hours and the usual night in `--ready`
| Piece | Rule |
|---|---|
| Night's end | the running night's end, else `modes.morning` |
| Usual night | middle of the stories merged between 00:00 and that time, over the last 5 days with such a merge, today left out; even count rounds down |
| Pace | usual night / hours from 00:00 to the end |
| Hour | night run on only: ready row k (list order) reads `ready, done about HH:MM` = now + k / pace; other text of the row is kept |
| Spare | a ready row whose hour is later than 30 min before the end reads `ready, spare` |
| Line | before the counts, day and night: `A usual night merges 12: 6 ready, 6 short` (short is never below 0) |
| Not measured | `A usual night merges 12 (default: no night measured): …` |
### 3. Texts only
| File | Change |
|---|---|
| `skills/orchestrate/modes.md` | 30 min before the end start nothing new; list done early: move the next ready stories above the line. Both join the night-end sentence of `dead-zones.md` (#1438) |
| `skills/orchestrate/modes.md` | "The next 2-3 specs are prepared meanwhile" goes, if it is still there |
| `skills/orchestrate/notice.md` | fewer ready than a usual night: a free agent prepares the next story in list order, one at a time |
| `skills/orchestrate/plan.md` | "only the next three" becomes each story, right before its build: first what can go or which general rule covers it, then what merged since; a cut of an agreed point is asked |
## Touches
**Files and callers**: `store.js:asRead` (every `store.read`); `spec-ready.js:riskyHeld` (`ready-list.js:rowOf`, `cards.js`, `next-start.js`); `ready-list.js:lines` (`orchestrate.js`); `night-status.js:endOf` (exported); the three texts.
**Readers of `doing`**: `one-list.js:inFlight` also serves `needs-you.js:awayPlan` and `next-start.js`. `checkpoint.js`, `drift.js`, `status-state.js`, `plan-computed.js` and `story-view.js` then read a prepared story as not started (read only, not tried).
**Gone or changed**: changed `riskyHeld` (by day); changed `only the next three`; gone `The next 2-3 specs are prepared meanwhile`
**Old tests**:
| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/night-plan.test.js`, `test/helpers/fixed-clock.js` | drop | written on this branch for the dropped plan | A |
| `test/story/next-start.test.js`, `test/unit/usage-limits.test.js` | update | the `free` test and the `fixClock` lines go | A |
| `test/story/derived-caps.test.js` | update | `doing` cases get a work fact | A |
| `test/story/ready-list.test.js` | update | risky by day (near lines 61 and 185) | A |
| `test/story/derived-stage.test.js`, `short-path-caps.test.js`, `session-checkpoint.test.js`, `test/unit/work-profiles-cap.test.js`, `story-panel` and the board fixtures through `test/helpers/stage-moves.js` | update | seeds meant to be in work get an agent or a work fact (spec miss, found in the build) | A |
| `test/story/ready-list.test.js`, `next-start.test.js` | update | night rows carry the hour (spec miss, found in the build) | A |
| `test/unit/red-main.test.js` | keep | its stories have no agreed spec, so `riskyHeld` still holds them | A |
**Lanes**: those the files select
**Build items**: 3
**In flight**: builds after #1417 (`modes.md`, `notice.md`), #1438 (`modes.md`) and #1467 (`one-list.js`, same texts).
## Alternatives and non-goals
- Refused: `--plan`, `stock.js`, state files, settings, 25% spares: the ready list already is the plan and the count.
- Refused: asking by day before 00:00, "too late" by estimate, a session-start stock line.
## Design probe
Uncovered: work done by hand with no work fact reads as waiting → Not included
General form: a story is in flight only once work on it began.
Wins: prepared stories stop filling the places; the night's lack is one line.
Cost: no agent, GitHub call or new file.
Changeability: the usual night and the hour live in `ready-list.js`.
Loop: fewer ready than a usual night opens a preparation, the line shows it closed; the phrase opens the night, the report closes it.
## Rollout
- No migration and no new state; undo by revert.
## Contract
- New in `--ready`: the usual-night line; `ready, done about HH:MM` and `ready, spare` during a night.
- Changed: a prepared story reads `todo`; by day a risky story with no yes reads its spec's state, not `left out`.
- Kept: the counts line stays last; night phrases; merge rules.
## Test plan
Journey prepared story (`test/story/derived-caps.test.js`, `next-start.test.js`, `ready-list.test.js`):
  1. Branch with only a spec, no agent → no place taken, `next:` names it
  2. Refused: cap full of worked stories → the prepared one is held
  3. By day, risky with an agreed spec → ready, not left out
Journey usual night (`test/story/ready-list.test.js`, time through `openStore`'s `now`):
  1. Five measured days → the middle, ready and short counts
  2. None measured → 12, and says default
  3. Night on → hours by pace, later rows spare; night off → no hours
Rules (unit tests): the texts of build item 3 are not unit-tested.
Test files: `test/story/derived-caps.test.js`, `test/story/next-start.test.js`, `test/story/ready-list.test.js`
## Critique
spec-reviewer 27-12 at `f113737db`, 6 findings:
- 1: no plan module → Spec value 6
- 2: no stock code → Spec value 6
- 3: no asking before 00:00 → Spec value 6
- 4: a prepared story counts as in flight → Spec value 4
- 5: typed settings and night table are on main or elsewhere → declined: nothing to build here
- 6: spares, unmeasured night, touched stories → Spec value 7
Owner: agreed 28-12, values 5a93eb7d, main 1b8c84812
## Status
Done: prepared stories read as waiting; the day ready list checks risky specs; usual-night counts, hours, spares and the per-story start check are implemented.
Next: the main conversation adds the night-end and stock-preparation lines in `modes.md` and `notice.md`.
Not tried: a whole night with the hours on real merges.

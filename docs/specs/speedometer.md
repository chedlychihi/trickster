<!-- template: spec v4 -->
# Speedometer: the time line names the waits (#1178)

Feature: a story's time line says how long it was worked on and what it waited for.
Targets: none yet (words only, on the story window's time line).
Words: "Agents ran <time>, some side by side." → "worked <time>, waited <time>: <time> for your answer, …" (not confirmed yet)
Goal: a user sees where a story lost its time.
Concepts: problem lead time; design value stream mapping (process time, wait time); implementation merging intervals over an event log; code `storyTime`, `afterMerge`, `startOf`, facts
What it is: each story's time line now says what the time went into.
Why: it shows the total and the agents' time, not why the rest passed.
How it works for you: you read one line in the story's window, and again at the merge.
What changes: a long story shows whether it waited for you, for another story or for its merge.
Who: every user, when a story takes long and at each merge.
Flow:
  1. You open a story's window → `3 h 50 min from start to merge: worked 45 min, waited 3 h: 2 h for your answer, 1 h for checks and merge; 5 min other.`
  2. A story merges → `#7: merged, 3 h 50 min after the start: worked 45 min, waited 3 h: …; 5 min other; tokens …`
Who can do what: whoever sees the window or the merge output reads the line; nobody changes it.
Created / changed: one mark, `unattended`, on the `spec-agreed` fact when no user was asked.
Ends / cleanup: nothing new is kept; facts and runs age out as today.
Settings: none
Notifications: none; the merge line goes where it goes today.
Reuse: `scripts/dashboard/story-time.js:timeOf` and `scripts/lib/cost.js:afterMerge` both count start to merge; both now call one new count and wording in `scripts/lib/story-clock.js` (a new file: `cost.js` is near the size limit).
Not included: an own page, a hint, a setting, `next` and `status`, figures over many stories, a verdict on the work, time before the first agent run.
Open questions: the three under Status.

## Use cases

- A user asks why a story took so long → Spec value 1
- A story is still open and the user asks what it waits for → Spec value 1
- A night run agreed a spec with nobody asked → Spec value 3
- The main conversation built the story itself → Spec value 4
- A user wants to compare stories or periods → Not included

## User journeys

First and daily:
- 1. A spec is read, you answer 2 hours later 2. the story is built, shipped, merged 3. the window and the merge line name both waits → test: story-time
Failure and recovery:
- 1. A start or end is missing from the record 2. that time is `other`, the line still shows → test: missing
Another person or machine: none: a clone counts only its own record, as today
Leaving and off: none: there is nothing to turn off, only a line

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | The waits on the time line | 3 |

- A1 the count and its words (values 1 to 4) · A2 the two places that print it · A3 the `unattended` mark, the note

## Spec values

1. One line per story: the total, then the work time and the waits by cause, largest first, `other` last. For example: `worked 45 min, waited 3 h: 2 h for your answer, 1 h for GitHub`.
2. The line informs and does not judge: no hint, no mark, no target, no own page, no setting, no comparison over stories.
3. Each minute between today's start and today's end (the merge, else now) has the first cause that fits:

| Words | From recorded facts |
|---|---|
| `worked` | An agent or Codex job ran (run log, running list); side by side counts once. A `pr-shipper` run after `shipped` does not count |
| `for your answer` | `critiqued` to the next `spec-agreed` without the `unattended` mark; `look-asked` to the next `look-ok` |
| `for another story` | A `hold` that names stories or PRs, until `unhold`, the merge of all named stories, or the next agent start |
| `for checks and merge` | `shipped` to the next `merged` |
| `other` | Every other minute. It is not counted in `waited` |

4. What cannot be told is `other`, never guessed.
   - An end that never came: in a merged story it opens nothing; in an open one it lasts until now, or until the next `tests-written` or `built`.
   - `waited` is the sum of the three waits. Parts under 1 minute are `other`, and `other` is the total less the parts shown.
   - A part with no time is left out. A story with no measured run, a closed one and an old one read as today.

## Touches

**Files and callers**:
- `scripts/lib/story-clock.js` (new): called by the two below
- `scripts/dashboard/story-time.js` `timeOf` (caller: `storyTime`, from `scripts/dashboard/story-data.js`)
- `scripts/lib/cost.js` `afterMerge` (caller: `scripts/story/worktree-do.js`)
- `dashboard-src/story/TimeTook.jsx` `sentence` (caller: `Checklist.jsx`), and the built asset
- `scripts/story/spec-agree.js`: the mark
- `docs/features/board.md`, `docs/changes/1178-speedometer.md` (new)

**Gone or changed**: changed `Agents ran` (the story window's sentence); changed `after the start` (the merge line, minutes become h and min)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/story-time.test.js` | update | the sentences and the merge line | A |
| `test/story/took-line.test.js` | update | the merge line's time form | A |
| `test/story/speedometer.test.js`, `test/story/speedometer-retro.test.js`, `test/unit/speed.test.js`, `test/helpers/speedometer.js` | drop | the replaced spec's tests (commit 5e25271e) | A |
| `test/story/workflow-map.test.js` | update | back to `main`: at most 6 lines, `next` gains none | A |

**Lanes**: dashboard, story, unit, docs
**Build items**: 3
**In flight**: #1483 declares `scripts/`, #1411 `dashboard-src/`; #1078 shares no file.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Causes for a full cap, a session that was off, nothing running | The first is rare, the other two are guesses: all are `other` |
| An open question counts as waiting for you | It does not show that the story stands still |
| GitHub's check times as the GitHub wait | Projects without GitHub have none; ship to merge covers both |
| A timer, or a record of the main conversation's work | A second clock; a new record for one line |

## Design probe

Uncovered: a story worked on in two clones shows each clone's half → Not included
General form: one count over facts and runs; a new cause is one more row of its table
Wins: both places that show a story's time say the same from one function
Cost: no new fact kind, no token, no CI minute; the window reads no extra file
Changeability: causes, order and words are in `scripts/lib/story-clock.js`
Loop: none: the line is read, nothing is opened

Measured 28-12 with a throwaway count close to value 3 over this clone's last 40 merged stories: worked 14%, your answer 35%, checks and merge 8%, another story 3%, other 40%.

## Rollout

No migration. Older stories are counted too; their unattended yes has no mark and reads as your answer. Undo: revert.

## Contract

- Changed: the story window's time sentence; the merge line `#n: merged, … after the start`.
- New: `data.unattended` on `spec-agreed`, read only by the count.
- Kept: the step list under the sentence, `built in …`, `story cost`, `next`, `status`, the retro.

## Test plan

Journey story-time (`test/dashboard/story-time.test.js`):
  1. Seeded facts and runs with each cause → the sentence names them, largest first, and the parts add up to the total
  2. The same story merges → the merge line carries the same parts
  3. An open story whose spec was read → `for your answer` grows until now
Journey missing (`test/unit/story-clock.test.js`):
  1. A `critiqued` without a yes, a `shipped` without a merge in a merged story, a broken line → `other`, the line still shows
Rules (`test/unit/story-clock.test.js`): each row of value 3 and their order; two runs side by side; the `pr-shipper` run after `shipped`; the `unattended` mark; a hold in words only; two ships and merges; parts under 1 minute
Test files: `test/dashboard/story-time.test.js`, `test/story/took-line.test.js`, `test/unit/story-clock.test.js`

## Status

Respecced 28-12 after the specs migration, not read by the critic, not agreed, not built. Next: the critic, then these questions.

| Question | Recommended |
|---|---|
| From the spec being read to your yes counts as your answer, though the question may come later: keep it so? | Yes: nothing records when the question was shown |
| The wait from ship to merge: call it "for checks and merge" or "for GitHub"? | "for checks and merge": it also holds in projects without GitHub |
| About 40% of the time reads "other" (nothing ran, or the main conversation worked): accept it? | Yes: naming it would be a guess or a new record |

<!-- template: spec v4 -->
# Speedometer: the time line names the waits (#1178)

Feature: a story's time line says how long an agent worked on it and what it waited for.
Targets: none (words only).
Words: "Agents ran <time>, some side by side." → "worked <time>, waited …; <time> no agent at work" (not confirmed yet)
Goal: a user sees where a story lost its time.
Concepts: problem lead time; design value stream mapping (process time, wait time); implementation merging intervals over an event log; code `storyTime`, `afterMerge`, facts
What it is: each story's time line now says what the time went into.
Why: it shows the total and the agents' time, not why the rest passed.
How it works for you: you read one line in the story's window, and again at the merge.
What changes: a long story shows whether it waited for a yes on its spec or for its merge.
Who: every user, when a story takes long and at each merge.
Flow:
  1. You open a story's window → the sentence of value 4
  2. A story merges → `#7: merged, 3 h 50 min after the start: worked 45 min, waited 3 h: …; 5 min no agent at work; tokens …`
Who can do what: whoever sees the window or the merge output reads the line; nobody changes it.
Created / changed: nothing is recorded anew.
Ends / cleanup: facts and runs age out as today.
Settings: none
Notifications: none; the merge line goes where it goes today.
Reuse: `scripts/dashboard/story-time.js:timeOf` and `scripts/lib/cost.js:afterMerge` both count start to merge; both call one new `clockWords` in `scripts/lib/story-clock.js` (`cost.js` is near the size limit).
Not included: an own page, a hint, a setting, a verdict, figures over many stories, time before the first agent run.
Open questions: the one under Status.

## Use cases

- A user asks why a story took so long → Spec value 1
- A story is still open and the user asks what is outstanding → Spec value 4
- Nobody was asked and no agent ran → Spec value 3
- A user wants to compare stories or periods → Not included

## User journeys

First and daily:
- 1. A spec is read and agreed 2 hours later 2. the story is built, shipped, merged 3. window and merge line name both waits → test: story-time
Failure and recovery:
- 1. An end is missing from the record 2. the line still shows → test: missing
Another person or machine: none: a clone counts only its own record, as today
Leaving and off: none: there is nothing to turn off, only a line

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | The waits on the time line | 2 |

- A1 the count and its words · A2 the two places that print it

## Spec values

1. One line per story with the work time and the waits by cause, for example: `worked 45 min, waited 3 h: 2 h for your answer, 1 h for GitHub`.
2. The line informs and does not judge. It names what was outstanding, never who or why.
3. Each minute from today's start to the line's end has the first that fits:

| Words | From recorded facts |
|---|---|
| `worked` | An agent or Codex job ran (run log, running list) |
| waited `for a yes on its spec` | `critiqued` to the next `spec-agreed` |
| waited `for its merge` | `shipped` to the next `merged`, else to the line's end |
| `no agent at work` | Every other minute; last, not counted in `waited` |

   - The window ends at the last `merged`, else now. The merge line ends at the `merged` fact of this PR, else now.
   - A spec read with no yes: in a merged story it counts nothing; in an open one until the next `tests-written` or `built`, else now.
4. The window's sentence:

| Story | Sentence |
|---|---|
| Merged | `3 h 50 min from start to merge: worked 45 min, waited 3 h: 2 h for a yes on its spec, 1 h for its merge; 5 min no agent at work.` |
| Open | `2 h 5 min since the start: worked 45 min, waited 1 h 20 min for a yes on its spec.` |
| Closed | `worked 41 min.` |

   - A part with no time is left out; a wait under 1 minute counts as `no agent at work`. Parts add up to the total; the longer wait stands first.
   - After it, as today: `1 run was not measured.` and the tokens sentence. `Not measured` stories read as today.
   - Side by side counts once; the text under the steps adds `Side by side counts once.`

## Touches

**Files and callers**:
- `scripts/lib/story-clock.js` (new): `clockWords` counts and words the line; the server calls it, the page prints its text
- `scripts/dashboard/story-time.js` `timeOf` (caller: `storyTime`, from `story-data.js`)
- `scripts/lib/cost.js` `afterMerge` (caller: `scripts/story/worktree-do.js`, reached from `scripts/ship/merge.js`, `train.js`, `train-github.js`)
- `dashboard-src/story/TimeTook.jsx` `sentence` (caller: `Checklist.jsx`), and the built asset
- `docs/features/screens.md` "Time a story took", `docs/features/board.md`, `docs/changes/1178-speedometer.md` (new)

**Gone or changed**: changed `Agents ran` (the window's sentence); changed `after the start` (the merge line, minutes become h and min)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/story-time.test.js` | update | the sentences and the merge line | A |
| `test/story/took-line.test.js` | update | the merge line's time form | A |
| `test/story/speedometer.test.js`, `test/story/speedometer-retro.test.js`, `test/unit/speed.test.js`, `test/helpers/speedometer.js` | drop | the replaced spec's tests (commit 5e25271e) | A |
| `test/story/workflow-map.test.js` | update | back to `main`: at most 6 lines | A |

**Lanes**: dashboard, story, unit, docs
**Build items**: 2
**In flight**: #1483 declares `scripts/`, #1411 `dashboard-src/`; #1078 shares no file.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A wait for another story | A hold has no reliable end: nothing writes `unhold`, `story resume` writes no fact |
| A wait for a look, or an own rule for `pr-shipper` | Rare; `worked` means an agent ran |
| GitHub's check times | Projects without GitHub have none |
| A new record of who was asked, or of the main conversation's work | A new record for one line |

## Design probe

Uncovered: a story worked on in two clones shows each clone's half → Not included
General form: one count over facts and runs; a new wait is one more row of value 3
Wins: both places that show a story's time say the same from one function
Cost: no new record, no token, no CI minute
Changeability: causes and words are in `scripts/lib/story-clock.js`
Loop: none: the line is read, nothing is opened

## Rollout

No migration; older stories are counted too. Undo: revert.

## Contract

- Changed: the window's time sentence; the merge line `#n: merged, … after the start`.
- Kept: `time.agentSeconds`, the step list, `built in …`, `story cost`, `next`, `status`, the retro.

## Test plan

Journey story-time (`test/dashboard/story-time.test.js`):
  1. A merged, an open and a closed story → the sentences of value 4, parts adding up
  2. Two merges, the second merge line printed before its `merged` fact → it ends now, not at the first merge
Journey missing (`test/unit/story-clock.test.js`):
  1. A read with no yes, a ship with no merge, a broken line → value 3's ends, the line still shows
Rules (`test/unit/story-clock.test.js`): each row of value 3 and their order; side by side; waits under 1 minute
Test files: `test/dashboard/story-time.test.js`, `test/story/took-line.test.js`, `test/unit/story-clock.test.js`

## Critique

- "for your answer" claimed a question was asked → Spec value 3
- An `unattended` field for one label → declined: not needed once the words say only what was outstanding
- "other" hid what it was → Spec value 3
- A hold has no reliable end → declined: the wait for another story is cut (Alternatives and non-goals)
- Look pair and `pr-shipper` exception → declined: both cut (Alternatives and non-goals)
- The merge line ended at another PR's merge → Spec value 3
- Sentences per story state, one wording function, `screens.md` → Spec value 4

## Status

Critic findings taken 28-12; not agreed, not built. Next: this question.

| Question | Recommended |
|---|---|
| The line says "for a yes on its spec" and "for its merge", not "for your answer" and "for GitHub" as in your example. Use these words? | Yes: the record shows what was missing, not whether you were asked or GitHub was slow |

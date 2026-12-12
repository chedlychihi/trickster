<!-- template: spec v4 -->
# Tracks kept by the orchestrator, and a plan ranked by gain (story #855)

Feature: the orchestrator groups stories with a common angle in tracks, fills them and offers to close them; every accepted story names its goal and
  expected gain, and the planner ranks by gain for the effort and says why.
Goal: the owner, 09-12 and 12-12: fixes sit scattered on the board, plans are ordered by feeling, and tracks exist only where somebody typed them.
Who: the owner of any project (reads tracks and plans, says yes to a new track); the main conversation (fills, suggests, ranks).
Flow:
  1. The owner accepts an Inbox story in triage. The question shows its proposed goal, gain, size and track.
  2. On the yes, one command saves them. The story is in its track, and one line says so.
  3. The planner prints the path, each story with its "because".
  4. At Batch done one command lists the open stories in no track and the tracks whose stories are all merged.
  5. The orchestrator suggests at most one new track and the tracks to close, in the Batch done question. The owner picks.
Who can do what: placing a story in an existing track: the main conversation, unasked, one line each time. Adding, renaming, ordering or retiring a track:
  the main conversation after the owner's yes. An agent: neither, refused as today (`fact-guard.js`).
Created / changed: two fields on a story (`goal`, `gain`); `declined` in `plan.json`; nothing before the owner's yes in triage.
Ends / cleanup: the fields stay with the story; a retired track is kept as today (the last 20); the last 20 declined names are kept.
Settings: none. Goal weights are equal, as decided 09-12.
Notifications: none of their own; the lines sit in the triage, plan and Batch done texts.
Reuse: `scripts/story/tracks.js` `VERBS` and `write` (the one writer of `plan.json`), `scripts/story/stories.js` `setStory` (the `size` field as the model),
  `scripts/story/sweep-apply.js` `one` (saves a proposal's fields with its accept), `scripts/story/planner.js` `rankPath` and `pathLine`,
  `scripts/story/needs-you.js` `awayPlan`, `scripts/story/estimates.js` `storyEstimate`. New: one pure function that scores a story; none exists (searched
  `gain`, `score`, `weight` under `scripts/story`).
Not included: goal weights per project; a dashboard page for tracks; measuring the real gain after a merge; moving stories between tracks unasked;
  main stories, which keep saying what belongs together while a track says in which order and why.
Open questions: 1. the unit of the gain; 2. what wins when track order and gain disagree; 3. the open stories that have no goal and gain yet.

## Use cases

- The owner wants stories with the same angle together when they accept them → Spec value 5
- The owner wants to be asked before a new track appears when several stories share an angle → Spec value 6
- The owner wants no second question about a track they declined when the next batch ends → Spec value 7
- The owner wants a finished track off the view when its stories are merged → Spec value 8
- The owner wants to see why a story comes first when a plan is shown → Spec value 4
- The owner wants what blocks work done first when a plan is made → Spec value 3
- The owner wants a night run to hold only stories that need no decision when they leave → Spec value 9
- The main conversation wants enough prepared work when a run starts → Spec value 10
- A new project's owner wants tracks without typing a command when the first batch ends → Spec value 6
- An agent tries to change a track when it builds a story → Spec value 11
- The owner wants a story without a known gain kept apart when they accept it anyway → Spec value 2

## User journeys

First and daily:
- 1. an idea is accepted with goal, gain, size and track 2. it is in the track 3. the plan shows it with its because → test: track-accept
- 1. a batch ends 2. three loose stories share an angle 3. one new track is offered 4. the owner's yes makes it → test: track-batch-done
Failure and recovery:
- 1. the named track was retired meanwhile 2. the accept is saved, the story stays in no track 3. the line says so → test: track-accept
- 1. `plan.json` does not parse 2. nothing is written 3. the plan prints without track order and says why → test: track-unreadable
Another person or machine: none: tracks live in the clone's own state, as today
Leaving and off:
- 1. the owner is away 2. no story is accepted and no track is made 3. suggestions wait for the return report → test: track-away
- 1. a project with no tracks and no gains 2. the plan is today's plan → test: plan-unchanged

## Spec values

1. Fields: `trickster story set <id> --goal <goal> --gain <minutes>`, each `none` to clear. Goals: `ship` (faster ship), `build` (better build), `early` (caught
   early), `cheap` (cheap to run). Gain: a whole number from 1 to 10000, the minutes the story saves in a month, a rough number; one avoided fix round counts 30.
   Size stays S, M or L.
2. Entry rule: a story enters a track only with a goal and a gain. `track add` and `track move` refuse one without, naming the command of value 1. Stories already in a
   track stay. A story accepted without them stays open, in no track.
3. Ranking of the path: first a blocker: the `ship-blocker` tag, or a story that another open story of the batch waits on. Then the score: goal weight (1) times gain divided by the
   story's estimate in minutes, higher first. Ties: track order, then the order inside the track, then today's keys. A story without a gain comes after every scored one, in
   today's order. A story never comes before one it waits on.
4. The because: each path line ends with its reason: `because it blocks #a`, or `because <goal>, <gain> min a month for <estimate> min`, or `no gain given`. When a
   blocker comes before a story of a higher track, the line adds `jumps track <name>`.
5. Filling: the triage accept takes `goal`, `gain` and `track`, in `story triage <id> accept … --goal --gain --track` and in the sweep's apply file. One write: the
   accept, the fields, then the track. The line: `#<id> added to track <name>`. Only existing tracks; a story that fits none is said to be in none.
6. A new track is suggested at Batch done only, at most one each time, and only when 3 or more open stories in no track share an angle. The question gives the name, the direction in one
   line and the stories. Nine active tracks: none is suggested.
7. A declined suggestion: `trickster story track decline "<name>"` keeps the name; a suggestion whose name gives the same id is refused as `declined on <date>`,
   until the owner asks for it.
8. A track is done when it holds at least one story and every one is merged or closed. `story batch done` prints `Track <name>: all <n> stories merged: close it?`. Only the
   owner's yes retires it. Kept open, it is offered again only after another of its stories merged.
9. A night or away run takes the highest ranked stories that fit its time and the work profile's cap. Out: a story on the risky route, one with a needs line, one without an agreed spec.
   What was left out is named with its reason, in one line.
10. Before any run, about 3 hours of stories are prepared in rank order: spec agreed, tests written where the route asks for them. `story plan --path` prints
   `Prepared: <n> min of 180` and the first stories that miss a spec.
11. An agent's write of a track, a decline or a gain is refused, as tracks are today.
12. Cost: the look at Batch done reads one list, `trickster story track loose` (id, title, goal, size of each open accepted story in no track), never each story. No look at
   session start.

## Touches

**Files and callers**: `scripts/story/stories.js` (259 lines, limit 260: the two fields move with `size` into a new `scripts/story/criteria.js`, which also holds the score);
  `scripts/story/planner.js` (`rankPath`, `pathLine`, `planText`; callers `scripts/story/sweep.js`, `scripts/story/sweep-apply.js`, `scripts/story/cli-more.js`,
  `scripts/story/orchestrate.js`, `scripts/ship/story.js`, `scripts/dashboard/band.js`, `scripts/dashboard/status-band.js`); `scripts/story/tracks.js` (verbs `decline`, `loose`, the entry rule);
  `scripts/story/cli-status.js`; `scripts/story/inbox.js`, `scripts/story/cli-inbox.js`; `scripts/story/cli-cards.js` (`batchDone`); `scripts/story/needs-you.js` (`awayPlan`);
  `scripts/hooks/fact-guard.js`; `skills/orchestrate/plan.md`, `skills/orchestrate/list.md`, `skills/orchestrate/batch.md`, `skills/triage/SKILL.md`.
**Old tests**: `test/planner.test.js`, `test/journeys/planner.test.js`, `test/planner-dashboard.test.js` (the order and the path line); `test/status-tracks.test.js` (a track of stories
  without a gain); `test/story-sweep.test.js`, `test/journeys/sweep.test.js`.
**Lanes**: story, dashboard, unit, docs.
**Build items**: 5.
**In flight**: after #857 and #894 (both write in the orchestrate skill files).

## Alternatives and non-goals

The orchestrator makes and closes tracks alone: declined 12-12, tracks would appear that the owner would not have made. A look at every session start: declined 12-12, slower and dearer.
Grouping by a fixed rule (same files, same tag): an angle is a judgment, and the model reads the list anyway. Criteria that close a track: declined 09-12.

## Design probe

Uncovered: whether a gain was true after the merge → Not included
General form: `plan.json` and its one writer stay the only home of tracks; the score is one pure function the plan, the sweep and the night run share
Wins: every plan explains itself, so the owner corrects a number and not an order.
Cost: one list read at Batch done; two more proposals in a triage question that is asked anyway.
Changeability: goals, weights and the unit are data in `scripts/story/criteria.js`.

## Rollout

Two optional story fields and one optional list in `plan.json`: no format step. An older pinned copy ignores them. A project with no gains and no tracks keeps today's plan.

## Contract

New: `story set --goal`, `--gain`; `story triage … accept --goal --gain --track`; `story track decline`, `story track loose`; the because on a path line; `Prepared:`; the line of a done track.
Changed: the order of the path when gains are known; `track add` and `track move` refuse a story without a goal and a gain.

## Test plan

Journey track-accept (`test/journeys/track-criteria.test.js`):
  1. The main conversation accepts with goal, gain, size and track → fields saved, story in the track, one line
  2. Refused: an unknown goal or a gain of 0 → the values named, nothing saved
  3. Race: the track is retired first → the accept holds, the line names the missing track
Journey track-batch-done (`test/journeys/track-criteria.test.js`):
  1. A batch ends with loose stories and a done track → both printed, nothing written
  2. Refused: a declined name is added again → `declined on <date>`
  3. A track kept open → offered again only after another merge
Journey track-unreadable (`test/journeys/track-criteria.test.js`):
  1. `plan.json` is broken → the plan prints in score order and says why, the file is untouched
Journey track-away (`test/journeys/track-criteria.test.js`):
  1. Away → no accept, no track; a risky story, one with a needs line and one without a spec are left out and named
Journey plan-unchanged (`test/unit/track-criteria.test.js`):
  1. No gains, no tracks → the path equals today's, line by line apart from the because
Rules (unit tests): score order, ties by track then place, a blocker's jump, waits before score, unscored last, a track with an ended story, an empty track never done, an agent's write refused.
First real run: this repository's next batch is ranked with it, and the owner reads the because lines.
Test files: `test/journeys/track-criteria.test.js`, `test/unit/track-criteria.test.js`

## Critique

Scope round 12-12: the orchestrator fills alone and asks for a new track; a track is done when all its stories are merged, then it asks; it looks in triage and at Batch done.

## Status
draft 12-12. Next: the critic, then the Q&A round.

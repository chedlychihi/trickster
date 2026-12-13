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
Created / changed: two fields on a story (`aim`, `gain`); `declined` and a track's `keptAt` in `plan.json`; nothing before the owner's yes in triage.
Ends / cleanup: the fields stay with the story; a retired track is kept as today (the last 20); the last 20 declined names are kept.
Settings: `work.profiles.<name>.planOrder` (value 3) and `work.profiles.<name>.prepareMinutes` (value 10), per clone. Goal weights are equal, as decided 09-12.
Notifications: none of their own; the lines sit in the triage, plan and Batch done texts.
Reuse: `scripts/story/tracks.js` `VERBS` and `write` (the one writer of `plan.json`), `scripts/story/stories.js` `setStory` (the `size` field as the model),
  `scripts/story/sweep-apply.js` `one` (saves a proposal's fields with its accept), `scripts/story/planner.js` `rankPath` and `pathLine`,
  `scripts/story/needs-you.js` `awayPlan`, `scripts/story/estimates.js` `storyEstimate`. New: one pure function that scores a story; none exists (searched
  `gain`, `score`, `weight` under `scripts/story`).
Not included: goal weights per project; a dashboard page for tracks; measuring the real gain after a merge; moving stories between tracks unasked;
  main stories, which keep saying what belongs together while a track says in which order and why.
Open questions: none.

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
- The owner wants a fix in its track when nobody knows its gain yet → Spec value 2
- The owner wants to choose between track order and gain when they plan → Spec value 3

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

1. Fields: `trickster story set <id> --aim <aim> --gain <gain>`, each `none` to clear. Aims, the four goals of 09-12: `ship` (faster ship), `build` (better build),
   `early` (caught early), `cheap` (cheap to run). Gain: `small` (helps now and then), `medium` (saves about one fix round a month), `large` (helps almost every day).
   The field is called `aim` because `goal` is already the batch's and the plan's word. Size stays S, M or L.
2. Entry: a track takes any open story. Without a gain it ranks last in its track until it gets one. The triage question proposes an aim and a gain for every story it accepts.
   This replaces the rule of 09-12 that a story needs both.
3. Ranking of the path, in this order: a `ship-blocker`; a story in progress; a story that another open story waits on; then the rest by `work.profiles.<name>.planOrder`:
   - `track` (default): track order, inside a track the score, higher first; stories in no track after the tracks;
   - `gain`: the score over all tracks, ties by track order.
   The score: 1, 3 or 6 for small, medium or large, divided by the story's estimate in minutes, never counted under 10. No gain: after the scored ones, today's order.
   A safety fix (tag `ship-blocker`) or a blocker of a lower track goes first in both. A story never comes before one it waits on. The tag `leverage` counts only for a story without a gain.
4. The because: each path line ends with its reason: `because it blocks #a`, `because it is in progress`, `because <aim>, <gain> gain for <estimate> min` or `no gain given`. A story
   placed before one of a higher track adds `jumps track <name>`. The path's head names the order in force: `Path (by track)` or `Path (by gain)`.
5. Filling: the triage accept takes `aim`, `gain` and `track`, in `story triage <id> accept … --aim --gain --track` and in the sweep's apply file. The accept and the fields
   are one write, the track follows. The line: `#<id> added to track <name>`. Only existing tracks; a track that is gone or full: the accept holds and the line says the story is in none.
6. A new track is suggested at Batch done only, at most one each time, and only when 3 or more open stories in no track share an angle. The question gives the name, the direction in
   one line and the stories. Nine active tracks: none is suggested.
7. A declined suggestion: `trickster story track decline "<name>"` keeps the name and the date; `story track loose` prints the declined names, so the same angle is not offered again.
   `track add` with such a name works: the owner asked for it.
8. A track is done when it holds at least one merged story and no open one. `story batch done` prints `Track <name>: all <n> stories merged: close it?`. Only the owner's yes
   retires it. Kept open (`story track keep <track>`), the count is saved as `keptAt` and it is offered again only when more stories of it have merged.
9. A night or away run takes stories in the path's order while they fit the chosen length and the in-flight cap; one that does not fit is skipped, not the end of the list. Left out:
   a story on the risky route, one with a needs line, one without an agreed spec. One line names what was left out and why.
10. Before any run, `work.profiles.<name>.prepareMinutes` (default 180, 0 to 1440) of stories are prepared in path order: spec agreed, tests written where the route asks for them.
   `story plan --path` prints `Prepared: <n> of <m> min` and the first 3 stories that miss a spec.
11. An agent's write of a track stays refused, the new verbs `decline` and `keep` too.
12. Cost: the look at Batch done reads one list, `trickster story track loose` (id, title, aim, gain, size of each open accepted story in no track, then the declined names), never
   each story. No look at session start.

## Touches

**Files and callers**: `scripts/story/stories.js` (259 lines, limit 260: the two fields move with `size` into a new `scripts/story/criteria.js`, which also holds the score);
  `scripts/story/planner.js` (`rankPath`, `pathLine`, `planText`; callers `scripts/story/sweep.js`, `scripts/story/sweep-apply.js`, `scripts/story/cli-more.js`,
  `scripts/story/orchestrate.js`, `scripts/ship/story.js`, `scripts/dashboard/band.js`, `scripts/dashboard/status-band.js`); `scripts/story/tracks.js` (verbs `decline`, `keep`, `loose`);
  `scripts/lib/config-work.js` (two knobs); `scripts/story/cli-status.js`; `scripts/story/inbox.js`, `scripts/story/cli-inbox.js`; `scripts/story/cli-cards.js` (`batchDone`); `scripts/story/needs-you.js` (`awayPlan`: it stops at the first story that does not fit and reads the list's order today);
  `scripts/hooks/fact-guard.js`; `skills/orchestrate/plan.md`, `skills/orchestrate/list.md`, `skills/orchestrate/batch.md`, `skills/triage/SKILL.md`.
**Old tests**: `test/planner.test.js`, `test/journeys/planner.test.js`, `test/planner-dashboard.test.js` (the order and the path line); `test/story-sweep.test.js`, `test/journeys/sweep.test.js`.
**Lanes**: story, dashboard, unit, docs.
**Build items**: 6.
**In flight**: after #857 and #894 (both write in the orchestrate skill files).

## Alternatives and non-goals

The orchestrator makes and closes tracks alone: declined 12-12, tracks would appear that the owner would not have made. A look at every session start: declined 12-12, slower and dearer.
Grouping by a fixed rule (same files, same tag): an angle is a judgment, and the model reads the list anyway. Criteria that close a track: declined 09-12.
Minutes as the gain: declined 12-12, most numbers would be invented. One fixed order: declined 12-12, the owner wants both as a setting. Three PRs: declined 12-12, all in one.

## Design probe

Uncovered: whether a gain was true after the merge → Not included
General form: `plan.json` and its one writer stay the only home of tracks; the score is one pure function the plan, the sweep and the night run share
Wins: every plan explains itself, so the owner corrects a number and not an order.
Cost: one list read at Batch done; two more proposals in a triage question that is asked anyway.
Changeability: aims, weights and gains are data in `scripts/story/criteria.js`.

## Rollout

Two optional story fields, two optional parts of `plan.json` and two optional knobs: no format step. An older pinned copy ignores them. A project with no gains and no tracks keeps today's plan, but for stories in progress, which now come before one that others wait on.

## Contract

New: `story set --aim`, `--gain`; `story triage … accept --aim --gain --track`; `story track decline`, `keep`, `loose`; `planOrder`, `prepareMinutes`; the because on a path line;
`Prepared:`; the line of a done track. Changed: the order of the path when gains or tracks are known; the path's head.

## Test plan

Journey track-accept (`test/journeys/track-criteria.test.js`):
  1. The main conversation accepts with aim, gain, size and track → fields saved, story in the track, one line
  2. Refused: an unknown aim or gain → the values named, nothing saved
  3. Race: the track is retired first → the accept holds, the line names the missing track
Journey track-batch-done (`test/journeys/track-criteria.test.js`):
  1. A batch ends with loose stories and a done track → both printed, nothing written
  2. A declined name → printed by `track loose`
  3. A track kept open → offered again only after another merge
Journey track-unreadable (`test/journeys/track-criteria.test.js`):
  1. `plan.json` is broken → the plan prints in score order and says why, the file is untouched
Journey track-away (`test/journeys/track-criteria.test.js`):
  1. Away → no accept, no track; a risky story, one with a needs line and one without a spec are left out and named
Journey plan-unchanged (`test/unit/track-criteria.test.js`):
  1. No gains, no tracks, nothing in progress → the path equals today's, line by line apart from the because
Rules (unit tests): both orders of `planOrder` on one list, the floor of 10 minutes, a story in progress keeps its place, a blocker's jump, waits before score, unscored last, a track with an ended story, an empty track never done, an agent's write refused.
First real run: this repository's next batch is ranked with it, and the owner reads the because lines.
Test files: `test/journeys/track-criteria.test.js`, `test/unit/track-criteria.test.js`

## Critique

Scope round 12-12: the orchestrator fills alone and asks for a new track; a track is done when all its stories are merged, then it asks; it looks in triage and at Batch done.
Critic: spec-reviewer 12-12 at f2643431, 8 findings
- goal and gain as the entry rule leave the tracks empty → owner: a story enters without a gain and ranks last
- minutes invite invented numbers → owner: small, medium, large
- the order contradicts "track order holds" → owner: both orders, as a setting
- work in progress would lose its place → Spec value 3
- the night run and the prepared block do not match the code and its knobs → Spec value 9
- nothing remembers a track that was kept open → Spec value 8
- too big for one story, cut it in three → owner: all in one
- `goal` collides with the batch's goal, tiny stories would always win, value 11 needs little code → Spec value 1
Owner: agreed 12-12, values 23c3f218
Checked: 13-12 at main 31b611cac, Read the changes of planner.js, needs-you.js and plan.md since the tests: #894 adds the Stale line and skips a stale story in the away plan, which is value 9's skip with a name; #857 and #892 add knobs beside planOrder and prepareMinutes. No value changes.

## Status
agreed 12-12. tests first: the branch commit "Tests first: track criteria (#855)" (failing). Next: the builder, after #894 is on main.

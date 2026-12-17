<!-- template: spec v4 -->
# The plan is always computed (#981)

Targets: none (no screen change; the dashboard looks as today)
Goal: the next steps are never empty or stale, and the owner keeps the last word on order.

## Root cause
`story status` shows the typed goal steps, or else the batch's stories (`scripts/story/status.js`). Nobody types
steps for new stories, and without a batch there is no list at all.

## Behaviour
1. The list is: open `ship-blocker` stories, then the owner's typed steps in their order, then every open story of the
   active tracks (track order, then story order). No story is listed twice.
2. An open story of a track is not in the Inbox, on hold or done. A main story gives one row, never one per part. A
   story waiting on an open one comes after it. A merged one shows ticked for the status window, then leaves.
3. A new story of a track joins at that track's end. Computed steps are not stored.
4. A batch story in no track is filed into one. The main conversation files it into the fitting track at its spot
   (the track verbs) before `batch set`. What `batch set` still finds in no track goes to the end of the track
   `General`, created when missing. With no room for it, the story is named in one line and listed last.
5. A blocker in no track is listed too. Above the table, one line each: `#12 (title) blocks shipping: first`.
6. One suggestion line, `Suggested first: #14 (title). Order kept.`, when the first not-started step is not the first
   not-in-progress entry of the planner's path (`rankPath`). Otherwise nothing.
7. The status text shows at most 12 open steps, then `+N more`; `/api/plan` sends the full list, as today. The band's
   done/all counts every step.
8. Typed steps need no batch: `step add` works without one, and a batch change or `batch done` keeps them.
9. The table and the dashboard's goal are printed with no batch, headed "Next steps". The dashboard looks as today.

## Use cases
- A new story is filed in a track and shows in the next steps with no command → Spec value 1
- The owner pins one story on top and it stays there after the batch ends → Spec value 2
- A broken check gets a story that must go first → Spec value 3
- The planner would order differently → Spec value 4
- A batch holds a story that is in no track → Spec value 5

## User journeys
First and daily:
- the status lists the steps from the tracks with no batch; a merge ticks one. → test: plan-computed
Failure and recovery:
- plan.json does not parse; the status says so and shows the batch's stories as today. → test: plan-computed
Another person or machine:
- each clone computes from its own list and tracks; no setup. → test: plan-computed
Leaving and off:
none: the computed list has no switch.

## Spec values
1. The steps come from the open stories of the active tracks, in order, with no typing and no batch.
2. Typed steps sit on top of the computed ones in the owner's order.
3. A `ship-blocker` story is first and the status says why.
4. A reorder is only a suggestion line; nothing is moved or written.
5. A batch story in no track is filed into the fitting track at its spot, else into a general track.

## Touches
**Files and callers:** `scripts/story/goal-steps.js` (`openSteps`, `STEPS.add`); `scripts/story/tracks.js` (`write`, the track verbs); `scripts/story/cli-cards.js` (batch set); `scripts/story/plan-computed.js` (new); `scripts/story/status.js` (`statusModel`, `specStories`); `scripts/story/status-print.js`; `scripts/dashboard/status-band.js` (`/api/plan`); `skills/orchestrate/plan.md`.
**Old tests:** test/status-goal.test.js, test/status-view.test.js, test/status-tracks.test.js,
test/journeys/scope-lock.test.js, test/journeys/workflow-map.test.js, test/dashboard/new-data-fields.test.js.
**Lanes:** the new test joins lane `story`; the old ones select `story` and `dashboard`.
**Build items:** 3. **In flight:** none found.
**Reuse:** `stepRow` (goal-steps.js), `activeOf` and `cleanTracks` (tracks.js), `rankPath` (planner.js).

## Alternatives and non-goals
Writing computed steps into plan.json: rejected, they go stale. Listing untracked batch stories after the track rows:
rejected by the owner. Auto-reorder: rejected by the owner. Non-goals: changing `story plan --path`; filing stories
that are in no batch.

## Design probe
Uncovered: stories in no track and no batch stay in the "no track" rows.
General form: the view derives the list; only the owner's choices are stored.
Wins: always current, nothing to maintain.
Cost: the status runs the ranking once for the suggestion line.
Changeability: one function builds the rows.

## Rollout
Next trickster version; the plan.json format is unchanged, no migration.

## Contract
The status model's `goal.steps`: computed rows have `n: null`; the step verbs act on numbered (typed) rows only.

## Test plan
Journey plan-computed (`test/journeys/plan-computed.test.js`): with no batch the tracks fill the steps; main story
once; a waiting story after its wait; blocker, pins, computed in order; untracked blocker; batch set files an
untracked story into General, and names it when there is no room; pins survive batch done; the suggestion line and
its silence; 12 then "+N more"; done/all.

## Critique
- taken: the table and dashboard goal print without a batch.
- declined: loose batch stories after the track rows; the owner chose filing them into a track (17-12).
- taken: "open story of a track" is defined.
- taken: order is blockers, pins, computed; untracked blockers included, one line each.
- taken: the suggestion line and its trigger are given exactly.
- taken: cut at 12 open steps with "+N more"; the band states done/all.
- taken: pins without a batch, with the goal-steps.js, tracks.js and batch done changes.
- taken: the dashboard's look is unchanged, and said so.
- taken: the old tests and the new test's lane are named.
Owner: agreed 17-12, values f04ecf5a, main c1385babd

## Status
Built (#981); tests first: 07af7552. Critic folded in. Owner: cut at 12; untracked batch stories are filed into a track (17-12).
Build items: (1) computed rows, pins without a batch and the filing, (2) blocker and suggestion lines, (3) the cut.

<!-- template: spec v4 -->
# The plan is always computed (#981)

Goal: the next steps are never empty or stale, and the owner keeps the last word on order.

## Root cause
`story status` shows the typed goal steps, or else the batch's stories (`scripts/story/status.js`). Nobody types
steps for new stories, and without a batch there is no list at all.

## Behaviour
1. The next steps are the owner's typed steps (`story status step`), in their order, then every open story of the
   active tracks: track order, then the track's story order. A story already pinned is not listed twice.
2. A finished story shows ticked until it leaves the status window, as merged track rows do.
3. A new story of a track joins at that track's end. Nothing is stored for computed steps.
4. An open story tagged `ship-blocker` jumps above all steps, with the line `#12 (title) blocks shipping: first`.
5. When the planner's ranking (`rankPath`) would start elsewhere, one line suggests it. The order does not change.
6. A long list is cut with a count. Done steps fold first, as `status-print.js` does today.

## Use cases
- A new story is filed in a track and shows in the next steps with no command → Spec value 1
- The owner pins one story on top and it stays there → Spec value 2
- A broken check gets a story that must go first → Spec value 3
- The planner would order differently → Spec value 4

## User journeys
First and daily:
- the status lists the steps from the tracks; a merge ticks one. → test: plan-computed
Failure and recovery:
- plan.json does not parse; the status says so and shows the batch's stories as today. → test: plan-computed
Another person or machine:
- each clone computes from its own list and tracks; no setup. → test: plan-computed
Leaving and off:
none: the computed list has no switch.

## Spec values
1. The steps come from the open stories of the active tracks, in order, with no typing and no batch.
2. Typed steps sit on top in the owner's order.
3. A `ship-blocker` story is first and the status says why.
4. A reorder is only a suggestion line; nothing is moved or written.

## Touches
scripts/story/goal-steps.js, scripts/story/status.js, scripts/story/status-print.js, scripts/dashboard/status-band.js,
test/

**Reuse:** `openSteps` and `stepRow` (goal-steps.js), `activeOf` and `cleanTracks` (tracks.js), `rankPath` (planner.js).

## Alternatives and non-goals
Writing computed steps into plan.json: rejected, they go stale. Auto-reorder by gain: rejected by the owner.
Non-goals: changing `story plan --path`, the batch or the track verbs; listing stories that are in no track.

## Design probe
Uncovered: stories in no track stay in the "no track" rows; Inbox and on-hold stories are not steps.
General form: the view derives the list; only the owner's choices are stored.
Wins: always current, nothing to maintain.
Cost: the status runs the ranking once for the suggestion line.
Changeability: one function builds the rows.

## Rollout
Next trickster version; no state change, no migration.

## Contract
The status model's `goal.steps`: computed rows have `n: null`; the step verbs act on numbered (typed) rows only.

## Test plan
Journey plan-computed (`test/journeys/plan-computed.test.js`): tracks fill the steps, pins stay on top, a done story
ticks, a new one joins at the end, a blocker jumps with its line, the suggestion changes nothing, the cut is counted.

## Status
Draft. Build items: (1) computed rows under the pins, (2) blocker and suggestion lines, (3) count on the cut list in
the status text and dashboard band.
Open question: do typed steps still need a batch to be stored (recommended: no, pins survive a batch change).
Open question: does a `ship-blocker` story outside every track still jump to the front (recommended: yes).
Open question: the cut length (recommended: 12 open steps, then "+N more").

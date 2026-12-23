<!-- template: spec -->
# One list with a line: the conversion and the dashboard, row by row

Part of `story-list-line.md`.

## Spec values

Every section below, up to the Test plan.

## Conversion

| Today | After |
|---|---|
| open ship-blockers | first |
| open batch, in its order; each main story with its parts | next, done ones too; the line comes after the last of them |
| tracks in their order, their stories with parts | then these |
| all others | last, by number |
| ideas | no order; one listed in the batch stays an idea and is named, its parts that are stories go above the line at its place |
| `batch.goal`, else `batch.name`; `batch.at`; `changes` of type joined | `line.goal`; `line.at`; `joined` on the story |
| no open batch | no line |
| track lists in `plan.json` | `track` on each story that stands in a list, a part too; a part in no list gets none and is still shown under its main story; `tracks` on the list keeps name, direction, retired ones and "General". A number in a track list without an entry is left out and named |
| typed goal steps: with a story / text only, open | the story goes above the line / an idea with that text |
| "needs you" notes in `plan.json` | `needs` on the list |

Counts that must match: all entries, open, ideas, entries per track, "needs you" notes, open stories above the line = open batch stories in the same order, the done count.

## Old commands

They print the new command, change nothing and exit 1: `batch …`, `status step …`, `track order | move | remove | loose | keep | decline | first`, `next-list`, `plan --path`, `plan <minutes>`.

## What the user sees

| When | Text |
|---|---|
| the night's update | "needs the owner: this update migrates the config or state format (to <n>); run /trickster:update" (as today) |
| `/trickster:update` | "Story list: 968 entries before and after; 43 stories and 44 ideas open. The line: 21 open above it, same order; 39 of 50 done. Older copy: <folder>" (the numbers of the trial) |
| back to the older version | "The older list is back. Your newer list is kept in <folder>: stories filed after the update are only there" |

## Dashboard

No file under `ui.files` changes; the answers of the server keep their shape.

| File | Reads today | Reads then |
|---|---|---|
| `scripts/dashboard/data.js` | `readPlan`, `storyDrift` with the batch | `readPlan` over the list's tracks; gap "outside-batch" = worked on below the line |
| `scripts/dashboard/new/state.js` (a screen file, keeps its bytes) | `readPlan`, `localFacts`, `knobsOf`, `filesSignature`, `orderOf`; the first six are `next` | the same five calls, see below |
| `scripts/dashboard/status-band.js` | `batch.at`, `batch.changes`, plan steps | `line.at`, `joined`, the count of value 3; `goal.title` = the line's goal |
| `scripts/dashboard/state-cache.js` | signature with `plan.json` | without it |
| `scripts/dashboard/needs.js`, `placement.js`, `actions.js`, `server.js` | unchanged | unchanged |

These calls keep their name, their arguments and the shape of their answer, also after part E:

| Call | Answer then |
|---|---|
| `readPlan(dir)` of `tracks.js` | `{ tracks: [{ id, name, stories, retiredAt }], needs }`, worked out from the list; `stories` in the one order |
| `orderOf(input, keep)` of `next-list.js` | the ids in the one order, filtered by `keep`; the rest of `input` is not read |
| `knobsOf(state)` of `planner.js` | `{}` |
| rows of a track (`status.js`) | running stories first by number, held ones last, the others in the one order: as today |
| `localFacts`, `filesSignature` | unchanged; a `plan.json` that is not there is no change |

The words "steps done", "Done this batch" and "Outside the batch" stay until #965 replaces those parts.

## Build items

- A: `convert(list, plan)` pure · `orderOf`, `aboveLine`, `countOf`, `tracksOf` · read adds the form, save strips it
- B: next start with reasons, ship and train rank · Away plan, line reached · status text, drift, doctor · dashboard data
- C: `line`, `move`, `joined` · `track` on the story, no end dates · start check and the two refusals · old commands answer; the slow-test call of "Batch done" moves to the daily run
- D: format step with counts · older format: no write · `prune` spares · way back
- E: `batch.js`, `goal-steps.js`, `placement.js` · rank and computed steps · their tests
- F: gone commands replaced in skills and rules, no text merged · change note, old specs marked

## Old tests

Each is rewritten in the part that changes what it checks (B readers, C writers, D update):
- B: `test/unit/planner.test.js`, `test/unit/planner-journey.test.js`, `test/unit/story-next-list.test.js`, `test/story/story-next-list.test.js`, `test/unit/track-criteria.test.js`, `test/unit/track-criteria-more.test.js`
- B: `test/story/plan-computed.test.js`, `test/story/status-goal.test.js`, `test/story/status.test.js`, `test/story/drift-lines.test.js`
- B: `test/helpers/new-plan-sample.js`, `test/helpers/plan-panel-sample.js`, `test/dashboard/new-data-fields.test.js` (samples only; what they assert stays)
- C: `test/story/plan-features.test.js`, `test/story/batch-add-outside.test.js`, `test/story/batch-start-edges.test.js`, `test/story/scope-lock.test.js`, `test/story/status-tracks.test.js`, `test/story/track-criteria.test.js`, `test/story/placement-store.test.js`, `test/story/plan-upkeep-placement.test.js`, `test/helpers/plan-world.js`
- D: `test/lib/plan-upkeep-migration.test.js`, `test/unit/work-profiles.test.js`

The rest names a batch or `plan.json` only in its setup: `test/helpers/plan-world.js` and the samples carry most of it, others are found by the affected-tests list of each part.

## Test plan

Journeys list-update and same-dashboard in `story-list-line.md`.

## Status

- 23-12: written; the conversion was tried on the real list (`story-model-start.md`, "Trial").

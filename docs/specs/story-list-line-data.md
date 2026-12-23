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
| ideas | no order; one listed in the batch stays an idea and is named |
| `batch.goal`, else `batch.name`; `batch.at`; `changes` of type joined | `line.goal`; `line.at`; `joined` on the story |
| no open batch | no line |
| track lists in `plan.json` | `track` on the story, a part takes its main's; `tracks` on the list keeps name, direction, retired ones and "General". A number in a track list without an entry is left out and named |
| typed goal steps: with a story / text only, open | the story goes above the line / an idea with that text |
| "needs you" notes in `plan.json` | `needs` on the list |

Counts that must match: all entries, open, ideas, entries per track (parts now count in their main's track), "needs you" notes, open stories above the line = open batch stories in the same order, the done count.

## Dashboard

No file of `dashboard-src` changes; the answers of the server keep their shape.

| File | Reads today | Reads then |
|---|---|---|
| `scripts/dashboard/data.js` | `plan.json`, `storyDrift` with the batch | `tracksOf(list)` in the shape of `plan.json`; gap "outside-batch" = worked on below the line |
| `scripts/dashboard/new/state.js` | `readPlan`, `orderOf` with its merge | `orderOf` = the one order; `next` = To do above the line |
| `scripts/dashboard/status-band.js` | `batch.at`, `batch.changes`, plan steps | `line.at`, `joined`, the count of value 3; `goal.title` = the line's goal |
| `scripts/dashboard/state-cache.js` | signature with `plan.json` | without it |
| `scripts/dashboard/needs.js`, `placement.js`, `actions.js`, `server.js` | unchanged | unchanged |

The words "steps done", "Done this batch" and "Outside the batch" stay until #965 replaces those parts.

## Old tests

Each is rewritten in the part that changes what it checks:
- B: `test/unit/planner.test.js`, `test/unit/planner-journey.test.js`, `test/unit/story-next-list.test.js`, `test/story/story-next-list.test.js`, `test/unit/track-criteria.test.js`, `test/unit/track-criteria-more.test.js`
- C: `test/story/plan-computed.test.js`, `test/story/status-goal.test.js`, `test/story/status.test.js`, `test/story/drift-lines.test.js`
- D: `test/helpers/new-plan-sample.js`, `test/helpers/plan-panel-sample.js`, `test/dashboard/new-data-fields.test.js` (samples only; what they assert stays)
- E and F: `test/story/plan-features.test.js`, `test/story/batch-add-outside.test.js`, `test/story/batch-start-edges.test.js`, `test/story/scope-lock.test.js`, `test/story/status-tracks.test.js`, `test/story/track-criteria.test.js`, `test/story/placement-store.test.js`, `test/story/plan-upkeep-placement.test.js`, `test/helpers/plan-world.js`
- G: `test/lib/plan-upkeep-migration.test.js`, `test/unit/work-profiles.test.js`

The rest names a batch or `plan.json` only in its setup: `test/helpers/plan-world.js` and the samples carry most of it, others are found by the affected-tests list of each part.

## Test plan

Journeys list-update and same-dashboard in `story-list-line.md`.

## Status

- 23-12: written; the conversion was tried on the real list (`story-model-start.md`, "Trial").

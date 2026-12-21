<!-- template: spec v4 -->
# Tracks list only open stories in the plan's order; done stories fold into a count (#1127)

Goal: a track line answers "what is left, in what order" at a glance; finished work is a number, not rows. Same on `trickster story status`, the Plan panel and the Board's To do column.

Owner decision 21-12 (final): both on the board. A track lists only open stories in the plan's batch order; done ones fold into `merged: N`. It joins #1115 step 2 (the To do order on the Board).

## Root cause
| Cause | Where |
|---|---|
| a track keeps its stories in the order they were added, not the plan's order | `scripts/story/status.js` `tracks` (rows from `track.stories`) |
| a story merged inside the 24 h window stays a row; only older merged ones fold into `Merged: N` | `status.js` `old = ... timeOf(item) >= from` |
| the Plan panel pages merged stories as rows of the track | `scripts/dashboard/status-band.js` `storiesOf` (rows + later + merged) |
| the Board's To do groups stand in planner rank, not in the one next list | `scripts/dashboard/new/state.js` `todoOrder` |
| `nextList` stops at 6 stories (PATH_SIZE); a track needs the whole order | `scripts/story/next-list.js` |

## Use cases
- The owner reads `trickster story status`: each track shows what is open, first-to-build first; the rest is `Merged: N` → Spec value 1
- The owner opens the Plan panel: an open track lists open stories only, with `done of all` unchanged → Spec value 1
- The owner compares the Board's To do with the Plan panel: same order → Spec value 2

## User journeys
First and daily:
- A track holds #10 (merged today), #11 (merged last week), #12, #13; the plan's order is #13, #12. `status` prints #13, #12 and `Merged: 2`. → test: track-open-only
- The Plan panel's track opens to #13, #12; its bar and count read `2 of 4 done`. → test: track-open-only
- The Board's To do shows tracks' groups in the same order as `status`. → test: track-open-only
Failure and recovery:
- `plan.json` unreadable: no tracks are drawn (as today); `status` says so. → test: track-open-only
- A story reopened leaves the count and returns as a row. → test: track-open-only
Another person or machine:
- A project with no plan batch: open stories keep the planner's order, then the track's own. → test: track-open-only
- A track whose stories are all done: `- Nothing.` and `Merged: N`. → test: track-open-only
Leaving and off:
- `status --since` (the Away return) lists no merges as track rows, only the count; the loose `Merged:` line still lists what merged in the window. → test: track-open-only

## Behaviour
| Rule | What |
|---|---|
| R1 | A track's rows are its open stories (stage not `done`); every done story, whatever its merge time, is counted in `merged`, never a row. A main story with merged parts counts once, as the main |
| R2 | Rows are ordered: an in-flight story stands first (as today), then the rest by their place in the plan's order (the order `nextList` works out: blockers, typed steps, batch ids with their parts, then the planner's rank); stories the order does not name keep their track order after |
| R3 | The place comes from one uncapped function in `next-list.js` that `nextList` also uses (`nextList` = its first 6 To do stories); no second ordering |
| R4 | The terminal prints `Merged: N` (a count only); `status --since` lists no merges as track rows either, only the count (the loose `Merged:` line keeps the window's list); `--json` keeps `merged` as the list of `{ id, title }` for readers |
| R5 | The Plan panel's track opens to open stories only, paged as today (12, `Show more`); `done`/`all` keep counting merged stories (merged stay in `all`): `done of all` |
| R6 | The Board's To do group headings (`Next in the plan`, each track, `Other`) take their stories' order from the same function; #1115 step 2 reads it, so this spec adds no second read |
| R7 | Track order, the tracks themselves and the plan's order are never changed by this (R10 of story-pipeline) |
| R8 | An ended story is neither open nor merged: it leaves the track as today (`cleanTracks`) |

## Spec values
1. A track shows only what is left, in the order it will be built.
2. `status`, the Plan panel and the Board name the same stories in the same order.
3. Finished work is one number per track.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | model and print: open rows in plan order, merged count | 3 |
| B | screens: Plan panel rows, `done of all`, Board To do groups | 3 |

Build items: A1 uncapped order in `next-list.js` · A2 `status.js` rows ordered, done folded · A3 `status-print.js` count line · B1 `status-band.js` open stories only · B2 `PlanTracks.jsx` check · B3 `todoOrder` groups from the order (with #1115 step 2).

## Reuse
`rowOf`, `cleanTracks`, `activeOf`, `readPlan`, `IN_FLIGHT_IDS` in `status.js`; `nextList`'s ordering in `next-list.js`; `planData`/`trackStories` in `status-band.js`; `bigGroups` and `rowsOf` on the Board unchanged (a main still groups its parts); the Plan panel's `segmentsOf`, `Track`.

## Touches
| What | Files |
|---|---|
| Order | `scripts/story/next-list.js` |
| Model and print | `scripts/story/status.js`, `scripts/story/status-print.js` |
| Plan panel | `scripts/dashboard/status-band.js`, `dashboard-src/board/PlanTracks.jsx`, `dashboard-src/board/plan.js`; built `scripts/dashboard/assets/` |
| Board | `scripts/dashboard/new/state.js` `todoOrder`, `dashboard-src/board/data.js` |
| Tests | `test/journeys/track-open-only.test.js` (new), its lane in `trickster.config.json` |
| Old tests | `test/status-tracks.test.js`, `test/status-view.test.js`, `test/journeys/new-plan-lazy.test.js`, `test/journeys/story-next-list.test.js`, `test/unit/dashboard-new-todo.test.js` |
| Docs | `docs/changes/1127-tracks-open-only.md` (new), `docs/specs/new-dashboard.md` |

## Alternatives and non-goals
- Not chosen: show merged stories dimmed (owner: fold into a count).
- Not in this spec: a way to open the merged list (a later story if wanted); changing the planner's ranking; changing track membership; the loose `In flight` and `Not started` lines.

## Threat model
- Reads only: no write to `plan.json`, the list or any gate; no new input from outside.
- A story title still goes through `oneLine`/escaping on both screens; no safety gate is touched.
- Risk: a wrong order hides the next job; mitigated by one function for all three screens.

## Design probe
Screens: the ux-reviewer makes the picture of (1) the Plan panel with one track open: open stories only, the bar `n of m done` unchanged, no merged rows; (2) the Board's To do column with `Next in the plan`, two track headings and `Other`, the order matching `trickster story status` for the same list; (3) the terminal track block with `Merged: N`.
Test: a track all done, a track with a reopened story, no batch, 20 open stories (paging), a main story with parts.
Uncovered: an owner who wants to see yesterday's merges; the Done column and the Away `--since` view still do.
General form: any project's tracks.
Wins: shorter tracks, one order.
Cost: merged titles are no longer in a track (JSON keeps them).
Changeability: the count line and the fold are in one print function.

## Rollout
Part A first (model, order, print), then B with #1115 step 2 (the Board and Plan panel read the same order). One PR each. No config or state format change, so no migration. Assets are rebuilt with the dashboard source.

## Contract
`trickster story status`: track rows are open stories, then `Merged: N`; `--json` keeps `merged` as `{ id, title }` and `/api/state` keeps its shape; no flag, key or exit code is new.

## Test plan
Journey `track-open-only` (`test/journeys/track-open-only.test.js`), named tests:
- `track rows are open stories only, done fold into Merged: N` (merged today and last week alike)
- `track rows follow the plan's order, in-flight first, unnamed stories after in track order`
- `no batch: planner order, then track order`
- `all-done track prints Nothing and the count`
- `reopened story leaves the count and returns as a row`
- `Plan panel track lists open stories; done of all unchanged; paging at 12`
- `Board To do group order equals status order for the same list`
- `plan.json unreadable draws no tracks`
- `--json keeps merged as a list`
Unit: `orderOf` is uncapped and `nextList` equals its first 6 To do stories.
Old tests above are updated in the same part.

## Critique


## Status

Draft 21-12 from the owner's decision; its four open questions are answered (owner 21-12) and folded into Behaviour. Next: critic, then Q&A and tests first. Related: #1115 step 2, #1117 (`next-list`), story-pipeline R5 and R10.

<!-- template: spec v4 -->
# Tracks list only open stories in the plan's order; done stories fold into a count (#1127)

Goal: a track line answers "what is left, in what order" at a glance; finished work is a number, not rows. Same on `trickster story status`, the Plan panel and the Board's To do column.

Targets: `docs/specs/pictures/tracks-open-1.png@8ba702c`, `docs/specs/pictures/tracks-open-2b.png@301aa8d`, `docs/specs/pictures/tracks-open-3.png@df2766c` (owner confirmed); confirmed 21-12. -1 is the Plan panel, one track open; -2b is the Board target (To do column with `Next in the plan`, track headings, `Other`; To do cards have no description line; a track with 0 stories left after Next has no heading; `tracks-open-2.png` is the earlier draft); -3 is the terminal track block with `Merged: N`; with their `.html` and `tracks-open.css`.

Owner decision 21-12 (final): both on the board. A track lists only open stories in the plan's batch order; done ones fold into `merged: N`. #1127 owns `todoOrder` (`scripts/dashboard/new/state.js:11`) and replaces it; it also takes over step 2 of `docs/specs/board-scroll-plan.md` (the To do order on the Board, #1115).

## Root cause
| Cause | Where |
|---|---|
| a track keeps its stories in the order they were added, not the plan's order | `scripts/story/status.js` `tracks` (rows from `track.stories`) |
| a story merged inside the 24 h window stays a row; only older merged ones fold into `Merged: N` | `status.js` `old = ... timeOf(item) >= from` |
| the Plan panel pages merged stories as rows of the track, and counts the rest as `track.all - stories.length`, so merged stories would show a false "Show more" | `scripts/dashboard/status-band.js:5` `storiesOf`, `dashboard-src/board/PlanTracks.jsx:14` |
| the Board's To do groups stand in planner rank, not in the one next list | `scripts/dashboard/new/state.js:11` `todoOrder` |
| `nextList` stops at 6 To do stories (`PATH_SIZE`) and only places To do ones; a track needs every open story in order | `scripts/story/next-list.js:42` |

## Use cases
- The owner reads `trickster story status`: each track shows what is open, first-to-build first; the rest is `Merged: N` → Spec value 1
- The owner opens the Plan panel: an open track lists open stories only, with `done of all` unchanged and no false "Show more" → Spec value 1
- The owner compares the Board's To do with the Plan panel: same order → Spec value 2
- A track holds only merged and open-unnamed stories (none named by the plan) → Spec value 1
- A track holds only merged stories and nothing open: it shows a `merged: N` line and no rows → Spec value 1
- The first open row is in flight although the plan names another first → Spec value 2
- The Away return (`status --since`): tracks show a count, the loose `Merged:` line lists what merged → Spec value 3

## User journeys
First and daily:
- A track holds #10 (merged today), #11 (merged last week), #12, #13; the plan's order is #13, #12. `status` prints #13, #12 and `Merged: 2`. → test: track-open-only
- The Plan panel's track opens to #13, #12; its bar and count read `2 of 4 done`; no "Show more". → test: track-open-only
- The Board's To do shows tracks' groups in the same order as `status`. → test: track-open-only
- A track whose first story (#12) is in flight and the plan names #13 first: #12 stands first, then #13; the same on the Plan panel. → test: track-open-only
Failure and recovery:
- `plan.json` unreadable: no tracks are drawn (as today); `status` says so. → test: track-open-only
- A story reopened leaves the count and returns as a row. → test: track-open-only
- A track with 3 merged and 2 open stories: the Plan panel lists 2, shows no "Show more". → test: track-open-only
Another person or machine:
- A project with no plan batch: open stories keep the planner's order, then the track's own. → test: track-open-only
- A track with only merged stories, nothing open: `- Nothing.`, a `merged: N` line, no rows (Plan panel too, no "Show more"). → test: track-open-only
- A track of only merged stories and open stories the plan does not name: the open ones in track order, `Merged: N`. → test: track-open-only
- A main (#20, open) with parts #21 (merged) and #22 (open): one row (the main, `parts 1/2 merged`), `Merged: 0`; a merged main #30 with merged parts counts once. → test: track-open-only
Leaving and off:
- `status --since` (the Away return) lists no merges as track rows, only the count (owner: count only); the loose `Merged:` line still lists what merged in the window. → test: track-open-only
- `--json`: `merged` lists `{ id, title }` of the last 24 hours, `mergedCount` is the total. → test: track-open-only

## Behaviour
| Rule | What |
|---|---|
| R1 | A track's rows are its open stories (stage not `done`); every done story, whatever its merge time, is counted in `merged`, never a row. Unit of the count (`merged: N`, `Merged: N`, `mergedCount`): merged stories of the track whose parent is not also in the track; a merged part of an open main is not counted (the main's row says `parts n/m merged`); a merged main counts once, its parts not |
| R2 | `orderOf` (new, `next-list.js`, uncapped) returns every open story id of the snapshot: stories past To do (building, tests, checks, look, merge) first in id order, then the remaining open ones in `nextList`'s placement sequence (blockers, typed steps, batch ids with their parts, tracks, planner rank). `nextList` is `orderOf` restricted to To do stories, first 6 (`PATH_SIZE`), nothing else; no second ordering |
| R3 | A track's rows are ordered by `orderOf`; stories `orderOf` does not name keep their track order after. With no plan batch the order is the planner's, then the track's own. Rows past `TRACK_ROWS = 8` stay `Later:` (as today; in-flight rows are kept) |
| R4 | The terminal prints `Merged: N` (the count, from `mergedCount`); `status --since` lists no merges as track rows either, only the count (the loose `Merged:` line keeps the window's list); `--json` keeps `merged` as the list of `{ id, title }`, kept to today's 24-hour limit (never an unbounded list), and adds `mergedCount` |
| R5 | The Plan panel's track opens to open stories only, paged as today (12, `Show more`). The plan data gets a separate `open` count (open rows plus later); the button shows `more = open - stories.length`, never `all - stories.length`. `done`/`all` keep counting merged stories: `done of all` unchanged |
| R6 | The Board calls `orderOf` with the inputs `status` and `nextList` use: `list`, `plan` (`readPlan`), `facts` (`localFacts(store)`), `config`, `clone`, `specs`, `planKnobs` (`knobsOf`). Its To do groups come from the result: `Next in the plan` = the first 6 To do stories (the cap of 6 is only here), then each track's To do stories in order, then `Other`. `todoOrder` is replaced; `plan.todo` keeps its `[{ id, group }]` shape |
| R7 | Track order, the tracks themselves and the plan's order are never changed by this (R10 of story-pipeline) |
| R8 | An ended story is neither open nor merged: it leaves the track as today (`cleanTracks`) |

## Spec values
1. A track shows only what is left, in the order it will be built.
2. `status`, the Plan panel and the Board name the same stories in the same order.
3. Finished work is one number per track; the Away view shows the count, the loose `Merged:` line the list.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | model and print: `orderOf`, open rows in plan order, `mergedCount` | 3 |
| B | Plan panel: open stories only, the `open` count | 2 |
| C | Board To do groups from `orderOf` (replaces `todoOrder`); waits on the target | 1 |

Build items: A1 `orderOf` uncapped in `next-list.js`, `nextList` uses it · A2 `status.js` rows ordered, done folded, `mergedCount` · A3 `status-print.js` prints `mergedCount`, `TRACK_ROWS = 8` and `Later:` kept · B1 `status-band.js` open stories only, `open` count · B2 `PlanTracks.jsx` `more = open - stories.length` · C1 `todoOrder` replaced by `orderOf` groups.

## Reuse
`rowOf`, `cleanTracks`, `activeOf`, `readPlan`, `IN_FLIGHT_IDS` in `status.js`; `nextList`'s placement in `next-list.js`; `planData`/`trackStories` in `status-band.js`, and `trackIds` (`status-band.js:54`) untouched; `bigGroups` and `rowsOf` on the Board unchanged (a main still groups its parts); the Plan panel's `segmentsOf`, `Track`.

## Touches
| What | Files |
|---|---|
| Order | `scripts/story/next-list.js` |
| Model and print | `scripts/story/status.js`, `scripts/story/status-print.js` |
| Plan panel | `scripts/dashboard/status-band.js`, `dashboard-src/board/PlanTracks.jsx`, `dashboard-src/board/plan.js`; built `scripts/dashboard/assets/` |
| Board | `scripts/dashboard/new/state.js` (`todoOrder` replaced), `dashboard-src/board/data.js` |
| Target | `docs/specs/pictures/tracks-open-1.png`, `tracks-open-2.png`, `tracks-open-3.png` (new) |
| Tests | `test/journeys/track-open-only.test.js` (new), its lane in `trickster.config.json`; `test/unit/story-next-list.test.js` (`orderOf`) |
| Old tests | `test/status-tracks.test.js` (line 202 rewritten, see Test plan), `test/status-view.test.js`, `test/journeys/new-plan-lazy.test.js`, `test/journeys/story-next-list.test.js`, `test/unit/dashboard-new-todo.test.js` |
| Docs | `docs/changes/1127-tracks-open-only.md` (new), `docs/specs/new-dashboard.md` |

## Alternatives and non-goals
- Not chosen: show merged stories dimmed (owner: fold into a count); an unbounded `--json` `merged` list (owner: keep the 24-hour limit).
- Not in this spec: a way to open the merged list (a later story if wanted); changing the planner's ranking; changing track membership; the loose `In flight` and `Not started` lines.

## Threat model
- Reads only: no write to `plan.json`, the list or any gate; no new input from outside.
- A story title still goes through `oneLine`/escaping on both screens; no safety gate is touched.
- Risk: a wrong order hides the next job; mitigated by one function for all three screens. Risk: `trackIds` (documents of a track) reads `merged`, which keeps only the last 24 hours, so documents of older merged stories leave a track's document list; accepted, `trackIds` stays untouched.

## Design probe
Screens: the ux-reviewer makes the pictures of (1) the Plan panel with one track open: open stories only, the bar `n of m done` unchanged, no merged rows; (2) the Board's To do column with `Next in the plan`, two track headings and `Other`, the order matching `trickster story status` for the same list; (3) the terminal track block with `Merged: N`.
Test: a track all done, a track with a reopened story, no batch, 20 open stories (paging), a main story with parts, a track of merged and unnamed stories, an in-flight first row.
Uncovered: an owner who wants to see yesterday's merges; the Done column and the loose `Merged:` line still do.
General form: any project's tracks.
Wins: shorter tracks, one order.
Cost: merged titles are no longer in a track (JSON keeps the last 24 hours).
Changeability: the count line and the fold are in one print function.

## Rollout
Build order: the board and order part first (A, then C: model and order, then the Board To do column), then `docs/specs/board-stages-rest.md` (#965), since both edit the To do column; B (Plan panel) and the terminal block touch no board code and may run at any time. The target is confirmed (owner 21-12); Look OK per screen (the standing Look OK applies; check the screens against the targets first). One PR each. No config or state format change, so no migration. Assets are rebuilt with the dashboard source.

## Contract
`trickster story status`: track rows are open stories, then `Merged: N`; `--json` keeps `merged` as `{ id, title }` (24-hour limit) and adds `mergedCount`; `/api/state` keeps its shape (`plan.todo` as `[{ id, group }]`), the plan data gains `open` per track; no flag, key or exit code is new.

## Test plan
Journey `track-open-only` (`test/journeys/track-open-only.test.js`); each case names the assertion that fails today:
- `track rows are open stories only, done fold into Merged: N` (merged today and last week alike): fails today, the story merged today is still a row.
- `track rows follow the plan's order, in-flight first, unnamed stories after in track order`: fails today, rows come in track order.
- `no batch: planner order, then track order`: fails today, no planner order in a track.
- `all-done track prints Nothing and the count`: passes the row part today; fails on `Merged: N` counting a story merged today.
- `reopened story leaves the count and returns as a row`: asserts the count drops by 1 and the row appears.
- `Plan panel track lists open stories; done of all unchanged; paging at 12`: fails today, merged stories are rows.
- `Plan panel: 3 merged and 2 open shows 2 stories and no Show more`: fails today, `more = all - stories.length` is 3.
- `Board To do group order equals status order for the same list`: fails today, `todoOrder` reads the planner alone.
- `plan.json unreadable draws no tracks`.
- `--json keeps merged as a 24-hour list and adds mergedCount`: fails today, no `mergedCount`.
- `merged unit: a merged part of an open main is not counted; a merged main counts once`: fails today, parts count as rows or merged.
- `track of only merged and unnamed open stories`: open ones in track order, count right.
- `track of only merged stories, nothing open`: prints the `merged: N` line and no rows (status and Plan panel); fails today, merged stories inside 24 hours are rows.
- `first open row in flight: in-flight first on status, Plan panel and Board`.
- `status --since lists no merges as track rows; the loose Merged: line keeps them`: fails today, `--since` returns the rows.
Unit (`test/unit/story-next-list.test.js`): `orderOf` is uncapped, includes stories past To do, and `nextList` equals its first 6 To do stories; fails today, no `orderOf`.
Old tests updated in the same part: `test/status-tracks.test.js` line 202 ("a story merged over 24 hours ago folds ... --since gives its row back") contradicts R4 and is rewritten: both the default and the `--since` view show `Merged: N` and no merged rows, rows are `#2`, `#3` open only; `test/status-view.test.js`, `new-plan-lazy`, `story-next-list`, `dashboard-new-todo`.

## Compare list
- Plan panel: `tracks-open-1.png` against `dashboard-plan-1.png` (the open track, rows and bar)
- Board To do: `tracks-open-2.png` against `board-scroll-plan-1.png` and `board-scroll-plan-2.png`
- Terminal block: `tracks-open-3.png` against the printed `trickster story status` track block
- Look OK per screen, standing; texts and numbers in the pictures are samples

## Critique
Critic's 8 findings, with the owner's decisions of 21-12:
- 1 taken: the plan data gets a separate `open` count and `more = open - stories.length` (R5, B1, B2); test "3 merged and 2 open shows no Show more".
- 2 taken: R2 names `orderOf` (uncapped, every open id, past-To-do stories first), `nextList` uses it capped to To do stories as `next-list.js:42` places them; the no-batch journey is rewritten (planner order, then the track's own).
- 3 taken: #1127 owns `todoOrder` and replaces it; R6 lists the inputs the Board passes to `orderOf` (same as `status` and `nextList`), so order cannot differ; the cap of 6 applies only to `Next in the plan`.
- 4 taken: a `Targets:` line and `## Compare list` for the three screens; Look OK in Rollout.
- 5 taken: R1 defines the unit (merged stories whose parent is not also in the track; a merged part of an open main is not counted; a merged main counts once), with a test; `--json` `merged` keeps the 24-hour limit and `mergedCount` is added.
- 6 taken: `status-tracks.test.js:202` is rewritten to match R4; `test/unit/story-next-list.test.js` is in Touches; `trackIds` stays untouched (its documents risk is in the Threat model). The finding's line `status-band.js:329` reads `status-band.js:54` on origin/main.
- 7 taken: A3 is now "print `mergedCount`, `TRACK_ROWS = 8` and `Later:` kept" (`status-print.js:24` printed the list length, which would now be the 24-hour list); Part B split into B (Plan panel) and C (Board); C waits on the target.
- 8 taken: use cases and journeys added for a track of only merged and unnamed stories, an in-flight first row, a merged part of an open main, and the Away view; each test line names the assertion that fails today.

## Decisions

Owner answers 21-12:

- `--json` `merged` keeps today's last-24-hours list of `{ id, title }` and gains `mergedCount` for the total.
- A track with only merged stories and nothing open shows a `merged: N` line and no rows (use case and test row above).

## Status

Draft 21-12 from the owner's decision, revised 21-12 after the critic (8 findings) and the owner's decisions. Targets confirmed by the owner 21-12 (Board target `tracks-open-2b.png`). Build order: this spec's board and order part first, then #965 (`board-stages-rest.md`); the Plan panel and terminal parts touch no board code. Next: Q&A and tests first. Step 2 of `docs/specs/board-scroll-plan.md` (the Board's To do order, #1115) is folded into this spec: the orchestrator closes #1115's step 2 there. Related: #1117 (`next-list`), story-pipeline R5 and R10.

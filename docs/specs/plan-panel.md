<!-- template: spec v4 -->
# Plan panel redo (#1015)

Targets: `docs/specs/pictures/dash-35.png@d8058d7` (owner confirmed); source `docs/specs/pictures/dash-35.html`

Goal: the Board's Plan panel shows where each story in flight is, and every section of it has one header shape and its own place.
Built in four parts; part A (the Now section) is useful alone. Dashboard track.
Not included: the "Report now" link (`docs/specs/dashboard-complete.md` value 4, not built), version tags on finished stories (no data),
the Board's Needs block, strips and columns (unchanged), writes from the panel.

## Problem
Before picture: `docs/pictures/1015/before-plan-1440.png` (this repo, 19-12, 1440 wide, Plan open).
- Nothing says which step each story in flight is at or who has it: the owner opens each story, or reads a terminal.
- The open panel is as tall as its longest column; with 29 steps left the Checks and Agents strips are far below.
- A step with a long title and no short title is squeezed into a one-word-wide column beside its PR text.
- Section headers are small muted words; drift, stories added to the batch and what was finished show nowhere in the panel.

## Use cases
- The owner opens the Plan and sees each story in flight, its step, who has it and since when → Spec value 1
- The owner sees which of those stories waits for them and opens it → Spec value 2
- The owner reads a long step list without the panel growing down the page → Spec value 4
- The owner sees proposals, stories without a track, and drift with its command → Spec value 5
- The owner sees what was added to the batch and why, and what was finished → Spec value 6
- A report of the whole plan as text → Not included

## User journeys
First and daily:
- open the Plan with three stories in flight: the Now rows, their bars and tags; a row's title opens the story. → test: plan-panel-now
Failure and recovery:
- `/api/plan` fails or is slow: the Now rows still show (they come with the Board), the rest offers a retry. → test: plan-panel-now
Another person or machine:
- a project with no batch and no track but a story in Building: the Plan row opens and holds the Now section only. → test: plan-panel-now
Leaving and off:
- no story in flight: no Now section, the panel as today; a lost connection keeps the last rows, as the cards do. → test: plan-panel-now

## Spec values
1. Now (part A) is the first section of the open panel, above Goal and Tracks: a header (activity icon, "Now", pill "n in flight") and a
   table Story; Spec, Tests, Build, Review, Ship, Merge; Who has it; Time. A story is in flight when the Board draws it in the column
   Spec, Tests, Building, Checks, Look or Merge (`columnsOf`, so a card and its row never disagree); a main story with parts, a held
   story and an extension column give no row. The column decides the step, as the story window does
   (`docs/specs/story-window-look.md` value 1): spec→Spec, tests→Tests, building→Build, checks and look→Review, merge→Merge; earlier
   steps green, later grey. The step is blue when an agent or Codex job runs on the story, else amber when the story waits for the
   owner, else grey. Ship is never the current step (no stage says it). No red Review here: a sent-back story shows it in its window.
2. A row is `#id`, the short title (a link to `/story/<id>`, full title on hover), the bars (hover: the step's word), Who has it, Time.
   Who has it: the running agent's role or "Codex" (blue), else "Waits: you" (amber) when `status.needsList` holds the story (kind
   `drift` does not count), else "Nobody" (muted). Time: how long since the agent or job started, else since the story's last change.
   Order: running, then waiting for the owner, then the rest, newest first in each. Past 5 rows the section scrolls inside.
3. Data: rows, `agents` and `status.needsList` already come with `/api/state` and update live; a Now row reads nothing more. One new
   field: `codex: [{ story, since }]`, the Codex jobs in state `running` (the server already reads the job files).
4. Columns (part B), as dash-35: left Goal, "Steps" (pill "n left"), "Latest"; right "Tracks" (pill count). Every section has the one
   header shape (icon, title, count pill, action at the right), "All reports" and a track's "Notes and specs" too. The two columns have
   one fixed height and each scrolls inside, headers staying. A step's title takes the free width and wraps as one block. A step of a
   main story with parts adds "m of n merged · now #id" from the parts' stages. Everything the panel shows today stays (row, Next, goal,
   steps and Show, PR links, Latest, tracks and their stories, Show more, documents, loading and failure lines).
5. Tiles (part C), a footer row. "Needs you" (amber): the `proposal` rows of `status.needsList` with a Review link to the story, and one
   row "n stories without a home" (drift `no-track` and `general`) linking to the Inbox. It repeats nothing else of the Needs block.
   "Drift" (red): the other gaps (`outside-batch`, `merged-not-done`), each with its title, the gap in words and its command with Copy;
   no gap says "No drift". New data: a `drift` row of `needsList` also carries `gap`.
6. Tiles (part D). "Detours" (violet): stories added to the open batch after it started, each with the reason from its log note
   "added to the batch: <why>". "Done this session" (green): stories whose `doneAt` is after the batch's start, newest first, with
   "n merged" and each PR link; no version tags. A session here is the open batch; with no batch both tiles are left out.
   New data on `/api/plan`: `detours: [{ id, short, why, at }]`, `done: [{ id, short, pr, prUrl, at }]`, at most 12 each.
7. Every text is a JSX text node; no `dangerouslySetInnerHTML`; no first-project words; each file under 260 lines.

## Threat model
The page shows story titles, log reasons and drift commands; it defends against markup in them reaching the page as HTML (text nodes
only). No new route, no write and no new file reader; a command is shown and copied, never run.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The Now section | 4 |
| B | Section headers and the two columns | 4 |
| C | Needs you and Drift tiles | 3 |
| D | Detours and Done tiles | 3 |

Build items. A: `codex` in the state data; new `shared/Head.jsx` (icon, title, pill, action); the step rule and bars in new
`shared/pipeline.js` and `shared/Pipeline.jsx` (if #1020 merged first, move its `story/` files there instead); new `board/PlanNow.jsx` in
`PlanStrip` (which then opens when a story is in flight, plan or not), with CSS. B: headers through `Head`; two columns with inside
scroll; the step row's width; part progress. C: `gap` on drift rows; the Needs you tile; the Drift tile. D: `detours` and `done` in
`planData`; the Detours tile; the Done tile. Each part also updates `docs/rules/dashboard-look.md` and `CHANGELOG.md`.

## Touches
**Files:** `dashboard-src/board/Board.jsx`, `PlanStrip.jsx`, new `PlanNow.jsx`, `PlanSteps.jsx`, `PlanTracks.jsx`, `Docs.jsx`, new
`PlanTiles.jsx`, `plan.css`; `dashboard-src/shared/` new `Head.jsx`, `Pipeline.jsx`, `pipeline.js`; `scripts/dashboard/numbers.js`
(`codex`), `needs.js` (`gap`), `status-band.js` (`detours`, `done`); the built `scripts/dashboard/assets/` (`npm run build` in
`dashboard-src/`); `trickster.config.json` lanes (the new tests); `docs/rules/dashboard-look.md`, `CHANGELOG.md`.
**Old tests:** `test/journeys/new-plan-full.test.js`, `new-plan-lazy.test.js`, `new-plan-docs.test.js`, `new-plan-docs-guards.test.js`,
`new-board-view.test.js`, `test/dashboard/new-data-fields.test.js`: their `data-` hooks stay.
**Lanes:** dashboard.

## Alternatives and non-goals
"Waits: ship" and "Waits: builder" as drawn: no data says which agent a story waits for. Step from facts or agent runs: the stage
decides, as in the story window. Now rows from `/api/plan`: they would not update live. A Needs you tile with everything that waits: it
would repeat the Needs block above. Version tags on Done: not stored per merge. Non-goals: new stages, any write, narrow screens.

## Design probe
Uncovered: two agents on one story: the row names the first; the Agents strip shows both.
General form: one step rule from the column, one holder rule from agents, jobs and needs; shared with the story window.
Wins: where every story in flight is and who has it, on the Board, live; a panel that keeps its height; drift and batch changes visible.
Cost: one state field, a drift field, two plan fields, new parts and CSS; old Plan tests keep their hooks.
Changeability: the step list and the column table are one array each in `shared/pipeline.js`.

## Rollout
One PR per part, A first. No config or state format change; no migration.

## Contract
Hooks kept: every `data-` hook of the Plan tests. New: `[data-now]`, `[data-now-row="<id>"]`, `[data-step="<name>"][data-state]`,
`[data-holder]`, `[data-head]`, `[data-tile="needs|drift|detours|done"]`.

## Test plan
Journey plan-panel-now (`test/journeys/plan-panel-now.test.js`): one story per stage, a main story with parts, a held one: the rows, step
states, tags, times and order; a running agent wins over a needs answer; a running Codex job; a drift row does not say "Waits: you"; the
title link; `/api/plan` failing keeps the rows; no plan but a story in flight opens; none in flight gives no section; a title with `<img>`
shows as text; a live row change moves the bar.
Journey plan-panel-columns (`test/journeys/plan-panel-columns.test.js`): the header shape, both columns scroll inside one height, a long
title without a short one keeps the width, part progress, the keep list of value 4.
Journey plan-panel-tiles (`test/journeys/plan-panel-tiles.test.js`): each tile's rows from real records, its empty state, the copied
command, no batch leaves Detours and Done out, at most 12.
After pictures of the built panel beside `dash-35.png` for each part.

## Reuse
`columnsOf` and `needsOf` (`board/data.js`), `span` (`board/words.js`), `titleOf`, `Bar`, `Label`, `Icon`, `Fold`, `StoryNumber`,
`story/Copy`, `storyDrift` (`scripts/story/drift.js`), `planData`; the step rule and `Head` are shared with #1020.

## Critique

## Status
19-12: draft. Target on main (PR 519). Next: critic, owner questions, tests first for part A.

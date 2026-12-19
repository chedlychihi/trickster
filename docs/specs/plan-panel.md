<!-- template: spec v4 -->
# Plan panel redo (#1096, from #1015)

Targets: `docs/specs/pictures/dash-35.png@d8058d7` (owner confirmed); source `docs/specs/pictures/dash-35.html`

Goal: the Board's Plan panel shows where each story in flight is, and every section of it has one header shape and its own place.
Built in four parts; part A (the Now section) is useful alone. Dashboard track. Built after #1020 (the story window), whose step rule
and header it reuses.
Not included: the "Report now" link (`docs/specs/dashboard-complete.md` value 4, not built), version tags on finished stories (no data),
the Board's strips and columns, writes from the panel.

## Problem
Before picture: `docs/pictures/1015/before-plan-1440.png` (this repo, 19-12, 1440 wide, Plan open).
- Nothing says which step each story in flight is at or who has it: the owner opens each story, or reads a terminal.
- The open panel is as tall as its longest column; with 29 steps left the Checks and Agents strips are far below.
- A step with a long title and no short title is squeezed into a one-word-wide column beside its PR text.
- Section headers are small muted words; stories added to the batch and what was finished show nowhere in the panel.
- Drift rows fill the Needs block as if each were a question (63 rows, all drift, on 19-12).

## Use cases
- The owner opens the Plan and sees each story in flight, its step, who has it and since when → Spec value 1
- The owner sees which of those stories waits for them and opens it → Spec value 2
- The owner reads a long step list without the panel growing down the page → Spec value 4
- The owner sees stories without a track, and drift with its command, apart from the questions → Spec value 5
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
   table Story; Spec, Tests, Build, Review, Ship, Merge; Who has it; Time.
   - In flight: the Board draws the story in the column Spec, Tests, Building, Checks, Look or Merge (`columnsOf`, so a card and its row
     never disagree), or an agent or Codex job runs on it while it is in To do or On hold (it then counts as Spec).
   - A main story gives a row like any other, except while one of its parts is itself in flight: then the part rows show and it does not.
     Extension columns give no row.
   - Steps: `pipelineOf` of #1020 (`story-window-look.md` value 1): spec→Spec, tests→Tests, building→Build, checks and look→Review,
     merge→Merge; earlier steps green, later grey; the current step blue while an agent or job runs, else amber when the story waits for
     the owner, else grey. Ship is never the current step (no stage says it).
2. A row is `#id`, the short title (a link to `/story/<id>`, full title on hover), the bars (hover: the step's word), Who has it, Time.
   - Who has it: `holderOf` of #1020: the running agent's role or "Codex" (blue), else "Waits: you" (amber), else "Nobody" (grey). The
     story waits for the owner by the window's rule: `row.needs` is set, or `status.needsList` holds it with kind question, blocker,
     round cap, look, merge or proposal. `row.needs` covers main stories, which `needsList` skips. Drift, codex and check rows do not count.
   - Time: since the running agent or job started, else since the story's last change (`updatedAt`).
   - Order: running, then waiting for the owner, then the rest, newest first in each. Past 5 rows the section scrolls inside.
   - Two differences from the story window, both because the Board's rows carry no facts or agent runs: no step times on hover, no red
     Review for a sent-back story, and Time is the last change, not the latest life point.
3. Data: rows, `agents` and `status.needsList` already come with `/api/state` and update live; a Now row reads nothing more. One new
   field: `codex: [{ story, since }]`, the Codex jobs in state `running` whose runner process is alive (`pidAlive(job.runnerPid)`), so a
   killed runner does not leave a blue row.
4. Columns (part B), as dash-35: left Goal, "Steps" (pill "n left"), "Latest"; right "Tracks" (pill count). Every section has the one
   header shape (icon, title, count pill, action at the right), "All reports" and a track's "Notes and specs" too. The two columns have
   one fixed height and each scrolls inside, headers staying. "Latest" is pinned at the foot of the left column; only the steps scroll. A step's title takes the free width and wraps as one block;
   its PR shows as the number only, without today's title in brackets. A step of a
   main story with parts adds "m of n merged · now #id" from the parts' stages. Everything the panel shows today stays (row, Next, goal,
   steps and Show, PR links, Latest, tracks and their stories, Show more, documents, loading and failure lines).
   With no steps (`plan.all` is 0) the Plan row still opens when a story is in flight or there is any gap; it reads "Plan · No plan
   chosen yet", then "n in flight" and the "n gaps" chip when above 0: no bar, never "0 of 0 steps done" or "All done". A project with
   no batch, no track, no step and no gap shows the Now section only.
5. Tiles (part C), a footer row; each tile shows at most 5 rows and scrolls inside past that.
   - Drift rows leave the Needs block: its list and count, the menu badge, the card edge and the "Needs you" filter no longer count kind
     `drift`. The tiles own them, and the closed Plan row shows a chip "n gaps" when there is any, so nothing goes unseen.
   - n is the number of stories with a gap (one `drift` row each); it equals the two tiles' counts added. "No home" counts `no-track`
     and `general` stories, "Drift" counts `outside-batch` and `merged-not-done` stories: stories, never the tile's rows.
   - An empty tile stays, its count 0 in grey, with words: "Every story has a home", "No drift".
   - "No home" (amber; the drawing's "Needs you"): one row "n ideas without a home" (drift `no-track`, `general` on Inbox stories) linking to the Inbox, then one
     row per other homeless story with the command `trickster story track move <id> <track>` and Copy. Proposals stay in the Needs block.
   - "Drift" (red): `outside-batch`: a row per story, title, "worked on outside the open batch", the command with Copy.
     `merged-not-done`: one row "n merged, not done" with `trickster story watch --once` (it repairs all).
     A command with `<…>` words is copied as written, with the line "Replace the <…> words before running".
   - New data: a `drift` row of `needsList` also carries `gap`.
6. Tiles (part D). "Detours" (violet): stories added to the open batch after it started, each with the reason from its log note
   "added to the batch: <why>". "Done this session" (green): stories with `resolution.kind` "done" whose `doneAt` is after the batch's
   start, newest first (dropped and moved stories never show); "n merged" counts those with a PR, each with its PR link; no version tags.
   A session here is the open batch; with no batch both tiles are left out. An empty one stays, count 0 in grey: "No detours",
   "Nothing finished yet".
   New data on `/api/plan`: `detours: [{ id, short, why, at }]`, `done: [{ id, short, pr, prUrl, at }]`, at most 12 each, and the totals
   `detoursTotal`, `doneTotal` and `merged`: the tile counts and "n merged" come from these, not from the 12 rows.
7. Every text is a JSX text node; no `dangerouslySetInnerHTML`; no first-project words; each file under 260 lines.

## Compare list
- Now "Who has it" text: today none, target "Codex build", "Waits: ship", "Waits: builder" → role or "Codex", "Waits: you", "Nobody" (recommended, owner away 19-12)
- Now Ship step: today none, target current on one row → never current (recommended, owner away 19-12)
- Plan header "Report now": today none, target button → left out, not built yet (recommended, owner away 19-12)
- Needs you tile title and rows: today in the Needs block, target "Needs you" with proposals and homeless stories → titled "No home", homeless stories only, proposals stay in the Needs block (recommended, owner away 19-12)
- Needs block drift rows: today shown, target tiles → tiles and a "n gaps" chip on the Plan row (recommended, owner away 19-12)
- Done tile version pills: today none, target "dev.339" → PR link, no tags (recommended, owner away 19-12)
- Step PR text: today "PR 519 (short title)", target number only → number only (UX draft read 19-12)
- Steps story chips: today one a step, target several on some → one a step, plus part progress (recommended, owner away 19-12)
- "New" tags and the "Sample data" note: today none, target drawn → not built, they mark the drawing (recommended, owner away 19-12)

## Threat model
The page shows story titles, log reasons and drift commands; it defends against markup in them reaching the page as HTML (text nodes
only). No new route, no write and no new file reader; a command is shown and copied, never run.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The Now section | 4 |
| B | Section headers and the two columns | 4 |
| C | Drift out of Needs, No home and Drift tiles | 4 |
| D | Detours and Done tiles | 3 |

Build items. A: `codex` in the state data (live runners); move #1020's `story/pipeline.js`, `story/Head.jsx`, the bar markup of
`story/Now.jsx` (as `Pipeline.jsx`) and their CSS to `dashboard-src/shared/`, names and rules unchanged, the story window importing them;
new `board/PlanNow.jsx`; `PlanStrip` opens when a story is in flight, plan or not, with the no-plan row. B: headers through `Head`; two
columns with inside scroll; the step row's width; part progress. C: `gap` on drift rows; drift out of the Needs block and counts, the gaps
chip; the No home tile; the Drift tile. D: `detours` and `done` in `planData`; the Detours tile; the Done tile. Each part also updates
`docs/rules/dashboard-look.md` and `CHANGELOG.md`.

## Touches
**First:** #1020 merged (branch `feature/a-1020-story-window`); part A starts from it.
**Files:** `dashboard-src/board/Board.jsx`, `PlanStrip.jsx`, new `PlanNow.jsx`, `PlanSteps.jsx`, `PlanTracks.jsx`, `Docs.jsx`, new
`PlanTiles.jsx`, `plan.css`, `data.js` (`needsOf`, `factsOf`); `dashboard-src/shared/menu.js`, and `Head.jsx`, `Pipeline.jsx`,
`pipeline.js` moved from `dashboard-src/story/`, whose importers and `story.css` change; `scripts/dashboard/numbers.js` (`codex`),
`needs.js` (`gap`), `status-band.js` (`detours`, `done`); the built `scripts/dashboard/assets/` (`npm run build` in `dashboard-src/`);
`trickster.config.json` lanes (the new tests); `docs/rules/dashboard-look.md`, `CHANGELOG.md`.
**Old tests:** `test/journeys/new-plan-full.test.js` changes in part B: `/Steps · 2 left/` reads the Steps header ("Steps", pill
"2 left"), and `.plan-tracks h3` equal to "Tracks" reads the header's title only. `test/unit/story-pipeline-rules.test.js` (#1020) follows
the move in part A. The other Plan tests (`new-plan-lazy`, `new-plan-docs`, `new-plan-docs-guards`, `new-board-view`,
`test/dashboard/new-data-fields`) and `dashboard-needs`, `drift-lines` (server list unchanged but for `gap`) keep their hooks and asserts.
**Lanes:** dashboard.

## Alternatives and non-goals
"Waits: ship" and "Waits: builder" as drawn: no data says which agent a story waits for. A second step or holder rule for the Board: it
would disagree with the story window. Now rows from `/api/plan`: they would not update live. Main stories added to `needsList`: it changes
the Needs block, cards and counts for one column of this table. Tiles that repeat the Needs block. Version tags on Done: not stored per
merge. Non-goals: new stages, any write, narrow screens.

## Design probe
Uncovered: two agents on one story: the row names the first; the Agents strip shows both.
General form: #1020's one step rule and one holder rule, fed by the window's facts or the Board's rows.
Wins: where every story in flight is and who has it, on the Board, live; a panel that keeps its height; questions no longer buried in drift.
Cost: one state field, a drift field, two plan fields, a move of three files, new parts and CSS; two old asserts change.
Changeability: the step list and the column table are one array each in `shared/pipeline.js`.

## Rollout
One PR per part, A first. No config or state format change; no migration.

## Contract
Hooks kept: every `data-` hook of the Plan tests and of #1020. New: `[data-now]`, `[data-now-row="<id>"]`, `[data-gaps]`,
`[data-tile="home|drift|detours|done"]`. Reused from #1020: `[data-pipeline]`, `[data-step="<name>"][data-state="done|now|next"]` with
`data-tone`, `[data-holder]`, `[data-head]`.

## Test plan
Journey plan-panel-now (`test/journeys/plan-panel-now.test.js`): one story per stage, a held one: the rows, step states, tags, times and
order; a main story with all parts done at merge and one with parts still to do give a row, one with a part in flight does not; a To do
story with a running agent shows at Spec; a running agent wins over a needs answer; a main story with `needs` says "Waits: you"; a live
Codex job shows, one with a dead runner pid does not; a drift row does not say "Waits: you"; the title link; `/api/plan` failing keeps the
rows; no plan but a story in flight opens with the no-plan row; none in flight gives no section; a title with `<img>` shows as text; a
live row change moves the bar.
Journey plan-panel-columns (`test/journeys/plan-panel-columns.test.js`): the header shape, both columns scroll inside one height, a long
title without a short one keeps the width, part progress, the keep list of value 4.
Journey plan-panel-tiles (`test/journeys/plan-panel-tiles.test.js`): drift gone from the Needs block, its count, the badge and the filter,
the gaps chip equal to the two counts, a gap alone opens the Plan row; totals past 12; each tile's rows from real records, 5 rows then scroll, empty states, the copied commands; a wont-do and a moved story are
not in Done; no batch leaves Detours and Done out, at most 12.
After pictures of the built panel beside `dash-35.png` for each part.

## Reuse
`pipelineOf`, `holderOf`, `Head` (#1020, moved to `shared/`), `columnsOf` and `needsOf` (`board/data.js`), `span` (`board/words.js`),
`titleOf`, `Bar`, `Label`, `Icon`, `Fold`, `StoryNumber`, `story/Copy`, `pidAlive` (`scripts/lib/parent-watch.js`), `storyDrift`
(`scripts/story/drift.js`), `planData`.

## Critique
Spec critic 19-12 at dfe0e257, 8 findings, all taken (recommended answers, owner away):
- 1 taken: a main story gives a row unless one of its parts is in flight → value 1.
- 2 taken: "Waits: you" also from `row.needs`, the window's rule, so main stories show it; `needsList` unchanged → value 2.
- 3 taken: Done this session is `resolution.kind` "done" only; "n merged" counts PRs → value 6.
- 4 taken: drift leaves the Needs block and counts, a gaps chip keeps it visible; proposals stay there, not in the tile; tiles capped at 5
  rows; non-inbox homeless stories get their command → value 5.
- 5 taken: a running agent or job puts a To do or On hold story in flight, at Spec → value 1.
- 6 taken: `codex` lists only jobs with a live runner → value 3.
- 7 taken: built after #1020, its `pipelineOf`, `holderOf` and `Head` moved to `shared/`; the three differences written → values 1-2.
- 8 taken: the two test edits named; no-plan row, gap words and commands fixed; `## Compare list` added → values 4-5, Touches.

Draft read: ux-reviewer 19-12 at 598b1f73, APPROVED, 7 fixes taken:
- 1: any gap makes the Plan row open → value 4.
- 2: the tile is titled "No home" → value 5.
- 3: `/api/plan` also sends the done, detours and merged totals → value 6.
- 4: "n gaps" defined as stories with a gap, equal to the two tile counts → value 5.
- 5: a step's PR shows its number only, no bracket → value 4.
- 6: "Latest" pinned at the column foot, only the steps scroll → value 4.
- 7: every empty tile has words and a grey 0; no batch and no plan shows the Now section only → values 4-6.
Owner: agreed 19-12, values 04130c5d, main ae68aec9a

## Status
19-12: owner: build part A now; parts B to D are reworked after the three-feature plan (#1093). Tests first: the commit "Tests first: the Now section (failing)".

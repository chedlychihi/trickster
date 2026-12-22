<!-- template: spec v4 -->
# Plan panel (#1096): headers, two columns and the four tiles

Goal: the Board's Plan panel shows the plan the owner set, one header shape a section, and four tiles: what waits, drifted, joined and is finished.

Targets: `docs/specs/pictures/dash-35.png@d8058d7`, `docs/specs/pictures/tracks-open-1.png@90f3c4e` (owner confirmed); 22-12, "Yes, build that": dash-35 for the panel, tracks-open-1 for the track rows

- Who: anyone who opens a dashboard. Settings, notifications: none.
- Built: part A (values 1 to 3), PR 542. Here: parts B, C and D, one branch, which replace #1097 to #1099.

## Problem
| Today (`docs/pictures/1015/before-plan-1440.png`) | Effect |
|---|---|
| The open panel is as tall as its longest column | the strips are far below |
| A step's long title sits beside its PR text | a one-word column |
| Drift rows fill the Needs block | questions are buried |
| Steps are all open stories of all tracks | a change of the plan changes nothing |

## Use cases
- The owner reads a long list of steps or stories and the panel does not grow → Spec value 4
- The owner changes the plan and the steps, their count and Next follow → Spec value 4
- The owner sees what waits in one place, drift apart with its command → Spec value 5
- The owner sees what joined the batch and what was finished → Spec value 6

## User journeys
First and daily:
- 1. Open the Plan: the plan's own steps 2. open a track: its open stories. → test: plan-panel-columns
- 1. Open the Plan 2. the Needs you tile replaces the block above 3. close it: the block is back, same rows. → test: plan-panel-tiles
- 1. A story drifts 2. copy its command in the Drift tile. → test: plan-panel-tiles
Failure and recovery:
- `/api/plan` fails: Now, Needs you and Drift still show, the rest offers "Try again". → test: plan-panel-tiles
Another person or machine:
- A project with no batch and no track but one gap: the Plan row opens and shows two tiles, Needs you and Drift. → test: plan-panel-tiles
Leaving and off:
- The batch is closed: Detours and Done are left out, the rest stays. → test: plan-panel-tiles

## Spec values
1. Part A (PR 542), unchanged: a Now row a story in flight, six steps.
2. A Now row: `#id`, short title, bars, "Who has it", time; past 5 rows it scrolls.
3. Both are live (`/api/state`).
4. Part B, headers and columns:
   - Every section header is `shared/Head.jsx`: Goal (target), Steps (list, "n left"), Latest (activity, no count), Tracks (flag, count), a track's "Notes and specs" (file, count, "All n"), All reports (file, "last n", "Show all n").
   - The columns are 296px high. Left: Goal (at most 2 lines, full text in `title`) and the Steps header stay; the steps, then Latest, scroll. Right: the tracks scroll under their header.
   - A step row: the title takes the free width; one story number with its copy button; "PR n"; the state at the right. New data in `/api/plan`: `steps[].parts`, the `parts` of `rowOf`: "parts n/m merged" (sub-stories) or "parts n/m done" (part steps), else absent.
   - Steps, with a plan open, each story once, all in "n of m" and "n left":
     1. open ship-blockers, in the plan or not (`blockers` of `computedSteps`)
     2. the owner's open typed steps, with or without a story
     3. the other stories of `batch.ids`, in order; merged is done and folds; one taken out, dropped or moved is left out
   - Other open stories are no steps: the columns and Tracks show them. Next: the first step neither done nor on hold.
   - On hold: the story's own hold, or every open part held. It stays, with "Waits for <title> (#n)" (`waitsFor`), else the hold reason (its own, or the first part's); new data: `steps[].waits`. Else a story with parts has the state of its first open part not on hold.
   - New: `plan.steps`; `goal.steps` stays for the terminal and `--json`. `planView` null (no plan, an old one, only blockers): today's computed steps.
   - A track line: chevron, name (the free width, one line, an ellipsis, full name in `title`), 10-part bar (it shrinks), "n of m done", then "n open", or "nothing left" in muted.
   - An open track lists its open stories in one column, 34px a row, a hairline between: stage-coloured dot, title, stage word in the stage's colour, `#id` in mono last. A story in Tests, Building, Checks, Look or Merge (the bar's list in `PlanTracks.jsx`) has the highlighted row. Then "Show n more", then "Notes and specs"; the open track is shaded.
   - Kept: the rest of today's panel, "Show n more" (12 a page), loading and failure lines.
   - Order in the open Plan: Now, the columns, the tiles, All reports. With no plan the columns are left out, the tiles stay.
5. Part C, tiles in the order Needs you, Drift, Detours, Done this session: equal widths (four, or two halves with no batch); tinted icon box (Drift: a triangle), title, big count; a tile's rows are at most about 250px high and scroll inside.
   - One list of what waits, `waitingOf`: every `needsList` row but `drift`, then one row "n stories without a home · needs a track" (`no-track`, `general`). The block, the tile, the menu badge, the page title and the Board's "n things need you" all count its rows, answered ones left out as today. Ideas are never in it.
   - The card edge and the "Needs you" filter read it too, without the homeless row.
   - Plan closed: today's Needs block. Plan open: the tile stands for it; the block is only hidden, so a half-written answer survives.
   - Needs you (amber), a row: `#id` and title, below it what it asks (`sayOf`), each cut to one line with its full text in `title`; a button with the block's word. It opens the story window, where it is answered; Codex and check rows open the block's address. An answered row says so with Undo; a refused one shows the reason.
   - A proposal row says "1 proposal waits" or "n proposals wait", in the block too; new data: its `count`. The homeless row has "Triage", which copies `/triage`.
   - Drift (red): a row for each of the gaps below, with its chip and command. "n gaps" on the Plan row, shown above 0, counts these rows. A story can have two.

     | Gap | Line | Chip |
     |---|---|---|
     | `outside-batch` | worked on outside the open batch | outside |
     | `merged-not-done` | merged, but not done | not done |
     | `no-description` | has no description | no words |
   - A command is one line, as the server wrote it: too wide, it scrolls sideways, selectable, the copy icon in place. With `<…>` words in it, a line says "Replace the <…> words first".
   - Empty: count 0 in grey, "Nothing needs you" and "Zero gaps is the normal case.", shown only then.
   - New data: a `drift` row carries `gap`. Both tiles are live (`/api/state`).
   - With no step and no track a Drift gap still opens the Plan row: "No plan chosen yet", "n in flight", "n gaps".
6. Part D, two tiles of the open batch; with no batch both are left out.
   - Detours (violet, dots on a line): stories that joined after the batch started and are still in it, newest first, each with its reason. Source: `batch.changes` of type `joined`; twice shows once, the last reason.
   - Done this session (green): stories with `resolution.kind` `done` and `doneAt` after the batch's start, newest first; a line "n merged" counts those with a PR; each row has a tick and its PR number as a link.
   - Empty: count 0 in grey, "No detours", "Nothing finished yet".
   - New data in `/api/plan`: `detours: [{ id, short, why, at }]` and `done: [{ id, short, pr, prUrl, at }]`, at most 12 each; past that the last line says "and n more". The Plan row's data gets `detoursTotal`, `doneTotal` and `mergedTotal`: counts come from these; a change makes an open panel read again.
7. Every text is a JSX text node, no `dangerouslySetInnerHTML`; no project's own words; each file under 260 lines.

## Compare list
Basis: Owner 22-12 = the answer; Picture = read from it, not the owner's words; Rec. = recommended, standing instruction.

| Place | Drawn | Built | Basis |
|---|---|---|---|
| Track rows | dash-35: two columns, done ones ticked | tracks-open-1: one column, open ones, "n open" | Owner 22-12 |
| Open track | dash-35: no "Show n more" | "Show n more", as today | Rec. |
| Tracks header | tracks-open-1: a line of explanation | dash-35: title and count | Owner 22-12 |
| Ideas without a track | not told apart | in the To do column only | Owner 22-12 |
| Needs block above the panel | not drawn | hidden while the Plan is open, else as today | Picture |
| Needs you rows | proposals and homeless | every kind that waits, as the block | Rec. |
| Stories without a description | not drawn | rows in Drift | Owner 22-12 |
| Latest | count 2 | no count (always 0 to 2) | Rec. |
| "Zero gaps is the normal case." | under a tile with 1 gap | only when there are none | Rec. |
| All reports | its own card under the panel | last in the open Plan, as today | Rec. |
| Steps list | the plan's stories | blockers and typed steps first | Rec. |
| Step progress | "2 of 4 merged · now #1007" | "parts n/m merged" or "done" | Rec. |
| Steps header | button "Report now" | left out: no command yet (#844) | Rec. |
| Step row | several story numbers, no PR | one with its copy button, and "PR n" | Rec. |
| Triage | a button to a page | copies `/triage`: no page left (#1021) | Rec. |
| Drift command | a short one | the server's whole command, a line on `<…>` | Rec. |
| Plan row | no gap chip | "n gaps" | Rec. |
| Done | version tags and pills | "n merged", PR numbers: no version is stored | Rec. |
| "New" tags, sample note, menu entries Inbox and To-do, "85 open · 150 done" | drawn | not built: marks of the drawings; Inbox is gone (#1021) | Rec. |

## Parts
| Part | One concern | Build items |
|---|---|---|
| B | Section headers and the two columns | 4 |
| C | Drift out of Needs, the Needs you and Drift tiles | 4 |
| D | Detours and Done tiles | 3 |

- B1 headers and columns. B2 the plan's own steps. B3 the step row, `steps[].parts`. B4 the track rows.
- C1 `gap` and `count`. C2 `waitingOf`, "n gaps". C3 the Needs you tile for the block. C4 the Drift tile, the one-line command.
- D1 `detours`, `done` and the totals. D2 the Detours tile. D3 the Done tile.

## Touches
Paths after #1150 and PR 575, both merged.

| What | Files |
|---|---|
| Board | `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/board/needs/Needs.jsx`, `dashboard-src/board/needs/NeedRow.jsx` |
| Plan | `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/PlanSteps.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`, `dashboard-src/board/plan/Docs.jsx`, `dashboard-src/board/plan/plan.css`, new `dashboard-src/board/plan/PlanTiles.jsx` |
| Shared | `dashboard-src/shared/menu.js`, `dashboard-src/shared/pipeline.js` (`waitingOf`, beside `WAITS`), `dashboard-src/shared/Copy.jsx` (one-line form), `dashboard-src/shared/parts.css`, `dashboard-src/shared/Icon.jsx` (branch, triangle) |
| Server | `scripts/dashboard/needs.js`, `scripts/dashboard/status-band.js`, `scripts/story/plan-computed.js`, `scripts/story/status.js` |
| Built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Notes | `docs/rules/dashboard-look.md`, new `docs/changes/1096-plan-panel-tiles.md` |
| New tests | `test/dashboard/plan-panel-columns.test.js`, `test/dashboard/plan-panel-tiles.test.js` |
| Old tests that change | `test/dashboard/new-plan-full.test.js`: "Steps · 2 left", the bracketed PR title, "the tracks heading carries no count" |
| Old tests that stay green | `test/story/status-view.test.js`, `test/story/drift-lines.test.js`, `test/story/plan-computed.test.js`, `test/dashboard/plan-panel-now.test.js`, `test/dashboard/plan-open-only.test.js`, `test/dashboard/new-plan-lazy.test.js`, `test/dashboard/new-plan-docs.test.js`, `test/dashboard/new-plan-docs-guards.test.js`, `test/dashboard/new-board-view.test.js`, `test/dashboard/new-board-answers.test.js`, `test/dashboard/dashboard-needs.test.js` |

Order: #1150 (merged), this, then #1175. #965, #1016, #1018, #1019 share the built files.

## Alternatives and non-goals
Not chosen: answer fields in the tile (too narrow). Not included: narrow screens.

## Threat model
Markup in titles, reasons, commands: text nodes only. Commands are copied, never run.

## Design probe
Uncovered: two agents on one story: Now names the first.
General form: a tile is a header, a count and one list.
Wins: the board shows the real plan; a fixed height.
Cost: nine data fields, one new file, three old asserts.
Changeability: gap words and tile order are one table each.

## Rollout
One PR, commits in part order after "Tests first". No migration. Undo: revert the PR.

## Contract
Kept: every `data-` hook of the Plan tests. New: `[data-gaps]`, `[data-tile="needs|drift|detours|done"]`, `[data-tile-count]`, `[data-gap]`, `[data-step-waits]`; the new data of values 4 to 6.

## Test plan
Journey plan-panel-columns (test/dashboard/plan-panel-columns.test.js):
  1. every section has the one header, with its count and action
  2. a goal and a track name keep their full text in `title`; a step: whole title, one number with copy, "PR n" without a title, the count of sub-stories and of part steps, none without
  3. an open track: open stories only, stage word, highlight for one in work; "nothing left"; "Show n more", then Notes and specs
  4. a plan: one taken out, one held after another, one merged, one open, a ship-blocker; outside it a ship-blocker, an open and a done typed step, a track story: order, each once, "1 of 6", the wait, Next; no plan: the computed steps; the terminal's text is unchanged
  5. parts: all open ones held: on hold, never Next; first held, second building: building
Journey plan-panel-tiles (test/dashboard/plan-panel-tiles.test.js):
  1. Plan closed: the block; open: only the tile, same rows and count, as in badge, page title and header; a draft answer survives
  2. a question, a look, a check and 2 proposals: button, full text in `title`; an answered row, Undo, a refusal
  3. homeless stories are one row, no gap; "n gaps" equals the Drift rows; two gaps of a story count twice; an idea counts nowhere; drift marks no card
  4. each gap kind: line, chip, command; a refused copy leaves the text selectable and says so
  5. a gap alone opens the Plan row; a failing `/api/plan` keeps two tiles
  6. Detours: joined, joined twice, left again; Done: a dropped and a moved story are absent; 13 rows give 12, the total 13 and "and 1 more"
  7. a finished story without a track makes an open panel read again; no batch, no part D tiles; `<img>` in a title is text
Pictures, 1440 wide, beside each target: heights, 6 long rows scroll in a tile, a wide command, a long goal and track name.

## Reuse
`Head`, `Copy`, `sayOf`, `STAGE_WORDS`; `planned`, `computedSteps`, `waitsFor`, `planView` (`scripts/story/`).

## Critique
Critic: spec-reviewer 1096-spec-reviewer at 313ebfc, 8 findings, all taken
- 1: "n gaps" counts Drift rows.
- 2: 296px, as drawn.
- 3: proposals' `count`.
- 4: one waiting list.
- 5: one-line command, triangle.
- 6: `steps[].parts`; no Latest count.
- 7: stages, halves, order.
- 8: "and n more".
Critic: spec-reviewer 1096-plan-steps-spec-reviewer at f15a9556, 5 findings, all taken
- 1: ship-blockers first.
- 2: typed steps next.
- 3: hold with parts.
- 4: sub-stories counted.
- 5: cuts.
Draft read: ux-reviewer 22-12 at 0fda3ff1, 6 findings
Owner: agreed 22-12, values acd11cc0, main 87da31109

## Status
- 22-12: targets confirmed; the plan's own steps added (value 4).
- 22-12: parts B, C and D built (one branch).

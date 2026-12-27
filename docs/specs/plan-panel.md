<!-- template: spec v4 -->
# Plan panel (#1096): headers, two columns and the four tiles

Replaced in part (#965): the new board replaced values 2 and 4; see `docs/specs/board-sections.md`.

Goal: the Board's Plan panel shows the plan the owner set, one header shape a section, and four tiles: what waits, drifted, joined and is finished.

Targets: `docs/specs/pictures/plan-panel-polish.png@8842673` (owner confirmed); 22-12, "All, like the drawing", plus: the buttons of Needs you centred in their row. Before it: dash-35.png and tracks-open-1.png

- Who: anyone who opens a dashboard. Settings, notifications: none.
- Built: part A (values 1 to 3), PR 542. Here: parts B, C and D, one branch, which replace #1097 to #1099.

## Problem
| Today (`docs/pictures/1015/before-plan-1440.png`) | Effect |
|---|---|
| The panel is as tall as its longest column | strips far below |
| A long step title beside its PR text | one-word column |
| Drift rows fill Needs | questions buried |
| Steps are every track's open stories | a plan change changes nothing |

## Use cases
- Long lists do not grow the panel → Spec value 4
- Steps, their count and Next follow the plan → Spec value 4
- What waits is in one place, drift apart with its command → Spec value 5
- What joined the batch and what finished show → Spec value 6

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
   - Every section header is `shared/Head.jsx`: Goal (target), Steps (list, "n left"), Latest (activity, no count), Tracks (flag, count), a track's "Notes and specs" (file, count, "All n documents"), All reports (file, "last n", "Show all n").
   - The columns are 312px high. Left: Goal (at most 2 lines, full text in `title`) and the Steps header stay; the steps, then Latest, scroll. Right: the tracks scroll under their header.
   - Whole rows: at its top, Steps, a tile's list and Tracks with every track closed show whole rows only; with a track open the last row may be cut. The goal keeps two lines' height (44px) with one line too. The Steps list is 176px (four rows of 44px, the "n earlier steps" row too); the Tracks list is 258px (seven lines of 36px, six hairlines); spare pixels stay under a list. Latest is outside this rule.
   - One slim drawn scrollbar for the whole dashboard, no arrows: once in `shared/base.css`, by `::-webkit-scrollbar` (6px, no buttons); `scrollbar-width` and `scrollbar-color` only where that selector is unsupported; the command box's own overrides go.
   - One story row in Steps and the tiles: line 1 the title (one line, an ellipsis, full in `title`), line 2 muted: `#id`, then its facts, parted by " · ".
   - A step row, 44px: glyph, the two lines, the state at the right. Line 2: `#id` (a link; its copy button shows on hover and focus), the parts (none when done), "PR n" (a link); on hold `#id` and the wait; a typed step without a story "typed step". New data in `/api/plan`: `steps[].parts`, the `parts` of `rowOf`: "parts n/m merged" (sub-stories) or "parts n/m done" (part steps), else absent.
   - Steps, with a plan open, each story once, all in "n of m" and "n left":
     1. open ship-blockers, in the plan or not (`blockers` of `computedSteps`)
     2. the owner's open typed steps, with or without a story
     3. the other stories of `batch.ids`, in order; merged is done and folds; one taken out, dropped or moved is left out
   - Other open stories are no steps: the columns and Tracks show them. Next: the first step neither done nor on hold.
   - A part is a sub-story, never an Inbox find or a dropped one. On hold: the story's own hold, or every open part held. It stays, with "Waits for <title> (#n)" (`waitsFor`), else the hold reason (its own, or the first part's); new data: `steps[].waits`. Else a story with parts has the state of its first open part not on hold.
   - New: `plan.steps`; `goal.steps` stays for the terminal and `--json`. `planView` null (no plan, an old one, only blockers): today's computed steps.
   - A track line, 36px, a hairline between: chevron, name (the free width, one line, an ellipsis, full name in `title`), 10-part bar (its label says "n of m done"), "n open", or "nothing left" in muted. Bars and words line up from row to row.
   - An open track's line stays at the top while its stories scroll.
   - One derived stage a story for Steps and the track rows. One never moved from To do: in work it reads Building; with only a spec agent on it, Spec in its track and Waiting in Steps.
   - An open track lists its open stories in one column, 34px a row, a hairline between: stage-coloured dot, title, stage word in the stage's colour, `#id` in mono last. A story in Tests, Building, Checks, Look or Merge (the bar's list in `PlanTracks.jsx`) has the highlighted row. Then "Show n more", then "Notes and specs"; the open track is shaded.
   - Kept: the rest of today's panel, "Show n more" (12 a page), loading and failure lines.
   - Order in the open Plan: Now, the columns, the tiles, All reports. With no plan the columns are left out, the tiles stay.
5. Part C, tiles in the order Needs you, Drift, Detours, Done this batch: equal widths (four, or two halves with no batch); tinted icon box (Drift: a triangle), title, big count (in colour for Needs you and Drift, grey for the other two); a list is 240px high, five rows of 48px, and scrolls inside.
   - One list of what waits, `waitingOf`: every `needsList` row but `drift`, then one row "n stories without a home · needs a track" (`no-track`, `general`). The block, the tile, the menu badge, the page title and the Board's "n things need you" all count its rows, answered ones left out as today. Ideas are never in it.
   - The card edge and the "Needs you" filter read it too, without the homeless row.
   - Plan closed: today's Needs block. Plan open: the tile stands for it; the block is only hidden, so a half-written answer survives.
   - Needs you (amber), a story row: line 2 is `#id` and what it asks (`sayOf`), each line cut to one with its full text in `title`; a button with the block's word, centred in the row's height. It opens the story window, where it is answered; Codex and check rows open the block's address. An answered row says so with Undo; a refused one shows the reason in red in place of line 2 (cut, full in `title`), its button stays; every row stays 48px.
   - A proposal row says "1 proposal waits" or "n proposals wait", in the block too; new data: its `count`. The homeless row has "Triage", which copies `/triage`.
   - Drift (red): one group a kind of gap, in the order below: its head with the number of rows, then a story row each. A command the same for all stands once under the head, with "one command clears all n" ("clears it" for one row whose command names no story number); else each row has its own under it. "n gaps" on the Plan row, shown above 0, counts these rows. A story can have two.

     | Gap | Head | Line 2, after `#id` |
     |---|---|---|
     | `merged-not-done` | Merged, but not done · n | PR n |
     | `outside-batch` | Outside the batch · n | worked on outside the open batch |
     | `no-description` | No description · n | has no description |
   - A command is the server's whole text and wraps in its box, selectable, the copy icon in place; it breaks a long word, it never scrolls sideways. A group head is 48px, with or without its note; a box with its margin takes 48px for one or two lines, 96px for more. With `<…>` words in it, the head says "Replace the <…> words first", instead of the "one command clears" note. A copy turns the icon into a tick; only a refused one adds a line of text.
   - Empty: count 0 in grey, "Nothing needs you" and "Zero gaps is the normal case.", shown only then.
   - New data: a `drift` row carries `gap`. Both tiles are live (`/api/state`).
   - With no step and no track a Drift gap still opens the Plan row: "No plan chosen yet", "n in flight", "n gaps".
6. Part D, two tiles of the open batch, rows as in value 4; with no batch both are left out.
   - Detours (violet, dots on a line): stories that joined after the batch started and are still in it, newest first, line 2 `#id` and the reason. Source: `batch.changes` of type `joined`; twice shows once, the last reason.
   - Done this batch (green): stories (no grouping main story) with `resolution.kind` `done` and `doneAt` after the batch's start, newest first; a label in the header counts those with a PR ("n merged", or "all merged"; none when that is 0); each row has a tick, line 2 `#id`, "PR n" (a link) and when it was done ("2 h ago").
   - Empty: count 0 in grey, "No detours", "Nothing finished yet".
   - New data in `/api/plan`: `detours: [{ id, short, title, why, at }]` and `done: [{ id, short, title, pr, prUrl, at }]`, at most 12 each; past that the last line says "and n more". The Plan row's data gets `detoursTotal`, `doneTotal` and `mergedTotal`: counts come from these; a change makes an open panel read again.
7. Every text is a JSX text node, no `dangerouslySetInnerHTML`; no project's own words; each file under 260 lines.

## Compare list
Against `plan-panel-polish.png`. The answers on the two older pictures stand in the values.

| Place | Drawn | Built | Basis |
|---|---|---|---|
| Needs you buttons | on line 2 | centred in the row's height; both lines end before them | Owner 22-12 |
| Step number | plain | a link, its copy button on hover and focus | Rec. |
| Drift, a command of one story | above its story | under its story's row | Rec. |
| "one command clears all six" | the number as a word | "all 6" | Rec. |
| Under an open track's stories | not drawn | "Show n more", then "Notes and specs" | Rec. |
| Square labels | drawn | as drawn (`taste.md` 08-12) | Owner 08-12 |

## UX round
Owner 22-12: "All, like the drawing": all nine kept, none dropped (values 4 to 6).

## Parts
| Part | One concern | Build items |
|---|---|---|
| B | Section headers and the two columns | 4 |
| C | Drift out of Needs, the Needs you and Drift tiles | 4 |
| D | Detours and Done tiles | 3 |

## Touches
| What | Files |
|---|---|
| Board | `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/board/needs/Needs.jsx`, `dashboard-src/board/needs/NeedRow.jsx`, `dashboard-src/board/needs/needs.css` |
| Plan | `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/PlanSteps.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`, `dashboard-src/board/plan/Docs.jsx`, `dashboard-src/board/plan/plan.css`, new `dashboard-src/board/plan/PlanTiles.jsx` and `dashboard-src/board/plan/StoryRow.jsx` |
| Shared | `dashboard-src/shared/menu.js`, `dashboard-src/shared/pipeline.js` (`waitingOf`, beside `WAITS`), `dashboard-src/shared/Copy.jsx` (command box), `dashboard-src/shared/parts.css`, `dashboard-src/shared/base.css`, `dashboard-src/shared/story-parts.css`, `dashboard-src/shared/Icon.jsx` (branch, triangle), `dashboard-src/shared/Button.jsx`, new `dashboard-src/shared/Left.jsx` and `dashboard-src/shared/Triage.jsx` |
| Server | `scripts/dashboard/needs.js`, `scripts/dashboard/status-band.js`, `scripts/story/plan-computed.js`, `scripts/story/status.js` |
| Built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Notes | `docs/rules/dashboard-look.md`, new `docs/changes/1096-plan-panel-tiles.md` |
| New tests | `test/dashboard/plan-panel-columns.test.js`, `test/dashboard/plan-panel-tiles.test.js` |
| Test helpers | `test/helpers/new-page.js`, new `test/helpers/plan-panel-sample.js` and `test/helpers/plan-tiles-sample.js` |
| Old tests that change | `test/dashboard/new-plan-full.test.js`: "Steps · 2 left", the bracketed PR title, "the tracks heading carries no count"; `test/dashboard/plan-open-only.test.js`, `test/dashboard/new-board-view.test.js`: "n of m done" read from the bar's label |
| Old tests that stay green | status-view, drift-lines, plan-computed, plan-panel-now, new-plan-lazy, new-plan-docs, new-plan-docs-guards, new-board-answers, dashboard-needs |

Then #1175; #965, #1016, #1018, #1019 share the built files.

## Alternatives and non-goals
No answer fields in the tile (too narrow); no narrow screens.

## Threat model
Markup in titles, reasons, commands: text nodes only. Commands are copied, never run.

## Design probe
Uncovered: two agents on one story: Now names the first.
General form: a tile is a header, a count and one list.
Wins: the real plan, a fixed height, one story row.
Cost: nine data fields, new files, old asserts.
Changeability: gap words are one table.

## Rollout
One PR, "Tests first" then parts. No migration; undo by revert.

## Contract
Kept: every `data-` hook of the Plan tests. New: `[data-gaps]`, `[data-tile="needs|drift|detours|done"]`, `[data-tile-count]`, `[data-gap]`, `[data-step-waits]`; the new data of values 4 to 6.

## Test plan
Journey plan-panel-columns (test/dashboard/plan-panel-columns.test.js):
  1. one header a section
  2. full text in `title`; a step's number, PR and parts
  3. an open track: open stories, stage word, highlight, "nothing left", "Show n more"
  4. the plan's steps: order, each once, the wait, Next; no plan: computed steps; terminal unchanged
  5. parts: held, building
Journey plan-panel-tiles (test/dashboard/plan-panel-tiles.test.js):
  1. the tile stands for the block: same count everywhere; a draft survives
  2. each row kind: button, `title`, Undo, refusal
  3. one homeless row; "n gaps" equals Drift rows; ideas nowhere
  4. gap kinds, a shared command once, a refused copy
  5. a gap alone opens the row; a failing `/api/plan` keeps two tiles
  6. Detours and Done: what counts, 12 of 13, "and 1 more"
  7. a finish re-reads; no batch, no part D; markup is text
Pictures, 1440 wide, beside the target: whole rows in every list, long titles, a long command, a long goal and track name; the slim scrollbar on the Board, Checks and a story window.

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
Draft read: ux-reviewer 22-12 at 2b2ef570, 6 findings, all taken: whole-row heights, an open track, the command box, a refused row, the scrollbar's cause, no label at 0. Before it: at 0fda3ff1, 6 findings
Owner: agreed 22-12, values 2611638a, main 2e4a88fd3

## Status
- 22-12: targets confirmed; the plan's own steps added (value 4).
- 22-12: parts B, C and D built, in review.

<!-- template: spec v4 -->
# Board: columns fit their cards, 20 cards drawn per column, more on scroll (#965, what is still open)

Goal: finish what the merged Board work (PR 489, #939, #974, #1096, #1115, Part A `3d0d7c29`) left open: the owner's 15-12 asks on column width, the combined column and 20 cards per scroll, drawn on a picture first, then built. Everything already shipped is out of this spec.

Owner answers (21-12, recommended taken): fixed widths plus the combined column only when 3 or more after-Look stages hold cards; scroll-drawn cards with the `Show more` button kept as the keyboard and no-script fallback; first draw 20; Needs shows 5 rows.

**Build items:** 1 fixed column width, sideways scroll, combined Waiting-for-merge column · 2 20 cards, more on scroll · 3 Needs 5 rows, filter label, empty-state check · 4 the redrawn target

## Root cause (still open, read on origin/main 21-12)
| Owner ask (15-12) | State today | Where |
|---|---|---|
| Draw 20 cards per column, more on scroll | a column draws 5 (`FIRST = 5`), then a "Show more n" button adds 20 (`STEP = 20`); nothing loads on scroll | `dashboard-src/board/Columns.jsx:14` |
| Fixed widths that fit the cards, page scrolls sideways | `.col{flex:1 1 0;min-width:0}` squeezes every column into the page width | `dashboard-src/board/cards.css:29` |
| The columns after Look become one "Waiting for merge" column | no such column; `merge` and extension stages after merge are separate columns | `scripts/dashboard/new/state.js:31-34` |
| Needs 5 rows, filter label, empty-state check (#989 Part G) | `SHOWN = 4` in `Needs.jsx` (target says 5); filter label and check icon in the empty state not read as done | `Needs.jsx`, `Columns.jsx` empty block |
| A redrawn target of the Board | none for width and combined column; `board-scroll-plan-1/2.png` cover scroll only | `docs/specs/pictures/` |

Not in this spec (shipped or owned elsewhere): one column per stage with name, count, limit and slim rails, per-column scroll, To do order, Plan row and strips (#939, #974, #1096, #1115); short titles (Part A); parts D to G of `docs/specs/dashboard-complete.md` in #989, #1016, #1019; Group by (#968).
Story step: the stuck ux-reviewer step "No verdict" (stopped twice) is closed by the orchestrator, not built here; the redraw below is made by a fresh ux-reviewer run.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Column width: fixed width that fits a card, sideways scroll, the combined Waiting-for-merge column | 1 |
| B | Cards: 20 drawn per column, the next 20 on scroll | 1 |
| C | Board bits left: Needs rows (5), filter label, empty-state check | 1 |

(The picture target is the first step of Part A, drawn by the ux-reviewer; Parts B and C follow it.)

## Use cases
- The owner sees every column at a width that shows a whole card, and reaches the last columns by scrolling sideways → Spec value 1
- The owner reads a long column by scrolling it; the next 20 cards arrive without a click → Spec value 2
- The owner sees the stages after Look as one place for work that waits to merge → Spec value 3
- The owner filters the Board and the page names the filter; a filter that matches nothing says so with the check icon → Spec value 4

## User journeys
First and daily:
- 1. the owner opens the Board with 8 stages in use 2. each column is at least the card width 3. the page scrolls sideways to the last one, the header row stays in view → test: board-columns-width
- 1. To do holds 45 cards 2. 20 are drawn 3. scrolling the column to its end draws 20 more, then 5 → test: board-columns-more
Failure and recovery:
- 1. the column holds 20 cards or fewer 2. no more-button or end line is drawn → test: board-columns-more
- 1. the filter matches no story 2. the Board says "No story matches <filter>" with the check icon and "Show every story" → test: board-bits-left
Another person or machine:
- 1. a project with its own after-merge stages and a limit ("3 of 5") 2. its columns keep their count and limit text at the same width → test: board-columns-width
Leaving and off:
- 1. one column is a rail (no cards) 2. it stays slim at its place; sideways scroll does not move it out of order → test: board-columns-width
- 1. a live change adds a card while the owner scrolled a column 2. the column's scroll position stays (as #1115) → test: board-columns-more
- 1. no script, or keyboard only 2. the `Show more` button still draws the next 20 → test: board-columns-more

## Behaviour
| Rule | What |
|---|---|
| R1 | `.col` has a fixed width (`--col-w`, a token) wide enough for one card; `.cols` scrolls sideways (`overflow-x:auto`); the page itself does not grow wider |
| R2 | A rail keeps `--rail-w`; empty stages next to each other stay one rail at their place |
| R3 | When 3 or more stages after Look hold cards, they show as one "Waiting for merge" column, each card keeps its own stage pill; the count is the sum; limits of the parts are shown in the pill, not the header. With fewer, the stages stay separate columns |
| R4 | A column draws `FIRST = 20` cards (was 5); when the owner scrolls within one card height of the list's end, the next `STEP = 20` are drawn; the `Show more` button stays as the keyboard and no-script fallback |
| R5 | Grouped lists ("Next in the plan", "Other", ideas, big-story groups) count their cards in the same 20; a group heading is never drawn alone at the end |
| R6 | A list is drawn from rows already in the state; no extra request and no change to the `/api/state` payload |
| R7 | The scroll position of a column and of the page survives a live update and a `Show more` |
| R8 | The Needs list shows 5 rows then "Show n more" / "Show less" (`SHOWN` 4 to 5, the target); the filter label names the filter; the empty-state uses the check icon |

## Spec values
1. A column is as wide as its cards need; the page scrolls sideways for the rest.
2. A column draws 20 cards at first and 20 more when scrolled to the end.
3. The stages after Look read as one column when 3 or more hold cards; the redraw shows both and the owner confirms on the picture.
4. Every text on the Board stays escaped plain text; no new request per scroll.

## Reuse
`stageWord`, `Columns`, `Needs`, `SHOWN`, `FIRST`, `STEP`, the `.col .list` scroll from #1115, `bigGroups`, `rowsOf`; the `after` stage grouping in `scripts/dashboard/new/state.js`.

## Touches
| What | Files |
|---|---|
| Columns, width, scroll draw | `dashboard-src/board/Columns.jsx`, `dashboard-src/board/cards.css`, `dashboard-src/board/board.css` |
| Combined column (R3) | `scripts/dashboard/new/state.js` (the `after` stage grouping, lines 31-34), `dashboard-src/board/data.js`, `dashboard-src/board/words.js` |
| Needs, filter, empty state (R8) | `dashboard-src/board/Needs.jsx`, `dashboard-src/board/Tools.jsx`, `dashboard-src/board/Columns.jsx` |
| Built bundle | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Target | `docs/specs/pictures/board-columns-1.png` (new), compared with `dash-1.png`, `dash-8.png`, `board-scroll-plan-1.png`, `board-scroll-plan-2.png` |
| Tests | `test/journeys/board-columns-width.test.js` (new), `test/journeys/board-columns-more.test.js` (new), `test/journeys/board-bits-left.test.js` (new); `test/journeys/new-board-view.test.js` and `test/journeys/board-scroll-plan.test.js` (FIRST count, `Show more` text); lanes in `trickster.config.json` |
| Docs | `docs/changes/965-board-columns.md` (new), `docs/specs/new-dashboard.md` values 5 and 10, `docs/specs/dashboard-complete.md` Status |

## Alternatives and non-goals
- Rejected: a request per scroll (rows are already in the state); a virtual list library (no new dependency, `content-visibility` already keeps 300 cards cheap); loading all cards at once.
- Out: Group by (#968), Checks and Agents panels (#1019), Board top (#1016), the report and Agents parts (#989), narrow widths and keyboard maps.

## Threat model
- No new input, route or write; the Board only draws rows it already holds. Classes to test: a title with markup stays escaped in the added cards; a very long column (800 cards) does not draw all at once; scroll events do not trigger a request.

## Design probe
Screens: one new picture, `board-columns-1.png`, 1440x900, real project data (8 or more stages in use, To do with 45 cards). It must show: columns at fixed width with the sideways scroll bar; the last columns reached by scroll; the combined "Waiting for merge" column next to the separate-columns variant; a column at the end of its list with the next 20 arriving (a short loading line); the empty filter state with the check icon.
Uncovered: a project with 12 or more stages (very wide); a column of one card; a limit shown in a combined column.
General form: the Board draws every stage as a column of a known width and every list in pages of 20 from rows it already holds.
Wins: cards are never squeezed; long columns cost nothing until scrolled.
Cost: sideways scroll on narrow screens; one more unit of state per column (how many are drawn).
Changeability: width is one token, the page size one constant; a combined column is one grouping function.

## Rollout
Ships with the dashboard; no switch, no migration (no state or config format change). The built bundle is rebuilt in the same PR. Parts A to C each merge alone, in order.

## Contract
Board constants `FIRST = 20`, `STEP = 20`, Needs `SHOWN = 5`; CSS tokens `--col-w`, `--rail-w`; `/api/state` unchanged; no flag, config key or exit code is new.

## Test plan
Journey board-columns-width (`test/journeys/board-columns-width.test.js`): fixed width, sideways scroll, rail, a combined column at 3 stages and separate at 2, an after-merge stage with a limit (R1 to R3).
Journey board-columns-more (`test/journeys/board-columns-more.test.js`): 45 cards, 20 then 40 then 45, no button under 21, button fallback works, scroll position kept, no request per scroll (R4 to R7).
Journey board-bits-left (`test/journeys/board-bits-left.test.js`): 5 Needs rows and "Show less", the filter label, the empty state with the check icon (R8).
- Updated: `test/journeys/new-board-view.test.js` (FIRST count), `test/journeys/board-scroll-plan.test.js`.
- Pictures: `board-columns-1.png` compared after each part. Temp folders with spaces and non-ASCII letters; literal timeouts.

## Critique

## Status

Draft 21-12, critic next. Shrunk to the open parts; open questions answered by the owner (recommended).

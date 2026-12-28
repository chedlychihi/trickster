<!-- template: spec -->
# Board tiles: old tests and removals

Part of `board-tiles.md`.

## Touches
**Files and callers** (under `dashboard-src/`):

| File and function | Part | Callers |
|---|---|---|
| `board/Splitter.jsx` `Splitter` (px height, width line) | A, B | `Section.jsx`, `done/Done.jsx`, `plan/PlanStrip.jsx` |
| `board/Section.jsx` `Section` | A, B | `Needs`, `ChecksStrip`, `Strips`, `PlanStrip`, `Done`, `checks/Checks.jsx` (no size: unchanged) |
| `board/sizes.js` `useRows` (`useSize` stays for half shares) | A | `Needs`, `ChecksStrip`, `Strips`, `PlanStrip` |
| `board/agents/Reports.jsx` `AllReports`, `shared/Foot.jsx` `CutList` (`rows` = all it has) | A | `Strips.jsx` |
| `shared/wheel.js` `mark` (the sized body; not `useWheel`, which trims to whole rows), `over` (edit mode's Esc) | B | every list |
| `shared/Opener.jsx` `useOpen`, `Opener` | A | everything that folds |
| `board/done/Done.jsx` `Done` (`--high`, read of next rows), `done.css` | A | `Board.jsx` |
| `board/Board.jsx`, new `board/layout.js`, `board.css`, `needs/Needs.jsx` | B, C | the router, `Board.jsx` |
| `board/columns/Columns.jsx` (move grip), `board/tools/Tools.jsx` `FilterRow` | B | `Board.jsx`, `Columns.jsx` |
| section css of needs, checks, agents, plan; built `scripts/dashboard/assets/` | all | their sections; committed |

## Old tests
| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/board-resize.test.js` | update | row values become px | A |
| `test/dashboard/done-section.test.js` | update | halves' height, fold at 786 | A |
| `test/dashboard/plan-panel-tiles.test.js` | update | a sized Plan shows all of Next | A |
| `test/dashboard/board-one-shape.test.js`, `board-lists-behave.test.js`, `board-row-holds.test.js` | update | where they size a list (not run) | A |
| `test/helpers/drawn-heights.js` | update | a width a test can set (today always 100) | B |
| `test/dashboard/board-columns.test.js` | keep | the columns as one row | B |
| `test/dashboard/board-wheel.test.js` | drop | click, one owner, box in box, script focus, Esc and Tab ownership, quick look, painted bar colour | A |
| `test/dashboard/board-wheel.test.js`, `board-wheel-look.test.js` | update | the list that shows all, the fade, the ring: without ownership | A |

## Removed with the click-first wheel
| File | Goes | Stays |
|---|---|---|
| `shared/wheel.js` | `give`, `data-wheel-own`, `--bar-size`, `--bar-at`, `OVER`; the press, Esc and focus handlers give no wheel | `data-wheel`, `data-more-below`, `--under`, Tab stop and ring, `whole`, `useWheel` |
| `shared/Foot.jsx` `CutList`, `Columns.jsx` `Column`, `Done.jsx` `Done` | their `give` call | their `mark`, `useWheel` |
| `shared/list.css` | the resting rule (hidden overflow, painted bar), the two `data-wheel-own` thumb rules | fade, ring, gutter; the one scrollbar of `base.css` |
| `shared/stay.js` `keep` | the `data-wheel-own` test | following the clicked row |
| `docs/rules/dashboard-look-board.md` "List foot" | "after a click into the list" | |

## Spec values
In `board-tiles.md`.

## Test plan
In `board-tiles.md`.

## Status
In `board-tiles.md`.

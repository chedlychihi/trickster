<!-- template: spec -->
# Board tiles (#1411): old tests and removals

Part of `board-tiles.md`.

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

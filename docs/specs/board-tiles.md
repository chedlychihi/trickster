<!-- template: spec v4 -->
# Board tiles (#1411)

Feature: the board's sections are tiles you place and size yourself.
Targets: `docs/specs/pictures/board-tiles-part-grip.png@b434e6d`, `docs/specs/pictures/board-tiles-part-bar.png@ebcaa27`, `docs/specs/pictures/board-tiles-part-move.png@9c8434b`, `docs/specs/pictures/board-tiles-part-narrow.png@e650f6c`, `docs/specs/pictures/board-tiles-part-outline.png@73e1d01` (owner confirmed)
Built: docs/specs/pictures/board-tiles-built-1.png@f4c43e6, docs/specs/pictures/board-tiles-built-2.png@563a75c, docs/specs/pictures/board-tiles-built-3.png@cbe87bd, docs/specs/pictures/board-tiles-built-4.png@c07e78d, docs/specs/pictures/board-tiles-built-5.png@bf11605, docs/specs/pictures/board-tiles-built-6.png@041da74, docs/specs/pictures/board-tiles-built-7.png@7a95727 (#1411, replaces b434e6d-board-tiles-part-grip.png, ebcaa27-board-tiles-part-bar.png, 9c8434b-board-tiles-part-move.png, e650f6c-board-tiles-part-narrow.png, 73e1d01-board-tiles-part-outline.png)
Way: long
States: full docs/specs/pictures/board-tiles-part-narrow.png; empty docs/specs/pictures/board-tiles-part-narrow.png; narrow docs/specs/pictures/board-tiles-part-narrow.png
Components: same section; same list foot; same button; variant View menu docs/specs/pictures/board-tiles-part-bar.png@ebcaa27 (one more entry); variant grip docs/specs/pictures/board-tiles-part-grip.png@b434e6d (shows at rest, moves by pixels); variant section row docs/specs/pictures/board-tiles-part-narrow.png@e650f6c (narrow); new edit bar docs/specs/pictures/board-tiles-part-bar.png@ebcaa27 (nearest toast: that one leaves by itself); new move grip and drop line docs/specs/pictures/board-tiles-part-move.png@9c8434b (nearest divider: it sizes, never places); new tile corner docs/specs/pictures/board-tiles-part-bar.png@ebcaa27 (nearest grip: one direction only)
Goal: the owner arranges the board to fit their screen and the page never breaks.
Concepts: problem fixed layout; design tiled dashboard, direct manipulation, edit mode; implementation 12-column CSS grid, local persistence, pointer capture; code shared component
What it is: You put the board's sections side by side, reorder them and drag their height and width.
Why: every section is full width, height jumps a row, some grips are dead and none shows at rest.
How it works for you: drag a lower edge any time; View, Edit layout to move and widen; the wheel scrolls the list under the pointer.
What changes: your layout stays in this browser, and nothing overlaps.
Who: the owner, on the Board.
Flow:
  1. owner drags a section's lower edge → it stays under the pointer
  2. owner picks View, Edit layout → the first tile comes into view, with move grips, width lines, corners and a bar
  3. owner drags a head beside, above or below another tile → a drop line; on release it stands there
  4. owner presses Done or Esc → the layout stays
Who can do what: anyone who sees the Board: it changes only their browser.
Created / changed: one browser entry `trickster-layout:<project>`, written at the first change, never on open.
Ends / cleanup: Standard layout removes the entry; Undo restores it.
Settings: none.
Notifications: none.
Reuse: the functions under Touches; new: none exists for tile order and width, `dashboard-src/board/layout.js`.
Not included: a free x, y grid, stacks, a shorter section filling its row, hiding a section, named layouts, sync between browsers, other pages, a tile glide, the saved layout in the loading skeleton.
Open questions: none.


## The rules
| Item | Rule |
|---|---|
| Height | a set height is the max-height of the section's body; anything taller scrolls inside, no exception |
| Values | smallest 102 px (Home), largest the content's height (End); a first drag starts at the drawn height |
| Lower edge | every open section, at every width; a quiet mark at rest; none when the content is 102 px or less |
| Sized section | Needs you, Checks, Agents, Reports and Next show every row, no "n more"; other Plan lists keep it |
| Sized Reports, Done | Reports shows the rows read, the next 20 when its last row comes into view; Done keeps its two scrolling halves |
| Rows | worked out in `layout.js` from the whole saved list: a row is what fits in 12 |
| Drawing | a 12-column CSS grid, row and column of each tile as CSS variables, `align-items: start` |
| Width | whole columns, 4 to 12, so three in a row at most; a row a tile leaves or joins gets equal widths |
| Rest of a row | a tile not drawn leaves its columns, then the last tile of the row takes what is free; nothing saved changes |
| Columns | one tile, always 12 wide: it moves only up or down; 20 px stay above it |
| Shared row | cards share their top; an edge drag changes only the dragged one; room under a shorter one stays empty |
| Board under 900 px | one column in the saved order; heights work; edit mode ends, changes kept; widening does not reopen it |
| Wheel, every board list | scrolls the list under the pointer at once; at its end the page goes on, the browser's own way |
| Narrow tile | Done and the Plan put their halves under each other below 786 px; other rows as in frames 24, 26 |

## Edit mode
| Item | Rule |
|---|---|
| Entry | View, "Edit layout"; greyed "needs a wider window" under 900 px; one `wide` flag for entry and mode, an unmeasured width counts as wide |
| Bar | sticks at the top, over the stage line: "Drag a section by its head. Drag the lines to size it.", Done, Undo, Standard layout |
| Head | does not open; six dots where the arrow was; mouse drags the head, touch only the dots; Needs you is drawn even when empty, head only |
| Drop | left or right of a tile: beside it, equal widths; above or below a row: a row of its own |
| No place | nothing moves, no line, words say why (drop and keys alike): "Three in a row is the most", "The columns stay full width" |
| Width line | between two neighbours; one gains the columns the other gives; says "8 and 4 of 12" |
| Corner (trial) | on the lower corner beside a width line, so only in a shared row; drags height and width at once; pointer only; never outside edit mode |
| Undo | one step back each (move, width, height), to the start of this edit |
| Esc | ends a running drag (the dragged head sets `data-dragging`) or closes what lies over the page (`over()`), else ends edit mode, changes kept |
| Keys on the move grip | Up, Down: own row above or below; Left, Right: swap; alone: Left joins the row above at its end, Right the row below at its start; Shift+Left, Shift+Right: width |
| Keys on the lower edge | Up, Down 16 px; Home, End; Enter or double-click: no set height |
| Read aloud | "Checks, row 2, left, 6 of 12", polite; focus stays on the grip |

## Saved layout
`{ "v": 1, "tiles": [{ "id": "needs", "w": 6 }, { "id": "checks", "w": 6, "h": 420 }] }`

| Case | Result |
|---|---|
| No entry, broken, unknown `v` | standard order, all 12 wide; the entry is overwritten only by the owner's next change |
| Unknown or repeated id | skipped |
| A section it does not name | after the one before it in the standard order, 12 wide |
| `w` not 4 to 12, or `columns` under 12 | read as 12 |
| Saved widths that do not fill a row | the last tile takes the rest |
| Bad `h` | no height |
| Storage refused | lasts until the page closes |

Standard order: Needs you, Checks, Agents and reports, Plan, Done, columns.

## Screen brief
Opened to reorder; fails when the page breaks or an edge lags.

## Content
No new data.

## Components
Frames: grip 1, 2, 4 to 8; menu and bar 10 to 14; width line and corner 13 to 18; move grip and drop line 12, 17 to 19, 21 to 23; narrow 24 to 29.

## Layout note
Standard looks like today.

## Use cases
- The owner wants a list taller or shorter, to the pointer → Spec value 7
- The owner wants two sections side by side, one wider → Spec value 1
- The owner wants another order, or today's board back → Spec value 6
- The owner wants the columns higher up → Spec value 4
- The owner wants to scroll a list without clicking into it first → Spec value 14

## User journeys
First and daily:
- 1. drag an edge 2. reload → test: board-tiles-height
- 1. wheel over a list → test: board-wheel
- 1. View, Edit layout 2. drag Checks beside Needs you 3. widen it 4. Done → test: board-tiles-edit
Failure and recovery:
- 1. a wrong drop 2. Undo, or Standard layout → test: board-tiles-edit
- 1. open with a broken saved layout → test: board-tiles-saved
Another person or machine: none: a layout belongs to one browser
Leaving and off:
- 1. Esc 2. narrow the window, then widen it → test: board-tiles-saved

## Parts
Built in order on the story branch, one merge.

| Part | One concern | Build items |
|---|---|---|
| A | Heights, the wheel without a click, Done folds at 786 (built) | 7 |
| B | Tiles: first try that a moved open section keeps rows, scroll and focus (not tried); then `layout.js`, one container with the columns, storage, width line, edit mode and bar, Undo, keys, narrow rows; the corner, one item that deletes alone | 8 |
| C | Pointer: drag a head, drop line and its words, scroll near the window's edge | 3 |

## Spec values
1. "different panels, but they are flexible so a user can make one bigger or smaller horizontally and vertically and the page dont break"
2. "yes, button for moving and width, height always open"
3. Button Edit layout in the View menu; while editing: grips, corners, a bar with Done, Undo, Standard layout; Esc leaves; layout kept in this browser.
4. "Columns stay full width"
5. "free placing (tile grid)"
6. "order changes by dragging a head"
7. "following the mouse, not a row at a time"
8. "Making a short section smaller beside a tall one shrinks only that section"
9. "The room under a short section beside a tall one stays empty."
10. The two sheets (moving and narrow places) are right as the target: "Yes, like this"
11. Stacks: "Drop stacks (Recommended)"
12. A shorter neighbour filling the row: "Drop it (Recommended)"
13. Corners: "Um not sure with this, i want to test it in edit layout board not active from the start"
14. "scroll inside , and remove the click inside to be able to scroll"
15. The new sheets and the spec: "Yes, as drawn"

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

**Removed with the click-first wheel** (part A, done): file by file in `board-tiles-data.md`.

- Nested (check rows, jobs, log): the innermost list under the pointer scrolls, then the one around it, then the page.

- A followed log (`Lines.jsx`, unchanged): the wheel up stops the following without a click; "Newest lines" returns.

**Gone or changed**: gone `useRows` (sizes.js), `sizeSay` and `unit` of `Section`, `Splitter`'s 51 px default and `say` on heights, the `done-rows` size; changed Done's 1000 px fold.
**Old tests**: in `board-tiles-data.md`.

**Lanes**: dashboard. **Build items**: 18.
**Docs changed in the build**: `docs/features/board.md` ("List heights", "Panel sizes", "Browser section choices", rows for tiles and the wheel).
**In flight**: #1483 and #1078, either first. #1493 better before part B, no wait.

## Alternatives and non-goals
- Not taken: stored rows and places; a free x, y grid.

## Design probe
Uncovered: tablet touch, Firefox: Spec value 1.
General form: `layout.js` is pure; a new section is one id.
Wins: part A ends dead grips and row jumps.
Cost: one story branch, one look.
Changeability: `layout.js` holds all placing.
Loop: Edit layout opens edit mode; Done or Esc closes it; the bar on screen shows it is open.

## Rollout
Page code only; undo: revert the merge. Heights set before the update go back to standard once; half shares stay.

## Contract
Kept: `data-section`, fold keys, `half` and `done-half` in `trickster-size:`. Removed: row counts there.
Removed too: `data-wheel-own`. New: `trickster-layout:<project>`, `data-tile-move`, `data-layout-bar`.

## Test plan
Pixels, wrapping, touch: not tried, checked at the Look.

Journey board-wheel (`test/dashboard/board-wheel.test.js`):
  1. owner clicks a row in a cut list → it opens, no list is marked as owning the wheel
  2. no style rule hides a list's overflow at rest; a real wheel is tried at the Look

Journey board-tiles-height (`test/dashboard/board-resize.test.js`):
  1. owner drags an edge by 37 px → the height changes by 37 and is kept after reload
  2. Refused: a section with content of 102 px or less → no grip
  3. Cleanup: Enter → that height leaves storage, "n more" is back
  4. owner opens a row in a sized section → the height stays, the body scrolls

Journey board-tiles-edit (`test/dashboard/board-tiles.test.js`):
  1. owner picks Edit layout → bar with its sentence; a head does not open
  2. owner moves an open Plan beside Needs you by keys → 6 and 6, focus and open rows stay, no new `/api/plan` read
  3. owner widens one → 7 and 5; at 4 it stops
  4. Refused: a fourth tile in a row → nothing changes, the words say why
  5. Race: Needs you empties during an edit → its head stays; after Done the row's other tile takes the room; storage unchanged
  6. the board goes under 900 px → edit mode ends, changes kept, the menu entry disabled; wide again, still ended
  7. Cleanup: Standard layout, Undo, Esc → entry removed, then restored, then no bar, move grips or corners
  8. Corner (goes with the trial): owner drags it in a shared row → that height and both widths change, one Undo step

Journey board-tiles-saved (`test/dashboard/board-tiles.test.js`):
  1. owner opens with a broken entry → standard, entry untouched
  2. an entry without Done → Done stands after Plan
  3. an old row count in `trickster-size:` → no height set, half share kept

Rules (unit tests): `layout.js`: move beside, own row, widen; 6,6,6,6 with Needs you hidden keeps Agents and Plan together; unknown and repeated ids, bad widths; every row adds up to 12.
Test files: `test/dashboard/board-tiles.test.js`, `test/unit/board-layout.test.js`, `test/dashboard/board-resize.test.js`, `test/dashboard/done-section.test.js`, `test/dashboard/plan-panel-tiles.test.js`, `test/dashboard/board-wheel.test.js`, `test/dashboard/board-wheel-look.test.js`

## Critique
Draft read: ux-reviewer 26-12 at ca9924716, improved at 190ff6c53, 7 findings, all solved in the drawings: rows hidden beside empty room (26), the foot off its edge (3), a red frame round an empty place (20), a size in px that helps nobody (3, 9, 16), narrow rows 8 px off their head and questions cut (15, 24, 26), the grip over a row's text (25), the columns without the others' frame (22). Caught earlier by: brief 1, drawing 5, critic 1.

The 16 findings on the earlier one are in `git show f352507d3:docs/specs/board-tiles.md`; the answers of 28-12 change these, then the read of this version:
- 26-12 finding 1 (no stack beside a tall section) → owner: drop stacks, Spec value 11
- 27-12 finding 9 (edge drag with edges not level) → only the dragged one moves, Spec value 8
- 27-12 finding 11 (rows of a shorter section) → owner: drop the filling, Spec value 12
- 28-12 read 1, rows from drawn tiles pair the wrong ones when one is hidden → Spec value 5
- 28-12 read 2, an open row lifting the height leaves it off most of the time → owner: scroll inside, Spec value 14
- 28-12 read 3, "all rows" was unsaid for Reports and the other Plan lists → Spec value 7
- 28-12 read 4, `useWheel` trims a sized body; Esc had a step too many → Spec value 3
- 28-12 read 5, edit mode under 900 px and how width is known were unsaid → Spec value 3
- 28-12 read 6, limits, starts and full rows had no values → Spec value 1
- 28-12 read 7, stories in flight were missing → Spec value 4
- 28-12 read 8, the bar's place over the columns was unsaid → Spec value 4

## Status
- 26-12: the owner's look is done on the sheets; room under a short section stays empty; Esc keeps; narrow uses the saved order.
- 28-12: specced again after the area pages and #1413; the parts file is folded in here.
- 28-12: three answers taken (stacks and filling dropped, corners a trial); part D gone.
- 28-12: the critic's 8 findings on f5b7b3a57 taken.
- 28-12: the user confirmed the new sheets and the spec (value 15), answered the open question and removed the click-first wheel (value 14).
- Tests first: 3a159cb59. Part A built: 1c04d6c64.
- Look: the owner judges the corners; if not kept, their build item is deleted.

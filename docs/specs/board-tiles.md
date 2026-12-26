<!-- template: spec v4 -->
# Board tiles (#1411)

Feature: the board's sections are tiles you place and size yourself.
Targets: to draw by `trickster:ux-reviewer`, then the owner confirms: `board-tiles-1.png` (page), `board-tiles-part-edit.png`, `board-tiles-part-grip.png`, `board-tiles-part-narrow.png`.
Way: long
States: full board-tiles-part-edit, board-tiles-part-narrow; empty board-tiles-part-edit; narrow board-tiles-part-narrow
Components: same section, list foot, button, View menu; variant grip (shows at rest, moves by pixels); new edit bar (nearest toast: leaves by itself), drop line (nearest divider: sizes, never places), tile corner (nearest grip: one direction)
Goal: the owner arranges the board to fit their screen and the page never breaks.
Concepts: problem fixed layout; design tiled dashboard, direct manipulation, edit mode; implementation column spans, local persistence, pointer capture; code shared component
What it is: You put the board's sections side by side, reorder them and drag their height and width.
Why: every section is full width, height jumps a row (51 px), some grips do nothing and none shows at rest.
How it works for you: drag a section's lower edge any time; View, Edit layout to move sections and change widths.
What changes: your layout stays in this browser, with no overlap and no holes between tiles.
Who: the owner, on the Board.
Flow:
  1. owner drags a section's lower edge → it stays under the pointer
  2. owner picks View, Edit layout → grips, corners and a bar show
  3. owner drags a head beside another section → a drop line; on release both share a row
  4. owner presses Done or Esc → grips and bar go, the layout stays
Who can do what: anyone who sees the Board may arrange it, key or no key: it changes only their browser.
Created / changed: one browser entry `trickster-layout:<project>`, written at the first change, never on open.
Ends / cleanup: Standard layout removes the entry.
Settings: none.
Notifications: none.
Reuse: `Splitter.jsx`, `sizes.js` (safe storage), `Section.jsx`, `CutList`, `useMoves`, `FilterRow` (View menu); new: tile layout, none exists, in `dashboard-src/board/`.
Not included: a narrow tile alone in a row (that is a gap), stacking two tiles beside one tall one, hiding a section, saved named layouts, sync between browsers, the right panel and other pages.
Open questions: at the end.

## Screen brief

Opened when the screen or the work asks for another order. It lets the owner down when the page breaks or an edge does not follow.

## Content

No new data. Tiles: Needs you, Checks, Agents and reports, Plan, Done; one full-width row: the columns.

## Layout note

Standard: those in that order, each alone in its row (today). 12 columns, 8 px between; the page scrolls, lists as #1413 says.

## Grid

| Item | Rule |
|---|---|
| Layout | a list of rows; a row holds 1 to 3 tiles whose widths add up to 12 |
| Width | steps of one column; smallest 4 (294 px on a 900 px board); alone in a row: 12 |
| Height | one per row, in px, or none: as high as the content, as today |
| Tiles of one row | same top and same height, so nothing overlaps and nothing is left open |
| Set height | the row is the smaller of it and its full content; lists show the whole rows that fit, the rest of the height is air above the foot |
| Smallest, largest | header and two list rows; all content, lists up to 20 rows |
| Something opened in a tile | adds its height on top, the rows below move down |
| All tiles of a row closed | 56 px; the set height waits |
| Plan shorter than its resting content | its body is one list with a foot, as #1413's wheel rule |
| Columns | always 12 wide and alone; moves only up or down |

## What moves

| Action | Result |
|---|---|
| Taller | the whole row grows; rows below move down; nothing sideways |
| Wider (the line between two tiles) | the neighbour gets narrower by the same columns; never under 4, never to another row |
| Corner | height and width at once; only in a shared row |
| Drop between rows | the tile gets its own row, 12 wide, no set height |
| Drop at a tile's left or right | joins that row; the row's widths become equal (6 and 6, or 4, 4, 4); no target on a full row or beside the columns |
| Leaving a row | those left grow by their shares to 12 |

## Empty, hidden, narrow

- Needs you with nothing waiting is not drawn, in edit mode too: its row's others share the 12; nothing saved changes.
- An empty Checks, Agents or Done stays with its closed head and can be moved and widened.
- Tile under 1000 px: the header's middle leaves (today's rule). Under 786: halves stack, their divider goes (Done: from 1000).
- Tile under 480 px: the header's lead story leaves; a list row keeps sign, title and button.
- Board under 900 px (narrow window, phone): one column in the saved order, content heights, no grips, no Edit layout; the saved layout is untouched.

## Grips and edit mode

| Item | Rule |
|---|---|
| Lower edge | always there on an open tile in two columns or more; a quiet mark at rest, accent when near |
| Dead grip | never: no grip where the height cannot change |
| Edit layout | View menu; heads show a move grip and do not open; corners and width lines show; a bar with Done, Undo, Standard layout |
| Undo | one change back (move, width, height) of this edit; off with none |
| Standard layout | standard order, widths, heights and half shares; Undo takes it back |
| Esc | during a drag: cancels the drag; else leaves edit mode, changes kept |
| Live update during a drag | drawn; the dragged edge or tile stays with the pointer |

| Keys, in edit mode | Do |
|---|---|
| Tab to a tile's move grip, arrows Up, Down | its own row above or below |
| arrows Left, Right | swap within the row; alone: join the row above (Left) or below (Right) |
| Shift+Left, Shift+Right | one column narrower or wider, the neighbour takes it |
| lower edge (`role="separator"`, any time) | Up, Down 16 px; Home, End; Enter or double-click: no set height |

Focus stays on the moved grip, and a polite live line says the place: "Checks, row 2, left, 6 of 12".

Tiles glide as moved cards do (`useMoves`), never the dragged edge; reduced motion or Animations off: they jump.

## Saved layout

| Case | Result |
|---|---|
| Entry | `{ "v": 1, "rows": [{ "h": 420, "tiles": [["needs", 6], ["checks", 6]] }] }` |
| None | standard order |
| Broken, another `v`, not this shape | standard; overwritten only by the owner's next change |
| Unknown id, or an id twice | skipped |
| Widths under 4 or not adding up to 12 | that row's tiles share equally; over 3 tiles: each its own row |
| A section it does not name (a later one) | own row after the section before it in the standard order; none: first |
| Old row heights (`trickster-size:`) | dropped: they counted one list's rows |
| Old half shares (`half`, `done-half`) | kept |
| Storage refused | the layout lasts until the page closes |

## Parts

Each ships alone, after #1413 part A (measured lists).

| Part | One concern | Build items |
|---|---|---|
| A | Free height: pixels under the pointer, grip at rest, none dead, dividers to 786 | 5 |
| B | Edit layout: move rows, columns row included; bar, keys, saved layout | 6 |
| C | Side by side and width: shared rows, narrow tiles | 5 |

## Use cases

- The owner wants a list taller or shorter exactly to the pointer → Spec value 2
- The owner wants two sections side by side, one wider → Spec value 1
- The owner wants the columns higher up, or today's board back → Spec value 4
- A keyboard or phone user wants the same board → Spec value 1
- The owner wants a section gone → Not included

## User journeys

First and daily:
- 1. drag an edge 2. reload → test: board-tiles-height
- 1. View, Edit layout 2. drag Checks beside Needs you 3. widen 4. Done → test: board-tiles-edit
Failure and recovery:
- 1. a wrong drop 2. Undo, or Standard layout → test: board-tiles-edit
- 1. open with a broken or older saved layout → test: board-tiles-saved
Another person or machine: none: a layout belongs to one browser
Leaving and off:
- 1. Esc 2. open the page narrow, then wide again → test: board-tiles-saved

## Spec values

1. "different panels, but they are flexible so a user can make one bigger or smaller horizontally and vertically and the page dont break"
2. "yes, button for moving and width, height always open"
3. Button Edit layout in the View menu; while editing: grips, corners, a bar with Done, Undo, Standard layout; Esc leaves; layout kept in this browser.
4. "Columns stay full width"

## Touches

**Files and callers** (under `dashboard-src/`):

| File | Part | Callers |
|---|---|---|
| `board/Splitter.jsx` | A, C | `Section.jsx`, `Done.jsx`, `PlanStrip.jsx` |
| `board/sizes.js` | A, B | `Needs`, `ChecksStrip`, `Strips`, `PlanStrip`, `Done` |
| `board/Section.jsx` | A, B | the five sections, `checks/Checks.jsx` |
| `board/Board.jsx`, new `board/layout.js`, `board.css`, `tools/Tools.jsx` | B, C | the board |
| `shared/Foot.jsx` `CutList`, section css | A, C | all lists |
| built `scripts/dashboard/assets/` | all | committed |

**Gone or changed**: gone `useRows` (A); changed `Splitter` `unit` (A); changed Done's 1000 px fold (A).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/board-resize.test.js` | update | row values become px | A |
| `test/dashboard/done-section.test.js` | update | the fold at 786 | A |
| `test/dashboard/plan-panel-tiles.test.js` | update | rows shown follow a height | A |
| `test/dashboard/board-sections.test.js` | keep | standard order unchanged | B |

**Lanes**: dashboard. **Build items**: 16.
**Docs changed in the build**: `board-look.md` "Resizing" and "Narrower", `board-lists.md` "Resizing", `docs/features/board.md`.
**In flight**: #1413 (`fix/a-1413-one-scroll`) edits the same files and lands first; its size words item drops.

## Alternatives and non-goals

- Chosen: rows of tiles, one height a row: no overlap or holes by construction; small data. No new package.
- Free x, y grid: holes under shorter tiles, collision code.
- Columns stacking on their own: ragged bottom, unclear reading order.

## Design probe

Uncovered: tablet touch and Firefox, not tried: Spec value 1, tried at the look step.
General form: `layout.js` is pure (rows in, rows out); `Splitter` sizes height, width and corner; a new section is one id in the standard order.
Wins: A fixes the four measured grip faults alone; later pages can draw rows from the same data.
Cost: three PRs, dashboard lane; one drawing and one look; no new read, timer or package.
Changeability: placing rules live in `dashboard-src/board/layout.js`; widths, smallest and fold are its data.
Loop: Edit layout opens edit mode; Done or Esc closes it; the bar on screen shows it is open.

## Rollout

Page code only, no migration. Undo: revert the part's PR.

## Contract

| Item | State |
|---|---|
| `data-section` names, fold keys, `half` and `done-half` shares | kept |
| `trickster-size:` row counts, grip `aria-value*` in rows | removed; values are px |
| `trickster-layout:<project>`, `data-tile-move`, `data-layout-bar` | new |

## Test plan

The test page draws no layout. Pixels, gaps, glide, touch: not tried, checked at the look step.

Journey board-tiles-height (`test/dashboard/board-resize.test.js`):
  1. owner drags an edge by 37 px → the height changes by 37, kept after reload
  2. Refused: a list with nothing more to show → no grip
  3. Cleanup: Enter → no set height in storage

Journey board-tiles-edit (`test/dashboard/board-tiles.test.js`):
  1. owner picks Edit layout → bar and move grips; a head does not open
  2. owner moves Checks beside Needs you by keys → spans 6 and 6, focus stays
  3. owner widens one → 7 and 5; at 4 it stops
  4. owner moves the columns up → DOM order follows, still 12
  5. Refused: a fourth tile into a full row → nothing changes
  6. Race: a row's Needs you empties during an edit → the other is 12, storage unchanged
  7. Cleanup: Standard layout, Undo, Esc → entry removed, layout back, then no bar, no move grips

Journey board-tiles-saved (`test/dashboard/board-tiles.test.js`):
  1. owner opens with a broken entry → standard, entry untouched
  2. an entry without Done → Done stands after Plan
  3. old `trickster-size:` value → heights standard, half share kept

Rules (unit tests): `layout.js`: move, join, leave, widen, hidden tile, unknown and missing ids, bad widths; every drawn row adds up to 12.
Test files: `test/dashboard/board-tiles.test.js`, `test/dashboard/board-resize.test.js`, `test/dashboard/done-section.test.js`, `test/dashboard/plan-panel-tiles.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | In a shared row, one tile is closed or has little in it. What shows below it? | Its card reaches the row's height, empty below. Other: it ends with its content and leaves a hole |
| 2 | Does Esc keep the changes or throw them away? | Keep; Undo and Standard layout take them back |
| 3 | On a narrow window or phone, which order? | The saved order, read row by row. Other: always the standard order |

## Status

- 26-12: written. Next: the critic, the drawing, the questions, the look. No build.

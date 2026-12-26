<!-- template: spec v4 -->
# Board tiles (#1411)

Feature: the board's sections are tiles you place and size yourself.
Targets: `docs/specs/pictures/board-tiles-part-grip.png@99a20ca`, `docs/specs/pictures/board-tiles-part-bar.png@9625a75`, `docs/specs/pictures/board-tiles-part-move.png@f745979`, `docs/specs/pictures/board-tiles-part-narrow.png@39fe2d2`, `docs/specs/pictures/board-tiles-part-outline.png@8310b5a` (owner confirmed)
Way: long
States: full docs/specs/pictures/board-tiles-part-narrow.png; empty docs/specs/pictures/board-tiles-part-narrow.png; narrow docs/specs/pictures/board-tiles-part-narrow.png
Components: same section; same list foot; same button; variant View menu docs/specs/pictures/board-tiles-part-bar.png@9625a75 (one more entry under a line, greyed with its reason under 900 px); variant grip docs/specs/pictures/board-tiles-part-grip.png@99a20ca (shows at rest, moves by pixels, no size word); variant section row docs/specs/pictures/board-tiles-part-narrow.png@39fe2d2 (its words stand under the title under 786 px); new edit bar docs/specs/pictures/board-tiles-part-bar.png@9625a75 (nearest toast: that one leaves by itself); new move grip and drop line docs/specs/pictures/board-tiles-part-move.png@f745979 (nearest divider: it sizes, never places); new tile corner docs/specs/pictures/board-tiles-part-bar.png@9625a75 (nearest grip: one direction only)
Goal: the owner arranges the board to fit their screen and the page never breaks.
Concepts: problem fixed layout; design tiled dashboard, direct manipulation, edit mode; implementation column spans, local persistence, pointer capture; code shared component
What it is: You put the board's sections side by side, reorder them and drag their height and width.
Why: every section is full width, height jumps a row (51 px), some grips do nothing and none shows at rest.
How it works for you: drag a lower edge any time; View, Edit layout to move and widen.
What changes: your layout stays in this browser, with no overlap; room stays empty only under a short, closed or set-height section.
Who: the owner, on the Board.
Flow:
  1. owner drags a section's lower edge → it stays under the pointer
  2. owner picks View, Edit layout → the first tile comes into view, with grips, corners and a bar
  3. owner drags a head beside, above or below another → a drop line; on release it stands there
  4. owner presses Done or Esc → the layout stays
Who can do what: anyone who sees the Board may arrange it, key or no key: it changes only their browser.
Created / changed: one browser entry `trickster-layout:<project>`, written at the first change, never on open.
Ends / cleanup: Standard layout removes the entry and `half`, `done-half`; Undo restores both.
Settings: none.
Notifications: none.
Reuse: `Splitter.jsx` (`unit` kept: vertical lines, the new width line), `sizes.js` (`useSize`: `half`, `done-half`), `Section.jsx`, `CutList`, `useMoves`, `FilterRow`; new: tile layout in `dashboard-src/board/`.
Not included: a free x, y grid, a narrow tile alone in a row, hiding a section, named layouts, sync between browsers, other pages.
Open questions: making a short section smaller beside a tall one: only that one shrinks (recommended, taken here), or the whole row?

## Screen brief
Opened to change the order; it fails when the page breaks or an edge does not follow.

## Content
No new data: the five sections as tiles, and the columns as one full-width row.

## Components
Part by part, with what each gives up: `board-tiles-parts.md`.

## Layout note
Standard: Needs you, Checks, Agents, Plan, Done, columns, each alone in its row. The outline sheet: one wide, two beside each other, two stacked beside a tall one.

## Grid
| Item | Rule |
|---|---|
| Layout | a list of rows; a row holds 1 to 3 places; a place holds one tile or a stack of tiles |
| Width | a place's, in steps of one column, adding up to 12; smallest 4 (294 px on a 900 px board); alone in a row: 12 |
| Height | belongs to a tile, in px, or none: as high as its content |
| Row height | its tallest place (a stack: its tiles and the 8 px between) |
| No overlap | places of a row share their top, not their lower edge |
| Short or closed beside tall | an open card **without a set height** first shows more rows, up to the row's height; with all shown it ends after the last one; a closed card stays head high; the room below stays empty and takes a dropped section |
| Smallest, largest | header and two list rows; all content, lists up to 20 rows |
| Drag of a row's lower edge | moves the dragged tile and the last tiles whose lower edge is level with it when the drag starts, each between its smallest and largest. Every other tile, and every closed one, keeps its height. A set height wins over filling the row: room below stays empty. The drag is one Undo step; Enter clears the heights that drag would move |
| Something opened in a tile | adds its height on top, what is below moves down |
| All tiles closed | set heights wait |
| Columns | always 12 wide and alone; moves only up or down |

## In the parts file
`board-tiles-parts.md`: "Height inside a tile", "What moves", "Empty, hidden, narrow", "Grips and edit mode" (View menu), "Keys", "Saved layout" (`trickster-layout:<project>`).

## Parts
Each ships alone.

| Part | One concern | Build items |
|---|---|---|
| 0 | Grips show at rest; a grip that cannot move is hidden (`Section.jsx`, `PlanStrip.jsx`); before #1413 | 2 |
| A | Free height in px, `heights`, body scroll; after #1413 A and A2, the body rule (the Plan needs it most) after #1413 D | 6 |
| B1 | First the try (not tried yet): is a moved tile kept, not rebuilt? Then `layout.js`, `rows`, one keyed container with the columns in it, edit mode, bar, Undo, keys | 8 |
| B2 | Pointer drag, drop line, edge scroll, glide | 4 |
| C | Side by side and width: shared rows, narrow tiles, short and closed cards | 5 |
| D | Stacks, may ship last. First: do unequal stacks need measured positions (not tried)? Holds the drop into empty room | 3 |

Tiles are keyed siblings in one container (a wrapper would rebuild a moved tile).

## Use cases
- The owner wants a list taller or shorter exactly to the pointer → Spec value 7
- The owner wants two sections side by side, one wider → Spec value 1
- The owner wants two sections stacked beside a tall one → Spec value 5
- The owner wants the columns higher up, or today's board back → Spec value 6
- The owner wants a section gone → Not included

## User journeys
First and daily:
- 1. drag an edge 2. reload → test: board-tiles-height
- 1. View, Edit layout 2. drag Checks beside Needs you 3. stack Agents under it 4. widen, Done → test: board-tiles-edit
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
5. "free placing (tile grid)"
6. "order changes by dragging a head"
7. "following the mouse, not a row at a time"

## Touches
**Files and callers** (under `dashboard-src/`):

| File | Part | Callers |
|---|---|---|
| `board/Splitter.jsx` | A, C | `Section.jsx`, `Done.jsx`, `PlanStrip.jsx` |
| `board/sizes.js` | A, B1 | `Needs`, `ChecksStrip`, `Strips`, `PlanStrip`, `Done` |
| `board/Section.jsx` | 0, A, B1 | the five sections, `checks/Checks.jsx` |
| `board/plan/PlanStrip.jsx` | 0, A | `Board.jsx` |
| `board/Board.jsx`, new `board/layout.js`, `board.css`, `tools/Tools.jsx` | B1, B2, C, D | the board |
| `shared/Skeleton.jsx` | B1 | `shared/Frame.jsx` |
| `board/columns/Columns.jsx` | B1 | `Board.jsx` |
| `board/agents/Reports.jsx` | A | `Strips.jsx`, `Board.jsx` |
| `shared/Opener.jsx` (no glide during a drag) | A | everything that folds |
| `shared/Foot.jsx` `CutList`, section css, #1413's hold and wheel parts | A, B1, C | all lists |
| built `scripts/dashboard/assets/` | all | committed |

**Gone or changed**: gone `useRows`, `shownOf` (`Foot.jsx` `CutList` already never hides one row), `Section` `unit` and `sizeSay`, `Splitter`'s 51 px default and `say` on heights; changed Done's 1000 px fold (all A).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/board-columns.test.js` | keep | the columns as one row | B1 |
| `test/dashboard/board-resize.test.js` | update | row values become px | A |
| `test/dashboard/done-section.test.js` | update | the fold at 786 | A |
| `test/dashboard/plan-panel-tiles.test.js` | update | rows shown follow a height | A |
| `test/dashboard/board-one-shape.test.js` | update | the body's scroll box | A |

**Lanes**: dashboard. **Build items**: 28.
**Docs changed in the build**: `board-look.md` "Resizing" and "Narrower", `board-lists.md` "Resizing", `docs/features/board.md`.
**In flight**: #1413 edits the same files; only part 0 lands first. Its size words item drops.

## Alternatives and non-goals

- Chosen: rows with stacks, no new package. Not taken: a free x, y grid (holes, collision code); rows alone (no stacks).

## Design probe

Uncovered: tablet touch and Firefox, not tried: Spec value 1, tried at the look step.
General form: `layout.js` is pure; a new section is one id in the standard order.
Wins: part 0 ends the unseen and dead grips at once; later pages can reuse the data.
Cost: six small PRs, one drawing, one look; no new read, timer or package.
Changeability: placing rules live in `board/layout.js`.
Loop: Edit layout opens edit mode; Done or Esc closes it; the bar on screen shows it is open.

## Rollout

Page code only; undo by reverting the PR.

Heights set before the update go back to standard once; half shares stay; the first height write drops the old row counts.

## Contract

Kept: `data-section`, fold keys, half shares. Removed: `trickster-size:` row counts (grip values become px). New: `trickster-layout:<project>`, `data-tile-move`, `data-layout-bar`.

## Test plan

Pixels, gaps, glide, touch: not tried, checked at the look step.

Journey board-tiles-height (`test/dashboard/board-resize.test.js`):
  1. owner drags an edge by 37 px → the height changes by 37, in `heights`, kept after reload
  2. Refused: a list with nothing more to show → no grip
  3. Race: another tab wrote `rows` → a height write keeps them
  4. Cleanup: Enter → that height leaves storage; the first height write dropped the old row counts

Journey board-tiles-edit (`test/dashboard/board-tiles.test.js`):
  1. owner picks Edit layout → bar with its sentence; a head does not open
  2. owner moves an open Plan beside Needs you by keys → 6 and 6, focus and open rows stay, no new `/api/plan` read
  3. owner widens one → 7 and 5; at 4 it stops
  4. owner drops Agents into the empty room under a closed Checks → one place, two tiles
  5. Checks beside a taller tile: open, all rows show and the card ends after the last; closed, it stays head high
  6. Refused: a fourth place in a row → nothing changes; a narrow board → the menu entry is disabled
  7. Race: Needs you empties during an edit → its width is given away, storage unchanged
  8. Cleanup: Standard layout, Undo, Esc → entry, `half`, `done-half` removed, then restored, then no bar, no move grips
  9. level lower edges in a shared row, one dragged → both move; one Undo takes both back
  10. unequal lower edges → only the dragged tile moves, the others keep their height
  11. the window goes under 900 px during a drag → drag cancelled, edit mode closed, changes kept; wide again, still closed

Journey board-tiles-saved (`test/dashboard/board-tiles.test.js`):
  1. owner opens with a broken entry → standard, entry untouched
  2. an entry without Done → Done stands after Plan; one with only `heights` → standard order
  3. old `trickster-size:` value → no height set, half share kept

Rules (unit tests): `layout.js`: move, join, stack, leave, widen, hidden tile, unknown and missing ids, bad widths; every drawn row adds up to 12.
Test files: `test/dashboard/board-tiles.test.js`, `test/dashboard/board-resize.test.js`, `test/dashboard/done-section.test.js`, `test/dashboard/plan-panel-tiles.test.js`, `test/dashboard/board-one-shape.test.js`

## Critique

Draft read: ux-reviewer 26-12 at ca9924716, improved at 190ff6c53, 7 findings, all solved in the drawings: rows hidden beside empty room (26), the foot off its edge (3), a red frame round an empty place (20), a size in px that helps nobody (3, 9, 16), narrow rows 8 px off their head and questions cut (15, 24, 26), the grip over a row's text (25), the columns without the others' frame (22). Caught earlier by: brief 1, drawing 5, critic 1.
- 1: rows alone are not free placing: no stack beside a tall tile → Spec value 5
- 2: narrow windows lost the height grips, edit mode vanished, part A claimed every grip fault → Spec value 2
- 3: no word on which list takes or loses height → Spec value 7
- 4: edit mode did not say how to drag, and could open out of sight → Spec value 6
- 5: heights sat on rows; writes and old row counts were not safe → Spec value 7
- 6: a moved tile would be rebuilt, and `Opener` glides under a drag → Spec value 6
- 7: order against #1413 and the order of Esc were missing → Spec value 3
- 8: the user's words and an old test were missing → Spec value 5
- 9: an edge drag in a shared row with edges not level was undefined → Spec value 7
- 10: `Splitter` `unit` is still needed; what else goes was unnamed → Spec value 7
- 11: the rows of a tile without and with a set height were unsaid → Spec value 7
- 12: the moved-tile try came too late and part B was too big → Spec value 6
- 13: old heights and half shares had no stated end → Spec value 3
- 14: the columns' id and bad heights were missing from the saved layout → Spec value 4
- 15: the skeleton and three touched or tested files were missing → Spec value 5
- 16: an edit running when the window turns narrow was open → Spec value 2

## Status

- 26-12: critic's 8 findings taken. The owner's look is done: the five sheets are the target; room under a short or closed section stays empty; Esc keeps, narrow uses the saved order.
- 27-12: builder's read of 2a4a4ae99, 8 findings taken (9 to 16). Open: the question in the head.
- Next: the owner's answer. No build before it.

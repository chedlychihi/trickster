<!-- template: spec v4 -->
# One list behaviour on the board (#1413)

Feature: every list on the board opens, grows, scrolls and holds still the same way.
Targets: docs/specs/pictures/one-list-behaviour-1.png@2f18c64; not confirmed yet. A an opened row whole, B lists at rest with the fade, C the list that has the wheel, each wide and narrow; the rest is today's board (`board-look.md`)
Way: short
States: full docs/specs/pictures/one-list-behaviour-1.png; empty none: a list without rows has no scroll box and stays one sentence on its line (`board-look.md`); narrow docs/specs/pictures/one-list-behaviour-1.png
Components: variant cut-list docs/specs/pictures/one-list-behaviour-1.png@2f18c64 (measured height, a fade wherever more is below, an outline with the wheel); same section header; same needs row; same done row; same list foot
Goal: the owner reads and opens things without cut rows, jumps or a trapped wheel.
Concepts: problem scroll trapping, layout shift, clipping; design click to scroll, scroll anchoring; implementation measured height; code shared component
What it is: The board's lists show what you open, stay where you read and leave the wheel to the page until you click into them.
Why: open rows are cut, sections open in two jerks, arriving news moves your line, and lists take the wheel.
How it works for you: the wheel scrolls the page; click into a list and it scrolls that list; click outside or press Esc and it is the page's again. On a touch screen lists scroll as usual.
What changes: nothing is cut, a section opens in one movement, the row you point at stays put, small controls behave alike.
Who: the owner, all day.
Use case: the owner reads a list on the board and opens things in it without losing the place.

## Root cause

| Fault (report rows) | Cause |
|---|---|
| An opened row is cut, bars for one pixel (2, 3, 8, 11) | `shared/Foot.jsx` `CutList` computes rows x 51 plus `extra`, and each user guesses: `NeedRow.jsx` `room()` keeps one `--open`, `ChecksStrip.jsx` adds rounded heights, `Strips.jsx` adds none, `done/Done.jsx` sums its own (`--high`) with rows of 61-69 px |
| Opens, stops, jumps on (4) | `shared/Opener.jsx` glides at the click, then again when data arrives; each waiting state is smaller |
| The row being read moves (6) | only `columns/Columns.jsx` and `plan/PlanTracks.jsx` hold their order; `shared/stay.js` holds only after a click |
| The list takes the wheel (5) | every list is its own scroll box (`.scroll`, `.kl`, `.went-list`, `.lns`, `.k-checks .pn ul`, `.done-pair`) |
| Small differences (12-15) | each part has its own code: the menu closes on Esc only; the filter remounts `Columns`; `.sres` has no largest height; hover, waiting lines and size words are per section |

Improve: sections added to a shared part; now the part reads its own rows, and a unit test refuses a second version (Test plan, Rules).

## Parts

In build order; each ships alone, except that A2 needs A and may follow.

| Part | One concern | Build items |
|---|---|---|
| A | Measured lists (rows 2, 3, 11) | 5 |
| A2 | Done halves measured (rows 3, 8) | 3 |
| D | The wheel (row 5) | 5 |
| C | The row under the pointer holds (row 6) | 3 |
| E | Small ones (rows 12-15) | 6 |
| B | One glide (row 4) | 4 |

## Use cases

- The owner wants the whole opened row in view when a list is cut → Spec value 3
- The owner wants a section to open in one movement when its data is late → Spec value 3
- The owner wants to keep reading a line when something arrives above it → Spec value 3
- The owner wants the wheel to move the page when the pointer rests on a list → Spec value 1
- A keyboard user wants to scroll a list and get out of it again → Spec value 1
- The owner wants to drag sizes freely and place sections → follow-up #1411

## User journeys

First and daily:
- 1. roll the wheel over a list 2. click into it, roll 3. click outside → test: board-wheel
- 1. open a section and a row in it 2. read while news arrives → test: board-lists-whole
Failure and recovery:
- 1. open a section while its read is slow or fails → test: board-one-glide
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. press Esc 2. turn Animations off → test: board-wheel

## Behaviour

### A. Measured lists

| Item | Rule |
|---|---|
| Height of a cut list | the first n rows as drawn, plus the open part of any open row further down |
| Count below, load more | from the rows' positions, not `scrollTop / 51` |
| Nothing measured yet | n x 51 |
| When read | a layout read for the first drawing, then a `ResizeObserver` writes the height straight to the box, no animation |
| Glides | the row's own `Opener` is the only glide on opening a row; `CutList` glides only for "n more", "Show less" and a new row count |
| Rows shown, grips, footer words | unchanged; never one hidden row |
| Removed | `CutList`'s `row` sum and `extra`, `room()` and `--open`, the sum in `ChecksStrip.jsx` |

### A2. Done halves

| Item | Rule |
|---|---|
| Each half | the same measure over its own rows (`[data-of]`); an open day or group adds its height |
| Side by side | both halves end at the taller half's height; the shorter one fills it with its next rows, the last may be a part row under the fade |
| `.done-pair` (narrow: two lists, one scroller) | counts the rows of both in drawn order: first n, plus open parts further down |
| Done's grip | still counts rows, 51 px a step; its largest is the rows of the fuller half, at most 20 |

### D. The wheel

Only with a mouse or trackpad: the resting rule stands under `(hover: hover) and (pointer: fine)`. On touch, lists scroll as phones do.

| Item | Rule |
|---|---|
| Which boxes | the board's scroll boxes (the root cause list), each marked `data-wheel` while it holds more than it shows; without more: no outline, no wheel, no fade |
| Not those | the page; what lies over it (story panel and its boxes, report window, quick look, menu, search results); `.checks-log` |
| Owner | one box at a time, marked `data-wheel-own` by `shared/wheel.js`; document listeners, as in `shared/stay.js`. The mark decides, not focus |
| Takes it | pointer down inside, the list's "n more" button, or Tab into it (a box with more than it shows can be reached) |
| Never takes it | focus returned by script, as after closing the story panel or quick look |
| Clicks | every click acts as today and, in a box that holds more than it shows, also takes the wheel; none is swallowed |
| Gives it back | pointer down outside, Tab out, or Esc |
| At rest | `overflow-y: hidden`: the wheel moves the page |
| Fade | at rest and owned alike, wherever more is below; it stays at the box's lower edge while the list scrolls |
| Owned | 2 px accent outline, the slim scroll bar in the muted text colour; arrow keys scroll it, but a part's own arrow keys win |
| Given back | the scroll place stays, with today's top shade (`data-under`) |
| No shift | `scrollbar-gutter: stable` on every wheel box |
| At the end of an owned list | the page scrolls on, as today (#1405); Animations change nothing here |
| Who else asks | `Done.jsx` `scrollerOf` and `shared/stay.js` find a scroll box by the mark, not the computed `overflow`, which is `hidden` at rest |

### C. The row under the pointer holds

| Item | Rule |
|---|---|
| Where | `shared/stay.js` gets a second case: the row under the pointer, on a live update; no new file |
| Which row | under the pointer; else the focused one; else none |
| What | when something above appears, grows or leaves, the page scrolls by the same amount before the picture is drawn |
| Browser anchoring | `overflow-anchor: none` on `.main` while it holds |
| Never | on what the user's own click or key opens, or while a section grip is dragged |
| Limit | at the very top of the page nothing can scroll back when rows leave above |

### E. Small ones

| Row | Rule |
|---|---|
| 12 View menu | also closes on a click outside |
| 13 Filter | the columns' height glides (`useOpen`); cards still vanish at once (motion rule 11) |
| 14 Search | results at most `min(60vh, 480px)`, then scroll |
| 15 Row hover | one rule; a popover sets its own shade because its ground is lighter. Section heads keep theirs |
| 15 Waiting line | one grey row of the row's height, for every list and the search |
| 15 Size words | "n of m rows" on every grip; dropped if #1411 has replaced row sizes |

### B. One glide

This changes `board-one-parts.md` value 4 (#1346): "grey lines, one more glide" becomes no second glide.

| Case | Rule |
|---|---|
| The size is known from the page's data (a count of rows) | the waiting state takes that room at once, as grey rows of the real row height, capped at what the list will show |
| The size is not known (the Plan's read, a report) | the waiting state takes the list's small size; the difference is set without a glide |
| Not met for unknown sizes | the section does not reach its final height in one movement: a difference still shows at once |
| Who | `Opener.jsx` and `CutList`; no section gets code of its own |
| Read fails | the one line with "Try again" replaces the room, one glide |

## Spec values

1. "Click, then the list": the page always scrolls; a list scrolls by itself only after a click into it; a click outside or Esc gives the wheel back to the page.
2. "sometime doesnt work section can scrooll or not both . and block page scroll"
3. "search for similar dynamics / shared componant/ behaviour , smoothness , things that break and slugghish/sloppy in the board"

## Touches

**Files and callers** (all under `dashboard-src/`):

| File | Part | Callers |
|---|---|---|
| `shared/Foot.jsx` `CutList` | A, D, B | needs, checks, agents, reports, the five Plan lists, Done days and rows, story `Checklist`, `History` (`free`) |
| `board/needs/NeedRow.jsx`, `board/checks/ChecksStrip.jsx` | A | `Board.jsx` |
| `board/done/Done.jsx`, `done.css` | A2, D | `Board.jsx`; `scrollerOf` also feeds its foot and its observers |
| new `shared/wheel.js`, `shared/list.css`, `columns/Columns.jsx`, `done/Went.jsx`, `shared/Lines.jsx`, `ChecksStrip.jsx` | D | the board |
| `shared/stay.js` | D, C | imported by `shared/motion.js`, so every page |
| `board/tools/Tools.jsx`, `tools.css`, `Columns.jsx`, section css | E | `Board.jsx` |
| `shared/Opener.jsx`, `board/plan/PlanStrip.jsx` | B | sections, rows, tracks, cards, story and checks pages |
| built `scripts/dashboard/assets/app.js`, `app.css` | all | committed; rebuilt after every merge |

**Gone or changed**: gone `--open` (A); changed `CutList` (`row`, `extra`) (A); changed `.scroll` (D).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/plan-panel-tiles.test.js` | update | reads the rows shown from `maxHeight / 51` | A |
| `test/dashboard/board-sections.test.js` | keep | scrolls by row x 51; holds through the n x 51 fallback | A |
| `test/dashboard/new-plan-docs.test.js` | keep | the same, on Reports | A |
| `test/dashboard/new-plan-lazy.test.js` | keep | the Plan's waiting state stays `data-plan-skeleton` | B |
| `test/dashboard/board-one-shape.test.js` | keep | no `overscroll-behavior:contain` on lists; Tracks has no scroll box | D |

**Lanes**: dashboard.
**Build items**: 26.
**Docs changed in the build**: `board-look.md` ("Lists": Footer, Height), `board-one-parts.md` values 3 ("The wheel scrolls in both": after a click) and 4, `board-follow-ups-motion.md` (Open: a late read sets its height), `docs/rules/dashboard-look-board.md`.
**In flight**:

| Story | Shares | Order |
|---|---|---|
| #1411 tiles | `sizes.js`, `Section.jsx`, `Board.jsx`, `Tools.jsx` (Edit layout button), `Done.jsx`, `PlanStrip.jsx`, `board.css`, built assets | spec only now; A first, so tiles measure content the same way |
| #1412 server speed | built assets at most (`fast-dashboard-server.md` names server files only) | first; it shortens every late read |

## Alternatives and non-goals

| Choice | Why not, or why |
|---|---|
| Lists grow with the page | long lists (Detours 3621 px) bury the rest |
| Scroll the page by script on wheel events | loses smooth scrolling |
| Focus as the owner | a script returning focus would hand a list the wheel |
| `overflow-anchor` alone for part C | anchors the top of the view, not the pointer; Safari lacks it |

Not included: a new look, dragging, tiles and grips (rows 7, 9, 10; #1411), server speed (#1412), the columns' sideways scroll, the story panel's boxes.

## Design probe

Uncovered: phone width and Firefox were not tried; touch scrolls as today (open question), the look tries both.
General form: `CutList`, `Opener`, one wheel part, `stay.js`; no section carries its own list behaviour.
Wins: part A alone ends the cut rows outside Done; the tiles of #1411 then only set a height.
Cost: six small PRs, one drawing, one look.
Changeability: list behaviour is in `dashboard-src/shared/`; a section passes rows and a count.
Loop: none: nothing is created that stays open

## Rollout

Page code only: no config or state format, no migration. Undo by reverting the part's PR.

## Contract

| Item | State |
|---|---|
| `data-list-foot`, `data-plan-skeleton`, footer words, grip keys, kept sizes | kept |
| `data-wheel` (a wheel box), `data-wheel-own` (the one that has it) | new |
| `--open`, `CutList` `extra` | removed |

## Test plan

The test page draws no layout (row heights are stubbed). Real heights, wheel, touch, Firefox: not tried, checked at the look.

Journey board-lists-whole (test/dashboard/board-lists-behave.test.js):
  1. owner opens two rows of Needs you, closes one → the other stays whole
  2. owner opens an agent, two checks, a Done day → each list is as high as its drawn rows, no extra pixel
  3. Race: a row arrives above the pointed row → the page scroll grows by its height
  4. owner's own click opens a row above → no scroll correction

Journey board-one-glide (test/dashboard/board-lists-behave.test.js):
  1. owner opens a Done day, data late → the room is taken at once, one height animation
  2. Refused: the read fails → the "Try again" line, no empty room left

Journey board-wheel (test/dashboard/board-lists-behave.test.js):
  1. owner clicks a row of a resting cut list → it opens as today and the list is marked `data-wheel-own`
  2. owner presses inside a second list → only that one is marked
  3. Refused: a script returns focus into a list → no mark
  4. owner presses Esc, then Tabs into a list and out → no mark, mark, no mark; the scroll place stays
  5. owner clicks a row of a list that shows all it holds → it opens, no mark
  6. Cleanup: pointer down outside → no mark

Journey board-small (test/dashboard/board-lists-behave.test.js):
  1. click outside closes the View menu; a choice still works
  2. filter on and off → the height animates, none with Animations off

Rules (unit tests): no `--open`, no row sum, no own waiting block outside `dashboard-src/shared/`; the resting rule stands only under the hover and fine pointer query; `.sres` has a largest height; one row hover rule.
Test files: `test/dashboard/board-lists-behave.test.js`, `test/dashboard/plan-panel-tiles.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | On a touch screen, do lists scroll as phones do, without a tap first? | Yes: the resting rule is for mouse and trackpad only |

## Critique

- 1: a swallowed first click breaks one-click actions → Spec value 1
- 2: focus as owner lets a script hand a list the wheel → Spec value 1
- 3: a resting list hides that more is below, and shifts → Spec value 2
- 4: `scrollerOf` and `stay.js` read `overflow`, hidden at rest → Spec value 2
- 5: the measured height was unsaid for open rows, counts, the narrow Done pair and grip → Spec value 3
- 6: the list and the row would both glide → Spec value 3
- 7: a second hold file beside `stay.js`, and browser anchoring → Spec value 3
- 8: the drawing named no states → Spec value 3

Draft read: ux-reviewer 26-12 at 3afe7cfe3, improved at 3afe7cfe3

Six findings (the first three seen at 581403cc8), all taken: the bar of the list with the wheel is easy to see, a lighter fade, the foot's words in the legend; Done's halves end at one height, the fade stays with the wheel, only a list with more to show takes it.
Breaks: 0 at 1990 (the sheet's own width, wide and narrow side by side).

## Status

- 26-12: critic read, 8 findings in. Drawn: The fade is 24 px: the panel's colour at the edge, 60 % of it from 7 px up, then to nothing, so a whole last row stays readable and a part row ends softly; it lies over the links of a row, which stand at `z-index: 1`. The outline stands just outside the box, so it covers neither rows nor bar. Opening a row by a click also gives its list the outline (sheet A). The scroll bars are drawn by hand. Next: the owner's look.

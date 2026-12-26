<!-- template: spec v4 -->
# One list behaviour on the board (#1413)

Feature: every list on the board opens, grows, scrolls and holds still the same way.
Targets: to draw, one sheet (a resting cut list, a list that owns the wheel, both at narrow width); everything else is today's board (`board-look.md`).
Way: short
Goal: the owner reads and opens things without cut rows, jumps or a trapped wheel.
Concepts: problem scroll trapping, layout shift, content clipping; design click to activate scrolling, scroll anchoring; implementation measured height, focus ownership; code shared component
What it is: The board's lists show what you open, stay where you read and leave the wheel to the page until you click into them.
Why: open rows are cut, sections open in two jerks, arriving news moves your line, and lists take the wheel.
How it works for you: the wheel scrolls the page; click into a list and it scrolls that list; click outside or press Esc and it is the page's again.
What changes: nothing is cut, a section opens in one movement, the row you point at stays put, small controls behave alike.
Who: the owner, all day.
Use case: the owner reads a list on the board and opens things in it without losing the place.

## Root cause

| Fault (report rows) | Cause |
|---|---|
| An opened row is cut, bars for one pixel (2, 3, 8, 11) | `shared/Foot.jsx` `CutList` computes height as rows x 51 plus `extra`. Each user guesses: `NeedRow.jsx` `room()` keeps one `--open` for the list, `ChecksStrip.jsx` adds rounded heights, `Strips.jsx` adds none, `done/Done.jsx` has its own sum (`--high`) and Done rows are 61-69 px |
| Opens, stops, jumps on (4) | `shared/Opener.jsx` glides at the click, then its `ResizeObserver` glides again when data arrives; each waiting state has its own, smaller height |
| The row being read moves (6) | only `columns/Columns.jsx` and `plan/PlanTracks.jsx` hold their order; nothing holds the page |
| The list takes the wheel (5) | every list is its own scroll box (`.scroll`, `.kl`, `.went-list`, `.lns`, `.k-checks .pn ul`, `.done-pair`) |
| Small differences (12-15) | each part has its own code: `tools/Tools.jsx` closes the menu on Esc only; `Columns` is remounted by the filter; `.sres` has no largest height; hover, waiting lines and size words are written per section |

Improve: the fault came from each section adding to a shared part instead of the part knowing its own content.

- Heights are read from the drawn rows, never passed in by a section.
- A test refuses a second version, as `board-one-parts.md` value 5 does: no row height sum, `--open`, scroll box without the wheel part, or own waiting block outside `dashboard-src/shared/`.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Measured lists (rows 2, 3, 8, 11) | 5 |
| B | One glide (row 4) | 4 |
| C | The row under the pointer holds (row 6) | 3 |
| D | The wheel (row 5) | 5 |
| E | Small ones (rows 12-15) | 6 |

Each ships alone. A goes before B and D: all three edit `Foot.jsx`.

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
| Height of a cut list | the bottom of its last shown row as drawn; an open row counts with what it shows; re-read when a row changes size |
| Removed | `CutList`'s `row` sum and `extra`, `room()` and `--open`, the sum in `ChecksStrip.jsx` |
| Done halves | the same measure over their rows (`[data-of]`); an open day or group adds its height, so the half grows |
| Unchanged | how many rows a list shows (the grips), "n more" and "Show less", never one hidden row |

### B. One glide

| Case | Rule |
|---|---|
| The size is known from the page's data (a count of rows) | the waiting state takes that room at once, as grey rows of the real row height, capped at what the list will show |
| The size is not known (the Plan's read, a report) | the waiting state takes the small size of the list; the difference is set without a second glide |
| Who | `Opener.jsx` and `CutList`; Done, days, groups, Checks, Plan get no code of their own |
| Read fails | the one line with "Try again" replaces the room, one glide |

### C. The row under the pointer holds

| Item | Rule |
|---|---|
| Which row | under the pointer; else the focused one; else none |
| What | when something above it appears, grows or leaves, the page scrolls by the same amount before the picture is drawn |
| Never | within 500 ms of the user's own click or key (what they open moves as today), or while a section grip is dragged |
| Limit | at the very top of the page nothing can scroll back when rows leave above |
| Where | new `shared/hold.js`, used once by `board/Board.jsx` |

### D. The wheel

| Item | Rule |
|---|---|
| Which boxes | every box that scrolls inside the page or inside the right panel: the lists above, the columns' `.kl`, `.story-diff`, `.wait` |
| Not those | the page, and whatever lies over it: panel body, report window, quick look, View menu, search results. They scroll as today |
| At rest | the wheel and a finger move the page; no scroll bar; "n more" says there is more |
| Taking it | a click into the list, "n more" below it, or Tab to it (only a box with more than it shows can be reached) |
| Owned | the 2 px accent outline (today's focus), the slim scroll bar, arrow and page keys scroll it |
| Giving it back | a click outside, Tab out, or Esc |
| Esc order | the list first, the next Esc closes the panel or window around it |
| At the end of an owned list | the page scrolls on, as today (#1405) |
| Touch and phone width | the same: a tap is the click, a drag on a resting list moves the page; no rule by device |
| Reduced motion | ownership has no movement; nothing changes with Animations off |
| Where | new `shared/wheel.js` with one rule in `shared/list.css`: `overflow-y: hidden` until focus is inside |

A click on a resting, cut list (recommended, open question 1):

| Click lands on | Result |
|---|---|
| title words, a button, a chevron, a link | acts at once, and the list takes the wheel |
| anywhere else in a row | takes the wheel only; the next click there opens as today |

### E. Small ones

| Row | Rule |
|---|---|
| 12 View menu | also closes on a click outside |
| 13 Filter | the columns' height glides (`useOpen`); cards still vanish at once (motion rule 11) |
| 14 Search | results at most `min(60vh, 480px)`, then scroll |
| 15 Row hover | one rule; a popover sets its own shade because its ground is lighter. Section heads keep theirs |
| 15 Waiting line | one grey row of the row's height, for every list and the search |
| 15 Size words | "n of m rows" on every grip; if #1411 has replaced row sizes, this item is dropped |

## Spec values

1. "Click, then the list": the page always scrolls; a list scrolls by itself only after a click into it; a click outside or Esc gives the wheel back to the page.
2. "sometime doesnt work section can scrooll or not both . and block page scroll"
3. "search for similar dynamics / shared componant/ behaviour , smoothness , things that break and slugghish/sloppy in the board"

## Touches

**Files and callers** (all under `dashboard-src/`):

| File | Part | Callers |
|---|---|---|
| `shared/Foot.jsx` `CutList` | A, B, D | needs, checks, agents, reports, the five Plan lists, Done days and rows, story `Checklist`, `History` (`free`) |
| `shared/Opener.jsx` | B | sections, rows, tracks, cards, story and checks pages |
| `board/needs/NeedRow.jsx`, `board/checks/ChecksStrip.jsx`, `board/done/Done.jsx`, `done.css` | A, D | `Board.jsx` |
| `board/plan/PlanStrip.jsx` | B | `Board.jsx` |
| `board/Board.jsx`, new `shared/hold.js` | C | the board only |
| new `shared/wheel.js`, `shared/list.css`, `board/columns/Columns.jsx`, `board/done/Went.jsx`, `shared/Lines.jsx`, `story/` boxes | D | board, checks page, story panel |
| `board/tools/Tools.jsx`, `tools.css`, `Columns.jsx`, section css | E | `Board.jsx` |
| built `scripts/dashboard/assets/app.js`, `app.css` | all | committed; rebuilt after every merge |

**Gone or changed**: gone `--open` (A); changed `CutList` (`row`, `extra`) (A); changed `.scroll` (D).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/plan-panel-tiles.test.js` | update | reads the rows shown from `maxHeight / 51` | A |
| `test/dashboard/new-plan-lazy.test.js` | keep | the Plan's waiting state stays `data-plan-skeleton` | B |
| `test/dashboard/board-one-shape.test.js` | keep | no `overscroll-behavior:contain` on lists; Tracks has no scroll box | D |

**Lanes**: dashboard.
**Build items**: 23.
**Docs changed in the build**: `board-look.md` ("Lists": Footer, Height), `board-one-parts.md` value 3 ("The wheel scrolls in both": after a click), `board-follow-ups-motion.md` (Open: a late read sets its height, no second glide), `docs/rules/dashboard-look-board.md`.
**In flight**:

| Story | Shares | Order |
|---|---|---|
| #1411 tiles | `Splitter.jsx` (read only here), `sizes.js`, `Section.jsx`, `Board.jsx`, `Tools.jsx` (its Edit layout button), `Done.jsx`, `PlanStrip.jsx`, `board.css`, built assets | spec only now; A first, so tiles measure content the same way |
| #1412 server speed | built assets at most (its spec `fast-dashboard-server.md` names server files only) | first; it shortens every late read |

Report rows 7, 9 and 10 (dead, stepped and hidden grips) are #1411's.

## Alternatives and non-goals

| Choice | Why not, or why |
|---|---|
| Lists grow with the page, no inner scroll | long lists (Detours 3621 px) would bury the rest; the user chose click |
| Catch wheel events and scroll the page by script | loses the browser's smooth scrolling |
| Chosen: `overflow-y: hidden` until focus | the browser's own focus is the ownership; no state to keep |
| Native `overflow-anchor` for part C | it anchors the top of the view, not the pointer, and Safari lacks it |

Not included: a new look, dragging and tiles (#1411), server speed (#1412), the columns' sideways scroll.

## Design probe

Uncovered: phone width and Firefox were not tried in the report: Spec value 1 covers them by the same rule, the look step tries both.
General form: `CutList`, `Opener`, one wheel part, one hold part; Checks page and story panel get them unchanged.
Wins: part A alone ends every cut row; the tiles of #1411 then only set a height.
Cost: five small PRs, dashboard lane; one drawing and one look; no new read or timer.
Changeability: list behaviour is in `dashboard-src/shared/`; a section passes rows and a count.
Loop: none: nothing is created that stays open

## Rollout

Page code only: no config or state format, no migration. Undo by reverting the part's PR.

## Contract

| Item | State |
|---|---|
| `data-list-foot`, `data-plan-skeleton`, grip keys, kept sizes | kept |
| Footer words | kept |
| `data-wheel` on a box with more than it shows | new |
| Arrow keys while an owned list has the focus | the list's, not the quick look's (`look/keys.js`) |
| `--open`, `CutList` `extra` | removed |

## Test plan

The test page draws no layout: tests stub row heights. Real heights, the wheel, touch and Firefox: not tried, checked at the look step.

Journey board-lists-whole (test/dashboard/board-lists-behave.test.js):
  1. owner opens two rows of Needs you, closes one → the other stays whole
  2. owner opens an agent, two checks, a Done day → each list is as high as its drawn rows, no extra pixel
  3. Race: a row arrives above the pointed row → the page scroll grows by its height
  4. owner's own click opens a row above → no scroll correction

Journey board-one-glide (test/dashboard/board-lists-behave.test.js):
  1. owner opens a Done day, data late → the room is taken at once, one height animation
  2. Refused: the read fails → the "Try again" line, no empty room left

Journey board-wheel (test/dashboard/board-lists-behave.test.js):
  1. owner clicks an empty spot of a resting cut list → it has the focus and `data-wheel`, nothing opens
  2. owner clicks a title → the story opens and the list has the wheel
  3. Esc in an owned list in the panel → the panel stays; a second Esc closes it
  4. a list with all rows in view → no `data-wheel`, not reachable by Tab, a click acts as today
  5. Cleanup: click outside → focus leaves the list

Journey board-small (test/dashboard/board-lists-behave.test.js):
  1. click outside closes the View menu; a choice still works
  2. filter on and off → the height animates, none with Animations off

Rules (unit tests): no `--open`, no row sum and no own waiting block outside `dashboard-src/shared/`; `.sres` has a largest height; one row hover rule.
Test files: `test/dashboard/board-lists-behave.test.js`, `test/dashboard/plan-panel-tiles.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | A row's whole line opens its story. What does a click into a resting cut list do? | Words and buttons act and take the wheel; elsewhere in a row the first click only takes the wheel. Other: every click acts, and scrolling needs "n more", Tab or an empty spot |
| 2 | On a phone, does a list also wait for a tap? | Yes, one rule; a nested scroll is worst on a small screen |

## Status

- 26-12: written after the first round. Next: the critic, the two questions, the drawing with them, `Targets:`, `States:`, `Components:`.

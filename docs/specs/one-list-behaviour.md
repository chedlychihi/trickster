<!-- template: spec v4 -->
# One list behaviour on the board (#1413)

Feature: every list on the board opens, grows, scrolls and holds still the same way.
Targets: docs/specs/pictures/one-list-behaviour-1.png@608932b (owner confirmed); by their night answer of 26-12 ("after it take recommended screens too"), picture sent 27-12, not looked at yet. A an opened row whole, B lists at rest, one row pointed at, C the list that has the wheel, each in a wide and a narrow desktop window, D a board column at rest; the rest is today's board (`board-look.md`)
Built: docs/specs/pictures/one-list-behaviour-built-1.png@b33a88a, docs/specs/pictures/one-list-behaviour-built-2.png@c6672cd, docs/specs/pictures/one-list-behaviour-built-3.png@1844897, docs/specs/pictures/one-list-behaviour-built-4.png@9412b1e, docs/specs/pictures/one-list-behaviour-built-5.png@5f5416b, docs/specs/pictures/one-list-behaviour-built-6.png@ee734ed, docs/specs/pictures/one-list-behaviour-built-7.png@1785e92, docs/specs/pictures/one-list-behaviour-built-8.png@6af577c, docs/specs/pictures/one-list-behaviour-built-9.png@c18285e, docs/specs/pictures/one-list-behaviour-built-10.png@3727efe, docs/specs/pictures/one-list-behaviour-built-11.png@606be3d, docs/specs/pictures/one-list-behaviour-built-12.png@5d9d788, docs/specs/pictures/one-list-behaviour-built-13.png@cb9376c, docs/specs/pictures/one-list-behaviour-built-14.png@926c0cd, docs/specs/pictures/one-list-behaviour-built-15.png@d9b251e, docs/specs/pictures/one-list-behaviour-built-16.png@c6cd5cf, docs/specs/pictures/one-list-behaviour-built-17.png@0eb5adc, docs/specs/pictures/one-list-behaviour-built-18.png@735dee6, docs/specs/pictures/one-list-behaviour-built-19.png@c18ec2c (#1413, replaces 608932b-one-list-behaviour-1.png, 1841635-one-list-behaviour-1.html)
Way: short
States: full docs/specs/pictures/one-list-behaviour-1.png; empty none: a list without rows has no scroll box and stays one sentence on its line (`board-look.md`); narrow docs/specs/pictures/one-list-behaviour-1.png
Components: variant cut-list docs/specs/pictures/one-list-behaviour-1.png@608932b (measured height, a fade, one slim bar: quiet at rest, bright with the wheel); same section header; same needs row; same done row; same list foot
Goal: the owner reads and opens things without cut rows, jumps or a trapped wheel.
Concepts: problem scroll trapping, layout shift, clipping; design click to scroll, scroll anchoring; implementation measured height; code shared component
What it is: The board's lists show what you open, stay where you read and take the wheel only after a click.
Why: open rows are cut, sections open in two jerks, news moves your line, lists take the wheel.
How it works for you: the wheel scrolls the page; click into a list and it scrolls that; click outside or press Esc and it is the page's again. A slim bar marks a list that holds more, bright on the one with the wheel.
What changes: nothing is cut, a section opens in one movement, the row you point at stays put.
Who: the owner, all day.
Use case: the owner reads a list and opens things in it without losing the place.

## Root cause

| Fault (report rows) | Cause |
|---|---|
| An opened row is cut, bars for one pixel (2, 3, 8, 11) | `shared/Foot.jsx` `CutList` computes rows x 51 plus `extra`, and each user guesses: `NeedRow.jsx` `room()` keeps one `--open`, `ChecksStrip.jsx` adds rounded heights, `Strips.jsx` adds none, `done/Done.jsx` sums its own (`--high`) with rows of 61-69 px |
| Opens, stops, jumps on (4) | `shared/Opener.jsx` glides at the click, then again when data arrives; each waiting state is smaller |
| The row being read moves (6) | only `columns/Columns.jsx` and `plan/PlanTracks.jsx` hold their order; `shared/stay.js` holds only after a click |
| The list takes the wheel (5) | every list is its own scroll box (`.scroll`, `.kl`, `.went-list`, `.lns`, `.k-checks .pn ul`, `.done-pair`) |
| Small differences (12-15) | each part has its own code: the menu closes on Esc only; the filter remounts `Columns`; `.sres` has no largest height; hover, waiting lines and size words are per section |

Improve: the shared part reads its own rows; a unit test refuses a second version.

## Parts

In build order; each ships alone, A2 after A, D2 after D1.

| Part | One concern | Build items |
|---|---|---|
| A | Measured lists (rows 2, 3, 11) | 5 |
| A2 | Done halves measured (rows 3, 8) | 3 |
| D1 | The fade and whole rows (row 5) | 3 |
| D2 | Who has the wheel, the bars (row 5) | 6 |
| C | The row under the pointer holds (row 6) | 3 |
| E | Small ones (rows 12-15) | 4 |
| B | One glide, one waiting line (rows 4, 15) | 5 |

## Use cases

- The owner wants the whole opened row in view when a list is cut → Spec value 3
- The owner wants a section to open in one movement when its data is late → Spec value 3
- The owner wants to keep reading a line when something arrives above it → Spec value 3
- The owner wants the wheel to move the page when the pointer rests on a list → Spec value 1
- A keyboard user wants to scroll a list and get out of it again → Spec value 1
- The owner wants to drag sizes and place sections → follow-up #1411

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

Every rule, part by part: `docs/specs/one-list-behaviour-parts.md` (this file wins).

| Part | In one line |
|---|---|
| A | a list is as high as its first n rows as drawn plus what is open; scrolling never changes that |
| A2 | each Done half keeps its own n rows; the shorter leaves the rest empty |
| D1 | a list you have not scrolled shows whole rows, columns and fixed-height boxes too; a fade stays at the lower edge while more is below |
| D2 | the innermost box that holds more takes the wheel on a click. While something lies over the page (quick look, menu, window, drag), its clicks and Esc are its own; the next Esc gives the wheel back |
| C | the page scrolls. Only when the row would leave its list's view does the list scroll by the rest |
| E | the View menu closes outside, the filter glides, search results have a largest height, one row hover |
| B | the waiting state takes the final room at once |

## Spec values

1. "Click, then the list": the page always scrolls; a list scrolls by itself only after a click into it; a click outside or Esc gives the wheel back to the page.
2. "sometime doesnt work section can scrooll or not both . and block page scroll"
3. "search for similar dynamics / shared componant/ behaviour , smoothness , things that break and slugghish/sloppy in the board"
4. "no blue contour, just the scroll; show more when it can scroll in the section, maybe a colour effect for hover, I'm not sure"; asked again: "Row a bit lighter"
5. "no phone, only desktop"

## Touches

**Files and callers** (all under `dashboard-src/`):

| File | Part | Callers |
|---|---|---|
| `shared/Foot.jsx` `CutList` | A, D1, D2, B | needs, checks, agents, reports, the five Plan lists, Done days and rows, story `Checklist`, `History` (`free`) |
| `board/needs/NeedRow.jsx`, `board/checks/ChecksStrip.jsx` | A | `Board.jsx` |
| `board/done/Done.jsx`, `done.css` | A2, D1, D2 | `Board.jsx`; `scrollerOf` also feeds its foot and its observers |
| new `shared/wheel.js`, `shared/list.css`, `columns/Columns.jsx`, `done/Went.jsx`, `shared/Lines.jsx`, `ChecksStrip.jsx`, `checks-strip.css`, `columns.css` | D1, D2 | the board |
| `shared/stay.js` | D2, C | imported by `shared/motion.js`, so every page |
| `board/tools/Tools.jsx`, `tools.css`, `Columns.jsx`, section css | E | `Board.jsx` |
| `shared/Opener.jsx`, `board/plan/PlanStrip.jsx` | B | sections, rows, tracks, cards, story and checks pages |
| built `scripts/dashboard/assets/app.js`, `app.css` | all | committed; rebuilt after every merge |

**Gone or changed**: gone `--open` (A); changed `CutList` (`row`, `extra`) (A); changed `.scroll` (D1, D2).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/plan-panel-tiles.test.js` | update | reads the rows shown from `maxHeight / 51` | A |
| `test/dashboard/board-sections.test.js` | keep | scrolls by row x 51; holds through the n x 51 fallback | A |
| `test/dashboard/new-plan-docs.test.js` | keep | the same, on Reports | A |
| `test/dashboard/new-plan-lazy.test.js` | keep | the Plan's waiting state stays `data-plan-skeleton` | B |
| `test/dashboard/board-one-shape.test.js` | keep | no `overscroll-behavior:contain` on lists; Tracks has no scroll box | D2 |

**Lanes**: dashboard.
**Build items**: 29.
**Docs changed in the build**: `board-look.md` ("Lists": Footer, Height), `board-one-parts.md` values 3 ("The wheel scrolls in both": after a click) and 4, `board-follow-ups-motion.md` (Open: a late read sets its height), `docs/rules/dashboard-look-board.md`.
**In flight**:

| Story | Shares | Order |
|---|---|---|
| #1411 tiles | `sizes.js`, `Section.jsx`, `Board.jsx`, `Tools.jsx` (Edit layout button), `Done.jsx`, `PlanStrip.jsx`, `board.css`, built assets | spec only now; A first |
| #1412 server speed | built assets at most | first; it shortens late reads |

## Alternatives and non-goals

| Choice | Why not, or why |
|---|---|
| Lists grow with the page | long lists (Detours 3621 px) bury the rest |
| `overflow-anchor` alone for part C | anchors the top of the view, not the pointer; Safari lacks it |

Not included: phones and touch (Spec value 5), a new look, dragging, tiles, grips and their size words (rows 7, 9, 10, 15; #1411), server speed (#1412), the columns' sideways scroll, the story panel's boxes.

## Design probe

Uncovered: Firefox; the look tries it.
General form: `CutList`, `Opener`, `wheel.js`, `stay.js`; no section has its own.
Wins: part A alone ends the cut rows outside Done.
Cost: seven small parts, one look.
Changeability: all in `dashboard-src/shared/`; a section passes rows and a count.
Loop: none: nothing is created that stays open

## Rollout

Page code only, no migration. Undo: revert the part's PR.

## Contract

| Item | State |
|---|---|
| `data-list-foot`, `data-plan-skeleton`, footer words, grip keys, kept sizes | kept |
| `data-more-below` (more lies below: the fade) | new |
| `data-wheel` (a wheel box), `data-wheel-own` (the one that has it) | new |
| `--open`, `CutList` `extra` | removed |

## Test plan

The test page draws no layout (row heights are stubbed). Real heights, whole rows, wheel, bar colours, Firefox: checked at the look.

Journey board-lists-whole (test/dashboard/board-lists-behave.test.js):
  1. owner opens two rows of Needs you, closes one → the other stays whole
  2. owner opens an agent, two checks, a Done day → each list is as high as its drawn rows, no extra pixel; scrolled, the height stays
  3. Race: a row arrives above the pointed row → the page scroll grows by its height, the list's stays; where the row would leave its list's view, the list scrolls by the rest
  4. owner's own click opens a row above → no scroll correction

Journey board-one-glide (test/dashboard/board-lists-behave.test.js):
  1. owner opens a Done day, data late → the room is taken at once, one height animation
  2. Refused: the read fails → the "Try again" line, no empty room left

Journey board-wheel (test/dashboard/board-lists-behave.test.js):
  1. owner clicks a row of a resting cut list → it opens as today and the list is marked `data-wheel-own`
  2. owner presses inside a second list → only that one is marked, the first has its quiet bar again (`--bar-size`); inside a box in a box: the inner one
  3. Refused: a script returns focus into a list → no mark
  4. owner presses Esc, then Tabs into a list and out → no mark, mark, no mark; the scroll place stays
  5. owner clicks a row of a list that shows all it holds → it opens, no mark, no `--bar-size`
  6. owner opens the quick look, clicks in it, presses Esc twice → the mark stays, stays, goes
  7. owner scrolls a marked list to its end → `data-more-below` goes
  8. Cleanup: pointer down outside → no mark

Journey board-small (test/dashboard/board-lists-behave.test.js):
  1. click outside closes the View menu; a choice still works
  2. filter on and off → the height animates, none with Animations off

Rules (unit tests): no `--open`, no row sum, no own waiting block outside `dashboard-src/shared/`; an outline only on `:focus-visible`; `.sres` has a largest height; one row hover rule; the painted bar's copied colour is the theme's `--faint`.
Test files: `test/dashboard/board-lists-behave.test.js`, `test/dashboard/plan-panel-tiles.test.js`

## Open questions

None.

## Critique

- 1, 2: a swallowed first click breaks one-click actions; focus as owner lets a script hand a list the wheel → Spec value 1
- 3, 4: a resting list hides that more is below, and shifts; `scrollerOf` and `stay.js` read `overflow`, hidden at rest → Spec value 2
- 5, 6: the measured height was unsaid for open rows, counts, the narrow Done pair and grip; the list and the row would both glide → Spec value 3
- 7, 8: a second hold file beside `stay.js`, and browser anchoring; the drawing named no states → Spec value 3
Builder's read 27-12 at d83947119, 8 findings, all taken:
- 1: a box in a box, and Esc while a window lies over the page, were unsaid → Spec value 1
- 2: `stay.js` and `scrollerOf` by the mark alone miss `.main` and the wide Done → Spec value 2
- 3: rows inside open days were counted, and the end of `done.css` glides every height → Spec value 3
- 4: "never half a row" did not hold for scrolled lists and four fixed-height boxes → Spec value 3
- 5: the fade would scroll away, two bars could show, the drawing could not scroll → Spec value 4
- 6: page and list could both scroll for one new row → Spec value 3
- 7: which open part counts, and whether scrolling changes the height → Spec value 3
- 8: part D was too big, "Size words" is #1411's, the waiting line belongs to B → Spec value 3
Draft read: ux-reviewer 26-12 at bfb2883d8, improved at 70a1f0fd5, 5 findings, all taken; then the builder's read. Breaks: 0 at 1990, the sheet's own width
Owner: recommended answers, unattended 27-12, values 0da82893, main f47d7d2de

## Status

- 26-12: critic read, 8 findings in.
- 27-12: the builder's read, 8 findings in; the rules of each part moved to `one-list-behaviour-parts.md`; the sheet's lists really scroll. Opening a row by a click also gives its list the wheel (sheet A). The draft read has 0 findings. The owner answered the questions on 26-12 and lets the night take recommended screens; the picture was sent to them, a remark of theirs goes first.
- 27-12: parts A and A2, tests first: 7875f7ae3.
- 27-12: parts D1 and D2, tests first: d008847f2 (the wheel owner and the fade in test/dashboard/board-wheel.test.js).
- 27-12: parts C, E and B, tests first: a54a4f115 (test/dashboard/board-row-holds.test.js, board-small.test.js, board-one-glide.test.js).
- 27-12: parts C, E and B built, and what a look at parts D1 and D2 found: the ring by Tab only, whole rows in padded boxes, a column counts again after the window changes size.

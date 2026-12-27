<!-- template: spec -->
# One list behaviour: the rules of each part

Second file of `docs/specs/one-list-behaviour.md` (agreement, values, files, tests). The page of the drawing, `docs/specs/pictures/one-list-behaviour-1.html`, runs parts A, A2, D1 and D2 as a small script.

## Spec values

None of its own: they are in the main file.

## A. Measured lists

| Item | Rule |
|---|---|
| Height of a cut list | the first n rows as drawn, plus the open part of any open row further down |
| Open part | the row's own outermost `.op-body`: not one inside it, not the section's around the list |
| Scrolling | never changes the height |
| Count below, load more | from the rows' positions, not `scrollTop / 51` |
| Nothing measured yet | n x 51 |
| When read | a layout read for the first drawing, then a `ResizeObserver` writes the height straight to the box, no animation |
| Glides | the row's own `Opener` is the only glide on opening a row; `CutList` glides only for "n more", "Show less" and a new row count |
| Rows shown, grips, footer words | unchanged; never one hidden row |
| What opens under a Needs you row | ends at the row's button (`.need-in`: 10 px above, 8 px at the right) |
| Removed | `CutList`'s `row` sum and `extra`, `room()` and `--open`, the sum in `ChecksStrip.jsx` |

## A2. Done halves

| Item | Rule |
|---|---|
| Each half | the same measure over its own rows: `[data-of]`, only those not inside an `.op-body` of the list; an open day or group adds its height |
| Side by side | each half keeps its own n rows; both end at the taller half's height, the shorter leaves the rest empty and its foot still counts right |
| `.done-pair` (narrow: two lists, one scroller) | counts the rows of both in drawn order: first n, plus open parts further down |
| Done's grip | still counts rows, 51 px a step; at most the fuller half's rows, or 20 |
| Height transition | the `max-height` transition at the end of `done.css` runs only for the foot's click; a measured height is set at once |

## D1. The fade and whole rows

| Item | Rule |
|---|---|
| Whole rows | a list you have not scrolled shows whole rows; a scrolled one may cut a row |
| Boxes with a fixed height | the same: today's number is the largest height, the box ends after the last whole row that fits. `.kl` cards, `.went-list` rows, `.pn ul` jobs, `.lns` lines. No exceptions |
| In those boxes | a group line is no row; a row taller than the box leaves the box at its largest height; a followed log stands at its end, whole at the lower edge |
| Fade | a sticky last strip in the box, so it stays at the lower edge while the list scrolls; 24 px, the panel's colour at the edge, 60 % of it from 7 px up, then to nothing; `z-index: 2`, over a row's links |
| When | the box has `data-more-below`: at rest and with the wheel, wherever more is below; gone at the end |
| `.kl` | the strip also covers the column's gap and inner space (8 px each) |

## D2. Who has the wheel, and the bars

| Item | Rule |
|---|---|
| Which boxes | the board's scroll boxes (the root cause list), each marked `data-wheel` while it holds more than it shows; without more: no bar, no wheel, no fade |
| Not those | the page; what lies over it (story panel and its boxes, report window, quick look, menu, search results); `.checks-log` |
| Which one | the innermost box that holds more takes the wheel |
| Owner | one box at a time, marked `data-wheel-own` by `shared/wheel.js`; document listeners, as in `shared/stay.js`. The mark decides, not focus: a script returning focus would hand a list the wheel |
| Takes it | pointer down inside, the list's "n more" button, or Tab into it (a box with more than it shows can be reached). Every click also acts as today |
| Gives it back | pointer down outside, Tab out, or Esc; the scroll place stays, with today's top shade (`data-under`) |
| Something over the page | while a quick look, menu, window or drag is there, its clicks and Esc are its own; the next Esc gives the wheel back |
| At rest | `overflow-y: hidden`: the wheel moves the page. The quiet bar says the list holds more, also at its end, where no fade shows |
| One bar | 6 px, round ends, same place: `--faint` at rest, `--muted` with the wheel. The painted bar goes while the real one shows |
| The painted bar | the box's own background picture (hidden overflow has no real bar), in the gutter every wheel box keeps (`scrollbar-gutter: stable`); `shared/wheel.js` sets `--bar-size` and `--bar-at` in per cent. A sign, not a handle: a press gives the list the wheel and the real bar |
| Its colours | the values of `--faint` (#5c616b) and `--muted` (#a9aeb8), copied: a variable does not work inside a background picture. A unit test compares the copied one with the theme |
| Pointed at | only the row under the pointer gets a bit lighter (`--card-h`, as today); list and bar do not change |
| Owned | the real slim bar in `--muted`; no outline; arrow keys scroll it, a part's own win |
| Keyboard | a list reached by Tab shows the board's 2 px focus ring (`:focus-visible`), which a click never shows |
| At the end of an owned list | the page scrolls on, as today (#1405) |
| `shared/stay.js` | takes a box with `data-wheel` or a computed `auto` or `scroll`: a resting list is `hidden`, the page's `.main` has no mark |
| `Done.jsx` `scrollerOf` | asks whether `.done-pair` is a box (`display` not `contents`), not its overflow or mark |

## C. The row under the pointer holds

| Item | Rule |
|---|---|
| Where | `shared/stay.js` gets a second case: the row under the pointer, on a live update; no new file |
| Which row | under the pointer; else the focused one; else none |
| What | something above appears, grows or leaves: the page scrolls by as much before it is drawn. Only when the row would leave its list's view does the list scroll by the rest |
| Browser anchoring | `overflow-anchor: none` on `.main` while it holds |
| Never | on what the user's own click or key opens, or while a section grip is dragged |
| Limit | at the very top of the page nothing can scroll back when rows leave above |

## E. Small ones

| Row | Rule |
|---|---|
| 12 View menu | also closes on a click outside |
| 13 Filter | the columns' height glides (`useOpen`); cards still vanish at once (motion rule 11) |
| 14 Search | results at most `min(60vh, 480px)`, then scroll |
| 15 Row hover | one rule; popovers (lighter ground) and section heads keep their own |

## B. One glide

This changes `board-one-parts.md` value 4 (#1346): "grey lines, one more glide" becomes no second glide.

| Case | Rule |
|---|---|
| Waiting line (row 15) | one grey row of the row's height, for every list and the search |
| The size is known from the page's data (a count of rows) | the waiting state takes that room at once, as grey rows of the real row height, capped at what the list will show |
| The size is not known (a report) | the waiting state takes the list's small size; the difference is set without a glide |
| The Plan's read | Done and Detours: one grey row for each head and each row shown, from the counts of the state's plan row; with no line, none |
| Not met for unknown sizes | one movement to the final height: a difference still shows at once |
| Who | `Opener.jsx` and `CutList`; no section gets code of its own |
| Read fails | the one line with "Try again" replaces the room, one glide |

## Test plan

In the main file.

## Status

- 27-12: split off the main file; its Status says where the story stands.

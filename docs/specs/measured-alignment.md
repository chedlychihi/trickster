<!-- template: spec v4 -->
# Measured alignment (#1322)
Feature: measured alignment
Goal: the picture check finds what an eye misses: signs of uneven size or off their axis, and a row that jumps when it opens.
Who: every drafter and reviewer of a screen, at each draft read and picture check.
Flow:
  1. A reader runs `trickster shot <page> <out.png> --breaks [--steps <file.json>]` → one line a find, then `breaks: <n>`.
  2. A draft reader reads the picture, then those lines, then the code → findings in one list.
Who can do what: whoever runs `shot` today; `data-intended="<why>"` turns a break into a note, and its reason is read.
Created / changed: nothing but the printed lines and the picture.
Ends / cleanup: none: nothing is stored.
Settings: none
Notifications: none
Reuse: `collect`, `judge` and `changedParts` (`scripts/lib/shot-breaks.js`), `devtoolsHeight` (`scripts/lib/browser.js`), `--steps`, `data-part`, `data-intended`.
Not included: the board's own fixes (#1316); signs drawn by `::before` or a background image; the axis of a sign that follows text on its line; a new flag or setting.
Open questions: none

## Use cases
- A user wants signs of one role in one size when a page is checked → Spec value 1
- A user wants signs under each other on one axis, with two rows too → Spec value 1
- A user wants a row to keep its shape when it opens → Spec value 1
- A user wants the draft reader to see what a picture cannot show, without judging the code first → Spec value 2
- A user wants no alarm for an indented child row, a chip or a sign of another role → Spec value 1

## User journeys
First and daily:
- 1. a page with uneven signs 2. `shot --breaks` 3. the lines name them → test: sign-finds
- 1. a steps file clicks a row head 2. `shot --breaks --steps` 3. the jump is named → test: jumps-open
Failure and recovery: a design that means it gets `data-intended`, and the line becomes a note with its reason
Another person or machine: same as First and daily above
Leaving and off: none: without `--breaks` nothing is measured

## Parts
| Part | One concern | Build items |
|---|---|---|
| Sign size | one size for one role | 1 |
| Sign axis | one axis in one item | 1 |
| Opening | closed against open | 1 |
| Texts | the reader's order | 1 |

## Spec values
1. Owner 24-12: "the picture check measures alignment by script (real boxes, closed and open; every sign or edge off its axis is reported)".
2. Owner 24-12: "1 the picture alone, as a user; 2 the script's measurements; 3 the drawing's code, only for the changed parts and only for what a picture cannot show (a missing state, a fixed width that breaks with long text, a second copy of a part that exists). Concepts: anchoring, white-box review."

Numbers and lines below are the spec's own choice.

### What is a sign
| Counts | Does not count |
|---|---|
| a visible `svg` or `img` | anything inside an `svg`, opacity 0 |
| an element with no child element, display not inline, whose text is one character, not a letter or digit | longer text (chips, labels), a digit, an inline character |
| an empty square box of 10 to 32 px with border or fill, as a note only | |
| width and height at most 32 px | a larger picture |

- **Sizes** are as the eye sees them: layout (`offsetWidth`, for an `svg` its CSS size) times the `scale` of the element and its ancestors; a rotation changes none. Measured after the running finite animations have ended.
- **`img`** is compared only with `img`.

### The three finds
| Find | Compared | Fault when | Break | Note |
|---|---|---|---|---|
| sign size | the larger side of each sign of one role | two differ by more than 1 px | same `data-part`, or each sibling's head | other signs of one column, a drawn box |
| off axis | the centre x of signs in one item whose heights do not overlap | centres in one column differ by more than 1 px | signs of `svg`, `img` or a character | a drawn box is one of the two |
| jumps open | a clicked head, just before its click and just before the next click (the last one: after the last step) | a value below differs | always | only with `data-intended` |

- **Like siblings**: children of one parent with the same tag and first class.
- **Column**: signs whose centres stand within 8 px of the leftmost one; more than 8 px apart is indent or another column.
- **Same role**: the same `data-part` name and state (from 2 signs). Without it: the same column in 3 or more like siblings stacked under each other.
- **Head**: the sibling's `summary`, else its first child. The break compares only the head signs; 3 siblings must have one.
- **Item**: the innermost element that holds both signs and has a like sibling or `data-part`, or is the parent of 3 or more like siblings stacked under each other.
- **Running text**: a sign whose centre is at most 24 px after text on its own line is left out of the axis find, its x follows the words.
- **Closed and open**: the steps file says it with `click` on the row head, the selector's first match; one click a row.
- **Chain**: the head and its ancestors up to the first one with a like sibling, at most 3 levels up. The row is the last of them.

| Jump value | Measured | Differs when |
|---|---|---|
| left and right inset | the row's box inside its container (the row's parent) | more than 0.5 px |
| text left | the head's first text from the same container | more than 0.5 px |
| text top | the same text from the row's top, so a row above that closes moves nothing | more than 0.5 px |
| `border-radius`, `margin`, `outline` | each element of the chain | any change |

- **After**: measured when the running animations on the document timeline that end within 2 s have ended, after 2 s at the latest; a scroll-driven or longer one is not waited for.
- **Not compared**: `note: jumps open not compared <selector> (gone after the click)`. A selector with no element stops the shot as today: the step's error, then `breaks: not checked`.
- **Page not loaded**: `breaks: not checked`, no find lines.
- **Printing**: compared unrounded, printed with 1 decimal. Per item (sign size: per role or per group of like siblings) one line a column. Sign size names the smallest, then the largest. Off axis names the pair furthest apart among signs whose heights do not overlap, leftmost first; a tie takes the first in page order. Lines of one find whose first paths have the same parent without `:nth-of-type(n)` print once: the largest difference, a `break` before a `note`. Two equal paths are lengthened until they differ. Example: `break: off axis div.r:nth-of-type(1)>svg "" (2.5px from div.r:nth-of-type(2)>svg)`.
- **One line per sign**: `sign size` wins over `changed part`.

## Measured
The rules above as a throwaway script on the real `shot` browser path, 24-12, width 1280.

| Page | Signs | Breaks | Notes |
|---|---|---|---|
| board, old markup, Plan row clicked | 154 | 6 | 2 |
| board, old markup, Checks row clicked | 105 | 3 | 1 |
| github.com/nodejs/node | 120 | 0 | 0 |
| en.wikipedia.org/wiki/Cascading_Style_Sheets | 29 | 0 | 0 |

| Break, Plan run | Lines |
|---|---|
| (a) head signs 16 and 20 px, no `data-part` | 1 |
| (b) the story card's `.ku3 .fs svg` 2.5 px off the signs below it | 1 |
| (c) Plan track row: margin and radius 0 to 8 px | 1 |
| Plan section: head chevron, filter button and story row at 286 against 288 px | 3, real 2 px offsets |

- Not tried: `data-part` roles, a drawn box alone, the parent-of-3 item on its own, lengthened paths, a page that does not load, the `jumps open not compared` line.

## Touches
**Files and callers**:
- `scripts/lib/shot-align.js` (new): the signs, the three finds and the clicked head; `judge` of `scripts/lib/shot-breaks.js` prints them; called by `scripts/lib/browser.js`.
- `scripts/lib/browser.js`: `devtoolsHeight` measures each head just before its click and again just before the next click (the last one: after the last step), at one viewport, only with `breaks`; a navigation error stops with `breaks: not checked`.
- `scripts/lib/browser-steps.js`: `runSteps` gains a hook before a click; called by `scripts/lib/browser.js`.
- `skills/orchestrate/ux-read.md`, `ux-round.md` (step 4), `ux-built.md`, `rules/component-sheet.md` (its `data-part` line): read by the ux-reviewer and the main conversation.
- `docs/changes/1322-measured-alignment.md` (new).

**Gone or changed**: changed `Breaks:` (Texts)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/early-findings-texts.test.js` | keep | `Breaks: ` stays in `ux-round.md`; only the reader's brief loses it | Texts |

**Lanes**: those `check` selects for these files; `trickster map touches` names no lane, so not checked here.
**Build items**: 4.
**In flight**: parts A and B on their own branch change `dashboard-src`, none of these files; no open PR changes them (`gh pr list`).

Texts, edited in place, each file within its limits, none raised:

| File | Change |
|---|---|
| `ux-read.md`, the draft read | step 0's `Breaks:` sentence becomes: "Reading order: 1. the picture alone, as a user, and your own list (**anchoring**); 2. the measurements file (no `Breaks:` line in it: the first finding); 3. the drawing's code, changed parts only, only for what a picture cannot show: a missing state, a fixed width that breaks with long text, a second copy of a part that exists (**white-box review**)." |
| `ux-round.md`, step 4 | the `shot --breaks` lines and the `Breaks:` line go into one measurements file; the read's brief names only that file, opened after the reader's own list; shortened, the file is 1 byte under its limit |
| `ux-built.md` | the picture check reads the picture before the lines of `--breaks`; a row that opens runs with `--steps` too; a sign `note:` is a `fix` unless its reason is said |
| `component-sheet.md` | a sign carries `data-part="<role>"`; another size under one name is a break |

## Alternatives and non-goals
- A flag or a config list of roles and heads: declined, `data-part` and `--steps` carry both.
- Opening every `details` by script: declined, it misses other disclosures and the steps file already clicks.
- Every inferred find a break: declined, only the heads of like siblings are sure enough to stop the draft read.

## Design probe
Uncovered: a sign drawn by `::before` only → Not included. A sign after text on its line, off its axis → Not included. A row opened by hover → Not included.
General form: a record from the page, a rule in `judge`; the next measure is one more record kind.
Wins: the three finds reach the reader without the owner; any later geometry check reuses the same path.
Cost: one extra measure in the same browser session; a few lines of output, one a role or head.
Changeability: the numbers (32, 10, 1, 8, 0.5, 3) stand as named constants in `scripts/lib/shot-align.js`.
Loop: a `break:` line opens it; a fix or `data-intended` closes it; the ready check and the picture check see an open one (the text rules of `ux-round.md` step 4 and `ux-built.md`).

## Rollout
No config or state format change. An older pinned copy prints no new lines. Undo: revert the PR.

## Contract
- Kept: the flags of `shot`, `data-intended`, `--known` (`old:`), `breaks: <n>`.
- New lines:
  - `break|note: sign size <path> "<text>" (<a>px, <b>px at <path>)`
  - `break|note: off axis <path> "<text>" (<n>px from <path>)`
  - `break: jumps open <selector> (<value> <closed> to <open>; …)`
  - `note: jumps open not compared <selector> (<why>)`
- Changed: `breaks: not checked` also when the page did not load.

## Test plan
Journey sign-finds (`test/unit/shot-breaks.test.js`, a real browser, skipped without one):
  1. Three stacked `details` with head signs of 16, 18 and 20 px, no `data-part` → one `break: sign size` line.
  2. The story card's nesting (`.ku3 .fs svg` centre 21.5, `.kev svg` 24) in 2 like cards → one `break: off axis`.
  3. Refused alarms: a child row indented 16 px, a chip, an inline character, opacity 0, two icons in a wrapped line of text, a rotating icon → no line.
  4. A trailing sign 4 px off the signs of the other rows, far from their text → `break: off axis`.
Journey jumps-open (`test/unit/shot-breaks.test.js`):
  1. A click opens a row that gets margin, radius and outline → `break: jumps open`, also with the change on the head's parent.
  2. A row that only grows below its head → no line.
  3. Refused: a head its click removes → `jumps open not compared … (gone after the click)`; a selector with no element → the step's error and `breaks: not checked`.
  4. A page that does not load → `breaks: not checked`.
Rules (unit tests): 1 px nothing and 2.5 px a fault (size, axis), 9 px nothing, 0.5 px (jumps), break or note by role and drawn box, `img` only against `img`, `data-intended`, `old:`, one line a column, `sign size` over `changed part`, clean page text.
Test files: `test/unit/shot-breaks.test.js`, `test/docs/same-parts-texts.test.js` (the order in `ux-read.md`, the file in `ux-round.md`, the line in `ux-built.md`)

## Status
Done: built (#1322): the three finds, the reader's order, a scaled sign compared as seen. Review fixes built: the capped wait, no walk that grows with the square of the rows. Next: merge. Open: none.

## Critique
- The axis rule misses the card fault: rows are nested → Spec value 1 (all signs of one item, columns of 8 px).
- The size rule misses 16, 18, 20 px without `data-part` → Spec value 1 (column in like siblings, break on the heads).
- The jump is measured before all steps and misses the box on an ancestor → Spec value 1 (before each click, the chain, `outline`).
- Head edges and offsets inside the head give false jumps → Spec value 1 (the row's insets and text from the container, 0.5 px).
- Inline characters, hidden signs, photos and drawn boxes are judged wrongly → Spec value 1 (What is a sign).
- A rotating or still moving element gives false sizes and states → Spec value 1 (layout sizes, finite animations ended).
- The `Breaks:` line in the brief anchors the reader → Spec value 2 (the measurements file).
- Silent skips, rounding and doubled lines are unsettled → Spec value 1 (not compared, not checked, one line a column).
- One column printed several lines, two equal paths, no order of the pair → Spec value 1 (Printing).
- A selector with no element was promised a note, but stops the shot → Spec value 1 (Not compared).
- A second click gave the first head a false jump → Spec value 1 (before the next click, running animations).
- Trailing signs were left out and some items missed → Spec value 1 (Running text within 24 px, Item).
- The reading order in `ux-read.md` had no exact text → Spec value 2 (Touches, texts).
- A row closing above gave a text jump on the live board → Spec value 1 (text top from the row).
Owner: recommended answers, unattended 24-12, values 7342a579, main 0cace771c

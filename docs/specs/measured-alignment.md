<!-- template: spec v4 -->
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
Not included: the board's own fixes (parts A and B of this story); signs drawn by `::before` or a background image; a new flag or setting.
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
| Signs | size and axis | 1 |
| Opening | closed against open | 1 |
| Texts | the reader's order | 1 |

## Spec values
1. Owner 24-12: "the picture check measures alignment by script (real boxes, closed and open; every sign or edge off its axis is reported)".
2. Owner 24-12: "1 the picture alone, as a user; 2 the script's measurements; 3 the drawing's code, only for the changed parts and only for what a picture cannot show (a missing state, a fixed width that breaks with long text, a second copy of a part that exists). Concepts: anchoring, white-box review."

Numbers and lines below are the spec's own choice.

### What is a sign
| Counts | Does not count |
|---|---|
| a visible `svg` or `img`, or an element with no child element whose text is one character, not a letter or digit | longer text (chips, labels), a digit, anything inside an `svg` |
| width and height both at most 32 px | a larger picture |

### The three finds
| Find | Compared | Fault when | Break | Note |
|---|---|---|---|---|
| sign size | the larger side of each sign of one role | two differ by more than 1 px | role said by `data-part` on the sign | role inferred |
| off axis | the centre x of the first sign of each of 2 or more rows under each other | centres differ by more than 1 px and at most 8 px | both rows have the same tag and class | other rows of one parent, or of one `data-part` element |
| jumps open | a clicked head and its parent, before the first step and after the last | a value below differs | always | only with `data-intended` |

- **Same role**: the same `data-part` name and state on the sign. Without it: the same parent tag and class (a heading or `summary` needs no class) and the same child place.
- **Rows**: direct children of one parent, or signs inside one element with `data-part`; their signs do not overlap in height.
- **Indent**: more than 8 px apart is another column, never a fault.
- **Closed and open**: the steps file says it with `click` on the row head; the selector's first match is measured. One click a row: a second click closes it again.
- **Jump values**: left and right edge of the head measured inside the parent's parent; left and top of its first text inside the head (more than 1 px); `border-radius` and `margin` of head and parent (any change).
- **No click, no element before the steps, or gone after**: nothing is compared.

## Touches
**Files and callers**:
- `scripts/lib/shot-breaks.js`: `collect` (signs), `judge` (the three finds), a new page function for the clicked heads; called by `scripts/lib/browser.js`.
- `scripts/lib/browser.js`: `devtoolsHeight` measures the clicked heads before and after `runSteps`, at the same viewport, only with `breaks` and a click step.
- `skills/orchestrate/ux-read.md`, `skills/orchestrate/ux-built.md`, `rules/component-sheet.md` (its `data-part` line): read by the ux-reviewer and the main conversation.
- `docs/changes/1316-measured-alignment.md` (new).

**Gone or changed**: none: lines are only added.
**Old tests**: none to change. The text tests (`test/docs/same-parts-texts.test.js`, `test/docs/early-findings-texts.test.js`, `test/docs/draft-way-texts.test.js`, `test/story/ux-round-texts.test.js`) stay green.
**Lanes**: those `check` selects for these files; `trickster map touches` names no lane, so not checked here.
**Build items**: 3.
**In flight**: parts A and B on their own branch change `dashboard-src`, none of these files; no open PR changes them (`gh pr list`).

Texts, edited in place, each file within its limits, none raised:

| File | Change |
|---|---|
| `ux-read.md`, the draft read | the order: 1 the picture alone, as a user, own list first (**anchoring**); 2 `shot --breaks` on the draft's page; 3 the drawing's code, changed parts only, only what a picture cannot show: a missing state, a fixed width that breaks with long text, a second copy of a part that exists (**white-box review**) |
| `ux-built.md` | the picture check reads the picture before the lines of `--breaks`; a row that opens runs with `--steps` too; a sign or axis `note:` is a `fix` unless its reason is said |
| `component-sheet.md` | a sign carries `data-part="<role>"`; another size under one name is a break |

`ux-round.md` is 1 byte under its limit and is not changed.

## Alternatives and non-goals
- A flag or a config list of roles and heads: declined, `data-part` and `--steps` carry both.
- Opening every `details` by script: declined, it misses other disclosures and the steps file already clicks.
- Every inferred find a break: declined, a guessed role must not stop the draft read.

## Design probe
Uncovered: a sign drawn by CSS only → Not included. Rows in different parents without `data-part` → Not included. A row opened by hover → Not included.
General form: a record from the page, a rule in `judge`; the next measure is one more record kind.
Wins: the three finds reach the reader without the owner; any later geometry check reuses the same path.
Cost: one extra measure in the same browser session; a few lines of output, one a role or head.
Changeability: the numbers (32, 1, 8) stand as named constants in `scripts/lib/shot-breaks.js`.
Loop: a `break:` line opens it; a fix or `data-intended` closes it; the ready check and the picture check see an open one (the text rules of `ux-round.md` step 4 and `ux-built.md`).

## Rollout
No config or state format change. An older pinned copy prints no new lines. Undo: revert the PR.

## Contract
- Kept: the flags of `shot`, `data-intended`, `--known` (`old:`), `breaks: <n>`.
- New lines:
  - `break|note: sign size <path> "<text>" (<a>px, <b>px at <path>)`
  - `break|note: off axis <path> "<text>" (<n>px from <path>)`
  - `break: jumps open <path> "<text>" (<value> <closed> to <open>)`

## Test plan
Journey sign-finds (`test/unit/shot-breaks.test.js`, a real browser, skipped without one):
  1. A page has `data-part` signs of 16, 18 and 20 px → a `break: sign size` line.
  2. Two rows of one class have signs 2.5 px off → `break: off axis`.
  3. Refused alarms: a child row indented 16 px, a chip, two roles of two sizes → no line.
Journey jumps-open (`test/unit/shot-breaks.test.js`):
  1. A steps file clicks a row head whose open state changes radius and margin → `break: jumps open`.
  2. A row that only grows below its head → no line.
Rules (unit tests): the tolerances (1 px nothing, 2.5 px a fault, 9 px nothing), break or note by role, `data-intended`, `old:`, one line a role, clean page text.
Test files: `test/unit/shot-breaks.test.js`, `test/docs/same-parts-texts.test.js` (the order in `ux-read.md` and the line in `ux-built.md`)

## Status
Done: spec written, nothing built. Next: the critic, then the failing tests. Open: none.

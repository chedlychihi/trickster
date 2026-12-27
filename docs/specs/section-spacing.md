<!-- template: spec v4 -->
# The section above the message box has the spaces of its drawings (#1207)

**Goal**: in the real app the section looks like its accepted sheets: lines apart, columns apart, no word cut that has room.
**Root cause**: `menu-section.md` asked for 7 px and 4 px, the code set no gap down, and a column without `gap` gets 0 px in the app. No test looked at a space, and no one but the owner sees the real window.
**Improve**: tests hold every space and column width (Test plan); the built section is drawn with the app's own CSS rules and compared with the sheets before the merge.
**Reuse**: the letter table of `hooks/band/chips.mjs`; `gap` and `paddingY` of the engine's `Box`.
**Out of scope**: terminal, VS Code, phones, an app older than 2.1.354; words, colours of states, buttons.
Targets: `docs/specs/pictures/menu-section-looks-1.png@409a69e`, `docs/specs/pictures/menu-section-looks-8.png@0ac8281` (owner confirmed)
States: full docs/specs/pictures/menu-section-looks-1.png; empty none: sheet 1a, the button row alone; narrow none: on the same sheet at 520 px

## Use cases
- Looks at the full view with agents in the app → Spec value 1
- Folds it to the compact view → Spec value 2
- Reads a long title → Spec value 4
- Looks at the section in a terminal → Spec value 7

## User journeys
First and daily:
- 1. three agents run, full view 2. the lines stand apart, the columns too → test: section-spacing
- 1. End session is pressed 2. the question is as tall as the two rows it covers → test: section-spacing
Failure and recovery:
- 1. an agent fails while two others run 2. its row stands with the same spaces, Dismiss at the edge → test: section-spacing
Another person or machine: a terminal keeps its spaces → test: section-spacing
Leaving and off: none, `agentsBand` stays as it is

## Spec values
1. Full view, app: 7 px between frame, button row, thin line and rows; 5 px between rows (one row each 25 px); buttons 4 px apart.
2. Compact view, app: 5 px between button row, labels, line and opened line; labels 4 px apart; the opened line has the full view's columns and starts 18 px in. One chip per agent, two lines at most, then "+N more" (`menu-section.md`, Spec value 4).
3. The thin line is 1 px in the frame's quiet colour.
4. A state word is never cut. A title is cut only when the row has no room left; a short title still gets 32 cells. At 520 px "Small findings" stands whole; `#1186` is never cut.
5. A question over two rows is as tall as the two rows with their space.
6. Icon, words and button of a line share one middle; the night's text stands 7 px from the frame and from its X.
7. A terminal and every other surface keep their spaces and columns. The compact view's chips are the same everywhere: the user asked for them for the compact view, no surface named.

## Touches
**Files and callers**: `hooks/band/register.tsx`, `hooks/band/block.tsx`, `hooks/band/buttons.tsx`, `hooks/band/draw.mjs`, `hooks/band/compact.mjs`, `hooks/band/chips.mjs`, `hooks/band/letters.mjs` (new, the letter table moved out of `chips.mjs`).
**Old tests**: `agents-band.test.js`, `section-fold.test.tsx`, `section-pictures.test.tsx`: the compact view's chips.
**Lanes**: unit, docs, install
**Build items**: 3

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Spaces and columns in the app | 3 |

## Alternatives and non-goals
| Angle | Verdict |
|---|---|
| Tune: numbers for `gap`, which the app takes as half lines and digits | taken; it hits the sheets' 7, 5 and 4 px |
| Another way: the app's own steps (`xs` = 8 px) | one step for all spaces, bigger than the sheets |
| Drop: leave the spaces to the app | the app gives 0 px, today's fault |

## Design probe
Relies on it: the scroll correction in `register.tsx` measures what overflows, so taller lines show fewer rows by themselves.
Uncovered: another font size in the app changes the letters' share; the title gives way first.
General form: a space of a sheet is a named number with a test.
Wins: one table of letters for chips and columns; no guessed factor.
Cost: about 20 px more height with agents, as on the sheets.
Changeability: one line, `SPACE` in `block.tsx`.

## Rollout
With the next version, after `/reload-plugins`. Nothing to migrate.

## Contract
None changes.

## Test plan
Journey section-spacing (`hooks/band/section-spacing.test.tsx`, new, desktop, engine 2.1.354):
1. three agents, one failed → 7 px in the frame and around the line, 5 px between rows, 4 px between buttons
2. End session pressed → the question is as tall as two rows and their space
3. compact → 5 px down, 4 px between labels
4. a terminal → no space down, one cell between buttons
Rule (`test/unit/section-columns.test.js`): state words fit; a long title is whole when there is room; a short one gets 32 cells; no row wider than the frame
First real run: the owner's app after the update; before the merge the built section, drawn with the app's CSS rules, beside the sheets.
Test files: `hooks/band/section-spacing.test.tsx`, `test/unit/section-columns.test.js`

## Status
- 23-12: tests first, then built; drawn with the app's CSS rules and compared with both sheets. Not seen in the real app yet: First real run.

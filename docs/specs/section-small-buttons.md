<!-- template: spec v4 -->
# Small buttons in the section above the message box (#1206)

Fix: in the app each icon button stands inside a second, large button.
Goal: the section looks like its accepted sheets. The owner, 23-12, with a picture: "why is this broken ??"
Who: every user of the desktop app from version 2.1.354.
Targets: `docs/specs/pictures/menu-section-looks-1.png@409a69e`, `docs/specs/pictures/menu-section-looks-3.png@b49a206`, `docs/specs/pictures/menu-section-looks-8.png@0ac8281` (owner confirmed)
States: full docs/specs/pictures/menu-section-looks-3.png; empty docs/specs/pictures/menu-section-looks-1.png; narrow docs/specs/pictures/menu-section-looks-8.png
Reuse: `hooks/band/chips.mjs`, `iconSvg`, the sheets of #1197 (no new drawing).

Root cause: a desktop draws its native button (44 px high) unless the Button is `plain` AND holds a `Box` or `Svg` (type file, `ButtonProps.plain` and `children`). `buttons.tsx` leaves out `plain`; the signs and titles of `block.tsx` are `plain` round bare words.
Why no check saw it: every section test runs as engine 2.1.353, which gets word buttons; nobody looked at the section in the real app before the merge.
Improve: one check holds every button of every state to the rule, drawn as engine 2.1.354.

## Use cases
- Reads the row at a glance, the chat keeps its room → Spec value 1
- Dismisses a failed agent or turns a page → Spec value 2

## User journeys
First and daily:
- 1. the section is drawn by engine 2.1.354 2. every button is small, with its icon → test: section-pictures
- 1. End session is pressed 2. its button is lit while the question stands → test: section-pictures
Failure and recovery:
- 1. an agent fails 2. Dismiss stands small in its row 3. a press takes the row away → test: section-pictures
Another person or machine: an engine below 2.1.354 keeps its word buttons → test: section-old-engine (stays)
Leaving and off: none, `agentsBand` stays as it is

## Spec values
1. **One rule.** On a desktop that draws pictures every Button of the section is `plain`, has a `label`, and holds exactly one card: a chip (value 2) or a `Box` without border or ground around its words (signs, row titles, the group's title). No native button is left, Yes, No, Close, Try again and the fold beside a block included.
2. **Chip.** One `Svg` holds ground, icon and words. Height 26 px in the button row and the block, 22 px in a row of agents; corners 7 px; icon 14 px; words 12 px, weight 600, font `'Segoe UI', system-ui, sans-serif`. Width: 26 px with the icon (9 px without), the words, 9 px; an icon alone is 28 px wide. Words are escaped.
3. **Width of words.** Added up from a table of letter widths (Segoe UI 600, 12 px; an unknown letter counts 8 px), and written as `textLength`, so another font never leaves the chip.
4. **Tones**, dark app then light app:

| Chip | Ground | Icon | Words |
|---|---|---|---|
| Quiet (all others) | #2f3034, #e9e9ec | #9ea3ac, #62666e | #f2f2f2, #1f2023 |
| Night: End night, Night status | #2c2a45, #ece7fd | #b3a6ff, #6d5aa2 | none |
| Lit: its question or label is open | #45464d, #d3d4d9 | as before | as before |
| Yes (primary) | #6d5aa2, #6d5aa2 | none | #ffffff, #ffffff |
| Compact label | its state's ground in `TONES` | its state's icon | its state's colour in `TONES` |

5. **Height.** Quiet about 54 px, not 42: the app's round frame brings 12 px above and below, measured in the owner's picture; the frame stays, as in the owner's trial row. Compact has no frame: about 28 px. A press never changes the height.
6. **Pointer and keyboard.** No change under the pointer; the hover names of the night icons stay. Whether Tab shows its place is read in the first real run.
7. **Unchanged.** Terminal, VS Code, mobile and older engines; every word, press, order and question of the section.

## Touches
**Files and callers**: `hooks/band/chips.mjs`, `hooks/band/chips.d.mts`, `hooks/band/buttons.tsx`, `hooks/band/block.tsx`, `hooks/band/register.tsx`, `hooks/band/draw.mjs`, `test/helpers/section-kit.ts`; `docs/specs/menu-section.md` (value 2 and Status).
**Old tests**: none changes; `hooks/band/section-old-engine.test.tsx` must stay green.
**Lanes**: unit, docs, install
**Build items**: 2
**Route**: normal

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Every button is a small chip: the chip with its letter widths and tones, then every button drawn with it | 2 |

## Alternatives and non-goals
| Angle | Verdict |
|---|---|
| Tune: `plain` and our own chip | taken; the trial menu used it and stood right in the owner's picture |
| Another way: a `Box` with a border or ground | the app adds its own inset, 12 px at the frame; how much at a small box is not measured |
| Drop the icons, word buttons only | native buttons stay large |

Not included: other words, a new layout, background tasks forgotten after `/reload-plugins`.

## Design probe
Relies on it: `litQuestion`, the hover names, the compact view; their logic stays.
Uncovered: what a keyboard user sees; whether a card `Box` without border has an inset → First real run.
General form: a button brings one card and the card is all that shows.
Wins: one form for every button; no list of words.
Cost: a table of letter widths; 12 px more than the sheets.
Changeability: a new button is a name, and a path when it has an icon.

## Rollout
With the next version, after `/reload-plugins`. Nothing to migrate.

## Contract
None changes.

## Test plan
Helper `everyButtonSmall(ui)` in `test/helpers/section-kit.ts`: each Button is `plain`, has a non-empty `label` and exactly one child, an `Svg` or a `Box` without border and ground.
Journey section-pictures (`hooks/band/section-pictures.test.tsx`, new, desktop, engine 2.1.354), the helper after every step:
1. quiet → every chip of the row 26 high; night on → its icons are violet
2. End session pressed → its chip differs, no lit Box behind it; Yes and No are chips; No → the row is as before
3. a failed agent → Dismiss 22 high; its title pressed → Ask why; Dismiss → the row leaves
4. three failures and six agents → group, Dismiss all, the paging chip, the next page
5. compact, a label pressed → its chip is lit; a failed Dashboard start → Try again and Close
6. the same section on mobile, VS Code and engine 2.1.353 → no chip
Rule (`test/unit/menu-section.test.js`): width of known words within 1 px (Dashboard 59, Recap 33, End session 63), `textLength` equal to it, `<` and `"` escaped, both themes in each tone.
First real run: the owner's app after the update; passed when no button is higher than its chip and the row is about 54 px.
Test files: `hooks/band/section-pictures.test.tsx`, `test/unit/menu-section.test.js`

## Critique
Critic: spec-reviewer 23-12 at e6b62f13, 8 findings, all taken
Draft read: ux-reviewer 23-12 at 1786b5625f8f06a190ac3b07f8cb8258aaa08901, the reads of docs/specs/menu-section.md; the same three sheets, unchanged, no new drawing
- 1: `plain` alone stays native; signs and titles too: root cause, value 1
- 2: the frame adds 12 px twice: value 5, about 54 px said openly
- 3: a bordered Box is not measured: chips are `Svg` everywhere, so no trial is needed
- 4: question buttons and the fold beside a block: value 1
- 5: the helper checks every button in every state: Test plan
- 6: compact labels keep icon and ground: value 4
- 7: tones, light theme, widths, fonts: values 2 to 4
- 8: pointer and keyboard: value 6, First real run
Owner: recommended answers, unattended 23-12, values c5618e4b, main 538473392

## Status
- 23-12: spec written, not built.
- 23-12: tests first (commit "Tests first: small buttons in the section (failing)"), then built; kit tests green on 2.1.354. Not seen in the real app yet: First real run.

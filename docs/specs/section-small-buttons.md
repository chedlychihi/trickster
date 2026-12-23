<!-- template: spec v4 -->
# Small buttons in the section above the message box (#1206)

Fix: in the app each icon button stands inside a second, large button.
Goal: the section looks like its accepted sheets. The owner, 23-12, with a picture: "why is this broken ??"
Who: every user of the desktop app from version 2.1.354.
Targets: `docs/specs/pictures/menu-section-looks-1.png@409a69e`, `docs/specs/pictures/menu-section-looks-3.png@b49a206`, `docs/specs/pictures/menu-section-looks-8.png@0ac8281` (owner confirmed)
States: full docs/specs/pictures/menu-section-looks-3.png; empty docs/specs/pictures/menu-section-looks-1.png; narrow docs/specs/pictures/menu-section-looks-8.png
Reuse: `hooks/band/chips.mjs`, `iconSvg`, the sheets of #1197 (no new drawing).

Root cause: a desktop draws its native button around a card unless the Button is `plain` (type file, `ButtonProps.plain`); `buttons.tsx` and `block.tsx` leave it out.
Why no check saw it: every section test runs as engine 2.1.353, which gets word buttons; nobody looked at the section in the real app before the merge.
Improve: the section's tests also draw as 2.1.354, and hold every button to the rule below.

## Use cases
- Reads the row at a glance, the chat keeps its room → Spec value 1
- Dismisses a failed agent or turns a page → Spec value 3

## User journeys
First and daily:
- 1. the section is drawn by engine 2.1.354 2. every button is small, with its icon → test: section-pictures
- 1. End session is pressed 2. its button is lit while the question stands → test: section-pictures
Failure and recovery:
- 1. an agent fails 2. Dismiss stands small in its row 3. a press takes the row away → test: section-pictures
Another person or machine: an engine below 2.1.354 keeps its word buttons → test: section-old-engine (stays)
Leaving and off: none, `agentsBand` stays as it is

## Spec values
1. **Row buttons.** On a desktop that draws pictures, Start night, End night, Night status, Dashboard, Recap, End session, GitHub and the fold button are `plain` Buttons whose card is one `Svg`: 28 px high, corners 7 px, icon 14 px, words 12 px semibold, on the sheet's ground. An icon alone is 28 px wide. The label stays the button's name.
2. **Tones.** Quiet: ground `#2f3034`, icon `#9ea3ac`, words `#f2f2f2`. Night buttons: ground `#2c2a45`, icon `#b3a6ff`. Lit (its question stands): one step lighter, drawn in the picture, no box behind it. Under a light theme the same shapes in light tones, as `iconSvg` does today.
3. **Buttons in rows and in the block.** Dismiss, Ask why, Dismiss all, the paging button and the compact labels are `plain` too; their card is a `Box` with a round border and the words. Yes stays the primary button, so a question's buttons stay native.
4. **Unchanged.** Terminal, VS Code, mobile and older engines; every word, press, order and question of #1197.
5. **Width of words.** The words of value 1 are a fixed list, each with its measured width in `chips.mjs`; a test fails when a button's name has none.

## Touches
**Files and callers**: `hooks/band/chips.mjs`, `hooks/band/chips.d.mts`, `hooks/band/buttons.tsx`, `hooks/band/block.tsx`; `docs/specs/menu-section.md` (its Status).
**Old tests**: none changes; `hooks/band/section-old-engine.test.tsx` must stay green.
**Lanes**: unit, docs, install
**Build items**: 2
**Route**: normal

## Alternatives and non-goals
| Angle | Verdict |
|---|---|
| Tune: `plain` and our own small picture | taken; the menu trial used it and stood right in the owner's picture |
| Another way: a `Box` with a ground colour around words | the ground's corners and height are the app's, not the sheet's; used only where words vary |
| Drop the icons, word buttons only | native buttons stay large |

Not included: other words, a new layout, background tasks forgotten after `/reload-plugins`.

## Design probe
Relies on it: `litQuestion`, the hover names, the compact view; their logic stays.
Uncovered: how high a native Yes and No stand in the block → First real run.
General form: a picture inside a button always brings its own ground.
Wins: the section takes 42 px, as agreed.
Cost: a list of eight widths.
Changeability: a new button is one path and one width.

## Rollout
With the next version, after `/reload-plugins`. Nothing to migrate.

## Contract
None changes.

## Test plan
Journey section-pictures (`hooks/band/section-pictures.test.tsx`, new, engine 2.1.354):
1. night on, nobody works → every Button is `plain`, has a label and one `Svg` 28 high
2. End session pressed → its picture differs from the quiet one, no lit Box behind it
3. a failed agent → Dismiss is `plain`, a press takes the row away
Rule (`test/unit/menu-section.test.js`): every button name has a path and a width.
First real run: the owner's app after the update; passed when the row looks like sheet 1 and the quiet section is about 42 px high.
Test files: `hooks/band/section-pictures.test.tsx`, `test/unit/menu-section.test.js`

## Critique

## Status
- 23-12: spec written, not built.

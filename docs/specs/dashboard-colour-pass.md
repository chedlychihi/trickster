# Dashboard colour pass and Board interaction rest (stories #237 and #238, owner Q&A 27-11)

One round, one branch and one PR. Measured side by side against the GNG QA dashboard and the confirmed targets
`docs/specs/pictures/dashboard-part3-1..6.png` (ux-reviewer report 27-11). Already at parity, no work: the stage id
pill and glyph, the `you` badge and edge, tag chips, check dots, agent role colours, column heads, folded empty columns.

## Owner rulings (27-11)

- Kind: a coloured chip per kind (issue #44), not GNG's muted text. Feature `--accent` (blue), Fix `--red`,
  Docs teal, Chore and every other kind grey; new tokens `--kind-feature`, `--kind-fix`, `--kind-docs`, `--kind-other`
  in `tokens.js` and `look.css`. The chip is text on a 15% tint of its colour, the same shape as the tag chips.
- Step progress on cards stays the text `☑ d/t`. Segmented bars stay on lane heads and #222's sub-story bar.
- The PR dot on a card follows the PR's GitHub CI state (green, red, amber running, grey none or unknown), read from
  the data layer's PR record; the local check stays in the check dots. A PR whose CI state cannot be read is grey with
  `title` `CI state unknown`.
- Drag to rank in Next: not built (the part 3 decision stands).
- The Checks sub-tabs and the GitHub banner with Retry move to #239 (part 5).

## #237 colour pass

1. Run chips (Running now, Last runs; issue #14): each story chip gets `title="<Stage> · #<id> <title>"`; the
   section's help text says the chip colour is the story's stage. Closes #14.
2. The column-head label colour `#b4bac4` (`board.css:50`) becomes the token `--colhead`.
3. A `kbd` inside an accent button (`+ Idea`, `Send` with `Ctrl Enter`) is readable: `--bg` ink on a translucent white
   chip, as GNG.
4. Lane-head bar: one segment per story, about 20x6px, rounded, in its stage colour, as `dashboard-part3-3.png`
   (replaces part 3's "a 6px cell per story"; `dashboard-part3.md` is changed to match).
5. Bug: the sticky column heads draw over the open story panel. The panel sits above `.colheads`.
6. After merge: the Done days sit side by side as columns (`dashboard-part3-1.png`), not stacked in one lane.
7. The kind chip and the PR dot as ruled above.

## #238 Board interaction rest

1. The On hold line is always drawn, `On hold · 0` included, folded by default; its count is a filter (as GNG).
2. The Checks page has no Board filter row (All, Mine, Codex, Main story).

## Not included

Drag to rank; Checks sub-tabs and the GitHub banner (#239); the "changed by you" card line (#75); clickable area
chips (project-only).

## Test plan

Page tests in `test/dashboard-colour-pass.test.js` (each fails today for the missing behaviour):
1. A card of each kind carries its kind chip with the kind's token class; `look.css` and `TOKENS` define the 4 kind
   tokens and `--colhead`; `board.css` holds no `#b4bac4`.
2. A card whose PR record has CI `success` / `failure` / `pending` / none shows a green / red / amber / grey PR dot,
   whatever its last local check says.
3. A run chip in Running now and Last runs has `title` `<Stage> · #<id> <title>` (escaped).
4. A lane head draws one bar segment per story with its stage colour class.
5. The Board with no held story draws `On hold · 0`; the Checks page draws no Board filter row.
6. After merge with Done stories on 3 days draws 3 day columns side by side.
Visual-only items (kbd ink, panel above the column heads, segment size) are checked by screenshot against the targets,
not by CSS unit tests.

## Status

Spec agreed 27-11; tests next.

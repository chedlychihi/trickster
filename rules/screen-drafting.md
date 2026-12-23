# Screen drafting: the drafter's list

Read by whoever draws a screen or a part, and by whoever reads the drawing. Each line gets yes, no or not here. A no:
fix it or name it in the hand-off; on a built screen it is a proposal under its lens, no CHANGES alone. Stronger than a
line here: the target the user confirmed, `web-design`, the project's `docs/rules/taste.md` and its override of a
screen rule. The user's newer words win over an older taste line: name the line they break in the hand-off.

## Composition (named concepts)

First, before anything else. A no is a finding, however good the reasons: improve it, or tell the user with the picture.

| # | Check |
|---|---|
| 1 | **Chunking** (blocks, not fields): is a row two or three blocks, each a pair or trio that belongs together (a title over its reason, a state over its time)? |
| 2 | **Proximity** (nothing alone): does no single small text stand by itself in empty space? |
| 3 | **Alignment** (shared lines): do all blocks keep the same edges and baselines from row to row, and does what opens under a row start on the row's own edges? |
| 4 | **Focal point** (one lead): does one thing lead and one support, with the rest quiet and still readable? |
| 5 | **Graceful degradation** (no hole): does a block close up when a piece is missing, and when something was taken away, does its place do something now? |
| 6 | **Component consistency** (same block, same look): does a part look the same everywhere it is used, or is it a named variant with a reason? |
| 7 | **Visual hierarchy** (levels): do section, row and detail each have their own form, by place, space and quiet type; does a parent never look like its child; can the sections still be counted at a quarter of the size? |
| 8 | **Stable disclosure** (open and closed): does a header look the same in both, without repeating its first row when open? |
| 9 | **Legibility** (text strength): is the font really loaded, and is supporting text large, strong and light enough beside a real product? |

## Parts that show (named concepts)

Every part. Both lists together: at most 12 lines, a new line replaces an old one.

| # | Check |
|---|---|
| 1 | **Visibility of system status**: does the drawing show, where the user acted, that an action is running, and then what it changed? |
| 5 | **Error recovery**: does each error say in words what is wrong and what to do next? |
| 9 | **Recognition over recall**: does what the user needs for a choice stand beside it, not on another screen? |
| 11 | **Front-loading**: do headings, row titles and links begin with the words that tell them apart, never only "more" or "here"? |

## Parts with forms or actions (named concepts)

Only where the user types, chooses or acts.

| # | Check |
|---|---|
| 2 | **User control**: does every window and every flow of several steps have a labelled way out that changes nothing? |
| 3 | **Error prevention**: can an action that deletes, pays or commits be undone, or is it checked or confirmed first? |
| 4 | **Constraints and defaults**: where only some values are valid, does the user choose instead of type, with a sensible one already set? |
| 6 | **Inline validation**: does a form's error stand beside its field, and not before the user is done with it? |
| 7 | **Labels and instructions**: does each field show its name and the format it wants before the user types? |
| 8 | **Redundant entry**: is nothing asked that the user already gave in this flow, unless for safety or no longer true? |
| 10 | **Action consistency**: does the same action have the same word and kind of control as on the product's other screens? |

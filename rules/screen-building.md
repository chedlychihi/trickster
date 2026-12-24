# Screen building: the builder's list

Read by whoever builds a screen. Answer each line for your screen: yes, no or not here; a no is fixed or named in the
hand-off. On a built screen a reviewer's no is a proposal under its lens, never CHANGES by itself. The confirmed
target, rule `web-design`, the project's `docs/rules/taste.md` and its own override of a screen rule win over a line
here. A spec with `## Colours`, `## Motion` or `## Type`: build it as rules `colour-system`, `motion-system` and
`screen-look` say.

## The list (named concepts)

At most 12 lines: a new one takes the place of an old one. A line a script can check leaves the list.

| # | Check |
|---|---|
| 1 | **Minimum content size**: can a flex or grid child with a very long word shrink (`min-width: 0`, `minmax(0, 1fr)`) instead of pushing the page wider? |
| 2 | **Wrapping**: does a row of buttons, tags or fields go to a second line when room is short? |
| 3 | **Content sets the size**: can a box grow when its text gets longer (a `min-` size, not a hard one)? Sizes that `web-design` fixes stay. |
| 4 | **Reflow**: at 320 px wide, is everything still there and read by scrolling in one direction only, tables, maps and toolbars aside? |
| 5 | **Shared column tracks**: do rows that read as a table take their columns from one parent (a table, or `subgrid`), not each its own? |
| 6 | **Layout shift**: is room kept for what loads late: `width` and `height` on images, a placeholder of the expected size for data? |
| 7 | **Late content**: does new content arrive in kept room or on the user's click, never pushing down what they are reading? |
| 8 | **Scrollbar gutter**: does an area that can start to scroll keep room for its bar (`scrollbar-gutter: stable`)? |
| 9 | **Scroll chaining**: does the page behind a window or menu stay still when its list reaches the end (`overscroll-behavior: contain`)? |
| 10 | **Focus management**: does a modal window take the focus, keep Tab inside, close on Escape and give the focus back to what opened it? |
| 11 | **Focus not obscured**: is it true that no sticky bar or panel hides the focused element entirely? |
| 12 | **Status messages**: is a result shown without moving the focus also announced, by its role (`role="status"`)? |

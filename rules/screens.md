# Screens: what to do before drawing or building one

Read by every agent that changes a screen file (`ui.files`, rule `feature-spec`).

## Before a screen

1. Follow rule `web-design` (`trickster rule rule:web-design`) and rule `visual-templates`
   (`trickster rule rule:visual-templates`), and start from the approved screen of its kind.
2. Read `docs/rules/taste.md` when it exists: the owner's picks win; rule `ux-references` has the patterns of its kind.
3. Whoever draws answers rule `screen-drafting`, whoever builds answers rule `screen-building`; a screen starts from the list of parts (rule `screen-look`), its parts are drawn alone first (rule `component-sheet`).
   are drawn alone first (rule `component-sheet`).
4. Draw first, sections and never a full page, and look at the drawing (`trickster shot`; `--steps <file.json>` clicks or presses keys first), then build; the built screen is shot and compared with it.
5. States, accessibility and the banned list of `web-design` hold for the built screen, not only the drawing.
6. A screen's spec carries its feature keep-list: every feature the screen has today, each kept, moved or dropped;
   a drop names its reason and the owner sees it before the build.

## Load it on screen files

A project adds `.claude/rules/screens.md` so Claude Code loads this rule when a screen file is read: its frontmatter
`paths:` lists the project's `ui.files` globs, and its one body line reads `trickster rule rule:screens`.

```
---
paths:
  - "src/pages/**"
---
Read `trickster rule rule:screens` before changing a screen.
```

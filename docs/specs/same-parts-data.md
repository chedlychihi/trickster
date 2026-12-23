<!-- template: spec -->
# What exists, and the texts that change, for docs/specs/same-parts.md

## Spec values

None of its own: a "value" below is a Spec value of `docs/specs/same-parts.md`.

What exists and stays:

| Wish | Exists as | Gap this story closes |
|---|---|---|
| One list of parts, the base look | here only: `docs/rules/dashboard-look.md` | no other project has the form |
| Parts drawn alone, in all data cases | rule `component-sheet`, `Components:` | the entry does not say whether the part is new |
| Real products before a drawing | step 3 of `ux-draw`, the area's section in `ux-references` | it does not lead to different ideas |
| The built screen is read | `ux-built` (#1181) | it reads against a whole picture |
| "When does it let you down?" | the screen brief, at a redraw | nobody asks after real use |

The Texts table:

| Says today | Becomes | Where |
|---|---|---|
| drawn once, one drawing, or two choices | value 3 | `skills/feature-build/SKILL.md`, `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-round.md`, `agents/ux-reviewer.md`, `rules/feature-spec.md`, `rules/collaborating.md`, `rules/visual-templates.md` ("2 good choices, never 3"), `docs/rules/taste.md` (29-11, the same) |
| a whole target picture | value 5 | the first five above, `rules/visual-templates.md`, `skills/orchestrate/ux-read.md`, `skills/orchestrate/ux-built.md`, `rules/component-sheet.md`, `rules/screens.md`, `rules/web-design.md` ("A redesign"), `docs/rules/team-playbook.md`, `agents/builder.md`, `agents/card-reviewer.md` |
| the runs `Parts:` and `Screen:` | the run order of value 5 | `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-round.md`, `agents/ux-reviewer.md` |
| "draw it at once" makes a big change `Way: short` | it skips the looks, never the sections; the way stays `long`, so the note is asked | `rules/component-sheet.md` line 15 |
| only parts so far: put them together once | each section alone, then the sheets side by side; no page is put together | `skills/orchestrate/ux-read.md` line 6 |
| every value of the picture or its page is measured | what the sheet, the note and the list each decide (value 5) | `rules/feature-spec.md` "Screen comparison", `agents/builder.md` step 4b, `agents/ux-reviewer.md` line 22, `skills/orchestrate/ux-draw.md` ("The builder gets"), `skills/orchestrate/job-card.md` line 35 |
| no section only, 2-3 products, 6 months | value 4 | `skills/ux-research/SKILL.md`, `rules/ux-references.md`, `docs/rules/ux-references.md` |
| no target: the ux-reviewer draws it, the pick confirmed in Targets | the looks and the pick, then the sections in Targets | `skills/orchestrate/list.md` lines 39-40 |
| copy the nearest confirmed drawing, compare with `dash-35.png` | research and looks, then sections from the list | `docs/rules/dashboard-look.md` lines 66-76 |
| the list | the project's file of rule `screen-look` | `docs/rules/dashboard-look.md` (first lines) |
| a screen story is seen late | anything the user sees is a screen story, named so at the first message about it; filing a story asks "does the user see this?" (a menu section too) | `skills/orchestrate/list.md`, `rules/collaborating.md` |
| a last read, or `Confirm:`, after the improvement | rounds are fixed: draft, one critique by another agent, one improvement checked by the improver against the critique's list, then the user | `ux-round.md`, `ux-read.md`, `agents/ux-reviewer.md` (changed with this spec) |
| replaced, one line on top | the old text stays | `docs/specs/design-way.md`, `docs/specs/ux-round.md`, `docs/specs/design-polish.md` |

- `rules/component-sheet.md` line 29 says "from one drawing to the next": it becomes "from one section draft to the next".
- History, not changed: `screen-targets.md`, `screen-targets-values.md`, `draft-way.md`.

## Build lines of part C from the night of 23-12

- The researcher's guard (`scripts/hooks/references-write.js`) accepts `docs/references/<name>.md` in any worktree of the repository.
- The draft read gate takes `Draft read: ux-reviewer <dd-mm> at <sha>, improved at <sha>`: `at` is the critique's commit, `improved at` comes after it and holds every picture as at the head.

## Test plan

Journey same-parts, more: 6. a researcher writes a reference in a worktree → passes; another path or repository → refused (`test/unit/references.test.js`)
7. pictures changed by the improvement, the line names both commits → agreed; changed again, or no real critique commit → refused (`test/story/draft-read-gate.test.js`)

Texts (`test/docs/same-parts-texts.test.js`): the files of the Texts table (not its "replaced" row) and the two hook texts hold none of: "drawn once", "draw the screen once", "one drawing", "never 2-3 options", "never 3", "`Screen:`"; `ux-draw.md` names the runs of value 5 in that order; `ux-read.md` says no page is put together; `ux-built.md` has the three steps section, note, between, in that order; each look names product and pattern; the draft read compares new parts with the list; at night the pick waits

**Old tests**: `test/story/`: `ready-check`, `draft-read-gate`, `phase4-orchestration`, `drift-lines`, `ux-round-texts` (asks for "drawn once"); `test/docs/`: `draft-way-texts`, `design-before-drawing`, `ui-rules`, `phase4b-docs`, `phase4b-docs-targets`

The journeys: `docs/specs/same-parts.md`.

## Status

- 23-12: split off, the main file was over its size.

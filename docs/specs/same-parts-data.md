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
| a screen story is seen late | a story that changes how a page looks or what stands on it (a menu section too) is called a screen story in the first message about it; text only, no script. Not for `Words:` specs or projects without `ui.files` | `skills/orchestrate/list.md`, `rules/collaborating.md` |
| a last read, or `Confirm:`, after the improvement | rounds are fixed: draft, one critique by another agent, one improvement checked by the improver against the critique's list, then the user | `ux-round.md`, `ux-read.md`, `agents/ux-reviewer.md` (changed with this spec) |
| no drawing without a draft read, "a single part or a correction too" (`ux-round.md` step 5); a correction is "read again" (`ux-draw.md`) | ", a single part or a correction too" and "read again" are deleted: a correction the user asked for gets no new read | `skills/orchestrate/ux-round.md`, `skills/orchestrate/ux-draw.md` |
| replaced, one line on top | the old text stays | `docs/specs/design-way.md`, `docs/specs/ux-round.md`, `docs/specs/design-polish.md` |

- `rules/component-sheet.md` line 29 says "from one drawing to the next": it becomes "from one section draft to the next".
- History, not changed: `screen-targets.md`, `screen-targets-values.md`, `draft-way.md`.

## Build lines of part C from the night of 23-12

- The researcher's guard (`scripts/hooks/references-write.js`) accepts `docs/references/<name>.md` in any worktree of the repository.
- The draft read gate takes `Draft read: ux-reviewer <dd-mm> at <sha>, improved at <sha>`: `at` is the critique's commit, `improved at` comes after it and holds every picture as at the head. With `improved at`, the line counts when `at` is the newest verdict's commit or a later one. `at` must hold at least one of the pictures, in any content. The refusal text names the new form. A correction the user asked for is drawn and self-checked without a new read; `improved at` then names its commit.

## Test plan

Journey same-parts, more: 6. a researcher writes a reference in a worktree → passes; another path or repository → refused (`test/unit/references.test.js`)
7. pictures changed by the improvement, the line names both commits → agreed; changed again, no real critique commit, or an `at` without any picture → refused; a correction after the read, named by `improved at` → agreed (`test/story/draft-read-gate.test.js`)

Texts (`test/docs/same-parts-texts.test.js`): `ux-draw.md` names the runs of value 5 in that order; `ux-read.md` says no page is put together; `ux-built.md` has the three steps section, note, between, in that order; the draft read compares new parts with the list; at night the pick waits; a screen story is named in the first message. The old phrases are searched once by the builder and by the card-reviewer, no test.

**Old tests**: `test/story/`: `ready-check`, `draft-read-gate`, `phase4-orchestration`, `drift-lines`, `ux-round-texts` (asks for "drawn once"); `test/docs/`: `draft-way-texts`, `design-before-drawing`, `ui-rules`, `phase4b-docs`, `phase4b-docs-targets`

The journeys: `docs/specs/same-parts.md`.

## Status

- 23-12: split off, the main file was over its size.

<!-- template: spec -->
# Faults in a drawing are found before the critic (part of the same-parts spec)

Belongs to `docs/specs/same-parts.md` (#1187): its part D. Concept: **shift left**, find a fault at the earliest step that can see it.
Targets: none (no screen change).

## Why
Faults the critic found on 23-12, each after a full drawing run and a read of 130,000 to 200,000 tokens:

| Fault | Could have been seen |
|---|---|
| Two failed agents hid the one that ran late | before drawing: nobody listed "two at once" |
| "35 of 36 passed" above day lines that add up to 13 | while drawing: nobody added up |
| A header cut off at "since Tuesday" | by the script, before the read |
| The fix of that header pushed the bars out of line | by the script, after the fix |

## What exists and stays
| Step | Exists as | Gap |
|---|---|---|
| Data cases | `## Content` (counts, longest text, how often empty), `States:` | cases that meet are not asked; no list says which sheet shows which case |
| The drafter's own check | rule `screen-drafting`, yes / no / not here | the four lenses are only the critic's; faults that come back have no place |
| The script | `trickster shot --breaks`, "runs on the drawing before its draft read" (`ux-round.md`) | nobody sees whether it ran; a shared part that was changed is not measured |
| Where a fault could have been caught | nothing | the same fault is found again on the next screen |

## Spec values
1. **Cases before drawing** (**edge cases**). `## Content` ends with the table "Cases to draw", written before the first sheet:

   | Case | Example | Sheet |
   |---|---|---|
   | nothing, one, usual, many | 0, 1, 4 and 30 agents | 1, 2 |
   | longest real text | the longest title in the list | 2 |
   | two at once | two failed and one late | 3 |
   | sums | a total and the rows it counts | 3 |
   | narrow | 375 px | 4 |

   - The five rows are always asked; a case that cannot happen says why instead of a sheet number. A screen adds its own rows.
   - One example world for all sheets: the same names, times and counts, so facts agree from sheet to sheet.
   - The draft read opens with this table: a row without a sheet or a reason is a finding.
2. **The drafter checks first** (**self-review**). Before the hand-in the drafter answers rule `screen-drafting`, the lenses Task, Look and Real content, and the table "Seen most often" (value 4).
   - A "no" is fixed, or named in the hand-in with its reason. The lens Better fit stays the critic's: nobody judges their own idea well.
   - It is an answer list in the hand-in, at most 10 lines, never a second drawing round.
3. **The script goes before the reader** (**automated check**).
   - The drafter runs `trickster shot --breaks` on every sheet's page and writes under the sheets `Breaks: 0, notes: 2 (<each answered>)`.
   - The draft read runs it again as its first act. A `break:` line ends the read there, `CHANGES`, with only the script's lines: no picture is read for a fault a script sees. Such a stop does not count as one of the two reads.
   - After an improvement it runs on every changed sheet, with `--known`.
   - New kind `changed part`: elements of one page with the same `data-part="<name>"` have the same type size, weight, corner and inner space. One that differs is a `break:`; with `data-variant="<why>"` it is a `note:`. A page without `data-part` prints nothing new.
4. **Every finding says where it could have been caught** (**root cause**). One word at its end: `brief`, `drawing`, `script` or `critic` (only a fresh reader could see it).
   - The line in `## Critique` counts them: `Caught earlier by: brief 2, drawing 1, script 1, critic 3`.
   - A finding that is not `critic` and was seen on an earlier screen too becomes one line of "Seen most often" in rule `screen-drafting`, by the playbook loop (`retro log --signal correction --subject <concept>`), or a kind of `--breaks` when a script can see it.
   - "Seen most often" holds at most 5 lines, each a named concept as a question. A new one replaces the line not seen for the longest time. A project's own lines stand in its override.
   - It starts with: does something hide a second fault; do totals match their rows; does each header fit at the narrow width; did the last fix move an edge; does every button have a target in each state?
5. **What it must give.** The first five screens after the merge: findings that are not `critic` go down from screen to screen, and no screen needs more tokens than before. If not, value 2 goes first: it is the part that costs each time.

## Touches
**Files and callers**: `scripts/lib/shot-breaks.js` (the kind `changed part`)
**Texts**: `rules/screen-drafting.md` ("Seen most often"), `rules/component-sheet.md` (`data-part`), `skills/orchestrate/ux-draw.md`, `ux-read.md`, `ux-round.md`, `agents/ux-reviewer.md`
**Build items**: 3 (the kind, the rules, the way's texts)
**Route**: risky (review texts)
**Lanes**: story, docs

**Reuse**: `--breaks` and its judge, `## Content`, rule `screen-drafting`, the four lenses, the playbook loop. New: one kind, one table, one word a finding.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A gate that refuses a drawing without the case table | the draft read sees it; a gate reads words, not cases |
| A second reader for small faults | costs what this story saves |
| Scores | taken out in #1187 |

## Design probe
Uncovered: a drawing without a page (a hand-made picture) has no script check; the read says so and goes on.
Wins: a fault costs a line or a command, not a read. Cost: one table and one answer list a screen.
Changeability: a new case is a row, a new fault a line.

## Test plan
Unit (`test/unit/shot-breaks.test.js`, more cases):
  1. Two elements of one part, one with another type size, corner or inner space → `break: changed part` with the part's name
  2. The same with `data-variant` → `note:`; equal ones, a part that stands once, no `data-part` → nothing
  3. A part name with control characters → cleaned and cut
Texts (`test/docs/early-findings-texts.test.js`): `ux-draw.md` asks for "Cases to draw" with the five rows; `ux-read.md` runs the script first and stops at a `break:`; `screen-drafting` has "Seen most often" with at most 5 lines; each finding ends with one of the four words

## Status
- 23-12: the user agreed to the four steps ("Yes, all four"). Next: the critic, then ready together with the main spec.

## Critique

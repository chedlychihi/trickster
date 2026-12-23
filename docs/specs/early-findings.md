<!-- template: spec -->
# Faults in a drawing are found before the critic (part of the same-parts spec)

Belongs to `docs/specs/same-parts.md` (#1187): its part D. Concept: **shift left**, find a fault at the earliest step that can see it.
Targets: none (no screen change).

## Why
Faults the critic found on 23-12, each after a full drawing run and a paid read:

| Fault | Could have been seen |
|---|---|
| Two failed agents hid the one that ran late | before drawing: nobody listed "two at once" |
| "35 of 36 passed" above day lines that add up to 13 | while drawing: nobody added up |
| A header cut off at "since Tuesday" | by the script, before the read (tried on the real drawing: it finds it) |
| The fix of that header pushed the bars out of line | while drawing: the script does not see it (tried) |

## What exists and stays
| Step | Exists as | Gap |
|---|---|---|
| Data cases | `component-sheet`, row "Any data"; `## Content` and `States:` (long way) | "two at once" and "sums" are not asked; nothing says which sheet shows which case |
| The drafter's own check | rule `screen-drafting`, answered in the drawing run (`ux-draw.md` step 4) | the lenses are only the critic's; the answers are not written down |
| The script | `trickster shot --breaks`, run before the draft read (`ux-round.md` step 4) | nobody sees whether it ran; one width only |
| Where a fault could have been caught | nothing | the same fault is found again on the next screen |

## Spec values
1. **Cases before drawing** (**edge cases**). The row "Any data" gets two more cases: two at once (two failed and one late), sums (a total and the rows it counts).
   - `Way: long`: `## Content` ends with one table, case | example | sheet, written before the first sheet. A case that cannot happen says why instead of a sheet.
   - `Way: short`: no table. One line under the sheet names the cases the change touches.
   - One example world for all sheets: the same names, times and counts.
   - The draft read opens with the table or the line: a case without a sheet or a reason is a finding.
2. **The drafter checks first** (**self-review**). Before the hand-in the drafter answers rule `screen-drafting` and the lenses Task, Look and Real content (`ux-draw.md` points to "The four lenses" in `ux-read.md`, no copy).
   - All are answered; written is only each "no" and what was done about it, at most 10 lines in the hand-in. Never a second drawing round.
   - The lens Better fit stays the critic's: nobody judges their own idea well.
3. **The script goes before the reader** (**automated check**). In step 4 of `ux-round.md` the main conversation runs `trickster shot --breaks` on each sheet's page, at 1280 px and at the narrow width.
   - Each `break:` is fixed, or carries the existing `data-intended="<why>"` (a title that may end in an ellipsis). No reader starts while one stands open.
   - The proof is one line, under the sheets and in the read's brief: `Breaks: 0 at 1280 and 375, notes 2 (<each answered>)`. A read without that line says so as its first finding.
   - After an improvement: every changed sheet again, without `--known`, which would hide a break that was not fixed.
   - New note `changed part`: elements of one page with the same `data-part="<name>"` and the same state (selected, narrow and compact are states, named in the same word: `row selected`) differ in type size, weight, corner or inner space, on themselves or on a direct child. Always a `note:`, never a stop. First word = part, the rest = state. The builder runs `trickster shot --breaks` once on a page with two different `data-part="row"` and puts the output line in the hand-off.
   - The script does not compare one sheet with another, and does not see a bar out of line in a small group: both stay with the drafter and the reader.
4. **Every finding says where it could have been caught** (**root cause**). One word at its end: `brief`, `drawing`, `script` or `critic` (only a fresh reader could see it).
   - The line in `## Critique` counts them: `Caught earlier by: brief 2, drawing 1, script 1, critic 3`.
   - A concept found on two screens goes the way of #982 (a name seen in two stories is offered as a rule line at Batch done). No second list here. Until #982 is merged, the main conversation compares the count with the last screen's `## Critique` when it writes the `Draft read:` line, and proposes the line in that story's PR.
   - The new line sharpens the line of its concept in `screen-drafting`, or goes into the project's `docs/rules/taste.md`. The rule's length limit stays.
5. **What it must give** (**success measure**). For the first five screens after the merge the main conversation writes the tokens of drawing and reads, and the count line, into `## Critique`. The fifth one's return report compares them with #1186.
   - Wanted: fewer findings in all, no more tokens. Findings in all are counted, so the word `critic` cannot hide one.
   - Not reached: value 2 goes first, it costs each time.

## Touches
**Files and callers**: `scripts/lib/shot-breaks.js` (the note `changed part`)
**Texts**: `rules/component-sheet.md` ("Any data", `data-part`), `skills/orchestrate/ux-draw.md`, `ux-read.md`, `ux-round.md`, `agents/ux-reviewer.md`
**Build items**: 3 (the note, the rule, the way's texts)
**Route**: risky (review texts)
**Lanes**: story, docs, unit
**Order**: after part C, by the same builder: both change the `ux-*.md` files. One trial for C and D: old and new draft-read text on 3 logged drawings.

**Reuse**: `--breaks` and its judge, `data-intended`, `## Content`, "Any data", rule `screen-drafting`, the four lenses, #982. New: one note, two cases, one word a finding.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The reader runs the script and stops the read | each stop pays for a new agent; the read has no verdict for it |
| A list "Seen most often" in the rule | #982 owns the way back; the rule is full |
| `changed part` as a stop, or across sheets | flags right differences; across sheets needs several pages in one run |
| A gate that refuses a drawing without the cases | the draft read sees it; a gate reads words, not cases |
| A second reader for small faults | costs what this story saves |

## Design probe
Uncovered: a drawing without a page (a hand-made picture) has no script check; the line says so and the read goes on.
Wins: a fault costs a line or a command, not a read. Cost: one table and at most ten lines a screen.
Changeability: a new case is a word in a row.

## Test plan
Unit (`test/unit/shot-breaks.test.js`, more cases):
  1. Two elements of one part and state, one with another type size, corner or inner space, or on a direct child → `note: changed part` with the part's name, never a `break:`
  2. Equal ones, another state, a part that stands once, no `data-part` → nothing
  3. A part name with control characters → cleaned and cut
Texts (`test/docs/early-findings-texts.test.js`): "Any data" has "two at once" and "sums"; `ux-draw.md` asks for the written "no" answers and points to the lenses; `ux-round.md` starts no reader with an open `break:` and names the `Breaks:` line; `ux-read.md` ends each finding with one of the four words
**Old tests**: `test/docs/ui-rules.test.js` (bold concepts each file may hold, the list limit): new concepts join its list, the limit stays.

## Status
- 23-12: the user agreed to the four steps ("Yes, all four"); the critic's findings are in. Next: ready together with the main spec.

## Critique
Critic: spec-reviewer 23-12 at d9137810f543c9669c65e2a05edf5aec1544cae3, 8 findings, all taken
- 1: the main conversation runs the script and starts no reader; the reader's stop is gone → value 3.
- 2: the Why row corrected; two widths, `data-intended`, no `--known` on a redraw → Why, value 3.
- 3: the way back is #982; until then a compare by hand → value 4.
- 4: no list "Seen most often"; project lines go into `taste.md` → value 4.
- 5: `changed part` is a note, by state, with direct children; sheets are not compared → value 3.
- 6: only each "no" is written; a pointer to the lenses → value 2.
- 7: two cases join "Any data"; the short way has one line → value 1.
- 8: unit lane, old tests, order, one trial, who measures → Touches, Test plan, value 5.

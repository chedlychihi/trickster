<!-- template: spec -->
# Two lists by role: the starting set for whoever draws and whoever builds a screen (part of the design polish spec)

Belongs to `docs/specs/design-polish.md`, Spec value 10. The build copies the two lists below into their rule files, without the Source column.
Read 22-12: every line comes from a source opened that day, in our own words. A line without a source does not go in.

## Spec values

### Where they live

| | Drafter | Builder |
|---|---|---|
| File | `rules/screen-drafting.md` (new) | `rules/screen-building.md` (new) |
| Pointer | `agents/ux-reviewer.md`, its line of rules to read first | `agents/builder.md`, the screen change line of step 1; Codex: in the prompt |
| Tokens a start (4 characters each) | about 380 | about 430; 0 for a job without a screen |
| Never reads | the builder's list | the drafter's list |

- The main conversation reads no agent file: when it does the job itself, one line in `rules/screens.md` says which file goes with drawing and which with building. The drawing step in `skills/orchestrate/ux-round.md` names the drafting list for whoever draws.
- A Codex job of kind `screen` (`kindOf`, `scripts/codex/kinds.js`) gets the builder's list in its prompt; any other Codex job gets nothing extra. By default Codex takes no screen (`codexNever`); a project can allow it.
  - Where: `rules("codex", …)` in `scripts/story/card-rules.js`, after the text of `codex-prompt-rules`. The file comes from the same `resolve`, as `rule` `screen-building`: the project's override, else the verified core copy.
  - `run` in `scripts/codex/jobs.js` holds the card, so it passes the kind. `trickster story card rules codex` has no card and prints what it prints today.
- The test-writer reads neither: it tests what the spec says.

| Option | Why (not) |
|---|---|
| **Two rule files (recommended)** | `trickster rule` prints a whole file, so one file a role is the only way each reads its own; a project can override one without the other |
| A section each in `web-design.md` | every reader pays for both lists; at 5.4 KB the file would pass its 6 KB limit |
| Inside the agent files | `builder.md` stands at 39 of 40 lines, and every job would pay |

### Both files open with

> Answer each line for your screen: yes, no or not here; a no is fixed or named in the hand-off. On a built screen a reviewer's no is a proposal under its lens, never CHANGES by itself. The confirmed target, `web-design.md`, the project's `docs/rules/taste.md` and its own override of a screen rule win over a line here.

### Composition: 9 lines, first in the drafter's file

Learned on the board trial of 22-12, from the owner's remarks and pictures of real products; no outside source.

| # | Check |
|---|---|
| 1 | **Chunking** (blocks, not fields): is a row two or three blocks, each a pair or trio that belongs together (a title over its reason, a state over its time)? |
| 2 | **Proximity** (nothing alone): does no single small text stand by itself in empty space? |
| 3 | **Alignment** (shared lines): do all blocks keep the same edges and baselines from row to row, and does what opens under a row start on the row's own edges? |
| 4 | **Focal point** (one lead): does one thing lead and one support, with the rest quiet and still readable? |
| 5 | **Graceful degradation** (no hole): does a block close up when a piece is missing, and when something was taken away, does its place do something now? |
| 6 | **Component consistency** (same block, same look): does a part look the same everywhere it is used, or is it a named variant with a reason? |
| 7 | **Visual hierarchy** (levels): do section, row and detail each have their own form, by place, space and quiet type; does a parent never look like its child; can the sections still be counted at 25 percent size? |
| 8 | **Stable disclosure** (open and closed): does a header look the same in both, without repeating its first row when open? |
| 9 | **Legibility** (text strength): is the font really loaded, and is supporting text large, strong and light enough beside a real product? |

### Drafter: 11 lines

| # | Check | Source |
|---|---|---|
| 1 | **Visibility of system status**: does the drawing show, where the user acted, that an action is running, and then what it changed? | H1 |
| 2 | **User control**: does every window and every flow of several steps have a labelled way out that changes nothing? | H3 |
| 3 | **Error prevention**: can an action that deletes, pays or commits be undone, or is it checked or confirmed first? | H5, W 3.3.4 |
| 4 | **Constraints and defaults**: where only some values are valid, does the user choose instead of type, with a sensible one already set? | H5 |
| 5 | **Error recovery**: does each error say in words what is wrong and what to do next? | H9, W 3.3.1, W 3.3.3 |
| 6 | **Inline validation**: does a form's error stand beside its field, and not before the user is done with it? | F1, F3, F7 |
| 7 | **Labels and instructions**: does each field show its name and the format it wants before the user types? | W 3.3.2 |
| 8 | **Redundant entry**: is nothing asked that the user already gave in this flow, unless for safety or no longer true? | W 3.3.7 |
| 9 | **Recognition over recall**: does what the user needs for a choice stand beside it, not on another screen? | H6 |
| 10 | **Action consistency**: does the same action have the same word and kind of control as on the product's other screens? | H4 |
| 11 | **Front-loading**: do headings, row titles and links begin with the words that tell them apart, never only "more" or "here"? | R3, R6 |

### Builder: 12 lines

| # | Check | Source |
|---|---|---|
| 1 | **Minimum content size**: can a flex or grid child with a very long word shrink (`min-width: 0`, `minmax(0, 1fr)`) instead of pushing the page wider? | D |
| 2 | **Wrapping**: does a row of buttons, tags or fields go to a second line when room is short? | D |
| 3 | **Content sets the size**: can a box grow when its text gets longer (a `min-` size, not a hard one)? Sizes that `web-design` fixes stay. | D |
| 4 | **Reflow**: at 320 px wide, is everything still there and read by scrolling in one direction only, tables, maps and toolbars aside? | W 1.4.10 |
| 5 | **Shared column tracks**: do rows that read as a table take their columns from one parent (a table, or `subgrid`), not each its own? | G |
| 6 | **Layout shift**: is room kept for what loads late: `width` and `height` on images, a placeholder of the expected size for data? | C |
| 7 | **Late content**: does new content arrive in kept room or on the user's click, never pushing down what they are reading? | C |
| 8 | **Scrollbar gutter**: does an area that can start to scroll keep room for its bar (`scrollbar-gutter: stable`)? | D |
| 9 | **Scroll chaining**: does the page behind a window or menu stay still when its list reaches the end (`overscroll-behavior: contain`)? | D |
| 10 | **Focus management**: does a modal window take the focus, keep Tab inside, close on Escape and give the focus back to what opened it? | A |
| 11 | **Focus not obscured**: is it true that no sticky bar or panel hides the focused element entirely? | W 2.4.11 |
| 12 | **Status messages**: is a result shown without moving the focus also announced, by its role (`role="status"`)? | W 4.1.3 |

### Sources

Eight, all opened 22-12. A number after a letter is the source's own point.

| Key | Source |
|---|---|
| H | Nielsen Norman Group, 10 usability heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/ |
| F | Nielsen Norman Group, errors in forms: https://www.nngroup.com/articles/errors-forms-design-guidelines/ |
| R | Nielsen Norman Group, the F-shaped reading pattern: https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/ |
| W | W3C WAI, WCAG 2.2 quick reference: https://www.w3.org/WAI/WCAG22/quickref/ |
| A | W3C WAI, modal dialog pattern: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/ |
| C | web.dev, optimize layout shift: https://web.dev/articles/optimize-cls |
| G | MDN, subgrid: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout/Subgrid |
| D | Ahmad Shadeed, defensive CSS: https://ishadeed.com/article/defensive-css/ (the article says it is no longer updated and points to defensivecss.dev) |

### Dropped: said elsewhere

| Line | Already in |
|---|---|
| The user's words, no jargon; only what is needed; the most important first | `web-design.md`, What a page says |
| Related things grouped in a frame | `web-design.md`, cards; `visual-templates.md` |
| Contrast, visible focus ring, all by keyboard (also a scroll area), colour never alone, target size, reduced motion | `web-design.md`, States |
| Empty, loading and error states, long texts, many items drawn | `web-design.md`, States; lens "Real content"; Spec value 8 |
| Cut rows and texts, the browser's own scrollbar, scroll in scroll | Spec value 2 |
| No dead end, done quickly | lens "Task" |

Left out as changing little here: help pages, shortcuts for experts, web fonts, `transform` for motion.

### Beside its neighbours

- **Lessons** (story "Lessons reach builders", `docs/specs/lessons-reach-builders.md`): these files are the starting set and hold no lessons. What a project's own screens teach goes into its lessons file under the job kind `screen`. What every project would meet goes to the product by a PR: a good screen practice here, a mistake into rule `agent-traps` (value 8 there). Whether drafters get a project's lessons too is left to that story.
- **Limit**: 12 lines a list; past that a new line takes the place of an old one. A line a script can check leaves the list when the script has it.
- **Override**: `rule:screen-drafting` and `rule:screen-building` are replaced by name, like any rule.

## Test plan

In `docs/specs/design-polish.md`, line "Rules": each list at most 12 lines, named by its own agent file only; a Codex screen job's prompt has the builder's list (an override's text when there is one), a code job's has not.

## Status

- 22-12: drafted for the owner's idea of that day; the critic's 5 findings taken.

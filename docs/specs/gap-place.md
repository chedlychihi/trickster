<!-- template: spec -->
# Every workflow gap gets a place at once

Belongs to `role-quality.md`, part G. The concept: **triage at the source**.

Goal: the user, 24-12: "from now on trickster should decide to fix the gaps in the story or in the gaps list". Trickster picks the place itself and says so in one line.
Why: the rule exists (`team-playbook.md`, 21-12), but someone has to remember it. In the night of 23-12 the main conversation noted about 40 gaps (its own count) and filed only a few.

In short: every gap is on the gaps list at once. A story that has the same file **takes it along when its builder starts next**: for the build or for a fix round. So a gap never holds up a story, and a builder never misses one.

## Use cases
- Meets a gap while working on a story → value 1
- Is an agent that may not change stories → value 2
- Builds in a file that has a known gap → value 3
- Wants to know in the morning where the gaps went → value 5

## Spec values
1. **Filed at once, with its place.** `trickster story idea "<text>" --gap [--file <path>]…` works as today and prints one more line:

   | The gap's file | Line |
   |---|---|
   | named by a story above the line whose build has not started | `gap → <story title>, with its build` |
   | named by a story whose build runs or that is in review | `gap → <story title>, if it gets a fix round; else the gaps list` |
   | no file, or no story names it | `gap → gaps list` |

   - Only a file named word for word in the spec's Touches or on the card counts, no pattern such as `scripts/**`. More than one story: the highest in the list.
2. **An agent reports it, the hook files it.** A report may hold up to 3 lines `gap: <one sentence> [file, file]`, before `Processes left`.
   - The hand-back keeps them in a field of their own; they never change how `fact:` and `verdict:` lines are read. Read also for an agent without a story.
   - A fourth or an unreadable line is a finding in the log. The hook running twice files each once.
3. **A story takes its gaps when a builder is about to start**, never at another moment:
   - `trickster story card save` and the fix-round call of `trickster next` name the open gaps on this story's files, at most 3, with the one command that takes them (`trickster story put <gap> into <story>`, exists).
   - A taken gap is a checklist line and stands in the builder's brief. The builder names its commit, the main conversation ticks it. The card-reviewer counts it as asked for.
   - Not taken, or the story is approved before: it stays on the gaps list. Nothing is lost, nothing waits for it.
   - Taken but too big after all: `trickster story reopen <gap> "<why>"` puts it back on the list.
4. **The user is asked only when a gap changes something they agreed to** (a spec value, a setting, a screen): `gap?: <question> [files]` in a report, `--ask "<question>"` on the command. It goes to the gaps list with a line in Needs you; no story takes it before the answer.
5. **One line at the end**, in `trickster story recap` and `Line reached`: `Gaps: <n> found, <n> fixed, <n> taken by stories, <n> on the gaps list`, counted from the ideas marked `--gap` since the last recap. Fixed: its line is ticked, or its story merged. The ones on the list become one story there.
6. **The texts**: rule `agent-reports` gets the `gap:` line; `orchestrate/list.md` says that a workflow gap is placed without a yes; the line in `docs/rules/team-playbook.md` becomes one sentence that points to it. What stops the work now is fixed now, as rule `playbook-loop` says; that is no gap.

Loop: a report or the command opens it; a ticked line or the gaps story closes it; the `Gaps:` line shows what is left.

## Touches
`scripts/story/cli-inbox.js`, `scripts/story/inbox.js`, new `scripts/story/gap-place.js`, `scripts/story/fact-lines.js`, `scripts/hooks/agents-entry.js`, `scripts/hooks/agents-status.js`, `scripts/story/cards.js`, `scripts/story/steps-plan.js`, `scripts/story/next-start.js`, `scripts/story/recap.js`, `agents/builder.md`, `agents/card-reviewer.md`, `rules/agent-reports.md`, `skills/orchestrate/list.md`, `docs/rules/team-playbook.md`

Reuse: ideas marked `--gap` with their files, `story put`, `story reopen`, the checklist, the calls of `trickster next`. New: one small file that matches gaps with a story's files; no git and no GitHub call.
In flight: "A finished step starts the next one by itself" merges first (`agents-status.js`, `next-start.js`, `steps-plan.js`).

## Not included
- Finding a gap nobody reports.
- Gaps of a user's own product: only the workflow's.
- The same gap in other words: a person sees it on the list.

## Test plan
Journey gap-place (`test/story/gap-place.test.js`):
  1. A gap in a planned story's file → filed, the line names the story; `card save` names it; after `put` it stands in the builder's brief
  2. A gap reported during the review → the merge still runs, the gap is on the list; with CHANGES the fix-round call names it
  3. No file, a pattern, no story → `gaps list`; two stories → the higher one; a fourth gap on a story → not named
  4. A hand-back with 2 `gap:` lines and `fact: built` → all three recorded, once each when the hook runs twice; an agent without a story → its gap is on the list; a broken line → a finding
  5. A `gap?:` line → the gaps list and Needs you; the card does not name it
  6. The recap → the right four counts

## Status
- 24-12: the user's yes to the idea and to this story as its home, in a question round. Written again after the critic; waits for the user's yes to this text.
- Critic 24-12 at 3c687829, 8 findings: 1, 2 and 7 led to the new shape (a story takes gaps only at a builder's start, instead of lines pushed into a running build); 3 `put` and `reopen` instead of new steps; 4 hand-back field and place in the report; 5 no `scan`, only files named word for word; 6 the `gap?:` mark; 8 window, source and files of the last line.
- 24-12: tests first: 82ccc2e4 (part G).

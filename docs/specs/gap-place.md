<!-- template: spec -->
# Every workflow gap gets a place at once

Belongs to `role-quality.md`, part G. The concept: **triage at the source**.

Goal: the user, 24-12: "from now on trickster should decide to fix the gaps in the story or in the gaps list". Trickster picks the place itself and says so in one line.
Why: the rule exists (`team-playbook.md`, 21-12), but a person has to remember it. In the night of 23-12 the conversation noted about 40 gaps and filed only a few.

## Use cases
- Meets a gap while working on a story → value 1
- Is an agent that may not write to the list → value 2
- Meets a gap that stops the work → value 3
- Wants to know in the morning where the gaps went → value 4

## Spec values
1. **`trickster story idea "<text>" --gap [--file <path>]…` places itself**, the first row that fits:

   | The gap's files | Place |
   |---|---|
   | declared or changed by a story whose build runs, or that waits for its fix round | that story, as a checklist line `gap: <text>` |
   | declared by a story above the line, not yet building | that story, as a checklist line |
   | none, or no story has them | the gaps list, as today |

   - More than one story fits: the one highest in the list.
   - Always the gaps list: an approved story, one on its second review round, one that already took 3 gaps, and with `--later`. A gap never delays a story that is nearly done.
   - It prints one line: `gap → <story title> (#<id>)` or `gap → gaps list (#<id>)`, with the reason.
   - A wrong place is corrected with `story step drop <id>.<n>` and `--later`.
2. **An agent reports it, the hook files it.** A report may hold up to 3 lines `gap: <one sentence> [file, file]`. The agent-stop hook runs value 1 for each and puts the place into the log. No agent writes to the list.
   - The same words for the same files a second time: no new entry, a count on the first.
   - A refused or unreadable line is a finding in the log, never lost.
3. **What stops the work now is fixed now**, tests first, as rule `playbook-loop` says; it is no gap. Unchanged.
4. **One look at the end.** The return report, the recap and `Line reached` hold one line: `Gaps: <n> found, <n> fixed in stories, <n> on the gaps list`, with their titles. The gaps on the list are one story then, as today.
5. **The user is asked only when a gap changes something they agreed to**: a spec value, a setting, a screen. Then it goes to the gaps list with a question, whatever its files.
6. **The texts**: rule `agent-reports` gets the `gap:` line; `orchestrate/list.md` the table; the line in `docs/rules/team-playbook.md` becomes one sentence that points to it.

Loop: a report or the command opens it, a ticked line or the gaps story closes it, the `Gaps:` line shows what is left.

## Touches
`scripts/story/cli-inbox.js`, `scripts/story/inbox.js`, new `scripts/story/gap-place.js`, `scripts/story/fact-lines.js`, `scripts/hooks/agents-status.js`, `scripts/story/next-start.js`, `scripts/story/cli-status.js`, `rules/agent-reports.md`, `skills/orchestrate/list.md`, `docs/rules/team-playbook.md`

Reuse: `scan` in `overlap.js` (which story has a file), `story idea --gap --file`, checklist lines, `fact-lines.js`. New: one small file with the table.

## Not included
- Finding a gap nobody reports.
- Gaps of a user's own project: only the workflow's.

## Test plan
Journey gap-place (`test/story/gap-place.test.js`):
  1. A gap in a file of a building story → its checklist, one line printed
  2. A planned story → its checklist; two stories fit → the higher one
  3. No file, an approved story, a second round, a fourth gap, `--later` → the gaps list
  4. A report with 2 `gap:` lines → both placed by the hook, once each when the hook runs twice; a broken line → a finding
  5. The night's end → the `Gaps:` line with the right counts

## Status
- 24-12: the user's yes to the idea and to this story as its home, in a question round. This text waits for the critic, then for the user's yes.

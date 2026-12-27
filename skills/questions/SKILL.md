---
name: questions
description: "Answer what waits for you. Use when asked for a question round or what you need."
---

# Questions

Run on "/questions", "question round" or "what do you still need from me", and where orchestrate or a hook names this skill.

## Sources

| Source | Read |
|---|---|
| This conversation | questions asked and not answered |
| The list | `needs` and `waits` (the due holds) of `trickster story status --json`; never `story orchestrate` for this |

- The list only names the stories (a count, or a cut line): read `story show <id> --full` and `story log <id>` before you ask.
- A source that cannot be read is named, never taken as "none".
- Nothing open: the whole answer is `No questions left` (after a night run or Away: go on to what comes next).

## What to ask

- Order: what stops a running agent or a blocker, then merges and looks, holds, other needs lines and notes, proposals.
- Left out: answered ones, the same question twice, lines only an agent can act on (`low`, `red`).
- Outdated (merged, done, settled later in chat): do not ask; close it by its row below with the reason. Never a round-cap question or a look: those are always asked. Closing records what happened or what the user said, never your own pick (no `--still-true`, no `drop`).
- Question tool, up to 4 at a time, each standing alone, the recommended answer first; then the next 4.

## An answer closes its source, in the same turn

Each command is `trickster …`.

| Source | Closed by |
|---|---|
| Question step | `story answer <id>.<n> "<answer>"` |
| Round-cap question | the same, with only `more`, `accept`, `split` or `drop: <reason>`; each option says what it does (`accept` and `split` approve the build) |
| Other needs line | a decision log entry (a waiting first round: add `--first-round`), then `story set <id> --needs "<the lines left>"`, or `none` when none is left |
| Unclear point | `story tick`, `story step drop`, or `story points <id> --apply <file> --yes none`: the file answers every due point of the story, not only the asked one |
| Note | `story status need done <n>` |
| Hold | `story hold <id> --still-true` or `story resume <id>` |
| Proposals of a story | the user decides each, then `story log <id> --kind decision --source "answer <n>" "<what>"`: it closes the first n open ones, so n is the number you read |
| Merge | yes: the normal merge; not now: `story hold <id> "<answer>" --ask` |
| Open line of a merged story | `story tick <id>.<n> <commit>` or `story step drop <id>.<n> --why "<text>"`; a folded wish: `story reopen` |
| Look | show the pictures, `story look-shown <id>`, then their typed `Look OK #<id>`, never a tap; something off: their words as a decision, a fix round, the look stays open. `autoLook` on and the head approved by the picture check: no row, no `look-shown` (skill `ship-a-branch`), until a merge refuses with "(auto look did not apply: …)" |
| Chat only | the answer itself |

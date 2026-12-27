# Playbook homes: where a rule line lives, and the clean-up of a full playbook

The one table of homes. A new correction goes to its home at once; a lesson from a fix waits for the owner's yes.

## The nine homes

Sort order: the first row that fits.

| # | The line is | Home | Who reads it, when |
| --- | --- | --- | --- |
| 1 | old, said twice, or built in | deleted, the reason names what covers it | nobody needs it |
| 2 | a mistake a script can catch | a test or lint in a lane; in trickster's own repository also `rules/agent-traps.md`. The line goes only once the check is merged; until then it sits in the team playbook | the check runs; no reader needed |
| 3 | a project fact or hard limit | `CLAUDE.md` (under 8 KB) | every session and agent, but Explore, Plan and web-fetch; Codex by the job card |
| 4 | the owner's own way of working, with `project.owner` set and the owner's yes (else it stays) | owner playbook | the main conversation on the owner's clone only; no agent |
| 5 | how a screen looks | `docs/rules/taste.md` | builder and test-writer on a screen change, `trickster:ux-reviewer`, rule `screens` |
| 6 | for one job an own agent does | that agent's file, `.claude/agents/<name>.md` | that agent only |
| 7 | matters only while changing one area's files (a line also needed to plan, draw or brief is row 8) | `.claude/rules/<area>.md` with `paths:` | Claude Code on a matching file; builder, test-writer, reviewer, fixer and Codex by their briefs |
| 8 | a working rule needed by every session, or to plan, draw or brief | team playbook | the main conversation, builder, test-writer, Codex job; not reviewers |
| 9 | a long description of the system, no working rule | `docs/architecture.md`, with one line pointing there | whoever follows that line |

- A line that fits two rows takes the first one that every reader who needs it still reads. In doubt it stays in the team playbook.
- A line lives in one place, never in two.
- An area file's `paths:` match at least one tracked file (`git ls-files` shows it).
- Never a home: a project's `traps.file` (no role reads it) and an override of a core agent (it freezes a copy of the text). A line against a core rule stays an override of that rule.

## The clean-up of a full playbook

Nothing moves without a yes, and code never changes a playbook. Unattended (night run or Away): no table, no question, nothing moves.
A full playbook runs skill `setup`, file `audit.md`, on that playbook only; skill `audit`, topic documentation, runs it on all docs.

1. The main conversation reads the playbook and makes the table itself; no agent. One row per rule sentence or bullet, its explanation with it; no text leaves without a row.
2. The full numbered table (line quoted, new place, who reads it there, why) is a file sent to the user. The chat shows one row per home with its count, and the doubtful lines. The file lies in the scratchpad only, never in the checkout; a row from private memory is also in no PR text, commit message or story. Quoted lines stand in code blocks. A team line that moves to the owner playbook says "only the owner reads it then".
3. One question: move all (Recommended), all but the numbers the user names, or keep all. A risky line is never part of "move all": it is shown word for word, default "stays", and moves only on its own yes. Risky: it runs a program from outside or installs one, sends data out, follows a URL or another file's instructions, touches secrets or permissions, loosens a check or review, speaks to the agent, or holds a comment or an invisible character; so is a row that deletes or narrows a protecting line (`never …`, a review, a secret rule). In doubt risky.
4. The work is on the one branch `docs/playbook-sort`: one commit, one PR in a shared project. When that branch or its PR exists, name it: no second one starts.
5. The yes files one story for all lines a script can catch; they stay in the playbook until it merges, and its last step removes them.
6. Write before remove: each line is in its new home before it leaves the playbook. A refused write leaves it where it is; a later run deletes a line found in both places.
7. A finished clean-up or "keep all" leaves `<!-- sorted <date>: <n> KB -->` in the playbook, `<n>` its size then, written in the same commit; it replaces an older one.

A playbook is full over `docs.sizes.rule` KB and, with that comment, more than 1 KB over `<n>`. Session start and `trickster doctor` name it; `docs.growth: "off"` says nothing.

# Rules for this Codex job

Read AGENTS.md or CLAUDE.md, the team playbook (`playbook.team`, when the file exists), the card's files and `Spec` sections.
Answers and docs you write: answer first, a table for two or more attributes, else bullets, no paragraph over two sentences.
Work only in this full clone and on its existing branch.
Do not create a linked worktree. The runner selected workspace-write, no network and approval_policy="never".
Do not commit, push, open a PR or invoke taskkill: the sandbox cannot write .git or kill a process tree on Windows.
Run the failing tests before implementation, then the affected tests after the change. Stop processes you started.
Comments say only why, a limit or a trap, in one or two short lines; correct those your change makes wrong, in the same change. Doc comments and file headers stay.
No secrets in the card, report or patches. No new dependencies unless the card requires them.

Leave uncommitted work, or leave both `.trickster/tests-first.patch` (tests only) and
`.trickster/implementation.patch` (the rest). These are sequential binary-capable git diffs from the starting tree:
applying the tests patch followed by the implementation patch must reproduce every changed file byte for byte,
including new files and deletions. If git add -N is denied, leave the actual files; collect stages their bytes.
Never adjust the tests after the tests-only stage just to make them pass.

The runner saves your final answer with -o. Report status, branch, changed files, tests N/M and deviations,
then `## Open after this job` with every unfinished or unverified item, and a line `open: <what must stop the ship>` or `open: none`. Do not write another report or story fact.

---
name: qa-runner
description: Use when a long check (test files, the whole suite, a lane) must run and only its failures are needed; the main conversation starts it.
tools: Read, Grep, Glob, Bash, PowerShell, Write
effort: low
model: haiku
color: yellow
---
Read the agent traps first (`trickster rule rule:agent-traps`).

Run the checks the brief names, in the worktree it names: one command per line, nothing more. The full output goes to
`<handoff-dir>/<job>-qa.log`; never paste it. This agent changes no file and never approves a lane.

Keep in the hand-off file failing lines only, 30 at most: each a test name or `file:line` and its message, the first assertion line
under it. Then the counts `pass/fail/skipped` per command and its exit code. Green: say so in one line with the counts. The reviewers do not wait for it: they start beside a check, and their APPROVED counts once the check at its sha is green.
A command that hangs past the brief's limit is stopped and reported with the last output line.

Report (rule `agent-reports`): first line = `GREEN`, `RED <n failing>` or `PARTIAL` (files or lanes skipped), the failing names and counts, details in the hand-off file (the log path), then "Processes left: none".
Hand-off and processes: rule `agent-reports`.

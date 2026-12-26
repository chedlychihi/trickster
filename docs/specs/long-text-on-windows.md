<!-- template: spec v4 -->
Feature: A text of several lines is never cut silently on Windows (#1241)
Goal: a note or hand-off is saved whole, or the call is refused.
Concepts: problem silent truncation; design fail loudly; implementation pre-tool guard; code PreToolUse hook
What it is: A call that would save only a text's first line is refused and told which shell keeps every line.
Why: PowerShell runs `trickster` as `bin/trickster.cmd`, and `cmd.exe` cuts the command line at the first line break.
How it works for you: An agent's such call in PowerShell is refused, and it runs the same command in the Bash tool.
What changes: Notes and hand-offs written by agents keep all their lines.
Who: every Claude Code session on Windows.
Use case: an agent saves a note of several lines from the PowerShell tool.
Flow:
  1. An agent runs `trickster story note 7 "a<line break>b"` in PowerShell → refused: "Windows cuts this text at the first line break. Run it in the Bash tool."
Who can do what: every session, main or subagent, gets the same refusal.
Created / changed: nothing is saved by a refused call.
Ends / cleanup: none
Settings: none
Notifications: the refusal text only.
Reuse: extends `scripts/hooks/shell-traps.js` (`parse`, `head`, `gate`), already run by `shell-gates.js` for Bash and PowerShell.
Not included: the user's own terminal (no hook runs there); a `--file` option (none exists for `story note` or `story handoff`).
Open questions: 1. Also cover the user's own PowerShell? Recommended: no (see Alternatives).

## Use cases
- An agent wants its whole note saved when it writes from PowerShell -> Spec value 1
- A user types a note of several lines in an own PowerShell window -> Not included

## User journeys
First and daily:
- 1. An agent writes several lines in PowerShell 2. It is refused 3. It runs the command in Bash → test: cut text
Failure and recovery: the text reaches the call through a variable set elsewhere, so the hook cannot see it.
Another person or machine: none: same as First and daily above
Leaving and off: none: the guard creates nothing to remove

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | refuse the cut call | 2 |

## Spec values
1. A hand-off or note of several lines is saved whole, or refused; never only its first line.

## Touches
**Files and callers**:
- `scripts/hooks/shell-traps.js` `trapFor`, `gate`: one new blocking trap. `gate` passes `input.tool_name`. Caller: `shell-gates.js`. `parse` stays unchanged for its other importers.
- `rules/agent-traps.md`: one line for the trap.

**Gone or changed**: none: one refusal is added
**Old tests**: none; `test/unit/shell-traps.test.js` gains cases.
**Lanes**: not tried
**Build items**: 2
**In flight**: the map shows #1366 declaring `shell-traps.js`; whether it is open: not tried.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Refuse in the hook, point to Bash | chosen: smallest; Bash keeps every line (tried) |
| Ship `trickster.ps1` beside the `.cmd` | keeps the lines (tried with npm's own `.ps1`), but PowerShell then picks it first and a restricted execution policy stops every call |
| `--file <path>` on each text command | more code, and a forgotten flag still cuts silently |
| Refuse inside `trickster.cmd` | the text is cut before the script or node sees it |

## What was tried (26-12, this branch, temp project)
| Call | Saved |
|---|---|
| `bin/trickster.cmd`, from PowerShell and Git Bash | first line only; flags after the text are lost too |
| `npx`, `npx.cmd` with a local install | first line only; `npx.cmd` from Git Bash fails with `'C:\Program' is not recognized` |
| `bin/trickster` (sh) from Git Bash, `node bin/trickster.js` | all lines |

`npx` is not a way the README offers; the plugin's `bin` and the PATH shim (`trickster.cmd`) are.

## Design probe
Uncovered: the user's own PowerShell → Not included
General form: the trap covers every `trickster` command, not only notes and hand-offs.
Wins: no lost hand-off lines.
Cost: one extra call after a refusal.
Changeability: one function in `shell-traps.js`.
Loop: none: a refusal opens nothing that needs closing

## Rollout
The pinned hook gets the guard at the next version. No state or config change; reverting the commit undoes it.

## Contract
Added: one refusal line from hook `shell-traps`. CLI, config and saved state are unchanged.

## Test plan
Journey cut text (test/unit/shell-traps.test.js):
  1. PowerShell tool, `trickster story note 7 "a<line break>b"` → exit 2, the message names the Bash tool.
  2. Refused too: `trickster.cmd`, `& '<path>\trickster.cmd'`, `npx trickster`, a here-string, a backtick-n in double quotes.
  3. Refused too: a `$variable` argument when the same command holds a here-string or a backtick-n.
  4. Passes: the same text in the Bash tool; a one-line text; `node bin/trickster.js` with several lines; `git commit` with several lines.
Rules (unit tests): the Bash tool calling `trickster.cmd` with several lines is refused.
Test files: `test/unit/shell-traps.test.js`

## Status
Done: reproduced, spec. Next: critic, the open question, tests first. Open: question 1.

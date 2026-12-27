<!-- template: spec v4 -->
# A cut text is refused on Windows (#1241)

Feature: A text of several lines is never cut silently on Windows
Goal: a note or hand-off is saved whole, or the call is refused.
Concepts: problem silent truncation; design fail loudly; implementation raw command line check; code cmd delayed expansion
What it is: A call that would save only a text's first line is refused, and the message says what to do.
Why: PowerShell runs `trickster` as a `.cmd` file, and `cmd.exe` cuts the arguments at the first line break.
How it works for you: Such a call saves nothing and says to use one line or Git Bash.
What changes: A cut text is no longer saved without a word.
Who: everyone who runs trickster on Windows, agents and owner.
Use case: a text of several lines is saved through `trickster` from PowerShell.
Flow:
  1. A caller runs `trickster story note 7 "a<line break>b"` in PowerShell → exit 1: "Nothing was saved: Windows cut this text at its first line break. Put it on one line, or run `trickster` in Git Bash."
Who can do what: every caller gets the same refusal.
Created / changed: nothing is saved by a refused call; an update rewrites an installed shim's `trickster.cmd`.
Ends / cleanup: `TRICKSTER_RAW` is deleted as soon as `bin/trickster.js` reads it.
Settings: none
Notifications: the refusal text only.
Reuse: extends `bin/trickster.cmd`, `bin/trickster.js`, and `installShim`, `refreshShim`, `shimNote` in `scripts/install/shim.js`.
Not included:
- Calls above about 8,100 characters: the variable is empty there, so a cut stays unseen (critic's finding; here `cmd` itself refused such a call with "The command line is too long").
- `npx`: it runs npm's own `.cmd`, and the README does not offer it.
Open questions: none

## Use cases
- A caller wants its whole text saved, or to be told it was not -> Spec value 1
- A user runs `trickster` through `npx` -> Not included

## User journeys
First and daily:
- 1. A caller writes several lines in PowerShell 2. It is refused 3. It puts the text on one line or uses Git Bash → test: cut text
Failure and recovery: none: an empty or unreadable variable runs the command as today
Another person or machine: none: same as First and daily above
Leaving and off: none: no variable or file is left behind

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | refuse the cut call, repair installed shims | 3 |

## Spec values
1. A hand-off or note of several lines is saved whole, or refused; never only its first line.
2. An update repairs a launcher installed earlier.

## Touches
**Files and callers**:
- `bin/trickster.cmd`: `setlocal enabledelayedexpansion`, `set "TRICKSTER_RAW=!cmdcmdline!"`, `setlocal disabledelayedexpansion`, then `node`.
- `bin/trickster.js`: before any verb, reads and deletes `TRICKSTER_RAW`. It exits 1 when the value holds a line break and names this launcher.
- `scripts/install/shim.js`: `installShim` writes the same three lines; `refreshShim` rewrites the `.cmd` too; `shimNote` compares it. Callers: `scripts/install/update.js`, `trickster doctor`, `trickster setup --shim`.

**Gone or changed**: changed `refreshShim` (it also rewrites the `.cmd`)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/install/setup-install-shim.test.js` | update | the shim refresh also rewrites the `.cmd` | 1 |
| `test/merge/merge-train.test.js` | keep | another program's `.cmd` | 1 |
| `test/unit/ask-gate-parts.test.js` | keep | words of a hook, not the launcher | 1 |
| `test/unit/ask-gate.test.js` | keep | words of a hook, not the launcher | 1 |
| `test/unit/known-errors.test.js` | keep | an error text | 1 |

**Lanes**: not tried
**Build items**: 3
**In flight**: #1396 also edits `bin/trickster.js`; nothing is shared with #1366.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| A: the `.cmd` passes its raw command line, node refuses | chosen: covers agents and the user's own window |
| Node rebuilds the text from the raw line | rejected: needs a parser, and Git Bash writes another form |
| A PreToolUse hook refuses | rejected: text from a variable or a file passes, harmless here-strings are refused, the user's window is uncovered |
| Ship `trickster.ps1` | rejected: a restricted execution policy stops every call |
| `--file <path>` | rejected: a forgotten flag still cuts silently |

## What was tried (26-12, temp project and probe `.cmd`)
| Call | Result |
|---|---|
| `bin/trickster.cmd`, from PowerShell and Git Bash | first line saved; flags after the text lost |
| `npx`, `npx.cmd` with a local install | first line saved, or `npx.cmd` from Git Bash fails |
| `bin/trickster` (sh), `node bin/trickster.js` | all lines |
| Probe `.cmd` with the three lines, both shells | the variable holds the line break (LF and CRLF) while node's arguments are cut |

## Design probe
Uncovered: very long calls and `npx` → Not included
General form: one check for every verb, at the start of the CLI.
Wins: no silently lost lines.
Cost: one repeated call after a refusal.
Changeability: the check is one place in `bin/trickster.js`.
Loop: none: a refusal opens nothing that needs closing

## Critique
- 1: a `.cmd` can read its whole command line through `!cmdcmdline!` → Spec value 1
- 2: a text from a variable or a file passes a hook → Spec value 1
- 3: a hook refuses harmless here-strings → Spec value 1
- 4: a hook leaves the user's own window uncovered → Spec value 1
- 5: installed launchers stay broken after an update → Spec value 2
- 6: limits and Windows tests to write down → Spec value 1
Owner: recommended answers, unattended 27-12, values bedc85b8, main f47d7d2de

## Rollout
- `trickster update` rewrites an installed shim's `.cmd`, so old shims are repaired; `trickster doctor` notes a stale one.
- `cmd` reads a running batch file by position. The new launcher exits at byte 45 when an update resumes the old shim; verified in a fresh temp project with a local tagged source.
- A pinned copy without the check ignores the variable. Reverting the commit and running `trickster setup --shim` undoes it.

## Contract
Added: one refusal line on stderr, exit 1; environment variable `TRICKSTER_RAW` between the `.cmd` and node. Verbs, config and saved state are unchanged.

## Test plan
Journey cut text (test/install/cmd-long-text.test.js), Windows only, through the real `.cmd`:
  1. `story note` with a line break, and with CRLF → exit 1, the message, nothing saved.
  2. The same with the text read from a file, and with a flag after the text → refused, nothing saved.
  3. A one-line text with `!` and `%` → reaches node as today.
  4. A batch file that calls trickster → not refused.
  5. An old shim, then refresh → the `.cmd` is rewritten and refuses a cut text.
  6. An update started through the old shim → ends cleanly, runs once.
Rules (unit tests): an empty or unset variable runs the command; `shimNote` flags an old `.cmd`.
Test files: `test/install/cmd-long-text.test.js`

## Status
Built and verified on Windows: all 20 tests in the two affected files pass, including the eight regressions. A real update through an old installed launcher in a fresh temp project renews it, saves once and exits cleanly.

Open: none within the stated scope; `npx` and calls above about 8,100 characters remain excluded.

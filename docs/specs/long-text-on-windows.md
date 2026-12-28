<!-- template: spec v4 -->
# A cut text is refused on Windows (#1241)

Feature: A text of several lines is never cut silently on Windows
Goal: a note or hand-off is saved whole, or the call is refused.
Concepts: problem silent truncation; design fail loudly; implementation raw command line check; code cmd delayed expansion
What it is: A call that would save only a text's first line is refused, and the message says what to do.
Why: PowerShell runs `trickster` as a `.cmd` file, and `cmd.exe` cuts the arguments at the first line break.
How it works for you: Such a call saves nothing and says to put the text on one line.
What changes: A cut text is no longer saved without a word.
Who: everyone who runs trickster on Windows, agents and owner.
Use case: a text of several lines is saved through `trickster` from PowerShell.
Flow:
  1. A caller runs `trickster story note 7 "a<line break>b"` in PowerShell → exit 1: "Nothing was saved: Windows cut this text at its first line break. Put it on one line."
  2. A caller gives plain `trickster` text with a line break through `cmd /c` or Node `spawnSync` with `shell: true` → the same refusal, including through an installed launcher with an older pinned copy.
Who can do what: every caller gets the same refusal.
Created / changed: nothing is saved by a refused call; an update rewrites an installed shim's `trickster.cmd` and runner.
Ends / cleanup: the CLI or installed runner reads and deletes `TRICKSTER_RAW` first in `main()`, before any child starts.
Settings: none
Notifications: the refusal text only.
Reuse: extends `bin/trickster.cmd`, `bin/trickster.js`, `main` in `scripts/install/shim-run.js`, and `installShim`, `refreshShim`, `shimNote` in `scripts/install/shim.js`.
Not included:
- Calls above about 8,100 characters: the variable is empty there, so a cut stays unseen (critic's finding; here `cmd` itself refused such a call with "The command line is too long").
- `npx`: it runs npm's own `.cmd`, and the README does not offer it.
Open questions: none

## Use cases
- A caller wants its whole text saved, or to be told it was not -> Spec value 1
- A user runs `trickster` through `npx` -> Not included

## User journeys
First and daily:
- 1. A caller writes several lines in PowerShell 2. It is refused 3. It puts the text on one line → test: cut text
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
- `bin/trickster.cmd`: `setlocal enabledelayedexpansion`, `set "TRICKSTER_RAW=!cmdcmdline!"`, `setlocal disabledelayedexpansion`, then `node`; matches the installed launcher, including the exit at byte 45.
- `bin/trickster.js`: first in `main()`, reads and deletes `TRICKSTER_RAW`. It exits 1 when the value holds a line break and names `trickster` or `trickster.cmd`, using `(?<![\w.-])trickster(?:\.cmd)?(?=["\s]|$)` so command prefixes and paths match while longer names do not; the refusal never prints the raw line.
- `scripts/install/shim-run.js`: the same check first in `main()`, before project lookup, `git` and the pinned CLI. The runner is copied alone, so it cannot load a package helper; a test keeps its check equal to the CLI's.
- `scripts/install/shim.js`: `installShim` and `refreshShim` write `trickster-shim-win.js` before the Windows `.cmd`; `shimNote` compares that runner and launcher; `removeShim` removes both runner names. Other systems keep `trickster-shim.js` and their shell launcher. Callers: `scripts/install/update.js`, `trickster doctor`, `trickster setup --shim`.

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
General form: the same check for every verb, at the start of the CLI and the installed runner.
Wins: no silently lost lines.
Cost: one repeated call after a refusal.
Changeability: the standalone runner duplicates the CLI's few check lines; a test prevents them from drifting.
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
Setup and update repair an installed Windows shim without exposing its checked runner to an older runner-only refresh.

| Part | Current behavior |
|---|---|
| Windows install and refresh | Write `trickster-shim-win.js` before the `.cmd` starts it; doctor notes either stale active file. |
| Older pinned copies | The new launcher starts the checked runner, which deletes `TRICKSTER_RAW` before `git` or the pinned CLI starts. An older runner-only refresh writes `trickster-shim.js`, which this launcher never starts. |
| Updating through an old launcher | `cmd` resumes a running batch file by position; the exit at byte 45 ends the replaced old launcher cleanly. |
| Removal and other systems | Removal cleans both Windows runner names; other systems keep their existing runner name and shell launcher. |
| Rollback | Reinstalling an old launcher removes this protection; runner-name isolation covers older runner-only refreshes. |
| Known limit | In a project pinned to an older version, `doctor` can note the shim and suggest `trickster setup --shim`. That writes the old launcher back, and a cut text is then saved without a word until a version with this fix updates or reinstalls the shim; the raw line does not leak. Released code does this, so no code here changes it. |

## Contract
Added: one refusal line on stderr, exit 1, with only the instruction to put the text on one line; environment variable `TRICKSTER_RAW` between the `.cmd` and its first node process. No child of the CLI or runner inherits the variable; verbs, config and saved state are unchanged.

## Test plan
Journey cut text (test/install/cmd-long-text.test.js), Windows only, through the real `.cmd`:
  1. `story note` with a line break, and with CRLF → exit 1, the message, nothing saved.
  2. The same with the text read from a file, and with a flag after the text → refused, nothing saved.
  3. A one-line text with `!` and `%` → reaches node as today.
  4. A batch file that calls trickster → not refused.
  5. An old shim, then refresh → the `.cmd` is rewritten and refuses a cut text.
  6. An update started through the old shim → ends cleanly, runs once.
  7. Plain `trickster` through `cmd /c` and Node `shell: true` → refused; longer program names with a line break elsewhere → allowed.
  8. A fresh temp project with an installed launcher and older pinned CLI, followed by an older runner-only refresh → cut text refused before any child starts; a one-line call reaches the pin with no raw variable in either child's environment.
Rules (unit tests): an empty or unset variable runs the command; both checks stay equal and delete the variable before children; prefixes `&&`, `|`, `(` and `@` and either path separator match, while `my-trickster`, `x.trickster` and `tricksters` do not; `shimNote` flags stale or missing active files; install and refresh write the runner before the launcher; removal cleans both runner names; launcher bytes match, use CRLF and keep the exit at byte 45.
Test files: `test/install/cmd-long-text.test.js`, `test/install/setup-install-shim.test.js`

## Status
Built and verified on Windows: all 27 tests pass, retaining the original 25 with extended regressions and two new tests. A real installed launcher in a fresh temp project survives an older runner-only refresh, refuses cut text before any child starts, and passes no raw variable to children on an accepted call.

Open: none within the stated scope; `npx` and calls above about 8,100 characters remain excluded. Known limit: Rollout.

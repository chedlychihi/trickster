<!-- template: spec v4 -->
Feature: Allow questions a new user understands
Goal: reading a setting never asks, and a question before a change says in plain words what changes, what stays and how to undo it.
Who: every user, the first hour included; agents on every trickster command. Story #1317. Route: risky (the Allow tap is the owner's proof).
Who can do what: reading is free for everyone; a change needs the user's Allow tap, as today.
Created / changed: `trickster show`; two allow rules in `.claude/settings.json`; one hook gate; no ask rule is removed or narrowed.
Ends / cleanup: none.
Settings: none.
Notifications: none.
Reuse: extends the print paths of `scripts/{switch,work,profile}/cli.js:main`, `scripts/hooks/shell-gates.js:GATES` (one more row), `scripts/hooks/shell-runs.js:scan` and `git-flags-nest.js` (what a line runs), `scripts/lib/switches.js:nightOn`, `scripts/lib/migrations.js:REPAIRS`, `scripts/install/plugin-settings.js:withTrickster`; new: `scripts/lib/asks.js`.
Not included: rewording the app's own lines (its title and its "A rule in this folder's…" line); new ask rules; guarding a script or `node -e` that loads trickster's code (no rule matches it today); node-form false asks such as `node …/trickster.js story set` (developing trickster only).
Open questions: does an update add the two read-only allow rules without a separate yes? (Recommended: yes; they only print, and the owner agreed reading never asks.)

## Today (proof)

Asking rules: `permissions.ask` of `.claude/settings.json`, written by `plugin-settings.js:ASK`, `switch-rules.js:SWITCH_ASK` and, on a yes, `ship-ask.js:RULES`. Each matches the verb, never the arguments.

| Verb | Only reads (still asks today) | Changes |
|---|---|---|
| `switch` | bare; `switch <name>` | `<name> <value>`, `--clear` |
| `profile` | bare; `--story <id>` | a name, `--clear`, `--proof`, `--ci-parallel`, `--ci …` |
| `work` | bare (it only settles an Away that ran out) | a name, `--away`, `--checks` |
| `setup` | `--detect` (writes nothing) | every other flag |
| `set`, `unset` | none (bare `set` is a usage error) | every accepted form |
| `approve`, `first-push`, `audit --stories`, `ship`, `merge` | none | all |
| `hook lane-ok…`, `hook switch-chat…` | none | refused to every shell call by `fact-guard.js` |

Also asking: their `--help` forms, and `node …/trickster.js settings` (matches `node *trickster* set*`).

## What the app can show (Claude Code docs, read 24-12)

| Documented (code.claude.com/docs/en/permissions, /hooks) | Only a real run tells |
|---|---|
| A matching ask rule prompts even when a PreToolUse hook answers `allow` or `ask` | |
| For a hook's `ask`, `permissionDecisionReason` "can be shown to the user in the permission prompt" | Whether it shows when an ask rule matches too |
| A hook exiting 2 stops the call before rules are evaluated (no question appears) | |
| A timed-out hook does not block; a rule matching any part of a compound command prompts | |
| A rule matches command text; it "isn't a security boundary" around the program | |
| | How the app shows `description` (seen once: the owner's screenshot) |

## Behaviour

1. `trickster show` prints the owner switches, the work profile and away, and the check profile. It never asks and changes no file, except ending an Away whose time ran out.
2. The hook stops a read in an asking form before the app asks, and names the free form.
3. A changing command runs only alone, with its sentence as the `description`. The hook refuses anything else and prints the exact command and sentence to use.
4. Then the app's rule asks, as today, showing that description.
5. In a night run or Away nobody answers: the hook refuses the change, so no question waits.

## The one table

`<before>` is the current value, read by the hook. The description is the cell's first backticked text.

| Call | Changes | Sentence and undo (the `description`) |
|---|---|---|
| `switch nightRun <HH:MM>` | night run on | `Turn on the night run until <HH:MM>? Trickster then merges finished work without asking; your work speed stays. Undo: type "night run off".` |
| `switch nightRun off` or `--clear` | night run off | `Turn off the night run? Finished work is kept; the usual rules for adding it apply again. Undo: type "night run until HH:MM".` |
| `switch autoMerge on\|off\|--clear` | adding by itself | `Set "add checked work to the main version without asking" to <value>? Checks still run. Undo: type "auto merge <before>".` |
| `switch riskyMerge …` | risky work | `Set "also add risky work without asking" to <value>? Checks still run. Undo: type "switch riskyMerge <before>".` |
| `switch` localGate, approvalCarry, behindOk, dashboardStart | one habit | `Set "<words>" to <value>? Your files stay. Undo: type "switch <name> <before>".` Words: "check risky changes on this PC first", "keep a review after a clean update", "add work that is slightly behind", "start the dashboard with a session". |
| `work <name>` | speed | `Change the work speed to <name>? Your files and tasks stay. Undo: run "trickster work <before>".` |
| `work --away <time\|open\|off>` | away | `Set away to <value>? While away, trickster works without asking questions; your files stay. Undo: type "back".` |
| `work --checks <v>` | where tests run | `Run the checks on: <value>? Your code stays. Undo: run "trickster work --checks <before>".` |
| `profile <name>\|--clear` (with `--story <id>` or not) | how strict | `Change how strictly work is checked to <value>? Your code stays. Undo: run "trickster profile <before>".` |
| `profile --proof\|--ci-parallel\|--ci …` | test setup | `Change how tests prove a change (<words>)? Your code stays. Undo: run the same command with "<before>".` |
| `set <key> <value>`, `unset`, `--unset` | one setting | `Change the setting <key> to <value> (or its usual value) on this PC only? The team's file stays. Undo: run "trickster set <key> <before>".` |
| `set --ready <words>`, `set --reset` | many settings | `Change several settings on this PC (<words>)? The team's file stays. Undo: run "trickster set --reset".` |
| `approve <lane>\|--all` | allowed test commands | `Allow trickster to run the test command "<lane>" on this PC? No file of the project changes. Undo: none; a changed command asks again.` |
| `setup --answers <file>` | installs | `Set up trickster in this project? It writes its settings files; your code stays. Undo: discard those file changes.` |
| `setup --allow` | fewer questions | `Let Claude run trickster, tests and everyday git steps here without asking? Other commands still ask. Undo: remove those lines from .claude/settings.json.` |
| `setup --ship ask\|free` | questions before adding | `Set "ask before sending and adding work" to <value>? Your code stays. Undo: run "trickster setup --ship <other>".` |
| `setup --shim\|--remove-shim\|--rtk\|--remove-rtk\|--statusline` | this PC | `Change this PC's trickster tools (<words>)? Your project stays. Undo: run "trickster setup" with the opposite flag.` |
| `first-push` | first upload | `Upload the project's main version to GitHub for the first time? Your files stay. Undo: delete it on GitHub.` |
| `audit --stories` | task list | `Add the proposed tasks to trickster's to-do list? Your code stays. Undo: close those tasks.` |
| `ship …` (only with its ask rule) | upload | `Send this work to GitHub for review? The main version stays. Undo: close the pull request.` |
| `merge <pr> …` (only with its ask rule) | main version | `Add pull request <pr> to the main version? Other work stays. Undo: ask for a revert.` |

`--statusline` alone has no opposite flag: its sentence ends `Undo: remove the "statusLine" entry it added.`

## Three ways

| Way | Plain sentence | Can a change lose its question | Verdict |
|---|---|---|---|
| Narrower ask rules on arguments | No; `profile --story 5` looks like `profile strict` | Yes: quoted arguments slip past | Rejected |
| Rules removed, a hook answers `ask` with its reason | Yes | Yes: a timed-out hook does not block, so `Bash(trickster *)` runs writes | Rejected |
| A read form, rules kept, a hook that only refuses | Yes, as the description | No: a failed hook leaves today's question | **Chosen** |

A hook reason beside a rule is undocumented, so not built; test step 7 records it for a follow-up.

## Use cases

- A user sees a question and knows what a yes does and how to undo it → Spec value 3
- An agent looks up a setting and the user is not asked → Spec value 1
- An agent glues a change to other commands → Spec value 2
- A night run meets a command that needs a yes → Spec value 4
- An existing project updates and gets the free read → Spec value 5
- A developer adds an asking command and forgets its sentence → Spec value 6

## User journeys

First and daily:
- 1. "what are my settings?" 2. the agent runs `trickster show`, no question 3. "night run until 12" through the agent gives one question with its sentence → test: ask
Failure and recovery:
- A glued or bare command is refused; the agent repeats it as told → test: ask
Another person or machine:
- A colleague pulls the settings file and reads freely → test: update
Leaving and off:
none: the rules leave with trickster's other settings lines

## Parts

| Part | One concern | Build items |
|---|---|---|
| Read form | `scripts/show/cli.js`, `bin/trickster.js`, `scripts/lib/usage.js`: values 1 | 1 |
| Sentence table | `scripts/lib/asks.js`: values 3, 6 | 1 |
| Gate | `scripts/hooks/ask-gate.js`, a row in `shell-gates.js`: values 2, 4 | 1 |
| Rules and texts | `plugin-settings.js`, `migrations.js`, this repo's `.claude/settings.json`, `skills/{orchestrate,setup,where}`, `rules/agent-traps.md`: value 5 | 1 |

## Spec values

1. Reading a setting never asks: `trickster show` (with `--story <id>` for one story, `--detect` for `setup --detect`), alone, has the allow rules `Bash(trickster show *)` and `PowerShell(trickster show *)`. `trickster settings` stays as it is. An unknown argument exits 1. No ask rule matches any of these forms.
2. A command that asks runs alone. An asking call is a part of the line (split at `;`, `&&`, `||`, `|`, `&`, new lines, `$(…)` and the text given to `bash -c`, `sh -c`, `cmd /c`, `powershell -Command`, `eval`, `iex`) that runs `trickster`, `trickster.cmd`, `trickster.ps1` or `node …trickster.js` with a verb of the table, quotes and escapes dropped, any path or `rtk` before it. It passes only when the whole command is exactly `trickster`, `trickster.cmd` or `node <path>trickster.js`, single spaces, an unquoted verb, its arguments, and none of `; & | < > $ ( )`, a backtick or a new line. Quoted text that is only an argument (`git commit -m "trickster switch"`) is no call.
3. A changing call passes only when `description` equals its table sentence. The refusal (exit 2) reads: `Run it alone: <command>` / `with this description: <sentence>`. A read form (table "Only reads") is refused with `Reading never asks: run trickster show`; a `--help` form with `run trickster --help`.
4. In a night run (`nightOn`) or Away, every changing asking call is refused, whatever its description: `Nobody is here to say yes, so this was not run. Leave it; the user types it in chat or in their own terminal.`
5. Update and setup add the two allow rules of value 1 once, to a settings file that holds trickster's ask rules, and change no ask or deny rule. A second update writes nothing.
6. Every verb of `ASK`, `SWITCH_ASK` and `ship-ask.js:RULES` has a table row, as does every name of `SWITCHES`, the work profiles, the check profiles and each `setup` flag. A call with no sentence is refused: `No plain question exists for this command yet; the user runs it in their own terminal.`

## Touches

**Files and callers**: the files under Parts. `shell-gates.js` runs on every `Bash|PowerShell` call (`hooks/hooks.json`); `withTrickster` serves setup, update, takeover, doctor.
**Gone or changed**: changed `asking forms of switch, profile, work, setup --detect` (gate: now refused to agents); changed `update's settings write` (rules: adds two allow rules).
**Old tests**: settings comparisons in `test/install/` update; Not tried: `trickster tests old`.
**Lanes**: unit, install.
**Build items**: 4.
**In flight**: not checked.

## Alternatives and non-goals

See "Three ways".

## Design probe

Uncovered: the user's own terminal and dashboard buttons (no question there): Not included. `Monitor` running an asking command (its rule still prompts, unchecked): Not included.
General form: one table of "what a yes does", readable by later confirmations.
Wins: the free read now.
Cost: one refused call when an agent forgets the sentence.
Changeability: `scripts/lib/asks.js`, data rows.
Loop: a new asking verb, switch or setup flag opens it; its table row closes it; the unit test of value 6 fails in CI, and the gate refuses the call, so it is noticed either way.

## Rollout

- An older pinned copy ignores the two allow rules (`show` is unknown there: exit 1, nothing written).
- Migration: a `REPAIRS` settings step; this repo's settings change in the same PR.
- Undo: revert the PR.

## Contract

- New: `trickster show [--story <id> | --detect]`; the refusal texts of values 3, 4, 6.
- Kept: every ask and deny rule; terminal use.
- Changed: agent texts that read with `work`, `switch` or `setup --detect` say `trickster show`.

## Test plan

Journey ask (test/unit/ask-gate.test.js):
  1. Hook input, temp repo with spaces and non-ASCII: an agent runs `trickster show` → passes; `.git` and the worktree are byte-identical.
  2. Bare `switch`, `switch autoMerge`, `profile`, `work`, `setup --detect`, `switch --help` → refused with the free form.
  3. The owner's case (`trickster switch 2>&1 | grep x; …`), `cd x; trickster switch nightRun 12:00`, `bash -c "…"`, `trick"ster" switch`, `./trickster switch`, `rtk trickster work light`, `npx trickster set a 1`, a pipe, a redirect → refused, Bash and PowerShell.
  4. `trickster switch nightRun 12:00` with its sentence → passes, no output; a wrong or empty description → refused with that sentence.
  5. Night run on, then Away → the same call refused with value 4's text.
  6. `git commit -m "trickster switch x on"` and `grep "trickster work" f` → pass.
Journey update (test/install/ask-read-rules.test.js):
  1. A project with today's rules updates → the two allow rules appear once; ask and deny lists unchanged; a second run writes nothing.
  2. A settings file without trickster's ask rules, or a malformed one → no allow rule added by the repair.
Rules (unit, same file as Journey ask): every accepted sample matches a rule of `ASK` or `RULES` (no change loses its question); value 6's coverage; no sentence holds a newline; no allow rule of value 1 matches a changing call.
  7. Real run, main conversation, once, in the Claude app and a fresh project: `trickster show` asks nothing; `switch nightRun` shows the sentence in the question; with a throwaway hook answering `ask` with a reason, record whether the reason shows beside the rule.
Test files: `test/unit/ask-gate.test.js`, `test/install/ask-read-rules.test.js`

## Status

Written 24-12; nothing built or run.

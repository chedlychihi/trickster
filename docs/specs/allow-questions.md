<!-- template: spec v4 -->
# Allow questions (#1317)
Feature: Allow questions for new users
Goal: reading a setting never asks; a question before a change says plainly what changes, what stays and how to undo it.
Who: every user and agent. Route: risky (the Allow tap is the owner's proof).
Who can do what: reading is free for everyone; a change needs the user's Allow tap, as today.
Created / changed: `trickster show`; one hook gate that writes the question's sentence. No settings rule is added, removed or changed.
Ends / cleanup: none.
Settings: none.
Notifications: none.
Reuse: the print paths of `scripts/{switch,work,profile}/cli.js:main`; `scripts/hooks/shell-gates.js:GATES` (one more row); `scripts/hooks/shell-runs.js:scan` and `behindWrapper`; `scripts/lib/switches.js:nightOn`; new: `scripts/lib/asks.js`.
Not included: the app's own lines; new ask or allow rules.
Gaps that exist today and stay: `$x switch`, and a script or `node -e` that loads trickster's code.

## Today (proof)

Asking rules: `permissions.ask` of `.claude/settings.json`, from `plugin-settings.js:ASK`, `switch-rules.js:SWITCH_ASK` and, on a yes, `ship-ask.js:RULES`. They match the verb, not the arguments, so these reads ask: `switch` and `switch <name>`, `profile` and `profile --story <id>`, bare `work`, `setup --detect`, any `--help` of those verbs, and `node …/trickster.js settings` (matches `node *trickster* set*`).

| What the app does | Proof |
|---|---|
| A hook answering `ask` with `updatedInput.description` puts that sentence in the question's heading, with a matching ask rule (the rule still asks) and without one | Real run 24-12, Claude Code 2.1.332, Bash, the stdio question the desktop app draws |
| A hook exiting 2 stops the call, no question; a hook that times out does not block | code.claude.com/docs/en/hooks |
| Which `updatedInput` wins with two rewriting hooks; PowerShell, auto mode, the desktop app itself | Not documented in the pages read, not tried |

## Behaviour

1. `trickster show` prints the settings a user asks about, without a question.
2. A change that runs alone is asked with trickster's own sentence; the agent's description is replaced.
3. A glued change and an asking form of a read are stopped before any question, with the way on.
4. When the hook fails or times out, today's question remains, with the agent's own text.

## The one table

The hook's `description` for each change. `<before>` is read by the hook; a clause that needs an earlier value is left out when there is none. A call with several options gets their sentences joined.

| Call | `description` |
|---|---|
| `switch nightRun <HH:MM>` | `Let trickster also add risky work to the main version without asking, until <HH:MM>? It only does this while auto merge is on (now <on\|off>). Checks still run. Undo: type "night run off".` |
| `switch nightRun off\|--clear` | `Turn off the night run? Risky work waits for you again. Undo: type "night run until <before>".` |
| `switch autoMerge on` | `Let trickster add checked and reviewed work to the main version without asking you? Risky work waits for you, unless you allowed that too. Undo: type "auto merge off".` |
| `switch autoMerge off\|--clear` | `Stop trickster adding work to the main version without asking? Work already added stays. Undo: type "auto merge on".` |
| `switch riskyMerge …` | `Set "add risky work without asking" to <value>? It only does this while auto merge is on. Checks still run. Undo: type "switch riskyMerge <before>".` |
| other `switch <name> …` | `Set "<words>" to <value>? Your files stay. Undo: type "switch <name> <before>".` Words: localGate "check risky changes on this PC first", approvalCarry "keep a review after a clean update", behindOk "add work that is slightly behind", dashboardStart "start the dashboard with a session". |
| `work <name>` | `Change how much trickster does at once from <before> to <name>? Your files, tasks and checks stay. Undo: tell Claude "work speed <before>".` |
| `work --away <time\|open>` | `Set trickster to away until <time, or: you type back (24 hours at most)>? It works without asking you; some changes wait for you. Undo: type "back".` |
| `work --away off` | `End away? Trickster asks you questions again. Undo: tell Claude "away until <before>".` |
| `work --checks github` | `Run the checks on GitHub? Your branch is uploaded there (public in a public project) and it may cost GitHub minutes. Undo: tell Claude "run checks on this PC".` |
| `work --checks pc\|default` | `Run the checks <on this PC\|where the project runs them>? Your code stays. Undo: tell Claude "run checks on <before>".` |
| `profile <name>\|--clear [--story <id>]` | `Change how strictly work is checked, <on this PC\|for task id>, from <before> to <name>? Your code stays. Undo: tell Claude "check profile <before>".` |
| `profile --proof\|--ci-parallel …` | `Change how tests prove a change on this PC (<words>)? Your code stays. Undo: tell Claude "set it back to <before>".` |
| `profile --ci …` | `Change which systems GitHub tests on, for everyone in this project (<words>)? Code stays. Undo: tell Claude "profile --ci default".` |
| `set <key> <value>`, `unset`, `set --unset` | `Change <label or key> from <before> to <value>, only in this copy of the project? The team's settings stay. Undo: tell Claude "set it back to <before>".` |
| `set --ready …` | `Change these settings, only in this copy of the project: <label old to new, …>? The team's settings stay. Undo: tell Claude "set them back".` |
| `set --reset` | `Remove every setting of this copy of the project (<key value, …>)? This has no undo.` |
| `approve <lane>` | `Allow trickster to run this command on this PC whenever it tests: <the exact command>? No file changes now. If the command changes, it asks again.` Plus `It also gets <env.pass names>.` when set. |
| `setup --answers <file>` | `Set up trickster in this project? It writes its settings files[, starts git here][, makes a first commit][, creates a <private\|public> project on GitHub]. Undo: tell Claude "undo the trickster setup".` The brackets follow the file's `repo` answers. |
| `setup --allow` | `Let Claude run trickster, tests and everyday git steps without asking, for everyone who uses this project's settings? Undo: tell Claude "remove the allow rules".` |
| `setup --ship ask\|free` | `Make trickster <ask before it sends or adds work\|send and add work without asking>, for everyone in the project? Code stays. Undo: tell Claude "setup --ship <other>".` |
| `setup --statusline [--replace]` | `Show trickster's agents in the status line, only in this copy of the project?[ It replaces your own status line.] Undo: tell Claude "remove the status line".` |
| `setup --rtk\|--remove-rtk` | `<Add\|Remove> the rtk helper for Claude on this PC, for all your projects? Your project files stay. Undo: tell Claude "<remove\|add> rtk".` |
| `setup --shim\|--remove-shim` | `<Add\|Remove> the trickster command in your own terminal on this PC? Projects stay. Undo: tell Claude "<remove\|add> the terminal command".` |
| `first-push` | `Upload this project's main version to GitHub for the first time? Your files stay. This has no undo here.` |
| `audit --stories` | `Add the proposed tasks to trickster's to-do list? Your code stays. Undo: tell Claude "remove those tasks".` |
| `ship …` | `Send this work to GitHub for review? The main version stays. Undo: tell Claude "close the pull request".` |
| `merge <pr>\|--train …` | `Add <pull request pr\|every ready pull request> to the project's main version? Undo: tell Claude "revert it".` |

## Three ways

| Way | Plain sentence | Can a change lose its question | Verdict |
|---|---|---|---|
| Narrower ask rules | No | Yes: quoting slips past | Rejected |
| Rules removed, only a hook asks | Yes | Yes: a timed-out hook does not block, so an allow rule runs writes | Rejected |
| Rules kept, the hook asks too and writes the sentence, reads get their own form | Yes | No: a failed hook leaves today's question | **Chosen** |

## Use cases

- A user knows what a yes does and how to undo it → Spec value 3
- An agent looks up a setting and the user is not asked → Spec value 1
- An agent glues a change to other commands → Spec value 2
- A night run meets a command that needs a yes → Spec value 4
- A developer adds an asking command and forgets its sentence → Spec value 5

## User journeys

First and daily:
- 1. "my settings?" 2. the agent runs `trickster show`, no question 3. "night run until 12" through the agent gives one question with trickster's sentence → test: ask
Failure and recovery:
- A glued change is refused; the agent runs it alone and the question appears → test: ask
Another person or machine:
- A colleague on the new version gets the same sentences → test: ask
Leaving and off:
none: the sentences leave with the plugin, no file to clean

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | `scripts/show/cli.js`, `bin/trickster.js`, `scripts/lib/usage.js`: value 1 | 1 |
| B | `scripts/lib/asks.js`, the sentence table: values 3, 5 | 1 |
| C | `scripts/hooks/ask-gate.js`, `shell-gates.js:runGates` prints its answer: values 2, 3, 4 | 1 |
| D | `skills/{orchestrate,setup,where}`, `rules/agent-traps.md`: agents read with `show` and run a change alone | 1 |

## Spec values

1. `trickster show` prints the lines of `switch`, `work` and `profile`, in that order, each under its name; `--story <id>` passes to `profile`, `--detect` prints what `setup --detect` prints. It changes no file, except ending an Away whose time ran out. An unknown argument exits 1. No ask rule matches it. It runs unasked where the user accepted trickster's own commands (setup's question, or update's `offer:` line); elsewhere the app asks as for any command. `trickster settings` is not extended: it prints the long key list, and its `node` form matches an ask rule.
2. A change runs alone. The hook reads the line with `scan` and `behindWrapper`; heredoc text is data unless a shell reads it; the program name (`trickster`, `.cmd`, `.ps1`, or `node` and one path to `trickster.js`, quoted or not, brackets allowed) is matched without case. A change beside another command, in a substitution, redirected or inside a shell's string is refused: `Run it alone: <command>`; after a `cd` it reads `Go to <folder> first, as its own command. Then run alone: <command>`. A quoted argument (`git commit -m "trickster switch"`) is no call. An asking read is refused: `Reading never asks: run trickster show` (`--detect` for setup); a `--help` form: `run trickster --help`.
3. For a lone change the hook answers `permissionDecision: "ask"` with `updatedInput` = the tool input, only `description` replaced by the table sentence. It never answers `allow`, never changes `command`. A call with no sentence gets no answer. `approve --all` is refused: `Approve one command at a time: trickster approve <lane>`. `ship` and `merge` (also `--auto`) count only when the project's settings hold a rule of `ship-ask.js:RULES`; else the hook says nothing about them, night or day.
4. In a night run (`nightOn`), a change other than `switch nightRun off|--clear` and `work --away off` is refused: `Not run: put it in the morning report and go on with other work; do not try again. If the user is here, they type "night run off", then ask again.` In Away the same, ending `they type "back", then ask again.`
5. Every verb of `ASK`, `SWITCH_ASK` and `ship-ask.js:RULES` has a table row, as has every name of `SWITCHES`, the work profiles, the check profiles and each `setup` flag that writes. No sentence holds an empty value or a new line; `approve`'s holds the exact command.

## Touches

**Files and callers**: the files under Parts; `shell-gates.js` runs on every `Bash|PowerShell` call.
**Gone or changed**: changed `runGates` (C).

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/install/hook-timeouts-attacks.test.js` | update | A4: no decision for other commands stays; a change may answer `ask` | C |
| `test/install/hook-fail-closed.test.js` | keep | - | C |
| `test/install/rtk-setup-3.test.js` | keep | - | C |
| `test/unit/lost-worktree-journey.test.js` | keep | - | C |
| `test/unit/rtk-guard.test.js` | keep | - | C |
| `test/unit/secret-read-gate.test.js` | keep | - | C |

**Lanes**: unit, install.
**Build items**: 4.
**In flight**: #1300 changes `skills/setup/SKILL.md` too; build after it.

## Alternatives and non-goals

See "Three ways".

## Design probe

Uncovered: own terminal and dashboard buttons (no question there): Not included. `Monitor` running a change (its rule asks, with the agent's text): Not included.
General form: one table of "what a yes does".
Wins: no retry.
Cost: a refused glued call.
Changeability: `scripts/lib/asks.js`, data rows.
Loop: a new asking verb, switch or setup flag opens it; its table row closes it; the test of value 5 fails in CI until then.

## Rollout

- No settings or state change, so no migration. An older pinned copy has neither the gate nor `show`.
- Undo: revert the PR.

## Contract

- New: `trickster show [--story <id> | --detect]`; the refusal texts of values 2, 3, 4; the hook's `ask` answer.
- Kept: every rule; terminal use.
- Changed: agent texts that read with `work`, `switch` or `setup --detect` say `trickster show`.

## Test plan

Journey ask (test/unit/ask-gate.test.js):
  1. `switch nightRun 12:00` alone, temp repo with spaces and non-ASCII → `ask`, the table sentence, `command` unchanged; `auto merge` shown as it is.
  2. `node "<folder (1)>/bin/trickster.js" switch autoMerge on` and `Trickster switch autoMerge on` → `ask`.
  3. `trickster switch autoMerge on 2>&1 | grep x`, `x; trickster work light`, `bash -c "…"`, a heredoc fed to `bash` → refused; after `cd x &&` the message says go to `x` first; Bash and PowerShell.
  4. `git commit -m "trickster switch x on"`, a heredoc written to a file, `trickster show` → pass, no answer.
  5. Bare `switch`, `profile`, `work`, `setup --detect`, `switch --help` → refused with the free form.
  6. No ship-ask rule, night on: `ship`, `merge 5 --auto` → pass, no answer. With the rule, night off → `ask`.
  7. Night on: `switch autoMerge on` refused with value 4's text; `switch nightRun off`, `work --away off` → `ask`. Away: the text names "back".
  8. `approve --all` refused; `approve <lane>` → the sentence holds the exact command.
  9. Second rewriter: `rtk-step.js`, the project's ask rules, a change → no output.
Rules (unit, same file): value 5's coverage (a verb without a row is red); no empty value.
Journey show (test/unit/show.test.js):
  1. `show` → the three blocks in order; `.git` and the worktree byte-identical; `show x` exits 1; no rule of `ASK` or `RULES` matches `show`, `show --detect`, `show --story 5`.
Real run, main conversation, desktop app: `show` asks nothing with the offer accepted; `switch nightRun` shows the sentence, also with PowerShell and in auto mode.
Test files: `test/unit/ask-gate.test.js`, `test/unit/show.test.js`

## Status

Written and critiqued 24-12; nothing built.

## Critique

- Untrue sentences: value 3
- ship/merge without the rule: value 3
- Hook writes the sentence: value 3
- Command forms: value 2
- Night, Away: value 4
- No added allow rule: value 1
- Touches, old tests, in flight: Touches
- show, not settings: value 1

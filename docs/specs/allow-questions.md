<!-- template: spec v4 -->
# Allow questions (#1317)
Feature: Allow questions for new users
Goal: reading a setting never asks; a question before a change says plainly what changes, what stays and how to undo it.
Who: every user and agent. Route: risky.
Who can do what: anyone reads; a change needs the user's Allow tap, as today.
Created / changed: `trickster show`; a hook gate writing the question's sentence; no settings rule.
Ends / cleanup: none.
Settings: none.
Notifications: none.
Reuse: the print paths of `scripts/{switch,work,profile}/cli.js:main`; `shell-gates.js:GATES`; `shell-runs.js:scan`, `behindWrapper`; `switches.js:nightOn`; new: `scripts/lib/asks.js`.
Not included: the app's own lines; new rules.
Gaps that stay: `$x switch`; a script or `node -e` loading trickster's code.

## Today (proof)

Asking rules (`permissions.ask`, from `ASK`, `SWITCH_ASK`, `ship-ask.js:RULES`) match the verb, not the arguments: `switch [<name>]`, `profile [--story <id>]`, bare `work`, `setup --detect`, their `--help` and `node …/trickster.js settings` ask though they only read.

- Real run 24-12, Claude Code 2.1.332, Bash, the hook called directly: `ask` with `updatedInput.description` puts that sentence in the question's heading, with a matching ask rule and without one.
- Docs (code.claude.com/docs/en/hooks): exit 2 stops the call; a timed-out hook does not block.
- Not tried: PowerShell, auto mode, the app, two rewriting hooks.

## The one table

`<before>` is read by the hook; a clause that needs an earlier value is left out when there is none. A call with several options gets their sentences joined.

| Call | `description` |
|---|---|
| `switch nightRun <HH:MM>` | `Let trickster also add risky work to the main version without asking, until <HH:MM>? It only does this while auto merge is on (now <on\|off>). Checks still run. Undo: type "night run off".` |
| `switch nightRun off\|--clear` | `Turn off the night run?[ Risky work waits for you again.] Undo: type "night run until <before>".` The bracket only while riskyMerge is off (`auto-merge.js:riskyTimes`). |
| `switch autoMerge on` | `Let trickster add checked and reviewed work to the main version without asking you? Risky work waits for you, unless you allowed that too. Undo: type "auto merge off".` |
| `switch autoMerge off\|--clear` | `Stop trickster adding work to the main version without asking? Work already added stays. Undo: type "auto merge on".` |
| `switch riskyMerge …` | `Set "add risky work without asking" to <value>? It only does this while auto merge is on. Checks still run. Undo: type "switch riskyMerge <before>".` |
| other `switch <name> …` | `Set "<words>" to <value>? Your files stay. Undo: type "switch <name> <before>".` Words: localGate "check risky changes on this PC first", approvalCarry "keep a review after a clean update", behindOk "add work that is slightly behind", dashboardStart "start the dashboard with a session". |
| `work <name>` | `Change the work speed from <before> to <name>? This sets how much runs at once, how plans are checked and which tests run while building. The required tests and reviews before a merge stay. Undo: tell Claude "work speed <before>".` |
| `work --away <time\|open>` | `Set trickster to away until <time, or: you type back (24 hours at most)>? It works without asking you; some changes wait for you. Undo: type "back".` |
| `work --away off` | `End away? Trickster asks you questions again. Undo: tell Claude "away until <before>".` |
| `work --checks …` | `Let agents test their finished work <on GitHub\|on this PC\|where the project says>? The checks before a merge stay where they are.[ Your branch is uploaded to GitHub (public in a public project) and it may cost GitHub minutes.] Undo: tell Claude "let agents test on <before>".` With `github` and another `prGate.ci`: `This project does not check on GitHub, so they still run on this PC.` |
| `profile <name>\|--clear [--story <id>]` | `Change how strictly work is checked, <in this copy of the project\|for task id>, from <before> to <name>? Your code stays. Undo: tell Claude "check profile <before>".` |
| `profile --proof\|--ci-parallel …` | `Change how tests prove a change on this PC (<words>)? Your code stays. Undo: tell Claude "set it back to <before>".` |
| `profile --ci …` | `Change which systems GitHub tests on, for everyone in this project (<words>)? Code stays. Undo: tell Claude "set the GitHub systems back to <before>".` |
| `set <key> <value>`, `unset`, `set --unset` | `Change <label or key> from <before> to <value>, only in this copy of the project? The team's settings stay. Undo: tell Claude "set it back to <before>".` |
| `set --ready …` | `Change these settings, only in this copy of the project: <label old to new, …>? The team's settings stay. Undo: tell Claude "set them back".` |
| `set --reset` | `Remove every setting made with "trickster set" in this copy of the project (<key value, …>)? This has no undo.` |
| `approve <lane>` | `Allow trickster to run this command in this copy of the project whenever it tests: <the exact command>? Your project files stay. If the command changes, it asks again[, except for the names of its test files].` Plus `It also gets <env.pass names>.` when set. |
| `setup --answers <file>` | `Set up trickster in this project? It writes its settings, CLAUDE.md and workflow files[, lets Claude run trickster, tests and everyday git steps without asking][, starts git here][, makes a first commit][, creates a <private\|public> project on GitHub]. Undo: tell Claude "undo the trickster setup"[; the GitHub project stays until you delete it].` The first bracket follows `extras.allow`, the others `repo`. An unreadable answers file is refused: `Cannot read <file>`. |
| `setup --allow` | `Let Claude run trickster, tests and everyday git steps without asking, for everyone who uses this project's settings? Undo: tell Claude "remove the allow rules".` |
| `setup --ship ask\|free` | `Make trickster <ask before it sends or adds work\|send and add work without asking>, for everyone in the project? Code stays. Undo: tell Claude "setup --ship <other>".` |
| `setup --statusline [--replace]` | `Show trickster's agents in the status line, only in this copy of the project?[ It replaces your own status line.] Undo: tell Claude "remove the status line".` |
| `setup --rtk\|--remove-rtk` | `<Add\|Remove> the rtk helper for Claude on this PC, for all your projects? Your project files stay. Undo: tell Claude "<remove\|add> rtk".` |
| `setup --shim\|--remove-shim` | `<Add\|Remove> the trickster command in your own terminal on this PC? Projects stay. Undo: tell Claude "<remove\|add> the terminal command".` |
| `first-push` | `Upload this project's main version to GitHub for the first time? Your files stay. This has no undo here.` |
| `audit --stories` | `Add the proposed tasks to trickster's to-do list? Your code stays. Undo: tell Claude "remove those tasks".` |
| `ship …` | `Send this work to GitHub for review? The main version stays. Undo: tell Claude "close the pull request".` |
| `merge <pr>\|--train …` | `Add <pull request pr\|every ready pull request> to the project's main version? Undo: tell Claude "revert it".` |

## Use cases

- A user knows what a yes does and how to undo it → Spec value 3
- An agent looks up a setting and the user is not asked → Spec value 1
- An agent glues a change to other commands → Spec value 2
- A night run meets a command that needs a yes → Spec value 4
- A developer forgets a new command's sentence → Spec value 5

## User journeys

First and daily:
- 1. "my settings?" 2. `trickster show`, no question 3. "night run until 12": one question, trickster's sentence → test: ask
Failure and recovery:
- A glued change is refused; alone it asks → test: ask
Another person or machine:
- A colleague on the new version gets the same sentences → test: ask
Leaving and off:
none: the sentences leave with the plugin

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | `scripts/show/cli.js`, `bin/trickster.js`, `scripts/lib/usage.js`: value 1 | 1 |
| B | `scripts/lib/asks.js`, the sentence table: values 3, 5 | 1 |
| C | `scripts/hooks/ask-gate.js`, `shell-gates.js:runGates`, `hooks/stub-parts.js` (`absorb`, `join`), `hooks/pinned.js:answerWith`: carry `permissionDecision` "ask" and `updatedInput` beside any `additionalContext` in one JSON object; a refusal by any hook wins: values 2, 3, 4 | 1 |
| D | `skills/{orchestrate,setup,where}`, `rules/agent-traps.md`: agents read with `show` and run a change alone | 1 |

## Spec values

1. `trickster show` prints the lines of `switch`, `work` and `profile`, in that order, each under its name; `--story <id>` passes to `profile`, `--detect` prints what `setup --detect` prints. It changes no file, except ending an Away whose time ran out. An unknown argument exits 1. No ask rule matches it. It runs unasked where the user accepted trickster's own commands (setup, or update's `offer:` line). `trickster settings` is not extended: a long key list, and its `node` form asks.
2. A change runs alone. The hook reads the line with `scan` and `behindWrapper`; heredoc text is data unless a shell reads it; the program name (`trickster`, `.cmd`, `.ps1`, or `node` and one path to `trickster.js`, quoted or not, brackets allowed) is matched without case. A change beside another command, in a substitution, redirected or inside a shell's string is refused: `Run it alone: <command>`; after a `cd` it reads `Go to <folder> first, as its own command. Then run alone: <command>`. A quoted argument (`git commit -m "trickster switch"`) is no call. An asking read is refused: `Reading never asks: run trickster show` (`--detect` for setup); a `--help` form: `run trickster --help`.
3. For a lone change the hook answers `permissionDecision: "ask"` with `updatedInput` = the tool input, only `description` replaced by the table sentence. It never answers `allow`, never changes `command`. A call with no sentence gets no answer. `approve --all` is refused: `Approve one command at a time: trickster approve <lane>`. `ship` and `merge` (also `--auto`) count only when `permissions.ask` of `.claude/settings.json` or `.claude/settings.local.json` in the call's checkout holds a rule of `ship-ask.js:RULES` for that verb and that shell; unreadable settings count as no rule. The answer is made from the typed call only, never from a line read behind rtk; a change behind rtk is refused with `Run it alone: <command>`.
4. In a night run (`nightOn`), a change other than `switch nightRun off|--clear` and `work --away off` is refused: `Not run: put it in the morning report and go on with other work; do not try again. If the user is here, they type "night run off", then ask again.` In Away the same, ending `they type "back", then ask again.` An unattended run without a night run or Away still asks.
5. Every verb of `ASK`, `SWITCH_ASK` and `ship-ask.js:RULES` has a table row, as has every name of `SWITCHES`, the work profiles, the check profiles and each `setup` flag that writes. No sentence holds an empty value or a new line; `approve`'s holds the exact command.

## Touches

**Files and callers**: the files under Parts.
**Gone or changed**: changed `runGates` (C).

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/install/hook-timeouts-attacks.test.js` | update | A4: a change may answer `ask` | C |
| `test/install/hook-fail-closed.test.js` | keep | - | C |
| `test/unit/fast-hooks.test.js` | update | the joined answer | C |
| `test/install/fast-hooks-versions.test.js` | update | older plugin, newer copy | C |
| `test/install/rtk-setup-3.test.js` | keep | - | C |
| `test/unit/lost-worktree-journey.test.js` | keep | - | C |
| `test/unit/rtk-guard.test.js` | keep | - | C |
| `test/unit/secret-read-gate.test.js` | keep | - | C |

**Lanes**: unit, install.
**Build items**: 4.
**In flight**: build after #1300 (`skills/setup/SKILL.md`).

## Alternatives and non-goals

- Narrower ask rules: no plain sentence, and quoting slips past.
- Only a hook asks: a timed-out hook does not block, so an allow rule runs writes.
- Chosen: rules kept, the hook writes the sentence; if it fails, today's question remains with the agent's text.

## Design probe

Uncovered: own terminal, dashboard buttons: Not included. `Monitor` (its rule asks, agent's text): Not included.
General form: one table of "what a yes does".
Wins: no retry.
Cost: a refused glued call.
Changeability: `scripts/lib/asks.js`, data rows.
Loop: a new asking verb, switch or setup flag opens it; its row closes it; value 5's test fails in CI until then.

## Rollout

- No migration. An older plugin with a newer copy drops the answer: today's question remains.
- Undo: revert the PR.

## Contract

- New: `trickster show [--story <id> | --detect]`, the refusal texts, the hook's `ask` answer.
- Changed: agent texts read with `trickster show`.

## Test plan

Journey ask (test/unit/ask-gate.test.js):
  1. `switch nightRun 12:00` alone, temp repo with spaces and non-ASCII → `ask`, the table sentence; every other field of `tool_input` is deep-equal.
  2. `node "<folder (1)>/bin/trickster.js" switch autoMerge on` and `Trickster switch autoMerge on` → `ask`.
  3. `trickster switch autoMerge on 2>&1 | grep x`, `x; trickster work light`, `bash -c "…"`, a heredoc fed to `bash` → refused; after `cd x &&` the message says go to `x` first; Bash and PowerShell.
  4. `git commit -m "trickster switch x on"`, a heredoc to a file, `show` → no answer.
  5. Bare `switch`, `profile`, `work`, `setup --detect`, `switch --help` → refused with the free form.
  6. No ship-ask rule, night on: `ship`, `merge 5 --auto` → pass, no answer. With the rule, night off → `ask`.
  7. Night on: `switch autoMerge on` refused with value 4's text; `switch nightRun off`, `work --away off` → `ask`. Away: the text names "back".
  8. `approve --all` refused; `approve <lane>` → the sentence holds the exact command.
  9. Second rewriter: `rtk-step.js`, the project's ask rules, a change → no output.
  10. Through `hooks/pinned.js` with fact-guard and shell-gates: stdout holds `ask` and `updatedInput`.
Rules (same file): value 5's coverage; no empty value.
Journey show (test/unit/show.test.js):
  1. `show` → the three blocks in order; `.git` and the worktree byte-identical; `show x` exits 1; no rule of `ASK` or `RULES` matches `show`, `show --detect`, `show --story 5`.
Real run, desktop app, through the installed plugin: `show` asks nothing with the offer accepted; `switch nightRun` shows the sentence in Bash, in PowerShell, in auto mode and from a subagent; after Allow, a call with `timeout` and `run_in_background` true runs in the background with its command unchanged; a call without a `description` also shows the sentence. Note: `fact-guard.js` refuses a subagent's switch today, so the subagent step needs a change it may make (`ship` with its rule).
Test files: `test/unit/ask-gate.test.js`, `test/unit/show.test.js`

## Status

Built 24-12, with one review fix round; the real run in the desktop app is not done. Where the build differs from the table:
- A value that stays says `It is already <value>, so that does not change.` and offers no undo.
- `profile --clear` adds that it drops the proof and parallel-run choices, and with an undo, that the undo does not bring them back; the `--ci` sentence has no undo clause.
- A call that changes several things gets one sentence for each.

## Critique

- Untrue sentences: value 3
- ship/merge without the rule: value 3
- Hook writes the sentence: value 3
- Command forms: value 2
- Night, Away: value 4
- No added allow rule: value 1
- Touches, old tests, in flight: Touches
- show, not settings: value 1
- Stub drops the answer: Part C
- setup --answers: table
- Sentences: table
- ship/merge, unattended: values 3, 4
- Real run, deep-equal: tests
Owner: recommended answers, unattended 24-12, values 8274cbbf, main 43ca01da5

<!-- template: spec v4 -->
# Exact setup and sleep guards (#1366)

Feature: The setup guard and the sleep guard judge what a command does (#1366)
Targets: none (no screen change)
Goal: A harmless command is not refused for words inside its text.
Concepts: problem false positive; design allow-list, fail closed; code `scan`, `cleaned` (`scripts/hooks/shell-runs.js`)
What it is: You get guards that stop refusing the harmless commands listed here.
Why: Words in a path, a note or a search pattern are read as a command, and agents redo the work another way.
How it works for you: A note, a search or a script run passes; every dangerous form refused today is still refused.
What changes: Two kinds of certain data are blanked before judging; four word rules get exact.
Who: every agent and the main conversation, many times a day
Use case: an agent writes a note or runs its own script, and a guard refuses it for a word in the text.
Not included: everything under Known limits.
Threat model: a hurried agent, not an attacker (`docs/specs/trust-model.md`, `docs/specs/guards-judge-what-runs.md`).

## Root cause

| Case | Function that decides | Why text reads as a command |
|---|---|---|
| A path ending in `trickster` before another argument (#1377, #1378) | the "subcommand is not a plain word" branch of `rawRefusal`, `git-flags-parse.js` | any `node` argument holding "trickster" counts as the launcher, so the next word is read as a subcommand |
| A note heredoc that names a guarded word (#1366 today) | `rawCalls`, `flat`, `trust-guard` `refusal` | the body is read as commands, or as part of one scope |
| `grep` for an owner command or a hook name | `refusalOf`, `main`, `fact-guard.js` | the pattern is matched like a command |
| `cat` of a chat hook (#1335) | `main`, `fact-guard.js` | the name anywhere refuses |
| `start=$(date); echo trickster` (#1334) | `runnerIn`, `git-flags-flat.js` | a variable name counts as the runner `start` |
| `sleep` after `#` in a comment | `trapFor`, `shell-traps.js` | `parse` knows no comments |
| `for i in …; do trickster story accept $i; done` in the main conversation | `callerAgent`, `scripts/story/call-log.js` | the refusal is **right** (the caller cannot be proved); the message is wrong |

## Improve

- One function says what is data. A new data position goes there, with a "Must pass" row and a "Must stay refused" row.

## Fix

Build order: A messages and tests, B `rawRefusal`, C `runnerIn`, D `readersOnly`, E sleep, F `shell-data.js`.

1. **Messages:**
   - `trust-guard` adds "To edit a file that only names it, use the Edit tool."
   - The sleep message says "call the Monitor tool".
   - `scripts/story/cli.js`, for a call not recognised: "your own call was not recognised (a variable or a loop?): run each one as a plain command with the literal number".
2. **Launcher:** only the "subcommand is not a plain word" branch of `rawRefusal` is skipped. `setup`, `tricksterArgs`, `--%` and `mainOnly` stay. All of these must hold:
   - the program is `node`;
   - its first argument, quotes stripped, matches `^[\w.\/:\\ -]+$`, does not start with `-`, is not `inspect`, and its base name is not the launcher;
   - the argument holding "trickster" holds a `/` or a `\`: a bare name (`npx-cli.js trickster "$v"`) stays refused.
3. **`runnerIn`:** a word with `=` directly after it is no runner.
4. **Chat hooks:** new `readersOnly(command)` in `trust-guard.js`, true only when all of these hold:
   - `UNMODELLED` does not match and `parse` is not broken;
   - every pipe stage passes `stageOk` and none is a shell wrapper;
   - there is no `>`.

   `main` in `fact-guard.js` keeps the two hook names in its own test and refuses a match unless `readersOnly` is true. `trust-guard`'s `NAME` is not involved.
5. **Sleep:**
   - `gate` resets `clock.start`.
   - `trapFor` calls `cleaned(line, powershell)` only after it found a sleep in the typed line, and refuses when both hold one.
   - A throw from `cleaned` keeps the refusal.
   - The PowerShell flag goes to `cleaned` only: `parse` reads as today.
6. **New `scripts/hooks/shell-data.js`, `dataless(line, powershell)`** blanks certain data. `scan` (unchanged) gives the programs of the line, those inside `$( )` too; a small walker in `shell-data.js` finds the positions.
   - It acts only when **every** command starts with the literal word `cat`, `grep`, `rg`, `echo`, `cd`, `ls` or `true`: bare, no path, no wrapper (`xargs`), no assignment before it.
   - Returned unchanged: a PowerShell line, a line with a comment, any `<(` or `>(`, `rg --pre`, an unclosed quote or heredoc, any `<<` that is not the form below.
   - Blanked 1: the body lines of a heredoc fed to `cat`, with or without a redirect (`shell-gates.js` and `fact-guard.js` also judge the line without it). The end word is only `'WORD'` or `"WORD"`, WORD being `[A-Za-z_]\w*`, followed by a blank, an operator or the line end. The opener and end line stay.
   - Blanked 2: the `grep` pattern, replaced by `''`, only when:
     - every option in that command is a short cluster without `e`, `f`, `d`, `D` (any long option: unchanged);
     - the pattern holds no `$` and no backtick;
     - it is one whole quoted word, or only letters, digits, `_ . / -` (no brace expansion);
     - it is no redirect or redirect target.
   - No `rg` pattern is blanked: `rg -g <glob>` would lose its file selector, and no "Must pass" row needs it.
7. **Where `dataless` applies:** `check` in `git-flags.js`; `refusal` and the chat-hook check in `fact-guard.js`. It runs on the typed line, **before** `cleaned`, which would drop the comment that keeps a line unchanged. The call log keeps the typed line.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | messages and tests | 1 |
| B | the launcher branch in `rawRefusal` | 1 |
| C | `runnerIn` | 1 |
| D | `readersOnly` for the chat hooks | 1 |
| E | the sleep guard | 1 |
| F | `shell-data.js`: edits of search patterns and heredoc bodies share one simple shape: outside bodies, every line contains only plain words (`A-Z a-z 0-9 _ . / : = , + % @ -`), same-line closed quotes, `$NAME` or `${NAME}`, whitespace and the redirect operators the passing rows need (`<<`, `>`, `>>`); quotes also allow literal spaces, tabs, `# ; & \| < > ! ? *` and the other quote; the search pattern's own word may contain anything its same-line closed quotes hold, with a double-quoted pattern containing neither `$` nor a backtick. One forward reader chooses bodies and ends only at the exact end word; line ends are LF throughout or CR LF throughout, with every CR part of CR LF; the typed text stays if an end matches only after trimming or its opener positions differ from `scan` (Spec value 2). | 1 |

## Use cases
- An agent runs its own script with a path holding `trickster` → Spec value 1
- An agent writes a note that names a guarded word → Spec value 1
- An agent searches for a command's words or reads a chat hook → Spec value 1
- A dangerous command in any form refused today → Spec value 2
- An inline script whose code only names a guarded word → Not included

## User journeys
First and daily:
- 1. an agent writes a note that names `trickster setup` 2. it is written → test: exact-guards
Failure and recovery:
- 1. a `node -e` call names a trust file 2. refused with "use the Edit tool" 3. the edit passes → test: exact-guards
Another person or machine: none: same as First and daily above
Leaving and off: none: no new state, setting or switch

## Spec values

1. Make the setup guard and the sleep guard more exact: they judge what a command does, not words inside its text.
2. Every form dangerous today stays refused, shown by tests and a security review.

## Must pass (each refused on today's main)

| Command |
|---|
| `node m.js C:/x/trickster C:/y` |
| `node edit.js docs/trickster/setup-flow.md docs/x.md` |
| `cat > n.md <<'EOF'` / `trickster setup` |
| `cat >> n.md <<'EOF'` / ``start trickster with `trickster dashboard` `` |
| `cat > t.test.js <<'EOF'` naming `approvals.json` |
| `grep -rn "trickster set " docs`; `grep -n switch-chat hooks/hooks.json` |
| `cat scripts/hooks/switch-chat.js` |
| `start=$(date); echo trickster` |
| `git status # then; sleep 5` |

## Must stay refused (each refused on today's main)

| Forms | Why it still is |
|---|---|
| `trickster setup`; `npx -y trickster@latest setup`; `npm exec trickster -- setup`; `node .trickster/pkg/v/bin/trickster.js setup`; `node --require x bin/trickster.js setup`; `timeout 60 trickster setup`; `bash -c "trickster setup"` | launcher |
| `node inspect bin/trickster.js setup`; `node "bin/trickster.js" "$v"` | `inspect` and quotes |
| `node $NODE_FLAGS bin/trickster.js setup`; `node $TRICKSTER setup`; ``node `npm root -g`/trickster/bin/trickster.js setup``; `node bin/trickster.mjs setup` | launcher or `setup` |
| `node $NODE_FLAGS bin/trickster.js "$v"` | the first argument is not plain |
| `node /usr/lib/node_modules/npm/bin/npx-cli.js trickster setup`; the same ending `trickster "$v"` | a bare `trickster` |
| `trickster audit --stories`; `trickster "$v"`; `trickster set x y`; `trickster switch nightRun on`; `trickster switch $n on` | owner verbs |
| `git commit -n`; `git push --no-verify`; `git stash`; `gh pr merge 1`; `git commit -m "x" -n`; a note heredoc, then `git commit -n -F m` | unlisted program |
| `bash <<'EOF'` or `cat <<'EOF' \| sh` with `git push --no-verify` | unlisted program |
| `cat <<EOF` with `$(git push --no-verify)`; `git commit -m "$(git push --no-verify)"`; `echo "$(rm .trickster/state/x)"` (test folder: the main checkout) | substitution |
| `tee >(sh) <<'EOF'` with `trickster setup`; `echo 'trickster set a b' > >(sh)` | `>(` |
| `echo .git/trickster/approvals.json \| xargs tee`; `echo .trickster/dashboard-key \| xargs cat` | `xargs` |
| `sed -f - x <<'EOF'` with `1e trickster set a b` | `sed` unlisted |
| `cat > ./ls <<'EOF'` with `trickster setup`, then `./ls` | a path is no listed word |
| `cat > .husky/pre-commit <<'EOF'` with `trickster setup`, then `git commit -m x` | `git` unlisted |
| `grep -e x .trickster/dashboard-key`; `grep .trickster/dashboard-key -e .` | `e` in the command |
| `grep "$(echo x > .git/trickster/approvals.json)" f`; `grep "$(cat .trickster/dashboard-key)" f` | `$` in the pattern |
| `rg -uu -g dashboard-key . .trickster` | no `rg` blanking |
| `cat a > b # <<'EOF'`, then `trickster story done 1`, then `EOF` | the opener is in a comment |
| A quoted `cat` heredoc whose first newline after the opener is inside a scanned command (a continuation or open quote) | part F keeps the typed text and its refusal; that newline does not start the body |
| `echo x > .git/trickster/approvals.json`; `cat .trickster/dashboard-key`; `cat .trickster/state/hook-calls.jsonl` | targets and operands stay |
| `echo x \| node scripts/hooks/switch-chat.js`; `cat scripts/hooks/switch-chat.js > a.js; node a.js` | not readers only |
| `echo "$(echo x \| node scripts/hooks/switch-chat.js)"`; `cat <(node scripts/hooks/switch-chat.js)`; `cat $(node scripts/hooks/switch-chat.js)` | `UNMODELLED` |
| `sleep 5`; `until [ -f x ]; do sleep 5; done`; PowerShell `Start-Sleep 5` | foreground sleep |
| `printf -v 'a[$(sh -c "trickster setup")]' x`; `git -c alias.x='!git push --no-verify' x` | unlisted program |

## Known limits

- Still refused, though harmless: code in `node -e` or a heredoc into an interpreter; `sed` text naming a guarded word (`sed -i 's/a/approvals.json/' test/x.js`; #1330, #1379); commit messages and `gh` bodies with such words (use `-F <file>`, `--body-file`); a note plus `git add` in one call (use two); every PowerShell case; `rg` for a command's words; a script run whose path has a letter outside ASCII and ends in `trickster`; an owner command with a variable inside a note (`holdsVariable`, `fact-guard.js`).
- Passes, though it can do harm: a script written in one call and run in a later one; a sleep after `${x/ #/}`, which `cleaned` reads as a comment.

## Touches

**Files and callers**

| File | Change and callers |
|---|---|
| `scripts/hooks/shell-data.js` (new) | `dataless`; called by `git-flags.js`, `fact-guard.js` |
| `scripts/hooks/git-flags-parse.js` | `rawRefusal` (called by `git-flags.js` `refusal`) |
| `scripts/hooks/git-flags.js` (259 lines, limit under 260) | `check`: calls `dataless` inside its existing lines; no line added |
| `scripts/hooks/git-flags-flat.js` | `runnerIn` |
| `scripts/hooks/fact-guard.js`, `trust-guard.js` | `dataless`, `readersOnly`, message |
| `scripts/hooks/shell-traps.js` | `gate`, `trapFor`, message (`parse` also serves `no-python.js`: unchanged) |
| `scripts/story/cli.js` | the not-recognised line |

**Gone or changed**: changed `your own call was not recognised: type it as one plain command` (A); changed `use Monitor with an until-loop` (A); changed `A read passes as a plain call` (A)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/gaps-run-22-12.test.js` | update | the pinned not-recognised line | A |
| `test/install/fast-hooks-throw.test.js` | update | the refusal's trigger is a run of the chat hook, not an echo of its name | D |
| `test/unit/guard-message.test.js` | update | the refused heredoc has a live body; the quoted note passes | F |
| `test/unit/lane-approval-chat-guards.test.js` | update | a plain reader passes; running forms stay refused | D |
| `test/unit/switches-from-chat-guards.test.js` | update | a plain reader passes; running forms stay refused | D |

**Lanes** unit, install, story
**Build items** 6
**In flight**: #1330 and #1376 (same guards); other open PRs not checked

- #1330: takes the `start` variable, heredoc text into `cat`, the chat hook read. Not its `sed` and inline script cases.
- #1376: not taken. Those are commands the commit guard misses (`redirects.js`).

**Route** risky (safety hooks): test-writer, card review, security review.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Blank two kinds of data, on a line of seven programs | **chosen** |
| Also `echo` text, commit messages, `gh` bodies, `sed` scripts, PowerShell | lost: no "Must pass" row needs them |
| A `Monitor` exception for sleep | lost: `hooks/hooks.json` gives `Monitor` only `fact-guard`, so `shell-traps` never sees it |
| One exception per refused case | lost: the next word rule reads data again |

- #1200 rejected reading text as data for two reasons. "Too little gain": the user's decision of 26-12 replaces it.
- "Ways through": the narrow version answers it: seven programs, two data positions, nothing inside `$( )`.

## Design probe
Uncovered: the Known limits.
General form: the shell guards ask one function what is data.
Wins: the listed refusals stop.
Cost: one more pass over each shell line; one security review.
Changeability: the program list and data positions are data in `shell-data.js`.
Loop: none: no state is opened

## Rollout
- No setting, no state, no migration. Undo: revert.

## Contract
- Exit codes stay. Three messages change.

## Test plan
Journey exact-guards (`test/unit/exact-guards.test.js`):
- Each table row goes as text through `runGates` (`shell-gates.js`) and `main` (`fact-guard.js`), as a subagent's call, with the working folder set in the test.
- A "Must pass" row passes both; a "Must stay refused" row is refused by at least one.
- A call the log cannot match prints the new line.

Test files: `test/unit/exact-guards.test.js`, `test/unit/exact-guards-boundaries.test.js`

## Critique
Critic: spec-reviewer 26-12 at c73ee79bb, 8 findings, all taken
- 1: A substitution or `>(` could read the data. → Spec value 2
- 2: "Removed" was undefined and moved the next word. → Spec value 2
- 3: Listed programs could use the data as names or code. → Spec value 2
- 4: The reader test let a copied chat hook run. → Spec value 2
- 5: Table rows did not match today's main. → Spec value 2
- 6: `launcherTail` loosened `inspect` and quoted forms. → Spec value 2
- 7: False claims in the text. → Spec value 2
- 8: One small change, two data positions, seven programs. → Spec value 1
Owner: agreed 26-12, values b78d15b4, main f47d7d2de

## Status
- 26-12: critic findings worked in; nothing built. No open question for the owner.
- 26-12: a builder's read of baba8cdca, 6 points, all taken; three rules made tighter than it asked (bare `trickster`, no `rg` blanking, plain or quoted pattern).
- Checked on today's main by text to `git-flags` `gate`, `shell-traps` `gate` and `fact-guard` `refusal` and `main`: every table row is refused; blanked forms of the heredoc and `grep` rows pass. The other fixes are not tried: not built.
- The rows added after the builder's read: each refused by `runGates` or `main` on today's main, by text.
- 26-12: tests first: the commit "Tests first: exact setup and sleep guards (failing)".
- 27-12: parts A-F implemented.

| Verification | Result |
|---|---|
| Guard tables | All 10 harmless forms pass both entries; all 58 dangerous forms stay refused, as text in a fresh temporary project. |
| Boundaries | Quoting, option expansions, redirects, incomplete syntax and clock failures checked without executing guarded commands. |
| Budgets | `git-flags.js` stays at 259 lines; `check` loads 108 modules. |
| Review fixes | Continued heredoc openers stay refused; the reader, note and sleep-failure cases have separate tests. |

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
| A path ending in `trickster` before another argument (#1377, #1378) | `rawRefusal`, `git-flags-parse.js`; `setup`, `git-flags.js` | any `node` argument holding "trickster" counts as the launcher |
| A note heredoc that names a guarded word (#1366 today) | `rawCalls`, `flat`, `trust-guard` `refusal` | the body is read as commands, or as part of one scope |
| `grep` for an owner command or a hook name | `refusalOf`, `main`, `fact-guard.js` | the pattern is matched like a command |
| `cat` of a chat hook (#1335) | `main`, `fact-guard.js` | the name anywhere refuses |
| `start=$(date); echo trickster` (#1334) | `runnerIn`, `git-flags-flat.js` | a variable name counts as the runner `start` |
| `sleep` after `#` in a comment | `trapFor`, `shell-traps.js` | `parse` knows no comments |
| `for i in …; do trickster story accept $i; done` in the main conversation | `callerAgent`, `scripts/story/call-log.js` | the refusal is **right** (the caller cannot be proved); the message is wrong |

## Improve

- One function says what is data. A new data position goes there, with a "Must pass" row and a "Must stay refused" row.

## Fix

1. **New `scripts/hooks/shell-data.js`, `dataless(line, powershell)`** blanks certain data. A PowerShell line is returned unchanged.
   - It acts only when **every** command of the line, those inside `$( )` too, starts with the literal word `cat`, `grep`, `rg`, `echo`, `cd`, `ls` or `true`: bare, no path, no wrapper (`xargs`), no assignment before it.
   - Unchanged also: any `<(` or `>(`, `rg --pre`, an unclosed quote or heredoc.
   - Blanked 1: the body lines of a heredoc with a quoted end word, fed to `cat`, with a literal `>` or `>>` target. The opener and end line stay.
   - Blanked 2: the `grep` or `rg` pattern, replaced by `''`. Only when every option before it is a short cluster without `e`, `f`, `d`, `D`.
2. **Where it applies:** `check` in `git-flags.js`; `refusal` and the chat-hook check in `fact-guard.js`. The call log keeps the typed line. A line it leaves unchanged is judged as today.
3. **Launcher:** `launcherTail(words)` in `git-flags-parse.js`, for `rawRefusal`, `setup` and `tricksterArgs` (`agent-verbs.js`).
   - Quotes are stripped first.
   - After `node`, a first argument that is no option and not `inspect` is the only one that can be the launcher, by base name.
   - Else, and for `npx`, `npm`, `pnpm`, `yarn`, `bunx`: as today.
4. **`runnerIn`:** a word glued to `=` is no runner.
5. **Chat hooks:** new `readersOnly(command)` in `trust-guard.js`: every statement is a reader and there is no `>`. `main` in `fact-guard.js` keeps the two hook names in its own test and refuses a match unless `readersOnly` is true. `trust-guard`'s `NAME` is not involved.
6. **Sleep:** `trapFor` refuses a sleep only when the typed line and `cleaned(line, powershell)` both hold one. `gate` passes the PowerShell flag.
7. **Messages:**
   - `trust-guard` adds "To edit a file that only names it, use the Edit tool."
   - The sleep message says "call the Monitor tool".
   - `scripts/story/cli.js`, for a call not recognised: "your own call was not recognised (a variable or a loop?): run each one as a plain command with the literal number".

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
| `trickster audit --stories`; `trickster "$v"`; `trickster set x y`; `trickster switch nightRun on`; `trickster switch $n on` | owner verbs |
| `git commit -n`; `git push --no-verify`; `git stash`; `gh pr merge 1`; `git commit -m "x" -n`; a note heredoc, then `git commit -n -F m` | unlisted program |
| `bash <<'EOF'` or `cat <<'EOF' \| sh` with `git push --no-verify` | unlisted program |
| `cat <<EOF` with `$(git push --no-verify)`; `git commit -m "$(git push --no-verify)"`; `echo "$(rm .trickster/state/x)"` (test folder: the main checkout) | substitution |
| `tee >(sh) <<'EOF'` with `trickster setup`; `echo 'trickster set a b' > >(sh)` | `>(` |
| `echo .git/trickster/approvals.json \| xargs tee`; `echo .trickster/dashboard-key \| xargs cat` | `xargs` |
| `sed -f - x <<'EOF'` with `1e trickster set a b` | `sed` unlisted |
| `cat > ./ls <<'EOF'` with `trickster setup`, then `./ls` | a path is no listed word |
| `cat > .husky/pre-commit <<'EOF'` with `trickster setup`, then `git commit -m x` | `git` unlisted |
| `grep -e x .trickster/dashboard-key` | `e` in the cluster |
| `echo x > .git/trickster/approvals.json`; `cat .trickster/dashboard-key`; `cat .trickster/state/hook-calls.jsonl` | targets and operands stay |
| `echo x \| node scripts/hooks/switch-chat.js`; `cat scripts/hooks/switch-chat.js > a.js; node a.js` | not readers only |
| `sleep 5`; `until [ -f x ]; do sleep 5; done`; PowerShell `Start-Sleep 5` | foreground sleep |
| `printf -v 'a[$(sh -c "trickster setup")]' x`; `git -c alias.x='!git push --no-verify' x` | unlisted program |

## Known limits

- Still refused, though harmless: code in `node -e` or a heredoc into an interpreter; `sed` text naming a guarded word (`sed -i 's/a/approvals.json/' test/x.js`; #1330, #1379); commit messages and `gh` bodies with such words (use `-F <file>`, `--body-file`); a note plus `git add` in one call (use two); every PowerShell case.
- Passes, though it can do harm: a script written in one call and run in a later one; a sleep after `${x/ #/}`, which `cleaned` reads as a comment.

## Touches

**Files and callers**

| File | Change and callers |
|---|---|
| `scripts/hooks/shell-data.js` (new) | `dataless`; called by `git-flags.js`, `fact-guard.js` |
| `scripts/hooks/git-flags-parse.js` | `launcherTail`; `rawRefusal` (called by `git-flags.js` `refusal`) |
| `scripts/hooks/git-flags.js` (259 lines, limit under 260) | `check`, `setup`: no line added |
| `scripts/hooks/git-flags-flat.js` | `runnerIn` |
| `scripts/hooks/agent-verbs.js` | `tricksterArgs` |
| `scripts/hooks/fact-guard.js`, `trust-guard.js` | `dataless`, `readersOnly`, message |
| `scripts/hooks/shell-traps.js` | `gate`, `trapFor`, message (`parse` also serves `no-python.js`: unchanged) |
| `scripts/story/cli.js` | the not-recognised line |

**Gone or changed**: `changed` three messages (Fix 7)
**Old tests**: rows that pin an old message are updated; no other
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
- Every "Must pass" row passes `git-flags`, `shell-traps` and `fact-guard`, called with text.
- Every "Must stay refused" row is refused, with the working folder set in the test.
- A call the log cannot match prints the new line.

Test files: `test/unit/exact-guards.test.js`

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
- Checked on today's main by text to `git-flags` `gate`, `shell-traps` `gate` and `fact-guard` `refusal` and `main`: every table row is refused; blanked forms of the heredoc and `grep` rows pass. The other fixes are not tried: not built.

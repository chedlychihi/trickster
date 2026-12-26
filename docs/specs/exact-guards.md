<!-- template: spec v4 -->
Feature: The setup guard and the sleep guard judge what a command does (#1366)
Targets: none (no screen change)
Goal: A harmless command is not refused for words inside its text.
Concepts: problem false positive; design allow-list, fail closed; code `scan`, `cleaned`, `behindWrapper` (`scripts/hooks/shell-runs.js`)
What it is: You get guards that refuse only a command that can really do the forbidden thing.
Why: Words in a path, a note or a search pattern are read as a command, and agents redo the work another way.
How it works for you: A note, a search or a measurement run passes; every dangerous form is refused as before.
What changes: One shared reading marks what is certainly data; the guards judge the rest.
Who: every agent and the main conversation, many times a day
Use case: an agent writes a note or runs its own script, and a guard refuses it for a word in the text.
Not included: code inside an inline script; script files; see Alternatives.
Threat model: a hurried agent, not an attacker (`docs/specs/trust-model.md`, `docs/specs/guards-judge-what-runs.md`).

## Root cause

Checked by calling `git-flags` `gate`, `fact-guard` `refusal` and `shell-traps` `gate` with text on today's main. Nothing was run.

| Case | Function that decides | Why text reads as a command | After |
|---|---|---|---|
| A path ending in `trickster` before another argument (#1378, #1377) | `rawRefusal`, `git-flags-parse.js`; `setup`, `git-flags.js` | any `node` argument holding "trickster" counts as the launcher | passes |
| `node edit.js <path through trickster/> <file>` (#1370) | same | same | passes |
| A quoted heredoc into `cat` with a line `trickster setup` | `rawCalls`, `git-flags-parse.js` | splits at every line break, knows no heredoc | passes |
| A memory note: heredoc with "start", "trickster", a backtick | `flat`, `git-flags-flat.js` | reads the whole line as one scope, data included (#391) | passes |
| `start=$(date); echo trickster` (#1334) | `runnerIn`, `git-flags-flat.js` | a variable name counts as the runner `start` | passes |
| `echo "$(date)" && sed -i 's/a/See . git commit/' n.md` (#1330) | `runnerIn` | `.` in the sed text counts as the runner | passes |
| `grep -rn "trickster set " docs` | `refusalOf`, `fact-guard.js` | matches owner words anywhere in the part | passes |
| `cat scripts/hooks/switch-chat.js` (#1335; met while writing this) | `main`, `fact-guard.js` | `/switch-chat/i` on the whole line | passes |
| `cat > t.test.js <<'EOF'` naming `approvals.json` (#1368, #1373) | `refusal`, `trust-guard.js` | any name plus `<<` or `(` refuses | passes |
| `node -e` or a heredoc into `node` naming a guarded word (#1368, #1370, #1373, #1379) | `call`, `git-flags-nest.js`; `trust-guard` | code cannot be judged | **stays refused**; the line says to use Edit, or Write a script file |
| `for i in …; do trickster story accept $i` in the main conversation | `callerAgent`, `scripts/story/call-log.js`; `run`, `ends.js` | the logged words hold `$i`, so no line matches; an agent near in time takes the refusal | **stays refused, rightly**: the caller cannot be proved. Only the message is wrong |
| A `sleep` after `#` in a comment | `trapFor`, `shell-traps.js` | `parse` knows no comments | passes |
| A `Monitor` call with an until-loop (story note, 26-12) | `shell-traps` `gate` | not reproduced: `hooks/hooks.json` gives `Monitor` only `fact-guard`; not tried live | `gate` never refuses a sleep for `Monitor` |
| Foreground shell `until …; do sleep 15; done` | `trapFor` | it is a real foreground wait | **stays refused**; the line says "call the Monitor tool" |

The exact commands of the five story cases were not recorded; each row is the form its step describes.

## Improve

- One reading decides what is data. A guard never matches words on the raw line again.
- One table of wrong refusals (below) runs against every shell gate, so a new word rule that reads data fails a test.

## Fix

1. **New `scripts/hooks/shell-data.js`: `dataless(line, powershell)`** returns the line with certain data removed. It uses `scan`, `cleaned` and `behindWrapper`.
   - It acts only when **every** command on the line has a listed program: `cat tee grep rg echo head tail ls wc cd true`, `sed`, `git commit|log|grep|diff|show|status|add`, `gh issue|pr`, `Set-Content Add-Content Out-File Select-String Write-Output Get-Content`.
   - Any other program, `git -c`, `rg --pre`, `grep -f`, an unclosed quote or heredoc: the line is returned unchanged.
   - Removed, and nothing else: a heredoc with a **quoted** end word, or a PowerShell `@'…'@`, at top level; `echo` arguments; the `grep`, `rg`, `Select-String` pattern; `git commit -m`; `gh --body|--title`; a `sed` script that is a plain `s` command with flags from `g p i I` and digits.
   - Never removed: redirect targets, file operands, anything inside `$( )`, backticks, `<( )` or an unquoted heredoc.
2. **Callers:** `git-flags` `gate`, `fact-guard` `refusal` and `main` judge `dataless(line)`. An unchanged line is judged as today.
3. **Launcher:** one `launcherTail(words)` in `git-flags-parse.js` for `rawRefusal`, `setup` and `tricksterArgs` (`agent-verbs.js`). After `node`, when the first argument is no option, only that argument can be the launcher, by base name. With an option first: as today. `npx`, `npm`, `pnpm`, `yarn`, `bunx`: as today.
4. **`runnerIn`:** a word glued to `=` is no runner.
5. **Chat hooks:** `lane-ok-chat` and `switch-chat` use `trust-guard`'s reader test: a line of readers only passes, any other naming is refused.
6. **Sleep:** `gate` passes `Monitor`; `trapFor` reads the `cleaned` line.
7. **Messages:**
   - `trust-guard`: adds "To edit a file that only names it, use the Edit tool."
   - Call not recognised (`scripts/story/cli.js`): replaces the subagent line with "your own call was not recognised (a variable or a loop?): run each one as a plain command with the literal number".

## Use cases
- An agent runs its own script with a path holding `trickster` → Spec value 1
- An agent writes a note or test that names a guarded word → Spec value 1
- An agent searches for a command's words → Spec value 1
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

## Must stay refused

| Form (typed by a subagent where it matters) | Held by |
|---|---|
| `trickster setup`; `npx -y trickster@latest setup`; `npm exec trickster -- setup`; `node .trickster/pkg/<v>/bin/trickster.js setup`; `node --require x bin/trickster.js setup`; `timeout 60 trickster setup`; `bash -c "trickster setup"` | launcher by base name; option first as today |
| `trickster audit --stories`; `trickster "$v"`; `trickster set x y`; `trickster switch nightRun on` | launcher, `refusalOf` |
| `git commit -n`, `git push --no-verify`, `git stash`, `gh pr merge 1`, plain, wrapped, or after a note heredoc | unlisted or guarded command, never removed |
| `bash <<'EOF'` … `git push --no-verify`; `cat <<'EOF' \| sh`; `cat > x.sh <<'EOF' …; sh x.sh` | `sh` or `bash` on the line: nothing removed |
| `cat <<EOF` with `$(git push --no-verify)` or backticks | unquoted body runs |
| `git commit -m "$(…)"`, `echo "$(rm .trickster/state/x)"` | substitutions are never removed |
| `printf -v 'a[$(sh -c "…")]' x` | `printf` is not listed |
| `echo x > .git/trickster/approvals.json`; `cp`, `tee`, `sed -i` on a trust file | targets and operands stay |
| `sed 's/x/y/e'`, `sed 's/x/y/w file'`, `sed -f f`; `rg --pre sh`; `git -c alias.x='!…' x` | not a plain form |
| `cat .trickster/dashboard-key`; `cat` of `hook-calls.jsonl` | operands stay |
| `echo '{…}' \| node scripts/hooks/switch-chat.js` | `node` is no reader |
| `sleep 5`, `Start-Sleep 5`, an until-loop with `sleep`, in a foreground shell | `trapFor` |
| A loop or variable call of an owner or story-ending verb | `holdsVariable`, `callerAgent`, unchanged |

## Must pass (wrong refusals)

| Command | Value |
|---|---|
| `node m.js C:/x/trickster C:/y` | 1 |
| `node edit.js docs/trickster/setup-flow.md docs/x.md` | 1 |
| `cat > n.md <<'EOF'` / `trickster setup` | 1 |
| `cat >> n.md <<'EOF'` / ``start trickster with `trickster dashboard` `` | 1 |
| `cat > t.test.js <<'EOF'` naming `approvals.json` | 1 |
| `grep -rn "trickster set " docs`; `grep -n switch-chat hooks/hooks.json` | 1 |
| `cat scripts/hooks/switch-chat.js` | 1 |
| `start=$(date); echo trickster` | 1 |
| `sed -i 's/a/See . git commit/' n.md` after `echo "$(date)" &&` | 1 |
| `git status # then; sleep 5`; a `Monitor` until-loop | 1 |

## Touches

**Files and callers**

| File | Change and callers |
|---|---|
| `scripts/hooks/shell-data.js` (new) | `dataless`; called by `git-flags.js`, `fact-guard.js` |
| `scripts/hooks/git-flags-parse.js` | `launcherTail`; `rawRefusal` (called by `git-flags.js` `refusal`) |
| `scripts/hooks/git-flags.js` (256 lines) | `setup`, `gate` (called by `shell-gates.js`) |
| `scripts/hooks/git-flags-flat.js` | `runnerIn` |
| `scripts/hooks/agent-verbs.js` | `tricksterArgs` |
| `scripts/hooks/fact-guard.js`, `trust-guard.js` | data removal; chat hooks; message |
| `scripts/hooks/shell-traps.js` | `gate`, `trapFor`, sleep message (`parse` also serves `no-python.js`: unchanged) |
| `scripts/story/cli.js` | the not-recognised line |

**Gone or changed**: `changed` the two messages (7); `changed` the sleep message
**Old tests**: none expected to drop; rows of `test/unit/shell-traps.test.js` or `guard-fixes.test.js` that pin an old message are updated
**Lanes** unit, install, story
**Build items** 7
**In flight**: #1330 and #1376, same guards (below); other open PRs not checked

**Overlap**
- #1330: taken in: the sed sentence, the `start` variable, heredoc text, the chat hook read, the plain `sed s` (#1379). Not taken: its inline script (code). Its `for` loop: the command was not recorded; not tried.
- #1376: not taken. Those are commands the commit guard **misses** (`redirects.js`); the fix adds refusals in another function.

**Route** risky (safety hooks): test-writer, card review, security review.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| One data reading, only on a line of listed programs | **chosen** |
| One exception per refused case | lost: the next word rule reads data again |
| Free spans on any line | lost in #1200: `printf -v` and old Bash opened ways through |
| A full shell parser | lost: a dependency or a large file |

#1200 rejected reading text as data. The owner's decision of 26-12 asks for it; its two ways through are closed here (`printf` not listed, nothing freed inside `$( )`).

Not included: code in `node -e` or a heredoc into an interpreter; the commit form `"$(cat <<'EOF' …)"` (use `git commit -F <file>`); script files; matching a loop's call to its caller.

## Design probe
Uncovered: the Not included line above.
General form: every shell guard asks one function what is data.
Wins: the listed refusals stop; a new data position is one row in one table.
Cost: one more pass over each shell line; security review once.
Changeability: the program list and data positions are data in `shell-data.js`.
Loop: none: no state is opened

## Rollout
- No setting, no state, no migration. Undo: revert.

## Contract
- Exit codes stay. Two refusal messages and the sleep message change.

## Test plan
Journey exact-guards (`test/unit/exact-guards.test.js`):
- Every row of "Must pass" passes each shell gate and `fact-guard`, called with text.
- Every row of "Must stay refused" is refused; also in PowerShell spelling where one exists.
- A line the reading cannot close (open quote, open heredoc) is judged unchanged.
- A call the log cannot match prints the new line.

Test files: `test/unit/exact-guards.test.js`

## Status
- 26-12: spec written; nothing built. No critic read yet. No open question for the owner.

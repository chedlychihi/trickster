<!-- template: spec v4 -->
# The shell guards judge what a command really runs (#1200)

Goal: a forbidden command hidden in a text that does run is refused, as when it is typed plainly.
Use case: an agent writes a note with an unquoted heredoc that holds `$(git push --no-verify)`; the push runs and no guard sees it.
Targets: none (no screen change).
Threat model: a sloppy agent, not a hostile one (`docs/specs/trust-model.md`); a reader that cannot tell refuses.
Reuse: `scan` (`git-flags-nest.js`), the wrapper lists and `pastOptions` (`git-flags-parse.js`), `readings` (`behind-rtk.js`), `test/helpers/git-flags.js`.
Not included: leaving out texts that do not run (Alternatives); shell reads of the two chat hook files, since the Read tool opens both.

## What was checked

On `e593b228`, commands as JSON on stdin to `shell-gates.js` and `fact-guard.js`; nothing forbidden was run. "Built once": a scratch prototype gave the "after"; *planned*: not built yet.

**Runs, and passes today** ("push" is `git push --no-verify`, "done" is `trickster story done 5`, "rm state" is `rm .trickster/state/stories.json`)

| # | Command | After | Value |
|---|---|---|---|
| 1 | `cat <<EOF`, body `$(push)`, also with backticks | refused, built once | 1 |
| 2 | `git commit -F - <<EOF`, body `$(git stash)` | refused, built once | 1 |
| 3 | PowerShell `@"` … `$(push)` … `"@` | refused, built once | 1 |
| 4 | `cat <<\EOF` or `<<E"O"F`, its end, then push or `sh -c 'push'` | refused, *planned* | 2 |
| 5 | `# don't`, next line push or `sh -c 'push'`; PowerShell `<# don't #>`, then push | refused, *planned* | 2 |
| 6 | A body line `  EOF`, then `don't`, the real end, then push | refused, *planned* | 2 |
| 7 | `echo $'it\'s'`, next line push or `sh -c 'push'` | refused, *planned* | 2 |

Typed by a subagent; rows 8 to 15 are *planned*:

| # | Command | After | Value |
|---|---|---|---|
| 8 | done after `<<E"O"F` with `don't` in the body, after a false `  EOF` end, after `echo $'it\'s'`, after PowerShell `<# don't #>` | refused | 3 |
| 9 | `echo "$(done)"`, `echo "$(rm state)"`, also in an open heredoc or backticks | refused | 3 |
| 10 | `cd .trickster/state && echo "$(rm stories.json)"` | refused | 3 |
| 11 | PowerShell `@"` … `$(done)` or `$(rm state)` … `"@`; `bash -c 'echo "$(rm state)"'` | refused | 3 |
| 12 | done after `rtk`, `rtk bypass`; `rtk proxy "done"`, `rtk proxy "rm state"`, `echo "$(rtk done)"` | refused | 3 |
| 13 | done after `timeout 60`, `exec`, `sudo -u me`, `env X=1`, `npx`, `npx -y`, `if true; then` | refused | 4 |
| 14 | rm state after `exec`, `sudo -u me`, `npx`, `xargs -n 1` | refused | 4 |
| 15 | `rimraf .trickster`, `npx rimraf@5 .trickster`, `npx trickster@latest story done 5` | refused | 4 |
| 16 | `echo "$(cd .trickster/state && pwd)"; rm stories.json` | **passes, as today**: a `cd` in a body moves only the body | 3 |
| 17 | PowerShell `"` … backtick `rm state` backtick … `"` | **passes, as today**: a backtick is an escape there | 3 |
| 18 | PowerShell `$env:X=1; done`, `icm -ScriptBlock { done }`, `Start-Job { done }`, `% { rm state }` | refused, as today | 4 |

**Refused today:** `git stash list` and `git stash show -p stash@{0}` (row 19) pass only with the owner's yes (value 5).

**Root cause.** Each guard reads the line its own way; what it takes for text or a harmless first word is never judged:
- A heredoc body is always data, so what runs inside it goes unread.
- A misread comment, quote or heredoc end swallows the lines after it.
- `commandOf` and `tricksterArgs` each know only some wrappers.

## Use cases
- A command runs inside a heredoc or a PowerShell text → Spec value 1
- A command hides after a comment or a misread end → Spec value 2
- A subagent's command hides in a substitution → Spec value 3
- A subagent's command hides behind `timeout`, `exec`, `rtk`, `env`, `npx` or `then` → Spec value 4
- Looking at the stash → Spec value 5
- A note or commit message that only names a forbidden command → Not included

## User journeys
First and daily:
- 1. a note's open heredoc holds a push 2. the call is refused and names the push → test: hidden-command
- 1. an agent commits, searches and runs tests as every day 2. nothing that passed before is refused → test: hidden-command
Failure and recovery:
- 1. a comment holds an apostrophe 2. the forbidden line after it is refused 3. the agent runs the allowed command → test: hidden-command
Another person or machine:
- 1. a subagent types `timeout 60 trickster story done 5` 2. refused, as without `timeout` → test: hidden-agent-command
Leaving and off: none: no new state, setting or switch

## Parts
| Part | One concern | Build items |
|---|---|---|
| A1 | What runs is read: `git-flags` | 2 |
| A2 | What runs is read: the subagent guard | 4 |
| B | Looking at the stash; **waits for the owner's yes** | 1 |

The story is A1, then A2 (it uses A1's file), and is done without B.

## Spec values

**Parts A1 (1, 2) and A2 (3, 4) only add refusals.** Every reading of today stays; the new ones come on top, and any refusal wins.

1. **Open bodies are read.** `$(…)` and backticks in the body of an unquoted heredoc, and `$(…)` in a PowerShell `@"…"@`, join the bodies `git-flags` already judges, at every level. Backticks count in Bash only; `\$(` and a quoted heredoc stay text.
   - **Owner:** `scan` and `heredocs` move from `git-flags-nest.js` to the new `shell-runs.js`, which requires only `git-flags-parse.js`. The nest, `agent-verbs.js` and `own-folders.js` require it, so no circle.
   - **Body finder:** `bodiesOf(line, powershell)` → `[{ text, before }]`, one per body, nested ones too. `before` is the text from the start of each level to the command that holds the body, joined by newlines; it replaces that command's index, since `parts` and `scan` count differently.

2. **One extra reading by the shell's own rules.** `cleaned(line, powershell)` rewrites the line; when it differs it is one more line for `nesting` and `refusal` (`git-flags`) and for `commandRefusal`.

   | Found | Written instead |
   |---|---|
   | A `#` comment: at the start of a word, outside quotes; both shells | nothing, up to the line end |
   | PowerShell `<# … #>` | one blank |
   | A heredoc: `<<\EOF` and `<<E"O"F` are quoted; the end line is exactly the word, leading tabs only after `<<-` | the same heredoc with an end word no line of the text holds, in `'…'` when quoted; the body stays |
   | Bash `<<` in `$((…))` or `((…))` | `< <`: a shift, no heredoc |
   | PowerShell `{` `}` outside quotes | `;` |
   | Bash `$'…'`, in which `\'` does not close | `'…'` without each `\'`; other escapes stay as written |

3. **The subagent guard reads the same.** `commandRefusal` judges the command, its `cleaned` line, each `readings()` line of `behind-rtk.js`, and the bodies of all of these; a body gets its own `readings()` too.
   - **Unclear:** `readings()` gives `unclear` → refused, with the text of `shell-gates.js`.
   - **Where:** story verbs in `agent-verbs.js`; writes in `commandHit`, for the line and for the text of each `bash -c`, to its depth limit of 3.
   - **Folder:** a body is judged after the folder moves of its `before`, from every folder the line may be in by then. The folders are put back afterwards, so a `cd` in a quoted body never moves the outer line (row 16).
   - **No throw allows:** a reading or folder check that cannot finish refuses; a git that hangs keeps its own rule (#991).
   - **Folder check:** `/dev/null`, `NUL`, `$null` are no targets; each path is looked at once; beyond a guess from the start folder and the chain of `cd`s, only a folder that is there is taken.
   - Example: `echo "$(trickster story done 5)"` gets the refusal of `trickster story done 5`

4. **One function finds the program behind a wrapper.** `behindWrapper(words)` in `shell-runs.js` serves `commandOf` and `tricksterArgs`, and repeats until no wrapper is left; what each skips today is still skipped.

   | Word | What is skipped | List |
   |---|---|---|
   | `timeout`, `env`, `time`, `nohup`, `nice`, `stdbuf`, `command` | options with values, the duration, `X=1` | `WRAPPERS` |
   | `X=1`, `$env:X=1` | the word | as `commandOf` today |
   | `$name =` (also in `git-flags`) | the assignment | `pastAssignment` |
   | `exec`, `sudo`, `icm`, `invoke-command`, `start-job`, `foreach-object`, `%` | options with values; PowerShell ones in any case | `RUNNERS` |
   | `if`, `then`, `do`, `else`, `!` and the like | the word | `PREFIXES` |
   | `xargs` | options with values | `XARGS`, moved from the nest |
   | `npx` | flags, `-p <pkg>`, `--package <pkg>`; `@<version>` at the end of the program | `shell-runs.js` |
   | `rtk` | only what `commandOf` skips today; the rest is value 3 | `commandOf` |

   - `rimraf` joins `REMOVE` in `write-targets.js`. `npx` does not join `RUNNERS`, so `git-flags` does not change here.

**Part B: waits for the owner's yes: it reverses the 25-11 decision "no form of stash is allowed", for reads only.**

5. **Looking at the stash passes.** Only `list` or `show` as the word right after `stash`; `git -C <folder> stash list` passes too.
   - `--output`, `-c` and escapes are still checked; bare `git stash`, `push`, `pop`, `apply`, `drop`, `clear` and `bash -c 'git stash list'` stay refused.
   - Refusal: `Blocked: git stash is shared by every worktree: commit WIP on your own branch instead (git stash list and show pass).`

## Touches

**Files and callers**

| File | Part | Change |
|---|---|---|
| `scripts/hooks/shell-runs.js` (new, about 210 lines) | A1, A2 | `scan`, `bodiesOf`, `cleaned`; `behindWrapper` |
| `scripts/hooks/git-flags-nest.js` (251 lines) | A1 | loses `scan`, `heredocs`, `XARGS` |
| `scripts/hooks/git-flags.js` (256 lines) | A1, B | the extra reading; stash |
| `scripts/hooks/agent-verbs.js` (80 lines) | A2 | value 3, `tricksterArgs`, its header's limit line |
| `scripts/hooks/own-folders.js` (241 lines, 19 left) | A2 | `commandOf` shrinks; bodies and their folders |
| `scripts/hooks/own-paths.js` (new) | A2 | path words, moved from `own-folders.js` |
| `scripts/hooks/write-targets.js` | A2 | `rimraf` in `REMOVE` |
| `docs/specs/git-flags-nested.md` | A1 | Known limits |
| `docs/changes/1200-guards-judge-what-runs.md` | all | one line each |

Only read: `git-flags-parse.js`, `behind-rtk.js`. Not touched: `fact-guard.js`.

**Old tests**
- A1, A2: one line of `test/unit/guard-fixes.test.js`: a guard that cannot finish now refuses a subagent's every command; no other old row changes.
- Part B: in `test/install/setup-install.test.js` only the comment "no form of stash is allowed".

**Lanes** install, unit, story, docs

**Build items**
- A1: 1. `shell-runs.js` with `scan`, open bodies 2. `cleaned`
- A2: 1. bodies with their folders 2. the rtk readings and `cleaned` 3. `behindWrapper` 4. `rimraf`
- B: 1. stash, after the yes

**Route** risky (safety hooks): test-writer first, then card-reviewer and security-reviewer.

**In flight:** no file shared with #1191 or #1198.

## Alternatives and non-goals

| Angle | Verdict |
|---|---|
| Add what runs to the readings of today | **chosen** |
| Leave out texts on a line known whole (first draft) | lost, below |
| Free some spans on a line | lost: five commands would have passed (#851, value 6) |
| Cut heredocs before the flat reading | lost: `<<` in quotes or a comment fooled each try (#391) |
| A full shell parser | lost: a dependency or a large file, for two shells |
| Drop the flat reading | lost: reopens the #391 holes |
| Drop only the refusal of stash reads | value 5, the owner decides |

**Why the text reader lost**
- **Small gain:** 15 of 626 refusals in 7 days, for about 200 lines that can only loosen; the Write tool and `git commit -F <file>` do the same.
- **A way through:** `printf -v 'a[$(sh -c "…")]' x` runs a quoted word. Refused today, it would have passed; the draft's 3,000 random lines held no `-v`.
- **Likely:** Bash 3.2 (macOS) ends `"$(cat <<'EOF'` at a `)` in the body, so a backtick after it runs. Not tried here.
- **If it returns:** `printf` off the list; a body with `)` and a later `"`, backtick or `$` frees nothing; before `grep`'s pattern only short flag clusters without `f`, `d`, `D`.

**Open notes of #1114**

| Note | Verdict |
|---|---|
| 15, and the substitution half of 20 | solved, values 3 and 4 |
| 12, 13, 14, 26, 28, 32, and `Join-Path` in 20 | out: which path a variable or pattern hits, not whether it runs |
| 19, 24, 30 | out: a variable inside `bash -c`; the reader cannot tell, so refusing is right |
| 18, 29, 33 | out: an option list, a `cd` left behind, a git timeout |

Known limits, as today: a script called by its name, a variable in the place of the command, `npx -c '…'`, and other package runners (`bunx`, `pnpm exec`).

## Design probe
Uncovered: the known limits above; texts refused although they do not run.
General form: every guard that reads a shell line asks one file what else runs on it.
Wins: rows 1 to 15; with the yes, 27 of 34 stash refusals in 7 days go.
Cost: one file of about 210 lines and a few more passes over the line per call.
Changeability: a new wrapper is one entry in one list, with a test row.

## Rollout
- No setting, no migration.
- Back out: revert A2, then A1; B alone.

## Contract
- A guard error stays a refusal; exit codes stay.

## Test plan
Journey hidden-command (`test/install/shell-runs.test.js`):
- Rows 1 to 7, with the text twins (`\$(`, quoted heredoc, `#` inside a word) that pass.
- Everyday lines pass: a commit message with an apostrophe, a `#` and a heredoc; a search; `cd … && node --test`.

Journey hidden-agent-command (`test/story/shell-runs-agent.test.js`):
- Rows 8 to 18, each form; the twins `timeout 60 trickster story list` and `npx rimraf dist` pass.

Part B only, in `test/install/setup-install.test.js`: row 19 passes, every other stash form and `list --output=x` stay refused.

**Replay, before the PR:** a one-off run by the main conversation from the scratchpad (`replay2.js`, extended), not a product script. The recorded shell calls of the last 7 days go through the old and new `git-flags` and `fact-guard`, as text, never run; each is judged as a subagent's, from its recorded folder.
- Each newly refused call must really run the forbidden command; else the reader is fixed first.
- The result is filled in here, with no call's full text:

| Guard | Calls | Newly refused | Reason of each |
|---|---|---|---|
| `git-flags`, value 1 | 29,854 | 0 | none |
| `git-flags`, values 1 and 2 | 30,461 | 0 | none |
| `fact-guard`, values 3 and 4 | 30,461 | 8 | loops that end stories (`for … do trickster story resolve/merge`): the main conversation ran them and still may, a subagent may not |

Test files: `test/install/shell-runs.test.js`, `test/story/shell-runs-agent.test.js`

## Critique
Critic: spec-reviewer 23-12 at 671631b6, 8 findings, all taken
- 1: `printf -v` runs a quoted word (Alternatives).
- 2: The text reader is not worth its risk (Alternatives).
- 3: The commit form on old Bash (Alternatives).
- 4: Wrappers before a story verb (value 4; rows 12, 13).
- 5: No place for `npx`, `rtk`, `rimraf` (value 4; Touches).
- 6: No check on everyday calls (Replay).
- 7: Three guesses (values 3 and 5; Alternatives).
- 8: What each choice gains (value 5; Not included).

Critic: spec-reviewer 23-12 at 8c92fed0, 6 findings, all taken
- 1: Which readers get the extra reading, and what it writes (value 2 table; rows 4 to 8).
- 2: The body finder's shape, its file, a `cd` in a body (values 1 and 3; row 16).
- 3: PowerShell texts, `bash -c`, backticks, depth (values 1 and 3; rows 11, 17).
- 4: The rtk readings in `commandRefusal` (value 3; row 12).
- 5: Gaps in the wrapper table (value 4 table; rows 14, 15, 18).
- 6: Where the replay lives; Part A too big (Test plan; Parts A1, A2).

Owner: recommended answers, unattended 23-12, values 608c72df, main e593b228c

## Status
- 23-12: both critic reads are in; nothing built.
- 23-12: tests first (A1, A2): commit "Tests first: guards judge what runs (failing) (#1200)"; no product code yet.
- 23-12: A1 and A2 built on fix/a-1200-hidden-push; the replay over 7 days ran: 8 newly refused, each really runs the forbidden command; none freed.
- Built differently: a command whose bodies add up past 2 MB is refused as too complex. The rtk unclear test row is written
  with three quoted levels: `behind-rtk.js` does not unescape `\\"`, so the first form never gave `unclear` and still passes.
- Open, for the owner: may `git stash list` and `show` pass (Part B)? Recommended yes: both only read. A no changes nothing else.

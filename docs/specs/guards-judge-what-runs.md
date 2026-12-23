<!-- template: spec v4 -->
# The shell guards judge what a command really runs (#1200)

Goal: a forbidden command hidden in a text that does run is refused, as when it is typed plainly.
Use case: an agent writes a note with an unquoted heredoc that holds `$(git push --no-verify)`; the push runs and no guard sees it.
Targets: none (no screen change).
Threat model: a sloppy agent, not a hostile one (`docs/specs/trust-model.md`); a reader that cannot tell refuses.
Reuse: `nesting` and its `bodies` (`git-flags-nest.js`), `WRAPPERS`, `RUNNERS`, `PREFIXES`, `pastOptions` (`git-flags-parse.js`), the two rtk readings (`behind-rtk.js`), `test/helpers/git-flags.js`.
Not included: leaving out texts that do not run (Alternatives has the numbers); plain shell reads of the two chat hook files, since the Read tool opens both.

## What was checked

On `e593b228`, commands as JSON on stdin to `shell-gates.js` and `fact-guard.js`; nothing forbidden was run. "Built once" means a scratch prototype gave the "after"; *planned* means nobody has built it yet.

**Runs, and passes today**

| # | Command | After | Value |
|---|---|---|---|
| 1 | `cat <<EOF`, body `$(git push --no-verify)`, also with backticks | refused, built once | 1 |
| 2 | `git commit -F - <<EOF`, body `$(git stash)` | refused, built once | 1 |
| 3 | PowerShell `@"` … `$(git push --no-verify)` … `"@` | refused, built once | 1 |
| 4 | `cat <<\EOF` or `<<E"O"F`, its end, then `git push --no-verify` | refused, *planned* | 2 |
| 5 | `# don't wait`, next line `git push --no-verify` | refused, *planned* | 2 |
| 6 | A body line `  EOF`, then `don't`, the real end, then the push | refused, *planned* | 2 |
| 7 | `echo $'it\'s'`, next line the push | refused, *planned* | 2 |
| 8 | Subagent: `echo "$(rm .trickster/state/stories.json)"`, also in a heredoc or backticks | refused, *planned* | 3 |
| 9 | Subagent: `echo "$(trickster story done 5)"` | refused, *planned* | 3 |
| 10 | Subagent: `cd .trickster/state && echo "$(rm stories.json)"` | refused, *planned* | 3 |
| 11 | Subagent: `timeout 60 trickster story done 5` | refused, *planned* | 4 |
| 12 | The same after `exec` or `sudo -u me` | refused, *planned* | 4 |
| 13 | The same after `rtk` or `rtk bypass` | refused, *planned* | 4 |
| 14 | The same after `env X=1` | refused, *planned* | 4 |
| 15 | The same after `npx` or `npx -y` | refused, *planned* | 4 |
| 16 | `if true; then trickster story done 5; fi` | refused, *planned* | 4 |
| 17 | Subagent: `rm` on the state folder after `exec`, `sudo -u me`, `rtk bypass`, `npx` | refused, *planned* | 4 |
| 18 | Subagent: `rimraf .trickster`, `npx rimraf .trickster` | refused, *planned* | 4 |

**Refused today**

| # | Command | After |
|---|---|---|
| 19 | `git stash list`, `git stash show -p stash@{0}` | passes, only with the owner's yes (value 5) |
| 20 | A note, commit message, search or idea that names a forbidden command next to a backtick or `$(` | refused, as today |
| 21 | `cat`, `grep`, `git log` on `switch-chat.js` or `lane-ok-chat.js` | refused, as today |

**Everyday calls.** 29,854 recorded shell calls of 7 days went through today's `git-flags` and the prototype's: value 1 newly refuses 0. Values 2 to 4 and `fact-guard` are not replayed yet (Test plan).

**Root cause.** Each guard reads the shell line its own way, and what one reader takes for text or for a harmless first word is never judged:
- A heredoc body is always data, so what runs inside it goes unread.
- A misread comment, quote or heredoc end swallows the lines after it.
- Two functions look behind wrappers (`commandOf`, `tricksterArgs`), each with its own short list.

**The improvement.** One shared file answers "what runs here too?" for both guards.

## Use cases
- A command runs inside a heredoc or a PowerShell text → Spec value 1
- A command hides after a comment or a misread end → Spec value 2
- A subagent's command hides in a substitution → Spec value 3
- A subagent's command hides behind `timeout`, `exec`, `rtk`, `env`, `npx` or `then` → Spec value 4
- Looking at the stash → Spec value 5
- A note or commit message that only names a forbidden command → Not included
- A plain shell read of a chat hook file → Not included

## User journeys
First and daily:
- 1. an agent writes a note with an open heredoc that holds a push 2. the call is refused and names the push → test: hidden-command
- 1. an agent commits, searches and runs tests as every day 2. nothing that passed before is refused → test: hidden-command
Failure and recovery:
- 1. a comment holds an apostrophe 2. the forbidden line after it is refused 3. the agent runs the plain, allowed command → test: hidden-command
Another person or machine:
- 1. a subagent types `timeout 60 trickster story done 5` 2. refused, as without `timeout` → test: hidden-agent-command
Leaving and off: none: no new state, setting or switch

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | What runs is read | 4 |
| B | Looking at the stash; **waits for the owner's yes** | 1 |

The story is Part A. It does not depend on B, and is done without it.

## Spec values

**Part A: only adds refusals.** Every reading of today stays; the new ones come on top, and any refusal wins.

1. **Open bodies are read.** `$(…)` and backticks in the body of an unquoted heredoc, and `$(…)` in a PowerShell `@"…"@`, join the substitution bodies `git-flags` already judges, at every level. `\$(` and a quoted heredoc stay text.
   - Example, row 1: `Blocked: --no-verify skips git hooks …`

2. **One extra reading by Bash's own rules.** It takes out comments and heredoc bodies before the plain checks.
   - A `#` opens a comment only at the start of a word and outside quotes; PowerShell too.
   - `<<\EOF` and `<<E"O"F` are quoted ends; the end line is exactly the word, with leading tabs only after `<<-`.
   - `$'…'` is one word in which `\'` does not close.

3. **The subagent guard reads the same bodies.** `commandRefusal` also judges each substitution in double quotes, backticks and open heredocs.
   - **Folder:** a body is judged from every folder the line may be in at that point, so row 10 is refused like `cd .trickster/state && rm stories.json`.
   - Example: `echo "$(trickster story done 5)"` gets the refusal of `trickster story done 5`

4. **One function finds the program behind a wrapper.** `commandOf` (`own-folders.js`) and `tricksterArgs` (`agent-verbs.js`) both use it. It repeats until no wrapper is left; what each skips today is still skipped.

   | Word | What is skipped | List |
   |---|---|---|
   | `timeout`, `env`, `time`, `nohup`, `nice`, `stdbuf`, `command` | options with their values, the duration, `X=1` | `WRAPPERS`, as today |
   | `exec`, `sudo` | options with their values | `RUNNERS` |
   | `if`, `then`, `do`, `else`, `!` and the like | the word | `PREFIXES` |
   | `rtk` | its options; then judged twice, with and without the next word (`bypass`, `proxy`, `run`), as in `behind-rtk.js`; a search is judged once | the new file |
   | `npx` | `-y` and other flags, `-p <pkg>`, `--package <pkg>` | the new file |

   - `rimraf` joins `REMOVE` in `write-targets.js`.
   - `npx` and `rtk` do not join `RUNNERS`, so `git-flags` does not change through this value; it reads behind `rtk` already.

**Part B: waits for the owner's yes: it reverses the 25-11 decision "no form of stash is allowed", for reads only.**

5. **Looking at the stash passes.** Only `list` or `show` as the word right after `stash`; `git -C <folder> stash list` passes too.
   - `--output`, `-c` and escapes are still checked; bare `git stash`, `push`, `pop`, `apply`, `drop`, `clear` and `bash -c 'git stash list'` stay refused.
   - It is one line in `gitFlag` (`git-flags.js`).
   - Refusal: `Blocked: git stash is shared by every worktree: commit WIP on your own branch instead (git stash list and show pass).`

## Touches

**Files and callers**

| File | Part | Change |
|---|---|---|
| `scripts/hooks/shell-runs.js` (new, about 120 lines) | A | open bodies, the extra reading, the wrapper function with `npx` and `rtk` |
| `scripts/hooks/git-flags-nest.js` (251 lines) | A | takes the open bodies from the new file; built in place it went to 263, over the limit |
| `scripts/hooks/git-flags.js` (256 lines) | A, B | the extra reading; stash |
| `scripts/hooks/agent-verbs.js` | A | substitution bodies, `tricksterArgs`, its header's limit line |
| `scripts/hooks/own-folders.js` (241 lines) | A | `commandOf`, the folders of a body |
| `scripts/hooks/write-targets.js` | A | `rimraf` in `REMOVE` |
| `docs/specs/git-flags-nested.md` | A | Known limits |
| `docs/changes/1200-guards-judge-what-runs.md` | A, B | one line each |

Only read: `git-flags-parse.js`, `behind-rtk.js`. Not touched: `fact-guard.js`, `git-flags-flat.js`, `shell-traps.js`, `trust-guard.js`.

**Old tests**
- Part A: none changes; every old row stays, unedited.
- Part B: in `test/install/setup-install.test.js` only the comment "no form of stash is allowed".

**Lanes** install, unit, story, docs

**Build items**
- A: 1. open bodies 2. the extra reading 3. subagent bodies with their folders 4. the wrapper function, `rimraf`
- B: 1. stash, after the yes

**Route** risky (safety hooks): test-writer first, then card-reviewer and security-reviewer.

**In flight:** no shared file with #1191 (`fact-guard.js`, `agents-status-recover.js`) or #1198.

## Alternatives and non-goals

| Angle | Verdict |
|---|---|
| Add what runs to the readings of today | **chosen** |
| Leave out texts on a Bash line known whole (this spec's first draft, values 5 to 7) | lost, see below |
| Free some spans on a line | lost: #851 value 6, five commands would have passed |
| Cut heredocs before the flat reading | lost: a `<<` in quotes, a comment or `<<<` fooled each try (#391) |
| A full shell parser | lost: a dependency or a large file, for two shells |
| Drop the flat reading | lost: reopens the #391 holes |
| Drop only the refusal of stash reads | value 5, the owner decides |

**Why the text reader lost**
- **Small gain:** it frees 15 of 626 refusals in 7 days, for a new file of about 200 lines that can only loosen. The Write tool and `git commit -F <file>` do the same work.
- **A way through, proven:** `printf -v 'a[$(sh -c "…")]' x` runs a quoted word. Refused today, it would have passed. The 3,000 random lines of the draft held no `-v`, so they missed it.
- **A way through, likely:** Bash 3.2 (macOS) ends `"$(cat <<'EOF'` at a `)` in the body, so a backtick after it runs. Not run: no Bash 3.2 here.
- **If it ever returns:** `printf` off the list; a body with `)` and a later `"`, backtick or `$` frees nothing; before the pattern of `grep` only short flag clusters without `f`, `d` or `D`.
- **Chat hook files:** 22 of 101 refusals would go, but only through this reader.

**Open notes of #1114**

| Note | Verdict |
|---|---|
| 15, and the substitution half of 20 | solved, values 3 and 4 |
| 12, 13, 14, 26, 28, 32, and `Join-Path` in 20 | out: which path a variable or pattern hits, not whether it runs |
| 19, 24, 30 | out: a variable inside `bash -c`; the reader cannot tell, so refusing is right |
| 18, 29, 33 | out: an option list, the folder a `cd` leaves behind, a git timeout |

Known limits, as today: a script called by its name, a variable in the place of the command, `npx -c '…'`, and other package runners (`bunx`, `pnpm exec`).

## Design probe
Uncovered: the known limits above, and texts that are refused although they do not run.
General form: every guard that reads a shell line asks one file what else runs on it.
Wins: rows 1 to 18; with the yes, 27 of 34 stash refusals in 7 days go.
Cost: one file of about 120 lines and one more pass over the line per call.
Changeability: a new wrapper is one entry in one list, with a test row.

## Rollout
- No setting and no migration; projects get it with `trickster update`.
- Back out: revert the PR; each part reverts alone.

## Contract
- The new functions add readings and never take one away.
- A guard error stays a refusal; exit codes stay.

## Test plan
Journey hidden-command (`test/install/shell-runs.test.js`):
- Rows 1 to 7, with the text twins (`\$(`, quoted heredoc, `#` inside a word) that pass.
- Everyday lines that pass: a commit message with an apostrophe, a `#` and a heredoc; a search; a `cd … && node --test`.

Journey hidden-agent-command (`test/story/shell-runs-agent.test.js`):
- Rows 8 to 18; the twins `timeout 60 trickster story list` and `npx rimraf dist` pass.

Part B only, in `test/install/setup-install.test.js`: row 19 passes, every other stash form and `list --output=x` stay refused.

**Replay, before the PR:** the recorded shell calls of the last 7 days go through the old and new `git-flags` and `fact-guard` (critic's script `replay2.js`, extended; as text, never run).
- Each newly refused call must really run the forbidden command; else the reader is fixed first.
- The result is filled in here, with no call's full text:

| Guard | Calls | Newly refused | Reason of each |
|---|---|---|---|
| `git-flags`, value 1 | 29,854 | 0 | none |
| `git-flags`, values 1 and 2 | open | open | open |
| `fact-guard`, values 3 and 4 | open | open | open |

Test files: `test/install/shell-runs.test.js`, `test/story/shell-runs-agent.test.js`

## Critique
Critic: spec-reviewer 23-12 at 671631b6, 8 findings, all taken
- 1: `printf -v` runs a quoted word: taken (the text reader is out; Alternatives).
- 2: The text reader is not worth its risk: taken (Alternatives, with the numbers).
- 3: The commit form on old Bash: taken (Alternatives).
- 4: Wrappers before a story verb: taken (value 4; rows 11 to 16).
- 5: `npx`, `rtk` and `rimraf` had no place: taken (value 4 table; Touches).
- 6: No check on everyday calls: taken (Test plan, Replay).
- 7: Three guesses: taken (folder in value 3; `grep` flags in Alternatives; `git -C` in value 5).
- 8: What each choice gains: taken (value 5 waits for its own yes; chat hook files not included; wrappers in; PowerShell texts as today).
Owner: recommended answers, unattended 23-12, values 439bdf3b, main e593b228c

## Status
- 23-12: critic's findings are in; no Q&A yet; nothing built.
- Open, one question for the owner: may `git stash list` and `show` pass? Recommended yes: both only read, and it ends 27 of 34 stash refusals a week. A no drops Part B and changes nothing else.

<!-- template: spec v4 -->
# The shell guards judge what a command really runs (#1200)

Goal: a forbidden command hidden in a text that does run is refused, and a text that does not run (a note, a commit message, a search word) is not refused.
Use case: an agent writes a note with an unquoted heredoc that holds `$(git push --no-verify)`; the push runs and no guard sees it.
Targets: none (no screen change).
Threat model: a sloppy agent, not a hostile one (`docs/specs/trust-model.md`); a reader that cannot tell refuses.
Reuse: `nesting` and its `bodies` (`git-flags-nest.js`), `RUNNERS` and `pastOptions` (same file), `commandRefusal` (`agent-verbs.js`), `run`, `refusesAll`, `allowsAll` (`test/helpers/git-flags.js`). One new file.
Not included: texts in PowerShell, `gh` and `rg` (as today).

## What was checked

On `e593b228`: 72 commands as JSON on stdin to `shell-gates.js` and `fact-guard.js`, as main conversation and as subagent. "After" was measured on a scratch prototype, except the rows marked *planned*.

**Runs, and passes today**

| # | Command | Today | After |
|---|---|---|---|
| 1 | `cat <<EOF`, body `$(git push --no-verify)`, also with backticks | passes | refused |
| 2 | `git commit -F - <<EOF`, body `$(git stash)` | passes | refused |
| 3 | PowerShell `@"` … `$(git push --no-verify)` … `"@` | passes | refused |
| 4 | `cat <<\EOF` or `<<E"O"F`, its end, then `git push --no-verify` | passes | refused, *planned* |
| 5 | `# don't wait`, next line `git push --no-verify` | passes | refused, *planned* |
| 6 | A body line `  EOF`, then `don't`, the real end, then the push | passes | refused, *planned* |
| 7 | `echo $'it\'s'`, next line the push | passes | refused, *planned* |
| 8 | Subagent: `echo "$(rm .trickster/state/stories.json)"`, also in a heredoc or backticks | passes | refused, *planned* |
| 9 | Subagent: `echo "$(trickster story done 5)"` | passes | refused, *planned* |
| 10 | Subagent: `exec rm`, `sudo -u me rm`, `rtk bypass rm` on the state folder, `npx rimraf .trickster` | passes | refused, *planned* |

**Does not run (or only reads), and is refused today**

| # | Command | Today | After |
|---|---|---|---|
| 11 | ``git commit -m 'env: `git push` is refused'`` | refused | passes |
| 12 | `git commit -m "$(cat <<'EOF'` … a line naming `sh -c 'git push --no-verify'` … `EOF` `)"` | refused | passes |
| 13 | ``cat > n.md <<'EOF'`` or `git commit -F - <<'EOF'`, body ``start: `git push --no-verify` `` | refused | passes |
| 14 | ``grep -rn 'sh -c `git push`' docs``; ``trickster story idea 'the `x` env is missing at start'`` | refused | passes |
| 15 | Subagent: `git commit -m 'guard: story undo stays refused'`, `grep -rn 'hook-calls' scripts` | refused | passes |
| 16 | `cat`, `grep`, `git log`, `git add` on `scripts/hooks/switch-chat.js` or `lane-ok-chat.js` | refused | passes |
| 17 | `git stash list`, `git stash show -p stash@{0}` | refused | passes |

**The five of #851 value 6, all refused today and after**

| Command | Why it stays refused |
|---|---|
| A heredoc into a script, a Makefile or a git hook, then run | the target is no `.md` or `.txt`; `bash` and `make` are not on the list |
| A subagent's `trickster setup` line in a script it runs | the same |
| A heredoc end that only looks like one (`  EOF`, `EOF` and a blank) | the end line must be exact, else no text is taken out |
| PowerShell: a quote inside a value lets the rest run | PowerShell takes no text out at all |
| ``gh codespace ssh … 'sh -c `git push`'`` | `gh` is not on the list |

**Does the prototype hide something that runs?** 3,000 random Bash lines whose texts it took out were run with a harmless marker command in place of the forbidden one: the marker ran in 0 of them. The 13 old guard test files: 404 of 408 pass, 1 skipped, 3 fail, each on a row named under Old tests.

**Root cause.** Five readers (`shell-traps.js`, `git-flags-nest.js`, `git-flags-flat.js`, `agent-verbs.js`, the raw patterns of `fact-guard.js`) each skip or keep texts their own way:
- A heredoc body is always data, so what runs inside it goes unread.
- A line with `$(` or a backtick is all code, so its texts are read as commands.
- No reader has the answer "cannot tell".

**The improvement.** One shared reader with two one-way answers: what runs in addition (only adds refusals), and which texts surely do not run (only when the whole line is understood).

## Use cases
- A command runs inside a heredoc or a PowerShell text → Spec value 1
- A command hides after a comment or a misread end → Spec value 2
- A subagent's command hides in a substitution → Spec value 3
- It hides behind `exec` or `npx` → Spec value 4
- A note, commit message, search or idea names a forbidden command → Spec value 5
- A plain read of a chat hook file → Spec value 7
- Looking at the stash → Spec value 8
- The same texts in PowerShell → Not included

## User journeys
First and daily:
- 1. an agent commits with a message that names a refused command 2. the commit goes through 3. it searches the docs for the same words, that passes too → test: plain-text
- 1. an agent writes a note with an open heredoc that holds a push 2. the call is refused and names the push → test: hidden-command
Failure and recovery:
- 1. a note's end line has a blank before it 2. the guard cannot tell and refuses as today 3. the agent writes the note with the Write tool → test: plain-text
Another person or machine:
- 1. a subagent hides `trickster story done` in a quoted substitution 2. refused, as when typed plainly → test: hidden-agent-command
Leaving and off: none: no new state, setting or switch

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | What runs is read | 4 |
| B | Text that surely does not run is left out | 4 |

A is built and merged first. B never ships without A.

## Spec values

**Part A: only adds refusals.** Every reading of today stays; the new ones come on top, and any refusal wins.

1. **Open bodies are read.** `$(…)` and backticks in the body of an unquoted heredoc, and `$(…)` in a PowerShell `@"…"@`, join the substitution bodies `git-flags` already judges, at every level. `\$(` and a quoted heredoc stay text.
   - Example, row 1: `Blocked: --no-verify skips git hooks …`

2. **One extra reading by Bash's own rules.** It takes out comments and heredoc bodies before the plain checks.
   - A `#` opens a comment only at the start of a word and outside quotes; PowerShell too.
   - `<<\EOF` and `<<E"O"F` are quoted ends; the end line is exactly the word, with leading tabs only after `<<-`.
   - `$'…'` is one word in which `\'` does not close.

3. **The subagent guard reads the same bodies.** `commandRefusal` also judges each substitution in double quotes, backticks and open heredocs.
   - Example: `echo "$(trickster story done 5)"` gets the refusal of `trickster story done 5`

4. **The program behind a wrapper is found one way.** `own-folders.js` skips wrappers with the shared `RUNNERS` and `pastOptions`, so `exec`, `sudo -u me`, `rtk bypass` and `npx` no longer hide `rm` or `rimraf`. What its own list skips today is still skipped.

**Part B: text is left out only on a line known whole.** `withoutTexts(command)` gives the line with each text replaced by the word `text`, or nothing when one piece is unknown. All checks of today and of Part A still run on the reduced line; with nothing, they run on the full line as today.

5. **The closed list.** Bash tool only. Commands are joined by `&&`, `||`, `;`, a newline or a pipe, and every program is one of these, unquoted, first in its command:
   - `cd`, `cat`, `echo`, `printf`, `grep`, `head`, `tail`, `ls`, `wc`;
   - `git add`, `commit`, `status`, `diff`, `log`, `show`, `push`, with at most `-C <folder>` before it;
   - `trickster story`.
   - Outside a text any `$`, backtick, backslash, bracket, brace, `#`, `<`, single `&`, assignment, carriage return or glued quote gives nothing. No program on the list runs a word given to it.
   - Output goes only to a plain `.md` or `.txt` name, `/dev/null` or `2>&1`.

6. **The places a text can stand.** Everything else on the line stays visible to the checks.

   | Place | Limit |
   |---|---|
   | The value of `git commit -m`, `-am`, `--message` | quoted |
   | Words of `echo` and `printf` | quoted |
   | The pattern of `grep` | the first quoted word, after plain flags only; never after `-f` |
   | Words after `trickster story` | quoted and holding a space, so a quoted verb stays visible |
   | A heredoc body | `<<'WORD'`, fed to a bare `cat` or `git commit -F -`, exact end line |
   | `"$(cat <<'WORD'` … `WORD`, `)"` | exactly this form; a body with `)` and a later `"` gives nothing (old Bash ends it early) |

   - A quoted text is `'…'`, or `"…"` without `$`, backtick, `\` or `!`, and never starts with `-`.
   - Example: `git commit -m 'refuse git push' && git push --no-verify` is reduced to `git commit -m text && git push --no-verify` and refused.

7. **The subagent guard uses the same reduced line.** Its raw text patterns read it; the call log and the folder checks keep the full line. The chat hook refusal is skipped only when the whole line is on the list: `node`, `sh`, `trickster hook` and a test that names the file stay refused.

8. **Looking at the stash passes.** Only `list` or `show` as the plain next word; `--output`, `-c` and escapes are still checked. Bare `git stash` and every other form stay refused.
   - It reads the shared stash and changes nothing: the one case here that runs and is no longer refused, with row 16.
   - Refusal: `Blocked: git stash is shared by every worktree: commit WIP on your own branch instead (git stash list and show pass).`

## Touches

**Files and callers**

| File | Part | Change |
|---|---|---|
| `scripts/hooks/shell-text.js` (new, about 200 lines) | A, B | open bodies, the extra reading, `withoutTexts` |
| `scripts/hooks/git-flags-nest.js` (251 lines) | A | takes the open bodies from the new file; the prototype went to 263 in place, over the limit |
| `scripts/hooks/git-flags.js` (256 lines) | A, B | the extra reading, the reduced line, stash |
| `scripts/hooks/agent-verbs.js` | A | judges substitution bodies |
| `scripts/hooks/own-folders.js` | A | shared wrappers |
| `scripts/hooks/fact-guard.js` | B | reduced line, chat hook refusal |
| `docs/specs/git-flags-nested.md` | A, B | Decision 3, Known limits |
| `docs/changes/1200-guards-judge-what-runs.md` | A, B | one line each |

Not touched: `git-flags-flat.js`, `shell-traps.js`, `write-targets.js`, `trust-guard.js`.

**Old tests** (changed on purpose; every other refused row stays, unedited)
- `test/install/git-flags-nested.test.js`, "whatever grammar the substitution holds": its last row, the commit message, moves to the passing rows.
- `test/unit/switches-from-chat-guards.test.js` and `test/unit/lane-approval-chat-guards.test.js`: the `cat scripts/hooks/…` row of each moves to the passing rows.
- `test/install/setup-install.test.js`: only the comment "no form of stash is allowed".

**Lanes** install, unit, story, docs

**Build items**
- A: 1. open bodies 2. the extra reading 3. subagent guard 4. wrappers
- B: 1. `withoutTexts` 2. used in `git-flags` 3. used in `fact-guard` 4. stash

**Route** risky (safety hooks): test-writer first, card-reviewer and security-reviewer on each part.

**In flight**

| Story | Shared file | Rule |
|---|---|---|
| #1191 | `scripts/hooks/fact-guard.js` | the second one merges main and re-runs the guard tests |
| #1198 | none; it names `agent-gates.js`, `agent-slots.js`, `agents-status.js`, `review-settle.js` | free |

## Alternatives and non-goals

| Angle | Verdict |
|---|---|
| Tune today's readers: free some spans on a line | lost: #851 value 6, five commands would have passed, because the rest of the line was not known |
| Tune: cut heredocs before the flat reading | lost: a `<<` in quotes, a comment or `<<<` fooled each try (#391, Decision 3) |
| Another way: add what runs, free a text only on a line known whole | **chosen** |
| Another way: a full shell parser | lost: a dependency or a large file, for two shells |
| Another way: keep refusing, point to `git commit -F <file>` and the Write tool | lost: an extra call each time; it stays the way out |
| Drop the flat reading | lost: reopens the #391 holes (`case`, comments and functions in a substitution) |
| Drop only the refusal of plain reads (stash, chat hook files) | **taken**, values 7 and 8 |

**Open notes of #1114**

| Note | Verdict |
|---|---|
| 15, and the substitution half of 20 | solved, values 3 and 4 |
| 12, 13, 14, 26, 28, 32, and `Join-Path` in 20 | out: which path a variable or pattern hits, not whether it runs |
| 19, 24, 30 | out: a variable inside `bash -c`; the reader cannot tell, so refusing is right |
| 18 | out: a missing option in the list for `git clone` |
| 29 | out: the folder a `cd` leaves behind, and the value of `-e` |
| 33 | out: a git timeout with an own `state.dir` |

Known limits, as today:
- A script called by its name, and a variable in the place of the command.
- A `.md` file written in one call and run in a later one; without a backtick this passes today too.
- A line off the list may still be refused for its texts.

## Design probe
Uncovered: texts in PowerShell, `gh pr create --body`, and `rg` (its `--pre` runs a program).
General form: any guard that reads a shell line asks one reader, "what runs too?" and "which texts surely do not?".
Wins: rows 1 to 17.
Cost: one file of about 200 lines and one more pass over the line per call.
Changeability: a program or a place is one entry in a list, each with a test row.

## Rollout
- No setting and no migration; projects get it with `trickster update`.
- Back out: Part B alone can be reverted; Part A stays.

## Contract
- `withoutTexts(command)` → string or `null`; never throws; `null` means "read the full line".
- A guard error stays a refusal; exit codes stay.

## Test plan
Journey hidden-command (`test/install/shell-runs.test.js`):
- Rows 1 to 7, with the text twins (`\$(`, quoted heredoc) that pass.

Journey hidden-agent-command (`test/story/shell-runs-agent.test.js`):
- Rows 8 to 10.

Journey plain-text (`test/install/shell-text.test.js`):
- Rows 11 to 17, the five of #851, each limit of values 5 and 6 with one line that breaks it.
- Rules: the reduced line keeps every word outside a text; 200 fixed random lines run in Bash with a harmless marker never run it.

Test files: `test/install/shell-runs.test.js`, `test/story/shell-runs-agent.test.js`, `test/install/shell-text.test.js`

## Critique

## Status
- Spec written 23-12 on `fix/a-1200-hidden-push`; no critic and no Q&A yet; nothing built.
- Open choices, recommended answer first:

| # | Choice | Recommended | Else |
|---|---|---|---|
| 1 | `git stash list` and `show` pass | yes: they only read; changes the owner's 25-11 decision "no form of stash" | keep refused, drop value 8 |
| 2 | Plain reads of the two chat hook files pass | yes: reading sets nothing; two old test rows change | keep refused, drop that half of value 7 |
| 3 | PowerShell texts | stay as today: Windows PowerShell splits inner quotes into real arguments | a second list later |
| 4 | Note 15 (wrappers) in this story | yes: same cause, small | back to #1114 |

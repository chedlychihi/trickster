<!-- template: spec v4 -->
# Safety before the release: settings wait for the user, a dead lock frees itself (#851)

Goal: a pull request that changes the permission rules never merges by itself, no dead program keeps a clone locked without a named way out, only the owner's words count as the owner's, and written text is not a command.
Use case: auto-merge merges a PR that rewrites `.claude/settings.json`; nobody checked it.
Targets: none (no screen change).
Threat model: a sloppy agent, not a hostile one (`docs/specs/trust-model.md`); the GitHub record is the evidence.
Reuse: the risky list (`config-router.js`), `FORBIDDEN` (`away-merge.js`), `reusedPid` (`coordinator.js`), `takeOverStale` (`stale-lock.js`), `notTheUser` (`not-the-user.js`), the reader of hook `git-flags`. Nothing new is invented.

## What was checked

On `ef23761e` (7, 8 later), fake `gh`.

| # | Note | Verdict | What came out |
|---|---|---|---|
| 1a | A PR merges by itself **without any review** | solved | `#1 has no approved fact`; trains and away ask the same |
| 1b | Hooks and `scripts/ship`, `checks`, `hooks` skip the **security** review | solved | `run the security-reviewer` |
| 1c | `.claude/settings.json` skips it | **true** | the PR allows `Bash(*)`: `merge --auto` **merged**, by day |
| 1d | The files with the user's switches and deny rules skip it | **true** | `scripts/lib/switches.js`: **merged** |
| 1e | All of `scripts/**` | not worth it | ordinary code in another project |
| 2a | The coordinator lock trusts a reused process number | solved on Windows (#879) | a lock of 20-12: `taken over`, 0.4 s |
| 2b | `withLock` (story list, facts, about 60 callers) does too | **true** | `stories.json is locked by pid 25880` after 10 s, on every call until the file is deleted |
| 2c | The refusal names no way out; macOS and Linux never compare the start time | **true** | `… runs on this clone: wait for it (<file>)` |
| 3 | A crash inside `work night` leaves half a state | solved | one key, `trickster.work`; a crash inside away reads as `away: off` |
| 4 | `stories.caps.inFlight` has no upper bound | not worth it | legacy key, a config change waits for the user; a maximum would refuse configs that work |
| 5a | `git config trickster.autoMerge true` | solved (#978) | nothing reads the key; the switch is an Allow prompt |
| 5b | Story branches through `gh api` | not worth it | refused for agents; the list would block the main conversation's normal calls |
| 5c | A bare `git push` | solved | pre-push refuses every `story/*` and protected branch |
| 5d | Hand-edited `storyBranch` | solved | `checkedBranch` refuses a wrong name |
| 5e | Redacted origin addresses | solved | `https://***@…` gives `o/r`; an unreadable one stops |
| 6 | 33 open punch-list notes (#1114) | 18 solved, 14 not worth it, 1 open | 1 to 11, 16, 21 to 23, 25, 27, 31 solved. 15 open: `npx rimraf .trickster` passes. The rest: odd spellings no agent types by accident, or a harmless call refused |
| 7 | A prompt nobody typed counts as the owner's words | **true** | the three owner-words hooks never read the payload's `source` |
| 8 | A note naming a guarded command is refused | **true**, with a runner word and a backtick | `Start:` and a quoted `git push --no-verify` in a heredoc to `cat`, or in a commit `-m`: `git reached through start` |

## Use cases
- A settings PR, auto-merge on → Spec value 2
- A crash, or a lock that stays → Spec value 3
- A wakeup sends the owner's words → Spec value 5
- A note names a guarded command → Spec value 6

## User journeys
First and daily:
- 1. auto-merge on 2. a PR changes `.claude/settings.json` 3. it waits, the line names the command 4. the user says yes, it merges → test: settings-wait
- 2. the owner types `auto merge on`, it is set; a wakeup sends the same words, nothing happens → test: chat-sender
- 3. an agent writes a note naming `git push --no-verify`, it is written → test: git-flags-text
Failure and recovery:
- 1. a program dies with the lock, Windows gives its number away 2. the next command waits once, then works → test: dead-lock
Another person or machine:
- 1. a friend on a Mac meets a dead lock 2. the refusal names the file to delete → test: dead-lock
Leaving and off: none: no new state, setting or switch

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The permission rules get a review and the user's yes | 2 |
| B | A dead lock frees itself or names its way out | 2 |
| C | Who is speaking | 1 |
| D | Text is not a command | 1 |

## Spec values

**Part A**
1. **The permission rules are on the risky list.** Core `riskyPaths` gain `**/.claude/settings.json`, `**/.claude/settings.local.json` and, in `scripts/lib/`, `switches.js`, `switch-rules.js`, `settings-deny.js`, `settings.js`, `workflow-mode.js`. Every merge of them, typed ones too, needs the security-reviewer's APPROVED at the PR head.
   - Example: `#12 touches .claude/settings.json (strict): run the security-reviewer on PR head 2fb20a1, then merge again`

2. **A settings PR never merges by itself.** The two settings files, at any depth, join `trickster.config.json` and `.github/**` in `FORBIDDEN`: `--auto`, `--train --auto` and away leave them for the user, in a night run too. `web/settings.json` stays free.
   - Example: `PR #7 changes .claude/settings.json: --auto never merges a config or workflow change, only the owner does: with their yes, trickster merge 7`
   - Away: `…: while away only the owner merges a config or workflow change: once back, trickster merge 7`
   - Hooks and gates stay as decided 17-12: they wait by day and merge in a night run with both reviews.

**Part B**
3. **`withLock` sees a reused number.** Windows only: when the wait is over and the lock is older than 60 s, it compares the lock's time with the start of the process that has the number now. That process started later: the lock is taken over and the work runs.
   - Example: a lock of 20-12, its number now held by RuntimeBroker: the first `story set` takes about 10 s and works, the next is as fast as ever.
   - Unreadable start, no time in the lock, or younger than 60 s: held, as today.
   - **Read again:** the lookup is slow, so the lock is read after it and taken over only when unchanged; this is in the shared `reusedPid`, so the coordinator too.
   - **One new wait:** after a takeover try, won or lost (a changed text is lost), the waiter waits `timeoutMs` once more, else the second of two fails at once.
   - **Long waits only:** `withLock` looks up only when `timeoutMs` is 10 s or more; shorter waits are as today.
   - 10 s plus the lookup (up to 20 s) can pass a 15 s hook limit (`agents-status-lib.js`); a hook killed in the lookup has moved nothing.
   - **Own lock only:** on exit `withLock` leaves a lock that reads as another's text; today it removes whatever is there.
4. **Each lock refusal names its way out**, on every system.
   - `<file> is locked by pid 25880 (if that is not a trickster process, delete <file>.lock)`
   - `Another coordinator (pid 25880) runs on this clone: wait for it (if that is not a trickster process, delete <file>)`
   - `Another coordinator (pid unknown) runs on this clone: wait for it (if no trickster command is running, delete <file>)`
   - Update: `another trickster update is running in this clone (pid 25880): let it finish, then run update again (if that process is not trickster, delete <file>). Nothing changed.`
   - Cleanup: `Another sweep is running (pid 25880): nothing removed (if that process is not trickster, delete <file>)`

**Part C**
5. **Only the owner's words count.** One shared check in `not-the-user.js` reads the payload's `source` besides today's frames. It serves `chatMain` (switches, lane approval), the Look OK hook and `guided-collab` (ending Away, request and correction lines).
   - Passing: `user`, `sdk`, no `source` (older Claude Code). Refused: `system`, `loop_wakeup`, `schedule_wakeup`, `poll_event`, and any other value: a new kind is not the owner until it is listed.
   - Refused means as today's agent frame: nothing is set, approved, recorded or ended; `guided-collab` keeps its news line.
   - Example: `{"prompt":"auto merge on","source":"schedule_wakeup"}` → the switch stays off.
   - Evidence: `UserPromptSubmitHookInput.source` in Claude Code's `claude-code.d.ts` (2.1.354), "Payloads may omit it while the field rolls out". No real payload was looked at.

**Part D**
6. **Text is not a command** (`git-flags`, Bash and PowerShell quoting). These spans are not read:
   - the body of a Bash heredoc fed to `cat` or `tee` (file redirects allowed), not piped on; an unquoted delimiter only when the body has no `$(` or backtick;
   - the quoted value of `git commit|merge|tag` `-m`, `--message`; of `gh` `--title`, `-t`, `--body`, `-b`; of the text of `trickster story add|idea|log`; double quotes only without `$(` or backtick, except a lone `"$(cat <<'X' … X)"`.
   - **Only on a plain line.** Everything stays guarded as today when another command of the line is a runner (shell, `eval`, `xargs`, an interpreter, `ssh` and the like, also as an alias or function body), a `>(…)` appears, or the reader cannot place a part: a `#` comment, `<<<`, `$'`, `$((`, an unclosed quote or heredoc.
   - Example passes: `cat > n.md <<'EOF'` … `start: \`git commit -n\`` … `EOF`. Refused: the same body with `cat <<'EOF' | sh`, or `cat > x.sh` … then `bash x.sh`.

## Touches
**Files and callers**:
- A: `scripts/lib/config-router.js` (`DEFAULTS.riskyPaths`, callers unchanged); `scripts/ship/away-merge.js` (`FORBIDDEN`, `screen`); `scripts/ship/auto-merge.js` (text)
- B: `scripts/lib/stale-lock.js` (`reusedPid` moves here from `coordinator.js`; callers `coordinator.js`, `artifacts.js`); `scripts/lib/artifacts.js` (`withLock`; its `shortcut:` note goes; `update.js` reads only `is locked by pid <n>`); `scripts/install/update.js` (refusal at `:227`, 259 lines: no line more); `scripts/story/cleanup.js` (refusal at `:127`)
- C: `scripts/lib/not-the-user.js`, `scripts/lib/chat-hook.js`, `scripts/hooks/look-ok-chat.js`, `scripts/hooks/guided-collab.js`; `transcript.js` reads no payload
- D: `scripts/hooks/git-flags.js` (`check`, 256 lines: the span reader is its own file)
- Texts: new `docs/changes/851-safety-before-release.md`; `skills/orchestrate/modes.md:49-50` and `README.md:56` (settings files wait for the user); headers of `away-merge.js`, `auto-merge.js`; `docs/specs/git-flags-nested.md` (Decision 3, Known limits: value 6)
- Not touched: `scripts/ship/train-github.js` keeps its own `FORBIDDEN` ("this PR changes the CI run").
- **Trap:** the seven new risky paths join `ROUTER_DEFAULTS` in `test/unit/phase5c-checks-router.test.js`, in the list's order.

**Old tests**:
- Rewritten: `git-flags-nested` refused a commit message naming a runner; value 6 passes it, the row moved to `git-flags-text`.
- A and B expect no change; a part trial passed 74 tests (lock, night and auto-merge-switch files).
- Still to run by the builder: `test/merge/` `away-merge`, `dev-pin-merge`; `test/story/` `story-set-parent`, `phase4-orchestration`, `phase4-review-fixes`; `test/unit/` `usage-limits`, `update-lock-race`; `test/ship/own-cleanup-sweep`.
- Texts that old tests or code read stay: `config or workflow change`, `is locked by pid <n>`, `Another coordinator (pid <n>)`, `another trickster update is running in this clone`, `Another sweep is running (pid <n>)`.

**Lanes**: ship, merge, install, lib, story, unit, docs
**Build items**: 6
**Route**: risky (merge gate): security-reviewer too.
**In flight**: #1189 (PR 613, `artifacts.js` `writeText`) goes first; this story goes before #1191 (`away-merge.js` `blockerFix`); with #1193 (`update.js`) the later one merges main.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Only the risky list, no `FORBIDDEN` | a night-run PR could loosen the rule that asks the user |
| Compare the start time on Linux too | computed from the wall clock, a clock change would free a live lock; macOS cannot read it |
| Ask for the start time before the wait | each read starts PowerShell, 0.4 to 14 s |
| Strip every heredoc body and quoted string | refused 01-12: a `<<` in quotes fooled each stripper; value 6 guards the whole line when in doubt |

Not included: `.mcp.json`, a maximum for `caps.inFlight`, the 15 punch-list notes left.

## Design probe
Uncovered: permission rules in another file → the project's own `prGate.router.riskyPaths`.
General form: who may decide is judged like the config; a lock is as alive as its writer; only what runs, or who spoke, is judged.
Wins: no hand repair after a restart, no refused note.
Cost: a settings PR needs one more review and a yes; 17 since 1 November here.
Changeability: one list, one function each.

## Rollout
No format change, no migration. A dead lock from before is freed by the first long wait after the update.

## Contract
None beyond values 1 to 6; refusal texts keep their start, and a project's own `riskyPaths` still adds.

## Test plan
Journey settings-wait (`test/merge/settings-wait.test.js`), real `trickster merge`, fake `gh`:
  1. Auto-merge on, both reviewers: `--auto` on a `.claude/settings.json` PR, day and night → open, names `trickster merge 1`; plain merge → merged
  2. In `--train --auto` beside a normal PR → only the normal one merged
  3. Away, `awayMerge: any` → open; back → merged
  4. Card-reviewer only: each settings file and `scripts/lib/` file → "run the security-reviewer"
  5. `web/.claude/settings.json` → left; `web/settings.json` → merged

Journey dead-lock (`test/lib/dead-lock.test.js`), a second real process holds the number:
  1. Windows: lock older than that process → the work runs, lock gone
  2. Holder older than the lock, lock under 60 s, no time, unreadable start → refused, file unchanged
  3. macOS, Linux (faked) → refused, the file named; coordinator texts the same
  4. Lock replaced during the lookup → not taken
  5. Two waiters on one dead lock → both run in turn
  6. `timeoutMs` under 10 s → no lookup
  7. Lock replaced while the work runs → kept
  8. Update and cleanup refusals name the file

Journey chat-sender (`test/unit/chat-sender.test.js`; switch, lanes, Look OK, `back`): refused and unknown sources change nothing; `user`, `sdk`, none work.
Journey git-flags-text (`test/install/git-flags-text.test.js`): notes, message values, a subagent's note pass; runners, pipes, substitutions, unclear lines are refused.

Can still fail:
- A script written by `cat` and run by its own path (`./x.sh`) is not read, as a plain body today.
- Not changed here: `$(git push --no-verify)` in an unquoted heredoc with no runner word passes today; so does a `>(sh)` fed by `cat`.
- Not changed here: `fact-guard` refuses any command that holds the name of the switch or lane chat hook, a `grep` too.
- PowerShell not answering in 20 s: the lock stays held, the text names the file.
- A Windows clock set back between a holder's start and its lock write makes that live lock, over 60 s old, look reused.
- A dead lock met only by short waits stays until a long wait or the user removes it.

Test files: `test/merge/settings-wait.test.js`, `test/lib/dead-lock.test.js`, `test/unit/chat-sender.test.js`, `test/install/git-flags-text.test.js`

## Critique
Critic: spec-reviewer 23-12 at a48781c3, 7 findings, all taken
- 1: Must, lock replaced during the slow lookup: taken (value 3 "Read again", "Own lock only"; dead-lock 4, 7).
- 2: The second waiter fails after the takeover: taken (value 3 "One new wait"; dead-lock 5).
- 3: Lookup on short waits: taken (value 3 "Long waits only" and the 15 s line; dead-lock 6).
- 4: Update and cleanup refusals: taken (value 4; Touches; In flight; dead-lock 8).
- 5: Risky list, settings at any depth: taken (values 1 and 2; settings-wait 4, 5).
- 6: Texts: taken (Touches).
- 7: Wording: taken ("Can still fail"; punch list note 15 open).
Owner: recommended answers, unattended 23-12, values 56955c43, main ef23761e0

## Status
Tests first, 23-12: the commits "Tests first: safety before the release (failing)" and "Tests first: sender and quoted text (failing)". No code.
Decided, unattended 23-12: a pull request that changes permission rules always waits for the user's yes.
After the merge, for the main conversation: close the 18 solved notes of #1114 (1 to 11, 16, 21, 22, 23, 25, 27, 31).
Next: the build.

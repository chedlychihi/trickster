<!-- template: spec v4 -->
# Safety before the release: settings wait for the user, a dead lock frees itself (#851)

Goal: a pull request that changes the permission rules never merges by itself, and no dead program keeps a clone locked.
Use case: with auto-merge on, a session merges a PR that rewrites `.claude/settings.json`; nobody looked at it for safety.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one (`docs/specs/trust-model.md`); the GitHub record is the evidence.
Reuse: the risky list (`config-router.js`), `FORBIDDEN` (`away-merge.js`), `reusedPid` (`coordinator.js`), `takeOverStale` (`stale-lock.js`). Nothing new is invented.

## What was checked

On `ef23761e`, in throwaway folders, with a fake `gh`. Most of the notes are weeks old.

| # | Note | Verdict | What was run, what came out |
|---|---|---|---|
| 1a | A PR merges by itself **without any review** | solved | `merge 1 --auto`, no approval: exit 1, `#1 has no approved fact`; trains and away ask the same |
| 1b | Hooks and `scripts/ship`, `checks`, `hooks` skip the **security** review | solved | `merge 4 --auto` on `scripts/hooks/g.js`: exit 1, `(strict): run the security-reviewer` |
| 1c | `.claude/settings.json` skips it | **true** | `merge 2 --auto`, the PR allows `Bash(*)`: exit 0, **merged**, by day, no security review |
| 1d | The files that hold the user's switches and the deny rules skip it | **true** | `merge 3 --auto` on `scripts/lib/switches.js`: exit 0, **merged** |
| 1e | All of `scripts/**` | not worth it | in another project `scripts/` is ordinary code; every PR there would need a security review |
| 2a | The coordinator lock trusts a reused process number | solved on Windows (#879) | lock of 20-12, number held by another program: `taken over`, 0.4 s |
| 2b | `withLock` (story list, facts, about 60 callers) does too | **true** | the same lock: `stories.json is locked by pid 25880` after 10 s, on every call until the file is deleted |
| 2c | The refusal names no way out; macOS and Linux never compare the start time | **true** | text: `Another coordinator (pid N) runs on this clone: wait for it (<file>)` |
| 3 | A crash inside `work night` leaves half a state | solved | it writes one key, `trickster.work`; away stays off and is its own command. A crash inside away reads as `away: off` |
| 4 | `stories.caps.inFlight` has no upper bound | not worth it | `1000000000` is accepted, but it is a legacy key, a config change waits for the user, and too many stories harm nothing. A maximum would refuse configs that work today |
| 5a | `git config trickster.autoMerge true` | solved (#978) | the command passes, nothing reads the key; the switch is an Allow prompt |
| 5b | Story branches through `gh api` | not worth it | refused for agents, passes for the main conversation; `story-branch.js` refuses to adopt an unlinked branch with commits. The agents' list would block the main conversation's normal `gh api` calls |
| 5c | A bare `git push` | solved | the pre-push hook refuses every `story/*` and protected branch by its remote name |
| 5d | Hand-edited `storyBranch` | solved | `checkedBranch` refuses a wrong name, GitHub is asked for the rest |
| 5e | Redacted origin addresses | solved | `https://***@github.com/o/r.git` gives `o/r`; an unreadable one stops with `origin is not a GitHub owner/repo URL` |
| 6 | 33 open notes of the punch list (#1114) | 18 solved, 15 not worth it | table below |

**The punch list**, each command given to the guard as a subagent's call:

| Notes | Verdict |
|---|---|
| 1 to 10, 16, 22, 23, 25, 27 | solved by #1184: `rm -rf .trickster`, `trickster.ps1 story done 5`, `cp x .trickster/` are refused; `cp .trickster/stories.json backup.json` passes |
| 11, 21, 31 | solved, by reading: `test/helpers/project.js:20`, `fact-guard.js:186`, `own-folders.js:61` |
| 12 to 15, 18, 20, 26, 28, 29, 32, 33 | not worth it: odd spellings (`npx rimraf .trickster`, `rm -rf .[!.]*`) that no agent types by accident; not each was run |
| 17, 19, 24, 30 | not worth it: a harmless call is refused (`cd sub && git clean -fdx`); the plain spelling passes and nothing is lost |

## Use cases
- Merges a PR that changes the permission rules → Spec value 1
- Leaves auto-merge on while such a PR is open → Spec value 2
- Works on after a crash or a restart → Spec value 3
- Meets a lock that does not free itself → Spec value 4

## User journeys
First and daily:
- 1. auto-merge on 2. a PR changes `.claude/settings.json` 3. it waits, the line names the command 4. the user says yes, it merges → test: settings-wait
Failure and recovery:
- 1. a program dies with the lock, Windows gives its number away 2. the next command waits once, then works → test: dead-lock
Another person or machine:
- 1. a friend on a Mac meets a dead lock 2. the refusal names the file to delete → test: dead-lock
Leaving and off: none: no new state, setting or switch

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The permission rules get a security review and the user's yes | 2 |
| B | A dead lock frees itself or names its way out | 2 |

## Spec values

**Part A**
1. **The permission rules are on the risky list.** `.claude/settings.json`, `.claude/settings.local.json`, `scripts/lib/switches.js` and `scripts/lib/settings-deny.js` join the core `riskyPaths`. Every merge of them, typed ones too, then needs the security-reviewer's APPROVED at the PR head.
   - Example: `merge 7` → `#12 touches .claude/settings.json (strict): run the security-reviewer on PR head 2fb20a1, then merge again`
   - A PR without a story gets today's line, which names each command: `trickster story add "<title>"`, then `story set <id> --branch <branch>`, then the security-reviewer.
2. **A settings PR never merges by itself.** The two settings files join `trickster.config.json` and `.github/**` in `FORBIDDEN`: `--auto`, `--train --auto` and away leave them for the user, in a night run too. The refusal names the way out.
   - Example: `PR #7 changes .claude/settings.json: --auto never merges a config or workflow change, only the owner does: with their yes, trickster merge 7`
   - Away: `…: while away only the owner merges a config or workflow change: once back, trickster merge 7`
   - Hooks and gates stay as the user decided on 17-12: they wait by day and merge in a night run with both reviews.

**Part B**
3. **`withLock` sees a reused number.** Windows only, as for the coordinator: when the wait is over and the lock is older than 60 s, it compares the lock's time with the start of the process that has the number now. That process started later: the lock is taken over and the work runs.
   - Example: a lock of 20-12, its number now held by RuntimeBroker: the first `story set` takes about 10 s and works, the next is as fast as ever.
   - A start that cannot be read, a lock without a time, a lock younger than 60 s: held, as today.
4. **Each lock refusal names its way out**, on every system.
   - `<file> is locked by pid 25880 (if that is not a trickster process, delete <file>.lock)`
   - `Another coordinator (pid 25880) runs on this clone: wait for it (if that is not a trickster process, delete <file>)`
   - `Another coordinator (pid unknown) runs on this clone: wait for it (if no trickster command is running, delete <file>)`

## Touches
**Files and callers**:
- A: `scripts/lib/config-router.js` (`DEFAULTS.riskyPaths`; read by `riskyHit` and `routeOf` in `scripts/story/route.js`; callers `scripts/lib/profile.js`, `scripts/checks/short-path.js`, `scripts/ship/approval-carry.js`, `scripts/ship/behind-ok.js`: no change in them); `scripts/ship/away-merge.js` (`FORBIDDEN`, `screen`; callers `auto-merge.js`, `merge.js`, `train.js`); `scripts/ship/auto-merge.js` (text)
- B: `scripts/lib/stale-lock.js` (`reusedPid` moves here from `coordinator.js`; callers `coordinator.js`, `artifacts.js`); `scripts/lib/coordinator.js`; `scripts/lib/artifacts.js` (`withLock`; its `shortcut:` note goes; 245 lines, 3 more; about 60 callers, no change in them: `update.js` reads only `is locked by pid <n>`, which stays)
- Texts: new `docs/changes/851-safety-before-release.md`
- Not touched: `scripts/ship/train-github.js` keeps its own `FORBIDDEN`: there it means "this PR changes the CI run", which a settings file does not.

**Old tests**: no change expected. A trial of the fix in a throwaway clone was stopped part way: 74 tests passed, none failed, and 12 of the 18 chosen files did not run.
- Passed on the trial: in `test/lib/`: `night-stays-normal`, `parallel-lanes`, `stale-lock-lows` (covers the moved `reusedPid`), `stale-lock-race`, `state`; and `test/merge/auto-merge-switch`.
- Still to run by the builder, they read the changed texts or locks: `test/merge/away-merge`, `test/story/story-set-parent`, `test/story/phase4-orchestration`, `test/story/phase4-review-fixes`, `test/unit/usage-limits`, `test/unit/update-lock-race`.
- Texts that stay because old tests read them: `config or workflow change`, `is locked by pid <n>`, `Another coordinator (pid <n>)`.

**Lanes**: ship, merge, lib, story, unit, docs
**Build items**: 4
**Route**: risky (merge gate): security-reviewer too.
**In flight**:

| Story | Shared file | Who goes first |
|---|---|---|
| #1189 (PR 613) | `scripts/lib/artifacts.js`, another function (`writeText`) | #1189, then this story |
| #1191 (`../w689`) | `scripts/ship/away-merge.js`, another function (`blockerFix`) | this story, it is small |
| #1193 (`../w1193`), #1151 (`../w1151`) | none | any order |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Only the risky list, no `FORBIDDEN` | in a night run a PR could then loosen the rule that asks the user before a switch |
| Compare the start time on Linux too | its start is computed from the wall clock, a clock change would free a live lock; macOS cannot read it |
| Ask for the start time at once, not after the wait | each read starts PowerShell, 0.4 to 14 s, on every short wait |

Not included: `.mcp.json`, a maximum for `caps.inFlight`, the 15 notes left on the punch list.

## Design probe
Uncovered: a project keeps permission rules in another file → its own `prGate.router.riskyPaths`.
General form: what decides who may do what is judged like the config; a lock is only as alive as the process that wrote it.
Wins: no hand repair after a restart.
Cost: a settings PR needs one more review and a yes; since 1 November this repository had 17.
Changeability: one list, one pattern, one function.

## Rollout
No format change, no migration. The next update brings it; a dead lock from before is freed by the first command after it.

## Contract
| Item | Change |
|---|---|
| core `riskyPaths` | four paths more; a project's own list still adds to it |
| `--auto` and away refusals | `: with their yes, trickster merge <n>` or `: once back, trickster merge <n>` at the end |
| `<file> is locked by pid <n> (` | the start stays, the text in the brackets is new |
| `Another coordinator (pid <n>) runs on this clone: wait for it (` | the same |

## Test plan
Journey settings-wait (`test/merge/settings-wait.test.js`), a real `trickster merge`, fake `gh`:
  1. Auto-merge on, approved by both reviewers: `--auto` on a PR changing `.claude/settings.json`, by day and in a night run → open, the line with `trickster merge 1`; the plain merge → merged
  2. The same PR in `merge --train --auto` beside a normal one → only the normal one merged
  3. Away with `awayMerge: any` → open; back → merged
  4. Only the card-reviewer approved: plain merge of each settings file and of `scripts/lib/switches.js` → refused, "run the security-reviewer"
  5. A PR changing `web/settings.json` → merged by `--auto`, as today
Journey dead-lock (`test/lib/dead-lock.test.js`), a real second process that holds the number:
  1. Windows: a lock older than that process → `withLock` runs the work, the lock is gone after it
  2. The holder started before the lock; the lock is younger than 60 s; no time in it; the start cannot be read → refused, the lock file unchanged
  3. macOS and Linux (platform faked) → refused, the text names the file; the coordinator's two texts the same
Can still fail: a PC so busy that PowerShell does not answer in 20 s keeps the lock held; the text then names the file.
Test files: `test/merge/settings-wait.test.js`, `test/lib/dead-lock.test.js`

## Critique
None yet: the critic reads this commit.

## Status
Draft, 23-12. No code, no tests.
Question for the user (one):
1. May a PR that changes the permission rules merge in a night run once both reviewers approved it? **No, it always waits for your yes, like the config (Recommended)** / Yes, like a hook.

After the merge, for the main conversation: close the 18 solved notes of #1114 (1 to 11, 16, 21, 22, 23, 25, 27, 31).
Next: the critic, the question, then the failing tests.

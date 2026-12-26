<!-- template: spec v4 -->
# A crashed guard still refuses what matters and says why (story #1204, with #1235)

Feature: a guard that cannot judge refuses the calls it protects against and names the cause.
Goal: a broken safety check neither lets a protected action through nor locks the person out.
Concepts: problem fail-open error path; design fail closed, safe fallback; implementation PreToolUse hook; code `refuses`, `unfinished` (`hooks/pinned.js`, `scripts/hooks/own-folders.js`)
What it is: A safety check that crashes still stops the few things it guards, and tells you the error.
Why: Today most of those things run when a check crashes, and the message gives no usable cause.
How it works for you: Reads and repair commands go on; a stopped call shows the error and what to do.
What changes: Nothing refused today passes, except a plain read hit by a crash (open question 2).
Part of: none
Who: the main conversation and every agent, only while a guard is broken.
Use case: a subagent's owner command runs because the guard that refuses it crashed.
Not included: a hang in a call that is not guarded (Claude Code ends the hook at 60 s and the call runs); words built at run time or in a script file; a `state.dir` other than `.trickster` when the stub itself crashes; the agent start gate (`agents-status`), which still only reports, as the merge gate checks again.
Open questions: two, under Status.
## Use cases
- A subagent wants an owner command or a trust file while a guard is broken → Spec value 2
- The person wants to look around and repair while a guard is broken → Spec value 3
- Anyone wants to know why a guard broke → Spec value 4
## User journeys
First and daily:
- 1. a guard throws 2. `git status` runs 3. a subagent's `trickster work turbo` is refused with the cause → test: crash
Failure and recovery: the new rule itself throws, so today's git-write rule alone applies → test: fallback
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting, the person's own terminal runs no plugin hook
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A guard that cannot judge | 4 |
## Measured today
Real stub, temporary projects, injected faults, 26-12, `main` efed4ac0. `run` = the call goes on, `no` = refused. `(a)` = a subagent's call.

| Fault | `git status` | `commit --no-verify` | `cat .env` | `trickster work turbo` (a) | `rm -rf .trickster/pkg` (a) | Write `approvals.json` (a) | The person reads |
|---|---|---|---|---|---|---|---|
| none | run | no | no | no | no | no | the refusal |
| `fact-guard` throws | run | no | no | run | run | run | `hook crashed`, no cause |
| `run.js` throws | run | no | run | run | run | run | the raw error, a token in it printed |
| `trust-guard.js` throws | run | no | no | run | no | not tried | nothing on the runs |
| `own-folders.js` throws | run; `ls` (a) **no** | no | no | no | no | not tried | `too complex to check` |
| one shell gate throws | run | no | no | no | no | not tried | the raw error |
| git times out, plain clone | run | no | no | no | no | no | `ask-gate crashed` on some |
| git times out, `GIT_DIR` set | run | no | run | run | run | run | raw `ETIMEDOUT` |
| `fact-guard` hangs 20 s (limit 8 s) | run after 20 s | no at 8 s | not tried | run after 20 s | run after 20 s | run after 20 s | only on the refusal |
| state files are folders | run | no | no | no | no | no | an extra `retro entry not recorded` |
| pinned copy changed or gone, config unreadable | run | no | run | run | run | run | the problem and `/trickster:update` |

Also measured: a throwing `secret-read` lets Read `.env` and `cat .env` run; with `references-write` thrown the researcher writes anywhere.
With `agents-status` thrown a builder start with no story runs; `chat-titles` never refuses; `trickster doctor` and `update` ran in every row.
## Spec values
1. A guard cannot judge when it threw, timed out, or the pinned copy or config cannot be used. One function in `hooks/stub-parts.js` then decides from the call alone; it reads nothing from the pinned copy.
2. It refuses what is refused today (git commit, push, merge), plus the rows below. Quotes and backslashes are dropped before matching.

| Guard | Also refused | For |
|---|---|---|
| `shell-gates`, `secret-read` | a command or Read naming an env file (not `.example`, `.sample`, `.template`) | everyone |
| `fact-guard` | a Write or Edit of a trust file or `.git/config`; a command naming `lane-ok-chat` or `switch-chat` | everyone |
| `fact-guard` | a command that is no plain read and names a `trickster` owner or story verb, `.trickster` (not `handoffs`, `reports`, `pictures`, `tmp`), `.git/config` or `.git/trickster`, a trust file, Away's keys, the runs or checks files, the call log, the dashboard key, a `gh` variable or `api` write, `codex review`, `git clean` | a subagent |
| `fact-guard` | a Write or Edit into `.trickster` outside those four folders | a subagent |
| `references-write` | a Write or Edit outside `docs/references/` | the researcher |

3. Never refused by these rows: a plain read that names no env file (`git status`, `git diff`, `git log`, `ls`, `cat`, `grep`, `rg`, with no redirect), `trickster doctor`, `trickster update`. The main conversation gets no new refusal except the two "everyone" rows.
4. The message is one line: `Blocked: the <hook> check crashed: <cause>. <what to do>`. A call that passes reads `the <hook> hook crashed, so this call was not checked (cause: <cause>)`.

| Item | Value |
|---|---|
| Cause | the error's first line, printable ASCII, 200 characters at most |
| Cleaned | address logins, `token=` / `password=` / `secret=` / `key=` values, known token prefixes and `Bearer` become `[redacted]` |
| What to do, main | `Run trickster doctor, then /trickster:update; or run it in your own terminal.` |
| What to do, subagent | `Report this line in your hand-off.` |
| Where | the stub, the shell gate crash line, `fact-guard`'s "could not finish" line |

5. If the function of value 1 throws, today's rule (git writes only) applies.
## Touches
**Files and callers**: `hooks/stub-parts.js` (new: the decision and the cleaner); `hooks/pinned.js` (`refuses`, `unfinished`, the catch asks every hook name; it holds 260 lines, so no net growth); `scripts/hooks/run.js` (`one`, `run`: keep each thrown message); `scripts/hooks/shell-gates.js` (`runGates`: crash line and end rule; caller `pinned.js`); `scripts/hooks/fact-guard.js` (`main`: when `unfinished` says nothing, ask the decision); `scripts/hooks/agent-verbs.js` (`commandRefusal` catch: plain read passes; caller `fact-guard.js`); `docs/specs/hook-fail-closed.md` (values 2 and 3); `docs/specs/fast-hooks.md` (value 5); `docs/changes/1204-crashed-guard.md`; `trickster.config.json` (lanes of the new test).
**Gone or changed**: changed `function refuses` (A); changed `function unfinished` of `pinned.js` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/install/hook-fail-closed.test.js | keep | git writes and passing lines unchanged | A |
| test/install/fast-hooks-throw.test.js | keep | `crashLine` still matches | A |
| test/unit/guard-fixes.test.js | keep | `rm -rf build` still passes on a git timeout | A |
| test/story/shell-runs-agent.test.js | keep | `fileRefusal` unchanged | A |

**Lanes**: those the files select; `hooks/pinned.js` reaches nearly every test (`trickster map touches`).
**Build items**: 4 (cause line; decision in the stub; `fact-guard`, `agent-verbs`, `shell-gates` use it; tests and docs).
**In flight**: PRs 703 and 704 change none of these files (checked 26-12).
## Alternatives and non-goals
| Way | Result |
|---|---|
| Refuse every call while a guard is broken | rejected: one bug locks the person out |
| Refuse every subagent call but plain reads | open question 1 |
| A word list in the stub, as for git writes (#824) | chosen |
| Ask the pinned copy's own matchers | rejected: the copy may be what broke |

How a lockout is prevented: the main conversation keeps every command but env files and trust writes; reads, doctor and update never match; the person's own terminal runs no plugin hook; a bug in the new rule falls back to today's.
## Design probe
Uncovered: the four limits under `Not included:`.
General form: one "cannot judge" decision in the stub; a new guard adds a row.
Wins: a hook bug no longer opens the owner-only actions, and its report names the error.
Cost: a matched call runs in its own process with a git start (`pinned.js`); other calls cost nothing new.
Changeability: the rows of value 2 sit in one function.
Loop: the crash line opens it; a fixed guard or a repaired copy closes it; the person reading the cause and `trickster doctor` notice it open (that doctor names a throwing hook is not tried).
## Rollout
Plugin and copy change together by version; an older copy sends no cause, so the line ends without one. No config or state format change. Undo: revert.
## Contract
- New: the refusals of value 2 and the cause in the lines of value 4.
- Kept: exit codes, the git-write refusal lines, the pinned-copy problem line for git writes.
- Route: risky (safety hooks).
## Test plan
Journey crash (test/install/crashed-guard.test.js):
  1. each fault row of "Measured today" → each `run` cell of a protected column is now refused; `git status`, `ls`, doctor, update run
  2. Refused: a subagent under a crashed `fact-guard` → one line with hook, cause, what to do
  3. a planted token and address login in the error → `[redacted]`, one line
  4. the main conversation under each fault → only git writes, env files and trust writes refused
Journey fallback (test/install/crashed-guard.test.js):
  1. the decision throws → git writes refused, the rest passes
Rules (unit tests): the decision per guard and row, quoted and backslashed forms, `process.env` and `.env.example` not matched, `.trickster-baselines` and `handoffs` not matched.
Test files: `test/install/crashed-guard.test.js`
## Status
Drafted 26-12: measured, no critic yet, not agreed.

Open questions:
1. Under a crashed `fact-guard`, what may a subagent still run? Recommended: all but the named words of value 2, so builders keep working. The other way, plain reads only, also catches disguised commands and stops every agent's work.
2. May a plain read pass where today's crash refuses it (`ls` by a subagent when `own-folders.js` throws)? Recommended: yes; it is the one loosening, and the read passes when the guard is healthy.

<!-- template: spec v4 -->
# A crashed guard still refuses what matters and says why (story #1204, with #1235)

Feature: when a safety check crashes, a subagent's shell calls and writes are refused and the cause is named.
Goal: a broken safety check neither lets an agent's protected action through nor locks the person out.
Concepts: problem fail-open error path; design fail closed; implementation PreToolUse hook; code `lost`, `unfinished` (`hooks/pinned.js`, `scripts/hooks/own-folders.js`)
What it is: After a safety check crashes, agents stop running commands and writing files until it works again.
Why: Today most protected actions run when a check crashes, and the message gives no usable cause.
How it works for you: Your own conversation works as before; a stopped agent shows the error to report.
What changes: A subagent is refused more during a crash. The main conversation gets no new refusal at all.
Part of: none
Who: subagents, only while a guard is broken.
Use case: a subagent's owner command runs because the guard that refuses it crashed.
Not included: a word list of guarded commands; new env-file or trust-file rules; a time limit for a hung hook on an unguarded call.
Open questions: none.
Threat model: a sloppy agent, not an attacker; bug classes: a thrown check that passes, a refusal that locks the person out, a secret in an error text
## Use cases
- A subagent wants an owner command while a guard is broken → Spec value 3
- The person wants to work and repair while a guard is broken → Spec value 5
- Anyone wants to know why a guard broke → Spec value 1
## User journeys
First and daily:
- 1. a guard throws 2. the person's `git status` runs 3. a subagent's `trickster work turbo` is refused with the cause → test: crash
Failure and recovery: the stub's new check cannot load, so today's git-write rule alone applies → test: fallback
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting, the person's own terminal runs no plugin hook
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A guard that cannot judge | 4 |
## Measured today
Real stub, temporary projects, injected faults, 26-12, `main` efed4ac0. `run` = the call goes on, `no` = refused. `(a)` = a subagent's call.

| Fault | `commit --no-verify` | `trickster work turbo` (a) | `rm -rf .trickster/pkg` (a) | The person reads |
|---|---|---|---|---|
| `fact-guard` throws | no | run | run | `hook crashed`, no cause |
| `run.js` throws | no | run | run | the raw error, a token in it printed |
| `trust-guard.js` throws | no | run | no | nothing on the runs |
| one shell gate throws | no | no | no | the raw error |
| git times out, `GIT_DIR` set | no | run | run | raw `ETIMEDOUT` |
| pinned copy changed or gone, config unreadable | no | run | run | the problem and `/trickster:update` |

A natural guard crash: none found in this clone's saved refusal causes, runs, facts and logs (critic, 26-12). A call that passes after a crash is logged nowhere and no session transcript was read, so this is "none seen", not "never".
## Spec values
1. Every crash line names the cause: the error's first line, secrets redacted, printable ASCII, 200 characters at most.
   - `scripts/hooks/run.js`, `shell-gates.js` and `own-folders.js` (`unfinished`, `fileHit`) use `scrub()` of `scripts/checks/secrets.js`.
   - The stub's own catch has a small cleaner of its own: address logins, token, password, secret and key values, known token prefixes, `Bearer`.
2. `fact-guard`'s catch refuses a subagent's shell call when the check threw, as `scripts/hooks/agent-verbs.js` already does. A git timeout (`ETIMEDOUT`) keeps #991's rule: refused only if the command writes next to the state folder.
3. After a safety hook crashed or was lost (a timeout too), the stub refuses a subagent's Bash, PowerShell, Monitor, Write and Edit.
   - It tests `agent_id` and `tool_name` of a PreToolUse call: no word list, no entry per guard.
   - It is asked in the stub's catch and for hooks in `lost`, never in `refuses()` on healthy calls. It lives in `hooks/stub-parts.js`.
   - Only in a trickster project: a plain file check for `trickster.config.json` in the call's folder or a folder above it, no git start. Elsewhere nothing new is refused.
   - Safety hooks: `fact-guard`, `shell-gates`, `references-write`. If the check cannot load, today's rule applies.
   - The line: `Blocked: the <hook> check crashed: <cause>. Report this line in your hand-off.`
4. An unusable pinned copy or config keeps today's rule (git writes only), else a fresh clone stops every agent.
5. The main conversation gets no new refusal at all.

Stays open: a crashed `secret-read` lets anyone read `.env`; one thrown gate inside `shell-gates` switches off its own rule only; an unusable copy or config lets subagent calls run.
## Touches
**Files and callers**: `hooks/stub-parts.js` (the subagent check); `hooks/pinned.js` (`answerWith`, `unfinished`, the catch, the exit net, and the small cleaner `hide`/`ascii`, which the git hooks' lone copy needs and `errorLine` reuses; it holds 260 lines, so no net growth); `scripts/checks/secrets.js` (`errorLine`); `scripts/lib/error-line.js` (the one way the hooks reach it, and the fixed text when it fails); `scripts/hooks/run.js` (`one`, `run`: keep each thrown message; callers `pinned.js`, `own`); `scripts/hooks/shell-gates.js` (`runGates` crash line); `scripts/hooks/own-folders.js` (`unfinished`, caller `fact-guard.js` and `agent-verbs.js`; `fileHit`); `scripts/hooks/fact-guard.js` (`main` catch); `docs/specs/hook-fail-closed.md` (values 2 and 3); `docs/specs/fast-hooks.md` (value 5); `docs/changes/1204-crashed-guard.md`. The new test falls under the lane glob `test/install/**`, no config change.
**Gone or changed**: changed `function answerWith` (A)
**Old tests**: keep all four: test/install/hook-fail-closed.test.js, test/install/fast-hooks-throw.test.js, test/unit/guard-fixes.test.js (`rm -rf build` passes on a git timeout), test/story/shell-runs-agent.test.js (`git status` stays refused when the words cannot be read).
**Lanes**: those the files select; `hooks/pinned.js` reaches nearly every test (`trickster map touches`).
**Build items**: 4.
**In flight**: PR 704 changes none of these files (`gh pr view 704`, 26-12).
## Alternatives and non-goals
Rejected: a word table per guard in the stub (copies guard rules and drifts); letting plain reads pass where a crash refuses them today (the same catch serves the time budget); no stub check (a guard that crashes as a whole stays open to subagents). Lockout: nothing new is asked of the main conversation or a healthy call; the person's own terminal runs no plugin hook.
## Design probe
Uncovered: the list under "Stays open".
General form: a lost safety hook means no subagent acts; a new guard adds nothing to the stub.
Wins: a hook bug no longer opens owner-only actions, and its report names the error.
Cost: agents stop on a guard bug. Commits are already refused then, so a build could not land anyway.
Changeability: one function in `hooks/stub-parts.js`.
Loop: the crash line opens it; a fixed guard closes it; the person reading the agent's hand-off notices it open.
## Rollout
Plugin and copy change together by version; an older copy sends no cause, so the line ends without one. No config or state format change. Undo: revert.
## Contract
- New: the refusals of values 2 and 3, the cause of value 1.
- Kept: exit codes, the git-write refusal lines, the pinned-copy problem line. Route: risky (safety hooks).
## Test plan
Journey crash (test/install/crashed-guard.test.js):
  1. each fault row but the last → the subagent's cells are refused with hook and cause
  2. a planted token and address login in the error → `[redacted]`, one line
  3. the main conversation under each fault → only git writes refused
Journey fallback (test/install/crashed-guard.test.js):
  1. the check cannot load → git writes refused, the rest passes
Rules (unit tests): the check per tool name, with and without `agent_id`; a non-PreToolUse event is not refused; a folder without `trickster.config.json` is not refused.
Test files: `test/install/crashed-guard.test.js`
## Critique
Critic: spec-reviewer 26-12 at 221bd669, 8 findings
- 1 taken: the word table is dropped; the stub tests `agent_id` and `tool_name` only.
- 2 taken: `Measured today` says no natural guard crash was seen, not that none happens.
- 3 taken: no loosening for plain reads; `agent-verbs.js` is not touched.
- 4 taken: the trust-file row is dropped; the Edit deny rules of `scripts/install/plugin-settings.js` cover those files.
- 5 taken: the env-file row is dropped; it refused the person's harmless commands.
- 6 taken: the new check is asked only for `lost` hooks and in the catch.
- 7 taken: crash lines use `scrub()`; only the stub's catch cleans by itself.
- 8 taken: verb list and plain read are gone with the table; `ETIMEDOUT` keeps #991; `Threat model:` added.
Owner: recommended answers, unattended 26-12, values d8f8b411, main 2faa955a7
## Status
Drafted and criticised 26-12, not agreed. Both earlier open questions took the recommended answer of this smaller version (unattended night run).
tests first: the "Tests first: a crashed guard still refuses (failing)" commit

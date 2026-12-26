<!-- template: spec v4 -->
# Hook calls start faster (#825)

Feature: one process per hook event instead of up to 12; the full hash of the pinned copy stays on every event.
Goal: every tool call waits less, for the owner and for each agent.
Done when: a plain tool call starts one node and no git, answers as today, and no crashed hook lets a commit pass.
Who: every session and agent, on every call. Notifications: none. Settings: none.
Not included: other plugins' hooks; the story data and GitHub time of an agent stop.

## Measured
22-12, this PC, a copy of this project's state, other agents working. Hooks of one event run side by side. Trial: one process with the full hash, shell form kept, some git starts left.

| Event | Hooks | Node / git starts | Today, median / lowest | Trial, median / lowest |
|---|---|---|---|---|
| Shell call, before | 2 | 6 / 3 | 416 / 332 ms | 214 / 186 ms |
| Shell call, after | 2 | 6 / 2 | 342 / 308 ms | 161 / 151 ms |
| Edit or Write, before | 2 | 6 / 2 | 317 / 288 ms | 148 / 132 ms |
| Other tool, after, main | 1 | 3 / 1 | 328 / 286 ms | 160 / 147 ms |
| Other tool, after, agent | 1 | 3 / 2 | 379 / 337 ms | 227 / 188 ms |
| User prompt | 4 | 12 / 10 | 587 / 535 ms | 396 / 344 ms, 6 git starts left |
| Commit, before | 2 | 6 / 3 | 412 / 400 ms | not measured |
| Agent stop | 1 | 3 / 2 | 1,121 / 1,034 ms | not measured |

Prompt row: early-return hooks stand in for the three that take the owner's words.

One hook takes 298 ms: three node starts (stub, `bin/trickster.js`, the hook) at 57 ms each when empty, `git rev-parse` 37 ms, the hash of all 541 files 27 ms, the shell 26 ms. **The process starts are the cost, not the hash.**

How often: 11 working sessions in 14 days, 1,522 to 17,442 tool calls each, 77 % by agents. The middle one: 5,798 calls (3,852 shell, 599 edits, 562 reads), 236 prompts.

| Middle session, estimate | Today | Expected | Saved |
|---|---|---|---|
| Waiting added up over all agents | 65 min | 33 min | 32 min |
| Calls sent together counted once | 50 min | 25 min | 25 min |
| Main conversation only | 15 min | 8 min | 7 min |

- The largest session: three times as much. Busy PC: one recorded hook in ten took over 3 s; 28 agent starts and 4 prompts were cancelled at the 15 s limit.

**The story against main** (8a8e9647a): the hash on every call is true (`hooks/pinned.js:49`, `:73`); it is three node processes, not two (`hooks/pinned.js:198`, `bin/trickster.js:89`); folding hooks together is open. The budget test skips the stub, so it counts 1 program.

## Use cases
- Works with hooks on each call → Spec value 1
- Commits with a changed or half-written copy → Spec value 4
- One hook of an event has a bug → Spec value 5
- Says "auto merge on" while another hook is slow → Spec value 6
- Two hooks both refuse → Spec value 3
- Updates the plugin, but not yet the copy, or the reverse → Spec value 8
- A change adds a process start → Spec value 9
- Wants faster agent stops → Not included

## User journeys
First and daily:
- 1. An agent runs a shell command 2. one process checks it, one records it; same refusals and lines. → test: fast-hooks-count
Failure and recovery:
- 1. A hook throws 2. the others still run, a commit is refused, other calls pass with a line. → test: fast-hooks-throw
Another person or machine:
- 1. A clone still has an older copy 2. its hooks run as today until its update. → test: fast-hooks-versions
Leaving and off: none: no setting; rolling back an update restores the old route.

## Spec values
1. **One entry per event.** Hooks run in this order. The numbers are exact for the fixture: the budget test's project, one open story, Away off, a fake `gh`, one known agent.

   | Event (fixture call) | Hooks | Node | Git | Limit / deadline |
   |---|---|---|---|---|
   | Shell before (`ls`) | `fact-guard`, `shell-gates` | 1 | 0 | 60 / 50 s |
   | Shell before (`git commit`, push, PR merge) | the same | 2 | 1 | 60 / 50 s |
   | Monitor before | `fact-guard` | 1 | 0 | 60 / 50 s |
   | Edit, Write before | `fact-guard`, `references-write` | 1 | 0 | 60 / 50 s |
   | AskUserQuestion before | `chat-titles` | 1 | 0 | 60 / 50 s |
   | Agent, hand-back before | `agents-status` | 1 | 0 | 60 / 50 s |
   | Every tool after (`ls`; an agent's Read) | `agents-status`, `story-state` | 1 | 0 | 15 / 12 s |
   | Shell failed | `known-errors`, `agents-status` | 1 | 0 | 15 / 12 s |
   | SubagentStart | `agents-status` | 1 | 0 | 15 / 12 s |
   | SubagentStop | `agents-status` | 1 | 0 | 60 / 50 s |
   | Stop | `chat-titles` | 1 | 0 | 60 / 50 s |
   | PreCompact | `checkpoint` | 1 | 3 | 15 / 12 s |
   | User prompt | `look-ok-chat`, `lane-ok-chat`, `switch-chat`, `guided-collab` | 1 | 1 | 15 / 12 s |
   | SessionStart | `welcome` | 3 | 7, `gh` 1 | 15 s / its own |

   Counted: the entry's process and what it starts itself.
2. **One command per entry**, in today's form: `node "${CLAUDE_PLUGIN_ROOT}/hooks/pinned.js" <hook> <hook> …`. `story-state` checks the tool name itself: only Bash and PowerShell.
3. **One answer.** Each hook exports `main(input)` and returns `{code, stderr, context, systemMessage}`; started alone it prints the same.
   - No refusal: exit 0, one JSON object; `additionalContext` and `systemMessage` each hold the hooks' texts, one per line, in order.
   - A refusal: the other hooks still run; exit 2. Claude Code ignores JSON then, so all goes to stderr: refusing texts, then contexts, then system messages.
   - A refusal is recorded for the retro and the causes as today, under its own hook's name.
4. **The full hash stays**: all files of the copy against its record, once per event.
5. **A hook that throws**, at load, while it runs or in an async error, stops no other hook:
   - safety hook (`fact-guard`, `shell-gates`, `references-write`; one list in the stub): fails closed as in #824. A commit, push or PR merge is refused, also when only the raw input names it; any other call passes with `the <hook> hook crashed, so this call was not checked`. Another hook's refusal still counts. Since #1204 the line names the cause, and a subagent's shell calls and writes are refused too (`docs/specs/crashed-guard.md`);
   - status hook (all others): never blocks, the commit neither; one line says so.
   - The stub keeps the list of safety hooks that answered. A `process.on('exit')` guard reads it: one missing on a commit, push or merge sets exit 2, also after `process.exit(0)` or an uncaught error (tried on node 24).
6. **An answer that is known arrives in time.** After a refusal, or after a hook took the owner's words, the hooks behind it run in one own process, stopped at the deadline of value 1; then the stub sends what it has. So a slow neighbour loses neither the refusal nor the words' line, and the words are recorded before it starts.
7. **A commit, push or merge** runs its hooks in one own process, so a hang can be stopped. It returns one JSON object: `answered` (hook names) and the joined answer of value 3. Stopped, another exit code, unreadable JSON or a safety hook missing in `answered`: refused.
8. **Mixed versions.** A copy without `run.js`: the stub starts each hook as today, side by side, takes its output and joins it by value 3 (exit code, stderr, both JSON fields; other text is context). A hook the copy does not have is skipped; a missing safety hook counts as thrown (value 5). An older stub finds every old hook name in a new copy.
9. **The weight test counts the real route**, through the stub. Its counter writes each program's name. It judges value 1 and one full hash per event; times are only printed.
10. **Git folder without git.** The stub and the hooks read `.git` and `commondir` themselves. With `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` set, or an odd `.git`, they ask git; so does the stub on a commit, push or merge and in git hooks.

## When things go wrong
| Case | What holds |
|---|---|
| A changed, added, missing or linked file of the copy | as today: problem line at the next event; commit, push, merge refused |
| Two sessions at once | the check only reads; state files keep their locks |
| An update during a call | new version: own folder, `current.json` moves last; same version: for a moment problem line, commit refused |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | One process per event: weight test; `run.js`; hooks return their answer | 3 |
| B | Nothing lost when one fails: guard and commit process; deadline; older copy | 3 |
| C | No git on a plain call (value 10): stub, state folder, one read of the settings per prompt | 3 |

One branch, one PR, one commit a part, in order.

## Reuse
- `scripts/hooks/shell-gates.js:runGates` (crash lines, contexts) is the model of `run.js`.
- `scripts/hooks/agents-status-lib.js:commonDir` moves into `scripts/lib/main-checkout.js:gitCommonDir`, git as the fallback.
- `scripts/lib/workflow-mode.js:settingsOf`: one settings read; its `present` stops the unset of missing keys.
- New: `scripts/hooks/run.js` only.

## Touches
**Files and callers**:
- A: `hooks/hooks.json`, `hooks/pinned.js`, `hooks/stub-parts.js` (new), `bin/trickster.js`, `scripts/hooks/run.js`, `scripts/hooks/fact-guard.js`, `scripts/hooks/shell-gates.js`, `scripts/hooks/references-write.js`, `scripts/hooks/chat-titles.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/story-state.js`, `scripts/hooks/known-errors.js`, `scripts/hooks/checkpoint.js`, `scripts/hooks/look-ok-chat.js`, `scripts/hooks/lane-ok-chat.js`, `scripts/hooks/switch-chat.js`, `scripts/hooks/guided-collab.js`, `scripts/hooks/welcome.js`, `scripts/lib/chat-hook.js`, `scripts/lib/causes.js`, `scripts/audit/budget-runs.js`, `scripts/audit/budget-counter.js`, `.trickster-baselines/budgets.json`
- B: `hooks/pinned.js`, `scripts/lib/main-checkout.js`, `scripts/hooks/agents-status-lib.js`, `scripts/hooks/guided-collab.js`, `scripts/lib/workflow-mode.js`
- Docs: `docs/parity.md`, `docs/changes/825-fast-hooks.md`

**Old tests** (read an entry, or start a hook): `test/helpers/fast-hooks.js`, `test/install/update.test.js`, `test/install/hook-timeouts.test.js`, `test/install/hook-timeouts-attacks.test.js`, `test/install/hook-fail-closed.test.js`, `test/install/setup-install.test.js`, `test/lib/session-checkpoint-lib.test.js`, `test/lib/switch-part-d-away.test.js`, `test/story/story-facts-by-tool-guard.test.js`, `test/unit/builder-end-check-docs.test.js`, `test/unit/chat-titles.test.js`, `test/unit/phase1-hooks.test.js`, `test/unit/budgets.test.js`, `test/unit/agents-band.test.js`, `test/helpers/legacy-phase3-2.js`; the order "after guided-collab" turns round in `test/unit/lane-approval-chat-guards.test.js`, `test/unit/look-ok-chat-guards.test.js`, `test/unit/switches-from-chat-guards.test.js`
**Lanes**: install, story, lib, unit. **Build items**: 9
**In flight**, land first: #1172 and #1175 (no shared file); #934 (PR 595): the owner-words, prompt and work mode files.

## Alternatives and non-goals
- Shell-free entries (`args`): save 31 to 44 ms an event, 17 % of the gain, 7 min in the middle session. They need Claude Code 2.1.139; on an older one probably no hook would run, unnoticed.
- Checking only the files a call loads: saves about 26 of 27 ms an event, 5 min; other changed files would be reported later.
- Refusing every call when a safety hook throws: turned down in #824, it locks the session.
- A running server (HTTP or MCP hook): old code after an update, unchecked calls when it is down.
- `"onFailure": "block"`: blocks every tool, the repair too. `async` "after" hooks: a late write could list a stopped agent again.

## Threat model
- A sloppy agent or a broken update, not an attacker.
- Hooks share one process: each gets its own copy of the input, none can lower another's refusal.
- New limit: on a plain call, a hook that hangs also takes the answers behind it, and the call passes at Claude Code's limit. So the quick text check, `fact-guard`, is first; commits are safe by value 7.
- Node's compile cache stays off: it runs unchecked code. Security review: both parts.

## Design probe
Uncovered: other plugins' hooks → Not included
General form: a hook is a function of its input; `hooks.json` says which run together.
Wins: fewer cancelled hooks.
Cost: 13 hook files change.
Changeability: a new hook is one more name in an entry.

## Rollout
No migration. Until `/reload-plugins` (today's reminder) the old stub runs. Undo: rollback.

## Contract
Added: several names after `pinned.js`. Kept: `trickster hook <name>`, every refusal text, the git hooks. Changed: answers of one event arrive as one; `known-errors` gets 15 s, not 10.

## Test plan
Journey fast-hooks-count (`test/install/fast-hooks-count.test.js`), a path with spaces and non-ASCII letters, main folder and worktree:
  1. each row of value 1 → its numbers, one full hash
  2. every old refusal, context and system message → same text; two refusals, or a refusal and a context → both
  3. a changed, added, missing or linked file → problem line; a commit refused
Journey fast-hooks-throw (`test/install/fast-hooks-throw.test.js`):
  1. each safety hook throws, one test each, at load, running and async → commit, push, merge refused; `ls` passes with its line; the others ran
  2. each status hook throws, one test each → nothing blocked; the others ran
  3. `process.exit(0)` in a hook, a hang, a commit process with bad JSON → commit refused
  4. a refusal, then a hanging hook → refused before the limit; each of the owner's words with a hanging `guided-collab` → recorded, line shown
Journey fast-hooks-versions (`test/install/fast-hooks-versions.test.js`):
  1. old copy, old stub → today's answers, joined; a missing status hook → skipped; a missing safety hook → commit refused
Rules (unit, `test/unit/fast-hooks.test.js`): git folder from disk equals git's (main folder, worktree, submodule); `GIT_DIR` set → git; `story-state` on a Read → nothing.

## Decisions
By the orchestrator, night of 22-12, for the owner to see:
1. Agent status stays on Read, Grep and Glob: it shows when an agent went quiet (#983).
2. The full hash stays on every event.
3. The shell form stays: its removal is under the 20 % line.
4. Fail closed as in #824.

## Critique
Critic: spec-reviewer at 7d57638f, 8 findings
- 1 one answer format → Spec value 3
- 2 limits, exit guard, owner's words → Spec values 1, 5, 6, 7
- 3 shell-free form → declined: that part is out
- 4 older copy → Spec value 8; its shell-free half is out
- 5 Monitor → Spec value 1
- 6 `story-state` → Spec value 2
- 7 shell-free form → declined: that part is out
- 8 old tests, fixed numbers, program names → Spec values 1, 9, Touches
Owner: recommended answers, unattended 22-12, values 487bb6f9, main 8a8e9647a

## Status
Drafted 22-12, tried on a copy, one critic pass. Next: agreement, build. Tests first: the branch commit of that name.

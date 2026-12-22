<!-- template: spec v4 -->
# Hook calls start faster (#825)

Feature: one short process per hook event instead of up to 12; the full hash of the pinned copy stays on every event.
Goal: every tool call waits less, for the owner and for each agent.
Who: every session and agent, on every call. Notifications: none. Settings: none.
Not included: other plugins' hooks; the story data and GitHub time of an agent stop.

## Measured
22-12, this PC, 9 rounds a row on a copy of this project's state, other agents working. Hooks of one event run side by side.

| Event | Hooks | Node starts | Git starts | Today, median / lowest | Trial, 1 node start |
|---|---|---|---|---|---|
| Shell call, before | 2 | 6 | 3 | 380 / 360 ms | 138 / 125 ms |
| Shell call, after | 2 | 6 | 2 | 352 / 343 ms | 105 / 94 ms |
| Commit, before | 2 | 6 | 3 | 412 / 400 ms | 151 / 136 ms, no own process |
| Edit or Write, before | 2 | 6 | 2 | 331 / 319 ms | 82 / 76 ms |
| Other tool, after, main | 1 | 3 | 1 | 337 / 319 ms | not measured |
| Other tool, after, agent | 1 | 3 | 2 | 392 / 372 ms | 139 / 131 ms |
| Shell call failed | 2 | 6 | 4 | 393 / 375 ms | not measured |
| User prompt | 4 | 12 | 10 | 604 / 594 ms | 326 / 304 ms, 5 git starts left |
| Agent stop | 1 | 3 | 2 | 1,121 / 1,034 ms | not measured |

Prompt row: three early-return hooks stand in for those that take the owner's words.

| Where one hook's 298 ms goes | Median |
|---|---|
| Three node starts: stub, `bin/trickster.js`, the hook | 57 ms each, empty |
| Shell around `node` (Git Bash) | 26 ms |
| `git rev-parse` in the stub | 37 ms |
| **Hash of all 541 package files** | **27 ms** (20 files: 1 ms; sizes and dates of all: 10 ms) |

**The hash is under a tenth; the process starts are the cost.**

How often: 11 working sessions of the last 14 days, 1,522 to 17,442 tool calls each, 77 % by agents. The middle one had 5,798 calls (3,852 shell, 599 edits, 562 reads) and 236 prompts.

| Middle session | Today | Expected | Saved |
|---|---|---|---|
| Waiting added up over all agents | 64 min | 26 min | 38 min |
| Calls sent together counted once | 50 min | 20 min | 30 min |
| Main conversation only | 15 min | 6 min | 9 min |

- The largest session: three times as much. "Expected": trial time plus 27 ms for the hash; the nearest row where none was measured.
- Busy PC: one recorded hook in ten took over 3 s; 28 agent starts and 4 prompts were cancelled at the 15 s limit.

## The story against main (8a8e9647a)
| Story says | Now |
|---|---|
| Every call hashes the whole package | true: `hooks/pinned.js:49`, `:73` |
| Two node processes | three: `hooks/pinned.js:198`, `bin/trickster.js:89`; plus a shell |
| Fold fact-guard and story-state in | open: `hooks/hooks.json` |
| No agents-status on read-only tools | not done (Decisions 1) |
| Cache by the record's date | not done: no cache, so nothing gets stale (Decisions 2) |

New: the budget test skips the stub, so it counts 1 program.

## Use cases
- Works with hooks on each call → Spec value 1
- Commits with a changed or half-written copy → Spec value 4
- One hook of an event has a bug → Spec value 5
- Two hooks both refuse → Spec value 3
- Updates the plugin, but not yet the copy, or the reverse → Spec value 7
- Has an old Claude Code → Spec value 8
- A change adds a process start → Spec value 9
- Wants faster agent stops → Not included

## User journeys
First and daily:
- 1. An agent runs a shell command 2. one process checks it, one records it; same refusals and lines. → test: fast-hooks-count
Failure and recovery:
- 1. A hook throws 2. the others still run, a commit is refused, other calls pass with a line. → test: fast-hooks-throw
- 1. Claude Code is too old for the hooks 2. each prompt says so. → test: fast-hooks-versions
Another person or machine:
- 1. A clone still has an older copy 2. its hooks run as today until its update. → test: fast-hooks-versions
Leaving and off: none: no setting; rolling back an update restores the old route.

## Spec values
1. **Starts per event** (the test's limits):

   | Event | Hook entries | Node | Git |
   |---|---|---|---|
   | Shell call before; after; failed | 1 each | 1 | 0 |
   | Edit, Write or Monitor before | 1 | 1 | 0 |
   | Any other tool after, agent known to the list | 1 | 1 | 0 |
   | User prompt, Away off | 1 | 1 | 1 |
   | Shell call before, with a commit, push or PR merge | 1 | 2 | 1 |
   | Session start | 2 | 2 plus what `welcome` starts | 1 plus the same |
   | Agent start and stop, hand-back | 1 | 1 plus what the hook starts | 0 plus the same |

   Only a hook with something to record may start more.
2. **No shell.** An entry is `"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/pinned.js", "<hook>", …]` and names all hooks of its event; the unmatched "after" entry also carries `story-state`, which looks at shell calls only. Two entries keep today's shell form, for value 8: the prompt's, and `welcome` at session start.
3. **One run, same answers.** The stub loads `scripts/hooks/run.js` of the copy and gives it the names and the input it already read.
   - Every named hook runs, safety hooks first, also after a refusal.
   - Any refusal: exit 2 with every refusing text. Else the added contexts are joined, one per line.
   - Each hook exports `main(input)` and returns its code, text and context (also when started alone).
   - A refusal is recorded for the retro and the causes as today, under the name of its own hook.
4. **The full hash stays**: all files of the copy, against `sha256` of its record, once per event instead of once per hook.
5. **One process is one point of failure**, so a hook that throws, at load or while it runs, stops no other hook:
   - safety hook (`shell-gates`, `fact-guard`, `references-write`; one list in `run.js`): fails closed as agreed in #824. A commit, push or PR merge is refused, also when only the raw input names it; any other call passes with `the <hook> hook crashed, so this call was not checked`. Another safety hook's refusal still counts;
   - status hook (all others): never blocks, the commit neither; one line says so;
   - `run.js` itself, or a hook that ends the process: the same as a safety hook that throws. The stub counts an event as checked only when every safety hook has answered.
6. **A commit, push or merge keeps its own process** that can be stopped: at the limit it is refused, as today. Another call that hangs is cancelled by Claude Code's limit and passes, as today.
7. **Mixed versions.** A copy without `run.js`: the stub does today's route, one start per named hook. An older stub finds every old hook name in a new copy.
8. **Claude Code 2.1.139 or newer**, the version that added `args` (its changelog).
   - `/trickster:setup` and `/trickster:update` refuse an older one before they change anything: `Claude Code <found> is too old for trickster's hooks: update it to 2.1.139 or newer`.
   - What an older one does with `args` is not documented. Likely it starts `node` alone, which exits 1 on the input (tried), and exit 1 lets the call pass: no hook would run.
   - So the session proves it, whatever the version says: `welcome` (shell form) notes the session, `exec-mark` (`args` form, at session start and each turn's end) notes that it ran. A prompt of a noted session without that mark tells the user and Claude: `trickster's hooks do not run in this Claude Code: update it to 2.1.139 or newer`. It comes on each prompt until the mark is there; after a mere `/reload-plugins` nothing is noted, so no false alarm. The git hooks guard commits and pushes as today.
9. **The weight test counts the real route**: the entries of `hooks/hooks.json` through the stub. It judges node starts, git starts and full hashes (1 per event). Times are only printed.
10. **Git folder without git.** The stub and the hooks read `.git` and `commondir` themselves. With `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` set, or an odd `.git`, they ask git. For a commit, push or merge and in git hooks the stub always asks git.

## What tampering is caught
As today, at the next event: a changed, added, missing or linked file of the copy, also with its old size and date: problem line; commit, push and merge refused. Not caught, as today: copy and record changed together. Node's compile cache stays off: it runs unchecked code.

## When things go wrong
| Case | What holds |
|---|---|
| Two sessions at once | the check only reads; state files keep their locks |
| An update during a call | new version: own folder, `current.json` moves last |
| The same version installed again during a call | for a moment problem line, commit refused, as today |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | One process per event (values 1, 3 to 7, 9): weight test through the stub; `run.js` with the crash rules; hooks return their answer; joined entries; mixed versions | 5 |
| B | No shell (values 2, 8): `args` entries; version refusal; proof in the session | 3 |
| C | No git on a plain call (value 10): stub, hooks' state folder, one read of the settings per prompt | 3 |

One branch, one PR, one commit a part, in order.

## Reuse
- `scripts/hooks/shell-gates.js:runGates` (crash lines, contexts) is the model of `run.js`.
- `scripts/hooks/agents-status-lib.js:commonDir` reads the git folder from disk; it moves into `scripts/lib/main-checkout.js:gitCommonDir`, with git as the fallback.
- `scripts/lib/workflow-mode.js:settingsOf`: one settings read; its `present` stops the unset of missing keys.
- Weight test: `scripts/audit/budget-runs.js`. New: `scripts/hooks/run.js`, `scripts/hooks/exec-mark.js`.

## Touches
**Files and callers**:
- A: `hooks/hooks.json`, `hooks/pinned.js`, `bin/trickster.js`, `scripts/hooks/run.js`, `scripts/hooks/shell-gates.js`, `scripts/hooks/fact-guard.js`, `scripts/hooks/story-state.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/references-write.js`, `scripts/hooks/known-errors.js`, `scripts/hooks/guided-collab.js`, `scripts/hooks/look-ok-chat.js`, `scripts/hooks/lane-ok-chat.js`, `scripts/hooks/switch-chat.js`, `scripts/hooks/chat-titles.js`, `scripts/hooks/checkpoint.js`, `scripts/hooks/welcome.js`, `scripts/lib/chat-hook.js`, `scripts/lib/causes.js`, `scripts/audit/budget-runs.js`, `.trickster-baselines/budgets.json`
- B: `hooks/hooks.json`, `scripts/hooks/exec-mark.js`, `scripts/hooks/welcome.js`, `scripts/hooks/guided-collab.js`, `scripts/checks/setup.js`, `scripts/install/plugin-update.js`
- C: `hooks/pinned.js`, `scripts/lib/main-checkout.js`, `scripts/hooks/agents-status-lib.js`, `scripts/hooks/guided-collab.js`, `scripts/lib/workflow-mode.js`
- Docs: `docs/parity.md`, `docs/changes/825-fast-hooks.md`

**Old tests** (read an entry's `command`, or start a hook): `test/install/hook-timeouts.test.js`, `test/install/hook-timeouts-attacks.test.js`, `test/install/hook-fail-closed.test.js`, `test/install/setup-install.test.js`, `test/lib/session-checkpoint-lib.test.js`, `test/lib/switch-part-d-away.test.js`, `test/story/story-facts-by-tool-guard.test.js`, `test/unit/builder-end-check-docs.test.js`, `test/unit/chat-titles.test.js`, `test/unit/lane-approval-chat-guards.test.js`, `test/unit/phase1-hooks.test.js`, `test/unit/budgets.test.js`, `test/helpers/legacy-phase3-2.js`
**Lanes**: install, story, lib, unit. **Build items**: 11

**In flight**, land first (#1175 too, it shares no file):
| Story | Shared files | What to watch |
|---|---|---|
| Workflow gaps run (#1172) | `scripts/install/plugin-update.js` | its call log change stays inside `call-log.js` |
| Night run stays Normal (#934, PR 595) | `guided-collab.js`, `switch-chat.js`, `workflow-mode.js` | rebase part C on it |

## Alternatives and non-goals
- Checking only the files a call loads (43 to 80 of 541): saves about 26 of 27 ms an event, 5 min in the middle session, a tenth of the gain. Other changed files would be reported later. Dates and sizes only: 10 ms, can be stale.
- `engines` in `plugin.json`: only read from 2.1.323 on.
- Refusing every call when a safety hook throws: turned down in #824, it locks the session.
- A running server (HTTP or MCP hook): old code after an update, unchecked calls when it is down.
- Claude Code's `"onFailure": "block"`: blocks every tool, the repair too. `if`: documented as best effort. `async` "after" hooks: a late write could list a stopped agent again.

## Threat model
- A sloppy agent or a broken update, not an attacker.
- Several hooks share one process: each gets its own copy of the input, none can lower another's refusal.
- An old Claude Code runs no safety hook: refused at setup and update, said on each prompt, and the git hooks still guard.
- Security review: every part.

## Design probe
Uncovered: other plugins' hooks → Not included
General form: a hook is a function of its input; `hooks.json` says which run together.
Wins: fewer hooks cancelled
Cost: 13 hook files change.
Changeability: a new hook is one more name in an entry.

## Rollout
No migration. Until `/reload-plugins` (today's reminder) the old stub runs. Undo: rollback.

## Contract
Added: `args` entries, several names after `pinned.js`, `exec-mark`, the refusal and the line of value 8. Kept: `trickster hook <name>`, every refusal text, the time limits, the git hooks. Changed: two refusals of one call arrive as one message.

## Test plan
Journey fast-hooks-count (`test/install/fast-hooks-count.test.js`), a project with spaces and non-ASCII letters, from the main folder and a worktree:
  1. each event of value 1 through the real entries → its limits, one full hash
  2. every old refusal and context → same exit code and text; two refusals → both
  3. a changed, added, missing or linked file → problem line; a commit refused
Journey fast-hooks-throw (`test/install/fast-hooks-throw.test.js`), at load and while running:
  1. each safety hook throws, one test each → commit, push and merge refused; `ls` passes with its line; the hooks after it still ran
  2. a safety hook throws, another refuses → refused with that text
  3. each status hook throws, one test each → nothing blocked, a commit neither; the others still ran
  4. `run.js` throws, a hook calls `process.exit(0)`, a hook hangs → a commit is refused
Journey fast-hooks-versions (`test/install/fast-hooks-versions.test.js`):
  1. old copy, old stub → today's answers; after an update → the new route
  2. Refused: setup and update on 2.1.138 → the line, nothing changed; 2.1.139 passes
  3. a session where only shell-form entries run → the line on each prompt; mark there, or a reload → no line
Rules (unit, `test/unit/fast-hooks.test.js`): git folder from disk equals git's for a main folder, worktree and submodule; `GIT_DIR` set → git; every entry but two has `args`; every hook is on the safety list or a status hook.

## Decisions
By the orchestrator, night of 22-12, for the owner to see:
1. Agent status stays on Read, Grep and Glob: it shows when an agent went quiet (#983).
2. The full hash stays on every event: a safety gate must not report a changed file later for a tenth of the gain.
3. Claude Code 2.1.139 is the minimum, with a refusal and a proof in the session (value 8).
4. A throwing hook never stops the others; safety hooks fail closed, status hooks never block (value 5).

## Critique

## Status
Drafted 22-12, tried on a copy. Next: critic.

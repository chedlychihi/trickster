<!-- template: spec v4 -->
# Hook calls start faster (#825)

Feature: one short process per hook event instead of up to 12; the safety check of the pinned copy stays.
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

Prompt row: one real hook, three early-return ones in place of the three that take the owner's words.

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
| Waiting added up over all agents | 64 min | 21 min | 43 min |
| Calls sent together counted once | 50 min | 17 min | 33 min |
| Main conversation only | 15 min | 5 min | 10 min |

- The largest session: three times as much. "Expected": trial times, the nearest row where none was measured.
- Busy PC: one recorded hook in ten took over 3 s; 28 agent starts and 4 prompts were cancelled at the 15 s limit.

## The story against main (8a8e9647a)
| Story says | Now |
|---|---|
| Every call hashes the whole package | true: `hooks/pinned.js:49`, `:73` |
| Two node processes | three: `hooks/pinned.js:198`, `bin/trickster.js:89`; plus a shell |
| Fold fact-guard and story-state in | open: `hooks/hooks.json` |
| No agents-status on read-only tools | open; not advised (Decisions 1) |
| Cache by the record's date | replaced by value 4: no cache, so nothing gets stale |

New: the budget test skips the stub, so it counts 1 program (`scripts/audit/budget-runs.js:103`).

## Use cases
- Works with hooks on each call → Spec value 1
- Commits with a changed or half-written copy → Spec value 5
- An agent edits a hook of the copy → Spec value 4
- Two hooks both refuse → Spec value 3
- Updates the plugin, but not yet the copy, or the reverse → Spec value 7
- Has an old Claude Code → Spec value 8
- A change adds a process start → Spec value 9
- Wants faster agent stops → Not included

## User journeys
First and daily:
- 1. An agent runs a shell command 2. one process checks it, one records it; same refusals and lines. → test: fast-hooks-count
Failure and recovery:
- 1. A file of the copy is damaged 2. the call says so, a commit is refused 3. `/trickster:update` repairs it. → test: fast-hooks-tamper
Another person or machine:
- 1. A clone still has an older copy 2. its hooks run as today until its update. → test: fast-hooks-versions
Leaving and off: none: no setting; rolling back an update restores the old route.

## Spec values
1. **Starts per event** (the test's limits). A plain call is any call that is not in value 5.

   | Event | Hook entries | Node | Git |
   |---|---|---|---|
   | Plain shell call before; after; failed | 1 each | 1 | 0 |
   | Edit, Write or Monitor before | 1 | 1 | 0 |
   | Any other tool after, agent known to the list | 1 | 1 | 0 |
   | User prompt, Away off | 1 | 1 | 1 |
   | Shell call with a commit, push or PR merge | 1 | 2 | 1 |
   | Session start, agent start and stop, hand-back | 1 | 1 plus what the hook starts itself | 1 plus the same |

   Only a hook that has something to record may start more.
2. **No shell.** Each entry is `"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/pinned.js", "<hook>", …]`. One entry names all hooks of its event; the unmatched "after" entry also carries `story-state`, which looks at shell calls only.
3. **One run, same answers.** The stub loads `scripts/hooks/run.js` of the copy and gives it the names and the input it already read.
   - Every named hook runs, in order; one that crashes prints its line and the next still runs.
   - Any refusal: exit 2 with every refusing text. Else the added contexts are joined, one per line.
   - Each hook exports `main(input)` and returns its code, text and context; it still works when started alone.
   - A refusal is recorded for the retro and the causes as today, under the name of its own hook.
4. **Plain call: every file is checked as it is loaded.** The record `v<version>.json` gets `files`: path and SHA-256 of each file, written by the update beside today's `sha256`.
   - Before a file of the copy runs, its bytes are read once, compared with `files`, and exactly those bytes run.
   - A wrong, missing or unlisted file, a link, or code from outside the copy: it does not run, and the call gets today's problem line. A hook that catches the error cannot hide it.
   - A hook reads its package data by `require` (`known-errors.json`), so the check covers it.
5. **Full check, as strict as today**: all files hashed against `sha256`, and the list of names against `files`. It runs on:
   - a shell call that holds a commit, a push or a PR merge, the word `trickster`, or cannot be read;
   - session start, compact, agent start, hand-back, agent stop: these may start other package code;
   - every git hook, `update`, `doctor`, a rollback, the dashboard's own check.
6. **A commit, push or merge keeps its own process** that can be stopped: at the limit it is refused, as today. A plain call that hangs is cancelled by Claude Code's limit and passes, as today.
7. **Mixed versions.** A record without `files` or a copy without `run.js`: the stub does today's route, one start per named hook. An older stub finds every old hook name in a new copy.
8. **Claude Code 2.1.139 or newer** (the version that added `args`). `/trickster:setup` and `/trickster:update` refuse an older one before they change anything: `Claude Code <found> is too old for trickster's hooks: update it to 2.1.139 or newer`.
9. **The weight test counts the real route**: the entries of `hooks/hooks.json` through the stub. It judges node starts, git starts, files hashed (equal to files loaded on a plain call, all on a full check). Times are printed, never judged.
10. **Git folder without git.** On a plain call the stub and the hooks read `.git` and `commondir` themselves. With `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` set, or an odd `.git`, they ask git. For value 5 the stub always asks git.

## What tampering is caught
| Change in the copy | Today | After |
|---|---|---|
| A file this call runs, also with its old size and date | this call: problem line | the same; and no gap between check and run |
| The same, then a commit, push or merge | refused | refused |
| A file no hook of this call runs | next call: problem line | next call of value 5: problem line, commit refused |
| A file added, removed or replaced by a link | next call | when a hook loads it: this call; else next call of value 5 |
| The record's `files` changed alone | not there | plain call if the file is loaded; else value 5 |
| File and record changed together | not caught | not caught |

- Only rows 3 and 4 can come later. A call that names `trickster` gets the full check before the copy's commands run.
- Not used: node's compile cache, it runs unchecked code.

## When things go wrong
| Case | What holds |
|---|---|
| The stub or `run.js` crashes | commit refused, others pass with one line, as today |
| Stale cache | cannot happen: no verdict is saved |
| Two sessions at once | the check only reads; state files keep their locks |
| An update during a call | new version: own folder, `current.json` moves last |
| The same version installed again during a call | for a moment no folder or an old record: problem line, commit refused, as today |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | One process per event (values 1 to 3, 6 to 9): weight test through the stub; `run.js`; hooks return their answer; entries with `args`; mixed versions; version check | 6 |
| B | No git on a plain call (value 10): stub, hooks' state folder, one read of the settings per prompt | 3 |
| C | Check of loaded files (values 4, 5): `files` in the record, loader, full check moments | 3 |

One branch, one PR, one commit a part, in order. A and B, still with the full hash, give about nine tenths of the gain.

## Reuse
- `scripts/hooks/shell-gates.js:runGates` (crash lines, contexts) is the model of `run.js`.
- `scripts/hooks/agents-status-lib.js:commonDir` reads the git folder from disk; it moves into `scripts/lib/main-checkout.js:gitCommonDir`, with git as the fallback.
- `scripts/lib/workflow-mode.js:settingsOf`: one settings read; its `present` stops the unset of missing keys.
- Weight test: `scripts/audit/budget-runs.js`. New: `scripts/hooks/run.js` only.

## Touches
**Files and callers**:
- A: `hooks/hooks.json`, `hooks/pinned.js`, `bin/trickster.js`, `scripts/hooks/run.js`, `scripts/hooks/shell-gates.js`, `scripts/hooks/fact-guard.js`, `scripts/hooks/story-state.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/references-write.js`, `scripts/hooks/known-errors.js`, `scripts/hooks/guided-collab.js`, `scripts/hooks/look-ok-chat.js`, `scripts/hooks/lane-ok-chat.js`, `scripts/hooks/switch-chat.js`, `scripts/hooks/chat-titles.js`, `scripts/hooks/checkpoint.js`, `scripts/hooks/welcome.js`, `scripts/lib/chat-hook.js`, `scripts/lib/causes.js`, `scripts/audit/budget-runs.js`, `scripts/checks/setup.js`, `scripts/install/plugin-update.js`, `.trickster-baselines/budgets.json`
- B: `hooks/pinned.js`, `scripts/lib/main-checkout.js`, `scripts/hooks/agents-status-lib.js`, `scripts/hooks/guided-collab.js`, `scripts/lib/workflow-mode.js`
- C: `hooks/pinned.js`, `scripts/install/update.js`, `scripts/hooks/known-errors.js`, `scripts/lib/known-errors-config.js`
- Docs: `docs/parity.md`, `docs/changes/825-fast-hooks.md`

**Old tests** (read an entry's `command`, or write a record): `test/install/hook-timeouts.test.js`, `test/install/hook-timeouts-attacks.test.js`, `test/install/hook-fail-closed.test.js`, `test/install/setup-install.test.js`, `test/lib/session-checkpoint-lib.test.js`, `test/lib/switch-part-d-away.test.js`, `test/story/story-facts-by-tool-guard.test.js`, `test/unit/builder-end-check-docs.test.js`, `test/unit/chat-titles.test.js`, `test/unit/lane-approval-chat-guards.test.js`, `test/unit/phase1-hooks.test.js`, `test/unit/budgets.test.js`, `test/helpers/legacy-phase3-2.js`
**Lanes**: install, story, lib, unit. **Build items**: 12

**In flight**, all land first:
| Story | Shared files | What to watch |
|---|---|---|
| Workflow gaps run (#1172) | `scripts/install/update.js`, `scripts/install/plugin-update.js` | its call log change stays inside `call-log.js` |
| Trickster keeps itself light (#1175) | `scripts/install/update.js` | no hook file shared |
| Night run stays Normal (#934, PR 595) | `guided-collab.js`, `switch-chat.js`, `workflow-mode.js` | rebase part B on it |

## Alternatives and non-goals
- Saved verdict keyed on dates and sizes: saves 17 of 27 ms, can be stale.
- Full hash on every call (A and B alone): simplest, 27 ms more.
- A running server (HTTP or MCP hook): no start, but old code after an update, and calls pass unchecked when it is down.
- Claude Code's `"onFailure": "block"`: a failing hook blocks every tool, the repair too. `if`: documented as best effort, no safety gate. `async` "after" hooks: a late write could list a stopped agent again.

## Threat model
- A sloppy agent or a broken update, not an attacker: who can write the copy can write its record, as today.
- A commit is never judged by a partly checked copy.
- Several hooks share one process: each gets its own copy of the input, none can lower another's refusal.
- Security review: every part.

## Design probe
Uncovered: other plugins' hooks → Not included
General form: a hook is a function of its input; `hooks.json` says which run together.
Wins: fewer cancelled hooks.
Cost: 12 hook files change.
Changeability: a new hook is one more name in an entry.

## Rollout
No migration. The first `files` come with the next saved copy; until `/reload-plugins` (today's reminder) the old stub runs. Undo: rollback.

## Contract
Added: `files` in the record, `args` entries, several names after `pinned.js`, the refusal of value 8. Kept: `trickster hook <name>`, every refusal text, the time limits, the git hooks. Changed: two refusals of one call arrive as one message.

## Test plan
Journey fast-hooks-count (`test/install/fast-hooks-count.test.js`), a project with spaces and non-ASCII letters, from the main folder and a worktree:
  1. each event of value 1 through the real entries → its limits
  2. plain call → files hashed equal files loaded; `trickster` in the command, a commit, unreadable input → all files
  3. every old refusal and context → same exit code and text; two refusals → both; a crashing hook → the next still refuses
Journey fast-hooks-tamper (`test/install/fast-hooks-tamper.test.js`):
  1. each row of the tampering table → its answer; also with size and date put back
  2. Refused: a commit after each change, and with a hook that hangs → exit 2
  3. code planted above or beside the copy → never runs
  4. Race: the same version saved again during 20 calls → each passes, or says the problem; no commit passes unchecked
Journey fast-hooks-versions (`test/install/fast-hooks-versions.test.js`):
  1. old record, old copy, old stub → today's answers; after an update → the new route
  2. Claude Code 2.1.138 → refused, nothing changed; 2.1.139 → passes
Rules (unit, `test/unit/fast-hooks.test.js`): git folder from disk equals git's for a main folder, worktree and submodule; `GIT_DIR` set → git; every entry has `args`; no hook uses `import()`.

## Decisions
Open, with a recommendation:
1. The agent status on read-only tools (Read, Grep, Glob): keep it. It shows when an agent went quiet (#983); it will cost about 1 min a session.
2. Part C: yes. It saves about 5 min in the middle session and closes the gap between check and run; the price is rows 3 and 4 of the tampering table.
3. Claude Code 2.1.139 as the minimum: yes. It saves a shell per hook; an older one would silently run no hook, hence value 8.

## Critique

## Status
Drafted 22-12; only a trial on a copy. Next: critic, questions.

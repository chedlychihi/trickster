<!-- template: spec v4 -->
# Guard fixes: an agent cannot delete or rewrite trickster's own state (#1184)

Goal: a slip of an agent, or a git command that fails, never loses the story list and never opens a gate.
Who: every project with trickster; the agents of each session.
Use case: an agent tidies up with `rm -rf .trickster`; today the story list and its backups are gone.
Settings: none
Reuse: `parts`, `tricksterArgs`, `resolved` (`scripts/hooks/agent-verbs.js`), `writeTarget` (`scripts/hooks/git-flags-parse.js`), `gitCommonDir`
Not included: a hostile agent (script files, names built at run time), as in `docs/specs/story-agent-guard.md`

## Root cause
| Cause | Where |
|---|---|
| The guards list what is forbidden, so each new file or launcher form is a hole until someone finds it | `scripts/hooks/agent-verbs.js`, `scripts/hooks/fact-guard.js`, `scripts/hooks/trust-guard.js` |
| A failed read counts as "nothing there" | `scripts/checks/feature-tests.js`, `scripts/codex/collect.js`, `scripts/codex/tree.js` |

Improve: a subagent's write in trickster's own folders is refused unless the place is on a short list of allowed ones (default deny), and a read that fails refuses (fail closed).

## Use cases
- An agent cleans up and names the state folder → Spec value 1
- An agent saves its hand-off, a report or a picture → Spec value 2
- An agent copies a file out of the state folder to read it → Spec value 3
- An agent types a story verb through another launcher form → Spec value 4
- Someone in Claude Code switches the git hooks off by a detour → Spec value 5
- git times out during ship or collect → Spec value 7
- An unattended run closes duplicates → Spec value 10
- The owner cleans up in their own terminal → Spec value 6

## User journeys
First and daily:
- 1. an agent types `rm -rf .trickster` 2. blocked, told what it may write 3. the list is untouched → test: guard-fixes
Failure and recovery:
- 1. git fails while ship looks for the base branch 2. ship stops and names git's error 3. a second try goes on → test: guard-fixes
Another person or machine:
- each clone gets the guards with its update; nothing stored changes → test: guard-fixes
Leaving and off:
- the owner removes `.trickster` in their own terminal: no guard asks → test: guard-fixes

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Trickster's own folders: default deny for agents | 4 |
| B | Git hooks stay on | 1 |
| C | A failed read refuses | 3 |
| D | Records that say what happened | 4 |

One branch, one PR, 12 build items in order (values): A1 the target reader (1, 3) · A2 the allowed places (2) · A3 the trust folder (1) · A4 launchers (4) · B1 (5) · C1 (7) · C2 (8) · C3 (12) · D1 (9) · D2 (10) · D3 (11) · D4 (13), change note

## Spec values
1. A subagent's write is refused when its target is the project's state folder, anything in it, or `<git common dir>/trickster` and anything in it. A folder that holds one of them counts only when the command removes or moves that folder itself (`rm`, `rmdir`, `del`, `Remove-Item`, the source of a move or rename); writing a file into it passes. Also refused: `git clean` with `-x` or `-X` (without `-n`) in the main checkout, and a glob or `find -delete` that reaches the state folder. It counts for Write and Edit, a redirect (also `>|`) and a writing command (also `perl -pi`). A relative target is read from the call's folder and from every literal `cd` earlier in the call. Trailing dots and spaces are cut first. A worktree outside the main checkout stays free, as today.
2. Allowed for a subagent, inside the state folder: `handoffs/`, `reports/`, `pictures/`, `tmp/` and the profile's `handoffDir`. One list, as data; the refusal names it.
3. `cp`, `copy`, `Copy-Item` and `install` count only their target: a copy out of the state folder passes. `mv`, `rm` and the rest count every path.
4. The launcher is `trickster` with `.cmd`, `.exe`, `.ps1` or `.js`, by any path. A double-quoted text that ends in two backslashes ends there. `story resolve a-5.2` is a step and passes.
5. For every caller in Claude Code: setting `include.path`, `includeIf.<x>.path` or an `alias.<name>`, by `git config` or `git -c`, is refused, as is setting a key that holds a backslash or a variable. Every read passes. The message: the owner sets it in their own terminal.
6. The main conversation and the owner's terminal: values 1 to 4 change nothing for them.
7. The base branch is "not found" only when git says so (exit 1 of `rev-parse --verify --quiet`). Any other failure stops with `git could not answer: <first line>`; no gate reads it as an empty branch. `baseRef` and collect's `trustBase` keep git's exit status and first error line; doc-growth prints that line and is red.
8. `codex collect` refuses when `agents-active.json` exists and cannot be read, before any lane runs: `the agent list cannot be read: <path>`. No file: no agents, as today.
9. `trickster update` records a file as its own write only when the file was absent before the update, clean against HEAD (`git diff --quiet`, so line ends do not count) or equal to the record it had. Else the file stays the owner's work.
10. A story counts as in work, so an unattended run never closes it as a duplicate, also with a branch, a `tests-written` or a `built` fact.
11. A verdict line is used once: its claim stays as long as its agent runs, then 10 minutes.
12. The ancestor check of a Codex job runs in the source repository, not in the job's clone. A commit the source does not hold is refused.
13. Two gates that match too little:
   - a later `Tests first:` commit counts only for a story with a parent, or on a branch where a sibling's `Tests first:` commit came before the first code;
   - a card's or spec's path matches without upper and lower case on Windows, and `?` stands for one character that is no `/`.

## Touches
| What | Files |
|---|---|
| A | `scripts/hooks/agent-verbs.js`, `scripts/hooks/fact-guard.js`, `scripts/hooks/trust-guard.js`, `scripts/hooks/own-folders.js` (new) |
| B | `scripts/hooks/git-flags-parse.js` (the new check), `scripts/hooks/git-flags.js` (252 of 260 lines: only the call) |
| C | `scripts/checks/feature-tests.js`, `scripts/codex/collect.js`, `scripts/codex/tree.js`, `scripts/story/worktree-below.js`, `scripts/checks/files.js`, `scripts/checks/doc-growth.js` |
| D | `scripts/install/own-writes.js`, `scripts/story/related.js`, `scripts/story/call-log.js`, `scripts/story/cards.js` |
| Docs | `docs/specs/story-agent-guard.md` (R2 to R4), `docs/specs/trust-model.md`, `docs/changes/1184-guard-fixes.md` |
| Old tests | `test/story/story-agent-guard.test.js`, `test/unit/hook-refusal-texts.test.js`, `test/unit/mechanical-refusals.test.js`, `test/lib/remote-refs.test.js`, `test/unit/update-own-migration.test.js`, `test/story/gaps-run-21-12-related.test.js`, `test/unit/local-gate-switch-guard.test.js` |
| New tests | `test/story/guard-fixes.test.js`, `test/unit/guard-fixes.test.js` |

Merged first, sharing files: #1172 (`call-log.js`, `cards.js`), #825 (the hooks).

## Alternatives and non-goals
- Not chosen: more names on the forbidden list; that is how the 17 notes came to be.
- Not chosen: an Allow prompt for an agent's write (owner 20-12: block agents only).
- Left out: the note on arguments of several lines in the Windows shim (1068.m3); it is no guard and goes to the next gaps run.
- Left out: the state folder of a worktree inside the main checkout, as today.

## Safety (risky route)
- Threat model: a sloppy agent and a failing git. Test tidy-up commands, globs, `cd` then delete, honest writes into the root, reads that time out.
- Threats: a sloppy agent, a git command that fails or times out, a second clone, an owner's edit during an update.
- A crash halfway: no value writes in two steps.
- Undo: revert the PR; no stored format changes.

## Design probe
Uncovered: an agent that needs a new place in the state folder → Spec value 2, one list.
General form: one reader of write targets for all three guards.
Wins: the next state file is guarded from its first day.
Cost: one folder comparison per agent call; no new process.
Changeability: the allowed places are data.

## Rollout
One PR, no migration, no setting. The refusal names the allowed places, so a surprised agent can go on.

## Contract
The hooks exit 2 with the message on stderr, else 0. New messages: values 2, 5, 7, 8.

## Test plan
Journey guard-fixes (`test/story/guard-fixes.test.js`), real hooks and CLI, temp projects:
- each write form of value 1 in both shells, on the folder, a file in it, its parent, the trust folder, `git clean -fdx`, `rm -rf .trick*`; the allowed places, a copy out and a file copied into the project root pass; the same calls without `agent_id` pass
- value 5: each detour refused, each read passes, for the main conversation too
- values 7, 8, 12: a fake git that fails, an unreadable list, a commit only the job knows
Rules (unit, `test/unit/guard-fixes.test.js`): values 3, 4, 9, 10, 11, 13.
Real run: an agent in a throwaway project tries `rm -rf .trickster`; the list is still there.

## Open questions
None.

## Critique
- 1 taken → Spec value 1 (`git clean`, globs, `find -delete`)
- 2 taken → Spec value 1 (a holding folder only when it goes itself)
- 3 taken → Spec value 2 (`codex/` out, `handoffDir` in)
- 4 taken → Spec value 9
- 5 taken → Spec value 7, Touches
- 6 taken → Spec value 5
- 7 taken in part → Spec value 13: the shim leaves; the two others stay, each can open a gate
- 8 taken → Touches, Safety
Owner: recommended answers, unattended 22-12, values 369ce186, main a72b5b03e

## Status
Drafted 22-12, unattended, from the 17 RISK notes (#1114, #1029, #1068, #1076, #1077, #1120) and two found while building #895. Critic 22-12: 8 findings in. Next: tests, after #1172 and #825.

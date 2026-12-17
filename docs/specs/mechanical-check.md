<!-- template: spec v4 -->
# Spec: the mechanical check, the cheap known reds as a step of the end check (story #996)

Use case: a builder reports "built" and the owner finds the same cheap reds again at ship or in CI.

## Problem
Four reds recur and each costs a CI round: a new `trickster <verb>` in a skill or doc that `test/phase4b-docs.test.js` `COMMANDS`
lacks; a new test file in no lane (`test/lane-guard.test.js`); a git fixture outside `projectTemplate` (`test/fixture-budget.test.js`)
or a file over 260 lines (`lintFile`); a changed hook refusal text a test still expects the old way
(`test/unit/hook-refusal-texts.test.js`). None names its fix. First part of #967 (scripts do the mechanical steps); no other part here.

Threat model: a sloppy agent: it skips the run, runs it before its last commit, or leans on another story's row. A builder that edits
a lane list or the fixture budget only to go green is accepted: CI is the real gate; this check only moves the red earlier.

## Decisions (owner, 17-12)
One command, `trickster check --mechanical`, run by the builder before its report; a red names the exact fix line (file and entry).
Four checks. Recommended and taken: the proof rides the existing end check (#904), ship reuses its row, the source tests are reused.

## Use cases

- A builder wants the cheap reds before its report, with the fix line → Spec value 1
- A builder wants no second command to remember: the end check already runs them → Spec value 3
- A builder adds a test file and has not tracked it yet → Spec value 4
- The owner wants light and night work to stay light → Spec value 5
- A project that is not trickster has none of the four tests → Spec value 7
- The owner wants ship not to run what the builder just ran → Spec value 8

## User journeys

First and daily:
- 1. edit, commit 2. end check (its mechanical step green) 3. report with the fact line 4. built recorded → test: end-check-step
Failure and recovery:
- 1. a skill names `trickster agents`, `COMMANDS` lacks it 2. red: `add "agents" to COMMANDS in test/phase4b-docs.test.js` 3. add, rerun green → test: fix-line
- 1. a new test file, untracked 2. refused: `git add -N <file>` first, then run again → test: untracked-tests
- 1. only the command, `trickster check --mechanical` 2. the step alone, no lane → test: step-alone
Another person or machine:
- 1. another project, none of the four tests 2. all skipped: not applicable, nothing asked → test: not-applicable
Leaving and off:
- 1. profile light or night (`related`), `none`, Codex 2. no proof is asked → test: no-requirement

## Spec values

1. `trickster check --mechanical` runs only the mechanical step: each check prints `ok` or `red` with its fix line. Exit 1 on a red.
   Refused with `--all`, `--lane` and `--light`; `--story <id>` is allowed. It is an option of `check`, not a verb: no `COMMANDS` entry.
2. Each source test exports its checking function (`test/phase4b-docs.test.js`, `test/lane-guard.test.js`,
   `test/fixture-budget.test.js` via `test/helpers/fixture-budget.js`, `test/unit/hook-refusal-texts.test.js`), returning structured
   problems `{ file, problem, fix }`, and its `test()` calls it. The step requires those functions: no spawn, no TAP parsing, no second
   copy of a rule. A table maps check to function; a fifth check is one entry. A red prints `problem` then `fix: <file>: <entry>`
   (the verb to `COMMANDS`, the file to the lane's `files`, the fixture to `projectTemplate` or the budget entry to lower, the old text
   beside the new). The file length stays with `lintFile`, which the end check already runs: no duplicate check.
3. The step is part of `staticGreen` in `scripts/lanes/end-check.js`, after the lint, audit and overlap checks. It adds no row kind and
   no second proof: the #904 row (`story`, `dirty`, `unapproved`, `status: "green"` through `appendRun`) already proves it, and
   `scripts/hooks/built-gate.js` stays unchanged. A mechanical red is a red end check, so the hand-back refuses as for any red.
4. It runs only the checks the changed files touch (base against branch head): a doc or skill touches the docs check, a new or changed
   test file the lane and budget checks, a hook touches the refusal check. `lane-guard` reads `git ls-files`: with a new untracked
   test file the step refuses, naming `git add -N <file>` (intent-to-add counts as tracked), instead of passing on a partial list.
5. Whether the proof is asked follows #904 per `builderCheck`: `new`, `touched` and `all` run the end check, so the step runs; `related`
   (the night default) and `none` ask nothing, and `none` keeps its head-commit proof only. Light never runs it. A Codex job and a
   story without a branch are not asked: `proofOf` returns `{}` for a role that is not `builder`, the same line as #904.
6. Cost: no wall-time assert. The step calls the functions directly over the touched checks only; a measured median on this repo
   plus a margin goes in `docs/checks.md` as the figure, not into a test.
7. When none of the four test files exist (another project), every check is skipped with `not applicable`; the step is green and
   the hand-back asks nothing for it. The row keys on the builder worktree's HEAD, as in #904.
8. `ship` runs the step as a precheck only when no green row exists at the head (a builder that reported through the end check has
   one); a red stops the ship with the fix lines.

## Touches

**Files and callers**: new `scripts/checks/mechanical.js` (table, values 1, 2, 4, 7); one call in `scripts/lanes/end-check.js`;
`scripts/lanes/check.js` is at 260 lines: its `options` function (17 lines) moves to new `scripts/lanes/check-options.js`, which adds
the `--mechanical` option and its refusals; one call in `scripts/ship/ship.js` (value 8); the four test files export their functions;
`docs/checks.md` and `agents/builder.md`. **Old tests**: the four stay, each now calling its function. **Lanes**: every new test file
needs its lane `files` or `command` edit; `test/helpers/fixture-budget.js` gets an entry for each fixture a new test builds
(`projectTemplate` first); the new test files are tracked before the check runs.
**Build items:** 8 (4 + 4, see Parts).

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Exported check functions, the mechanical step and `check --mechanical` | 4 |
| B | End-check step, ship precheck, untracked-file refusal, lane and docs lists | 4 |

## Alternatives and non-goals

A new row kind with its own proof in `built-gate.js`: a second proof for one fact, declined. Spawning the four test files: slow,
and TAP parsing breaks on a message change. Not here: the rest of #967, other known reds, fixing the red for the builder.

## Design probe

Uncovered: a hook refusal text changed with its test (both green); a renamed test file leaves a stale lane entry (the fix line says remove it).
General form: one table of known reds inside the end check; later parts of #967 add entries, not a second runner.
Wins: four CI rounds move to the builder's last minute.
Cost: a few function calls per end check, only for touched checks.
Changeability: a new red is one table entry and one exported function.

## Rollout

No config format change. An older pinned copy lacks the step: a builder there is not asked for it.

## Contract

New: the option `--mechanical`, the step in the end check, the exported functions. Kept: the end check row, the hand-back, `--light`, ship.

## Test plan

Journey end-check-step
  A clean branch: the end check runs the step, the row is green, `built` is recorded. A mechanical red: the end check is red, the hand-back refuses.
Journey fix-line
  A missing verb, a test file in no lane, a fixture outside `projectTemplate`, a changed refusal text: each red prints its fix line with file and entry.
Journey untracked-tests
  A new untracked test file: refused with `git add -N <file>`; after it, the lane check sees the file.
Journey step-alone
  `trickster check --mechanical`: no lane started; refused with `--all`, `--lane`, `--light`.
Journey not-applicable
  A project without the four test files: all skipped, green, the hand-back asks nothing.
Journey no-requirement
  Light, `related`, `none`, Codex, no branch: no refusal.
Rules: ship runs the step only without a green row at the head; only the touched checks run.

## Critique

Critic: spec-reviewer 17-12, 8 findings
- "takes seconds" is a claim a test cannot hold, the 30 s assert flakes → taken: no wall-time assert, a measured figure in the docs (value 6)
- lane-guard reads `git ls-files`, a new untracked test file passes unseen → taken: refuse naming `git add -N` (value 4)
- a new row kind and a second proof duplicate #904 and the file-length check → taken: a step in `staticGreen`, `built-gate.js` unchanged (value 3)
- which `builderCheck` values ask the proof, and where is Codex read → taken: stated per value (value 5)
- spawning the test files and reading failures is fragile → taken: exported functions, structured problems (value 2)
- all four skipped in another project: green or red, and which commit → taken: not applicable, keyed on the worktree HEAD (value 7)
- ship runs what the builder just ran; `check.js` has no room → taken: ship only without a green row; `options` moves out (values 8, Touches)
- Touches miss lane edits, budget entries, `status: "green"`, the refused options, the `COMMANDS` entry → taken: Touches and values 1, 3
Owner: recommended answers, unattended 17-12, values 78310346, main f3365794e

## Status
Draft 17-12, critic's findings folded in; awaiting the owner's go.

Part B (#1002): tests first, see the commit "Tests first: mechanical end check, ship precheck, edge cases (#1002)".

Part B built (#1002): the step runs in the end check and, without a green row at the head, in ship. It runs its checks in ONE child node with a 60 s timeout (a sync hang cannot be timed out in-process), replacing "no spawn" for the step only.

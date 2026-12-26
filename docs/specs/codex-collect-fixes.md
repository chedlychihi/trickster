<!-- template: spec v4 -->
# Codex collect takes a moved branch, one part, and passes a dead agent (#1283, folds #1239)

Feature: Codex collect for a story built in parts
Goal: a finished Codex job is collected without taking its files over by hand
Concepts: problem false red, stale entry; design fail closed; implementation baseline comparison, liveness; code `collect`, `fastForward`, `listed`
What it is: collect judges the part the job built, on the branch as it is now.
Why: later parts' failing tests, a new spec commit or a dead agent stop a good job today.
How it works for you: the same command.
What changes: A: a spec commit no longer stops a collect. B: collect takes one part and names what it left red. A test the card forgets to name, or a later file that could not load before, is let through at the collect; GitHub's check still catches it before a merge (a Windows-only failure shows after it).
Threat model: a careless job or card, not a hostile one.
Who: whoever runs Codex jobs.
Use case: collect a Codex job that built one part of a story.
Flow:
  1. You run collect → it commits and prints the files left red for later parts.
Who can do what: unchanged; collect asks for `--yes` or a typed yes.
Created / changed: B: the job record gains `tests` (at `run`) and `excused` (at collect).
Ends / cleanup: nothing new to remove.
Settings: B: `work.profiles.<name>.collectQuietMinutes`, default 30.
Notifications: the printed lines only.
Reuse: `collect.js:lanes`, `early-tests.js:failures`, `key`, `replay-red.js:replayRed` (when a red is complete), `agent-pulse.js:listed`, `rowsOf`, `callsOf`
Not included: matching an agent by its folder; later tests in a file the card names; `--partial`; `check`, ship and merge
Open questions:
1. Part B: may a collect let such tests through? Recommended: yes.

## Checked on origin/main (read in code)

| Fault | Today | Part |
|---|---|---|
| Later parts' tests | `collect.js:lanes` throws on any red lane | B |
| Branch moved | `tree.js:fastForward` says "Merge or rebase"; `jobHead` then refuses | A |
| Agents | `fastForward` ignores an entry's age | B |
| Exit 0 when red | `cli.js` exits 1 on a refusal and a red `run`; a red job now green exits 0, as agreed (#888) | none: right |

## Use cases

- You collect after a spec commit on the branch → Spec value 2
- You collect part 1 while part 2's tests fail → Spec value 1
- A crashed agent must not block, a working one must → Spec value 3

## User journeys

First and daily:
- 1. a spec commit lands 2. collect → the commit is made on top of it → test: moved
- 1. run a job for part 1 2. collect → part 2's file is named → test: part
Failure and recovery: 1. both changed a file 2. collect names it and the way out → test: moved
Another person or machine: none: same as First and daily above
Leaving and off: none: Codex off behaves as today

## Spec values

1. **One part (B).** Before any job file is laid in, the stage clone runs the branch's changed test files that the card does not name: the baseline. A red lane is excused only with a numeric exit code, no reason or error, `failed.whole`, at least one failed file and every failed file excused; else collect is red as today. A file is excused only when every row holds.

| Condition | What stays red |
|---|---|
| The branch changed it (against `origin/<base>`), the job did not | main's tests, the job's own changes |
| Neither Test nor File column names it; Test names at least one file; both as saved at `run` (`job.tests`) | old jobs, later card edits |
| Each failure was in the baseline, by name and count; a baseline failure named after the file (it could not load) covers the whole file | a test the job broke in a file that loaded |
| The tests-first stage fails in a card-named test file | a job that did nothing |
| The base's `prGate.ci` is `github` | a project with no later gate |

   An excused lane saves no green status, the other lanes still run, and `built` gets `concerns: true` (no automatic ship).

2. **The branch's later commits (A).** `refs/heads/<branch>` of the main checkout is ahead of the job's base and the job clone's HEAD is that base: collect builds, tests and commits on that tip.
   - Refused before the lanes, and checked again before the move: a dirty checkout; a file both changed with different bytes (names compared case-blind; the refusal names them); a rewritten branch. A moved job HEAD is refused too.
   - The tip's bytes overlay only the stage's copy; the job clone is compared with its own unchanged tree.
   - No checkout holds the branch: the ref is fast-forwarded (made when missing), so the next `run` starts from the collected commit.
   - Way out: `trickster codex discard <id> --yes`, then `trickster codex run <id>`. `discard` prints where the clone is now.
   - The branch moves during the lanes: "run trickster codex collect <id> again".

3. **Agents (B).** A local (`!cloud`) entry on the story (`#id`) blocks, before the lanes and before the move, when it has a live background row of its own, whatever `goneBy` says; or it is `listed()`, not `goneBy`, and showed life (`since`, `doingAt`, a logged call) within `collectQuietMinutes`. The refusal names role, job and minutes quiet.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | The branch moved on (value 2); goes now, loosens nothing | 2 |
| B | One part and dead agents (values 1, 3); waits for your yes | 3 |

## Touches

**Files and callers**:
- `scripts/codex/collect.js`: `lanes`, `collect` (callers `cli.js`, `partial.js`)
- `scripts/codex/tree.js`: `fastForward` (caller `collect.js`), `jobHead`'s message (callers `collect.js`, `partial.js`)
- `scripts/codex/partial.js`, `jobs.js`, `cli.js`: `discard` returns and prints the new path; `run` saves `tests`
- `scripts/checks/early-tests.js` (exports), `scripts/lanes/replay-red.js` (the complete-red test), `scripts/lib/config-work.js` (the knob)
- `skills/codex/SKILL.md`; `docs/specs/codex-collect-lanes.md` value 3; `docs/specs/workflow-gaps-2012.md` R5

**Gone or changed**: changed `Merge or rebase one onto the other` (A); gone `the folder match on an agent` (B)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/workflow-gaps/workflow-gaps.test.js` | update | "R5: a story branch that moved on" commits a file the job changes | A |
| `test/codex/codex-collect-gaps.test.js` | keep | the "Job HEAD moved" text keeps its start | A |
| `test/unit/early-tests.test.js` | keep | exports only add | B |

**Lanes**: `codex`, `workflow-gaps`; the two new test files go into `codex`
**Build items**: 5
**In flight**: no open PR changes `scripts/codex/`; #1415 and #1417 declare `scripts/`

## Alternatives and non-goals

| Not taken | Why |
|---|---|
| Run only the card's tests | a break elsewhere would pass |
| A second clone, matching by line | more code for little more proof |
| A folder match for agents | the logged folder is the session's, not the agent's |

## Design probe

Uncovered: a file that passed tests, then crashed at the baseline, is excused whole → GitHub's check
General form: the baseline comparison of `early-tests.js` and `replay-red.js`
Wins: A alone ends the dead-end refusal
Cost: B adds one run of the later parts' files to each such collect
Changeability: the excuse conditions are one function in `scripts/codex/`
Loop: a red collect opens it; an excused file closes when its part is green; the PR's CI notices

## Rollout

A before B. An old job record has no `tests`: nothing is excused. The knob is not written by default; revert undoes each part.

## Contract

- Kept: commands, flags, exit codes, the start of the "Job HEAD moved since start" line.
- New: the line `left red for later parts: <file> (<n> tests)`, the key `collectQuietMinutes`.
- Changed: the branch-moved and agent refusals, `discard`'s printed path.

## Test plan

Journey moved (`test/codex/codex-collect-moved.test.js`):
  1. a spec commit after `run` → collected on the new tip, the commit kept, with a checkout and without one
  2. Refused before any lane: a shared file (named), a dirty checkout, a rewritten branch → nothing moved
  3. Race: the branch moves during the lanes → "again", not moved
  4. Cleanup: `discard` → the printed path holds the clone
Journey part (`test/codex/codex-collect-parts.test.js`):
  1. collect with a later part's red file → line printed, no green saved, `built` has concerns
  2. Refused: a passing test broken; a helper the job broke under a later test; a lane red naming no file → red, branch untouched
  3. Refused: the tests-first stage fails in no card-named file → red
Rules (with Journey part): each condition false alone; the two cases let through (a forgotten own test, a file that could not load) pass and are printed; a quiet, stopped or handed agent passes; a live entry or background row blocks
Test files: `test/codex/codex-collect-moved.test.js`, `test/codex/codex-collect-parts.test.js`

| Can fail | Test |
|---|---|
| crash halfway | moved 2: record unchanged |
| stale state | Rules: a dead entry; a card edited after `run` |
| two at once | moved 3 |
| a resumed agent | Rules: a woken entry blocks |
| a manual change | moved 2: a hand commit |

## Critique

Critic: spec-reviewer r1 at f6aabc58f, 7 findings
- 1: no second clone or reporter change needed → Spec value 1
- 2: a lane can be red with no failed file → Spec value 1
- 3: value 1 loosens what a collect proves → owner: open question 1
- 4: when to refuse, two trees, an unheld branch → Spec value 2
- 5: the folder match misses and over-blocks → Spec value 3
- 6: background rows; the quiet time as a setting → Spec value 3
- 7: no threat model, tests missing → Spec value 1

## Status

27-12: specced, critic taken in; question 1 open. Part A can be built. Not tried: the excuse rules.

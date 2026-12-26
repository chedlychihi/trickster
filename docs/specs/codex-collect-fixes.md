<!-- template: spec v4 -->
# Codex collect judges one part, takes later commits, sees dead agents (#1283, folds #1239)

Feature: Codex collect for a story built in parts
Goal: a finished Codex job is collected without taking its files over by hand
Concepts: problem false red, stale entry; design fail closed; implementation baseline comparison, liveness; code `collect`, `fastForward`, `listed`
What it is: collect judges the part the job built, on the branch as it is now.
Why: later parts' failing tests, a new spec commit or a dead agent stop a good job today.
How it works for you: the same command.
What changes: it collects, names what it left red, and a refusal names the way on.
Who: whoever runs Codex jobs.
Use case: collect a Codex job that built one part of a story.
Flow:
  1. You run collect → it commits and prints the files left red for later parts.
Who can do what: unchanged; collect asks for `--yes` or a typed yes.
Created / changed: the job record gains `tests` (at `run`) and `excused` (at collect).
Ends / cleanup: the second clone for the baseline run is removed like the stage clone.
Settings: none
Notifications: the printed lines only.
Reuse: `collect.js:lanes`, `file-fails.js:readFails`, `test-files.js:testLane`, `agent-pulse.js:listed`, `rowsOf`, `callsOf`
Not included: excusing later tests in a file the card names; `--partial`; `check`, ship and merge, which stay as strict as today
Open questions:
1. Excuse a red file the branch did not change (red on main)? Recommended: no, only the story's own test files.
2. Quiet time after which an agent counts as dead? Recommended: 30 minutes; a foreground call runs 10 at most.
3. Is "discard, then run" enough when both changed one file (the job's work is only kept aside)? Recommended: yes.

## Checked on origin/main (read in code)

| Fault | Today | Kept |
|---|---|---|
| 1. Later parts' tests | `collect.js:lanes` throws on any red lane | yes |
| 2. Branch moved | `tree.js:fastForward` says "Merge or rebase"; `jobHead` then refuses | yes |
| 3. Agents | `fastForward` ignores an entry's age and finds a folder only by `entry.worktree` | yes |
| 4. Exit 0 when red | `cli.js` exits 1 on a refusal and a red `run`; the test "a red job whose final tests fail" passed 27-12. A red job now green exits 0, as agreed (#888) | no: right |

## Use cases

- You collect part 1 while part 2's tests fail → Spec value 1
- You collect after a spec commit on the branch → Spec value 2
- A crashed agent must not block, a working one must → Spec value 3

## User journeys

First and daily:
- 1. run a job for part 1 2. collect → part 2's file is named, the commit is made → test: part
Failure and recovery: 1. both changed a file 2. collect refuses with the command → test: moved
Another person or machine: none: same as First and daily above
Leaving and off: none: Codex off behaves as today

## Spec values

1. **One part.** A red final test file is excused only when every row holds; else collect is red as today.

| Condition | Why nothing red passes as green |
|---|---|
| The branch added or changed it (against `origin/<base>`), the job did not | main's tests and the job's own tests are never excused |
| Neither Test nor File column names it; the Test column names at least one file; both as saved at `run` (`job.tests`) | a card without tests, an old job or a later card edit excuses nothing |
| It fails on the branch tip without the job too, both reports complete (`failed.whole`), no timeout | a crash, cap or timeout excuses nothing |
| Had it any passing test without the job, each failure now was one then (name, line, column, count) | a test the job broke is red; the file is unchanged, so positions hold |
| At least one card-named test fails without the job's code (tests-only stage or baseline) | a job that did nothing cannot pass |

   An excused lane saves no green status, the other lanes still run, and `built` gets `concerns: true` (no automatic ship). The story's PR still needs every test green.

2. **The branch's later commits.** `refs/heads/<branch>` of the main checkout is ahead of the job's base, the job clone's HEAD is that base, and no file changed by both differs (names compared case-blind): collect builds, tests and commits on that tip. The tip's bytes overlay the job's tree before `sameTree`. The tree that lands is judged; the red stage still must fail.
   Else (a shared file differs, a rewritten branch, or a moved job HEAD) it refuses with: `trickster codex discard <id> --yes, then trickster codex run <id>`. A branch that moves while lanes run: "run trickster codex collect <id> again".

3. **Agents.** Asked before the lanes and again before the branch moves. An entry blocks when it is on the story (`#id`), or its folder (`worktree`, or the `cwd` of a logged call of its `agentId`) is at or below the story's checkout, and it is alive: `listed()`, not `goneBy`, and a sign of life in the last 30 minutes (`since`, `doingAt`, a logged call) or a background row of its own. The refusal names role, job and minutes quiet. A live agent judged dead loses nothing: the move is fast-forward only on a clean checkout.

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 | Excuse later parts' tests (value 1) | 3 |
| 2 | Later commits and the refusals (value 2) | 2 |
| 3 | Live and dead agents (value 3) | 1 |

## Touches

**Files and callers**:
- `scripts/codex/collect.js`: `lanes`, `collect` (callers `cli.js`, `partial.js`)
- `scripts/codex/jobs.js`: `run` saves `tests` (caller `cli.js`)
- `scripts/codex/tree.js`: `fastForward` (caller `collect.js`), `jobHead`'s message (callers `collect.js`, `partial.js`)
- `scripts/lanes/file-fails.js`: adds `line`, `column` and one `test:pass` mark a file (callers `runner.js`, `readFails`' readers)
- `skills/codex/SKILL.md`; `docs/specs/codex-collect-lanes.md` value 3; `docs/specs/workflow-gaps-2012.md` R5

**Gone or changed**: changed `Merge or rebase one onto the other` (2)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/workflow-gaps/workflow-gaps.test.js` | update | "R5: a story branch that moved on" commits a file the job changes | 2 |
| `test/codex/codex-collect-gaps.test.js` | keep | the "Job HEAD moved" text keeps its start | 2 |
| `test/lib/red-evidence.test.js` | keep | new fields only add | 1 |

**Lanes**: `codex`, `workflow-gaps`; the new test file is added to `codex`
**Build items**: 6
**In flight**: no open PR changes `scripts/codex/` or `file-fails.js`; #1415 and #1417 declare `scripts/`

## Alternatives and non-goals

| Not taken | Why |
|---|---|
| Run only the card's tests | a break elsewhere would pass |
| Compare failing files, not tests | a newly broken test would pass |
| Trust story-branch merges in the job clone | a second way to the same end |

## Design probe

Uncovered: one file holding two parts' tests stays red → Not included
General form: `readFails` gives per-test identity; "red before, red after" could serve ship later
Wins: no more takeover by hand
Cost: one extra run of the red files, only after a red run
Changeability: the excuse conditions are one function in `scripts/codex/`
Loop: a red collect opens it; an excused file closes when its part's collect or `check` is green; the PR's CI notices

## Rollout

An old job record has no `tests`: nothing is excused. The pinned copy ignores the new fields; no migration; revert undoes it.

## Contract

- Kept: commands, flags, exit codes, the start of the "Job HEAD moved since start" line.
- New line: `left red for later parts: <file> (<n> tests)`.
- Changed: the branch-moved and agent refusals.

## Test plan

Journey part (`test/codex/codex-collect-parts.test.js`):
  1. collect with a later part's red file → collected, line printed, no green saved, `built` has concerns
  2. Refused: the job breaks a passing test in such a file, or its own named test stays red → red, branch untouched
  3. Refused: the job changes nothing the named test needs → red
Journey moved (same file):
  1. a spec commit after `run` → collected on the new tip, the commit kept
  2. Refused: a hand commit on a file the job changed → the two commands, nothing moved
  3. Race: the branch moves during the lanes → "again", not moved
Rules (same file): each excuse condition false alone; a later part's file that cannot load at the baseline and fails per test after is excused; dead entry (quiet, stopped, handed) passes; live entry by story or folder refuses
Test files: `test/codex/codex-collect-parts.test.js`

| Can fail | Test |
|---|---|
| crash halfway | Journey moved: refused, branch and record unchanged |
| stale state | Rules: a dead entry; a card edited after `run` |
| two at once | Journey moved: the branch moves during the lanes |
| a resumed agent | Rules: a woken entry with a new call blocks |
| a manual change | Journey moved: a hand commit on the job's file |

## Status

27-12: specced; questions 1-3 open. Not tried: the excuse rules, the folder match with a real agent. Tried (node 24): a load failure is named as the file at line 1; a failing test has line and column.

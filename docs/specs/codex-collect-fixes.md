<!-- template: spec v4 -->
# Codex collect takes a moved branch, one part, and passes a dead agent (#1283, folds #1239)

Feature: Codex collect for a story built in parts
Goal: a finished Codex job is collected without taking its files over by hand
Concepts: problem false red, stale entry; design fail closed; implementation baseline comparison; code `collect`, `fastForward`, `listed`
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
Ends / cleanup: nothing new.
Settings: B: `work.profiles.<name>.collectQuietMinutes`, default 30.
Notifications: the printed lines only.
Reuse: `collect.js:lanes`, `early-tests.js:failures`, `key`, `replay-red.js:replayRed` (when a red is complete), `agent-pulse.js:listed`, `rowsOf`, `callsOf`
Not included: matching an agent by its folder; later tests in a file the card names; `--partial`; `check`, ship and merge
Open questions:
1. Part B: may a collect let such tests through? Answered 27-12, yes: "Both allowed: red tests of a later part no longer stop a collect and are printed by name; an agent quiet for 30 minutes no longer blocks a collect".

## Checked on origin/main (read in code)

| Fault | Today |
|---|---|
| Later parts' tests (B) | any red lane throws (`collect.js:lanes`) |
| Branch moved (A) | "Merge or rebase", then `jobHead` refuses |
| Dead agent (B) | `fastForward` ignores an entry's age |
| Exit 0 when red | already right: a red exits 1; a red job now green exits 0, as agreed (#888) |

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

2. **The branch's later commits (A).** `refs/heads/<branch>` of the main checkout against the job's base:
   - The branch did not move: as today, a job with clean merges of the base included.
   - The branch moved and the job's HEAD is not its base (clean merges too): refused before the lanes, with the way out. Any other job commit: today's `jobHead` refusal.
   - The branch moved and the job's HEAD is its base: the stage fetches the tip from the main checkout and starts there. The tip replaces `job.base` for the stage's start, `firstCommit`, the `testsCommit` fallback and `lfAtBase`. `update-ref` in the job clone keeps the job's real HEAD as its old value.
   - The expected tree is the job's tree with every path the branch changed since the base taken from the tip's checkout, deleted paths removed. Both stages use `materialize`; the saved patches are not applied (a file both changed to the same bytes makes `git apply --index` fail). The job's own paths come from `tree.js:changeSet`.
   - Lanes run on the tip. With later parts' failing tests there, a Part A collect ends "Final tests failed"; the job is red and can still be collected or run again.
   - Refused before the lanes, and checked again before the move: a dirty checkout; a file both changed with different bytes (names compared case-blind); a rewritten branch. A moved job HEAD is refused too.
   - The tip's bytes overlay only the stage's copy; until the move the job clone is compared with its own unchanged tree. After the move, the job clone also takes the branch's own changed paths (written or deleted), and only those; `git status` there is empty.
   - No checkout holds the branch: the ref is fast-forwarded (made when missing), so the next `run` starts from the collected commit.
   - An interrupted collect: right before the move, the job record saves the new commit's sha (`job.publishing`). When the branch's tip or the job clone's ref is that sha (never judged by message or tree), the next collect only finishes the clone and the record with its facts, runs no lane and prints `Finished the interrupted collect of #<id>; no lane ran again`.
   - `<both>` = today's "the story's branch … is at …, the job's head is …". `<way out>` = "Run trickster codex discard <id> --yes, then trickster codex run <id>". `discard` prints where the clone is now. Every refusal leaves the job's state as it was:

| Refusal | Text |
|---|---|
| Shared file | `The job and the story's branch both changed: <files>; <both>. <way out>` |
| Rewritten branch | `The story's branch was rewritten after the job started; <both>. <way out>` |
| Job merged main, branch moved | `The story's branch moved on and the job has merges of its own; <both>. <way out>` |
| Moved during the lanes | `The story's branch moved while the lanes ran; <both>. Run trickster codex collect <id> again` |
| Dirty checkout | today's text |
| Job HEAD moved | today's full line, then `. <way out>` |

3. **Agents (B).** A local (`!cloud`) entry on the story (`#id`) blocks, before the lanes and before the move, when it has a live background row of its own, whatever `goneBy` says; or it is `listed()`, not `goneBy`, and showed life (`since`, `doingAt`, a logged call) within `collectQuietMinutes`. The refusal names role, job and minutes quiet. A woken agent counts as alive from its wake: a SubagentStart of an agent already on the list sets `doingAt` and drops `doing`, with or without `stoppedAt` (`scripts/hooks/agents-status.js`).

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | The branch moved on (value 2); goes now, loosens nothing | 2 |
| B | One part and dead agents (values 1, 3); answered yes 27-12 | 3 |

## Touches

**Files and callers**:

| Part | File | What (callers) |
|---|---|---|
| A | `scripts/codex/moved.js` (new) | `movedOn`: reads the tip, makes the refusals; called before the lanes and again under the lock. The expected tree |
| A | `scripts/codex/collect.js` | only calls `moved.js` and `tree.js`, stays under 260 lines (`cli.js`, `partial.js`) |
| A | `scripts/codex/tree.js` | `fastForward` stays; moves an unheld branch with `git update-ref <ref> <head> <tip>`, all-zero old value when the ref is missing (`collect.js`). `jobHead`'s message (`collect.js`, `partial.js`) |
| A | `scripts/codex/partial.js`, `jobs.js` | `jobs.js:setAside` returns the new worktree and report paths; `partial.js:discard` prints both (`cli.js`) |
| A | `skills/codex/SKILL.md` | the source sentence |
| A | `docs/specs/workflow-gaps-2012.md` | R5 and its journey line 38 |
| B | `scripts/codex/collect.js` | `lanes`, the agent check |
| B | `scripts/checks/early-tests.js`, `scripts/lanes/replay-red.js`, `scripts/lib/config-work.js` | exports, the complete-red test, the knob |
| B | `scripts/codex/jobs.js` | `run` saves `tests` |
| B | `scripts/hooks/agents-status.js` | a wake sets `doingAt`, drops `doing` |
| B | `docs/specs/codex-collect-lanes.md` | value 3 |

The agent check does not change in A.

**Gone or changed**: changed `Merge or rebase one onto the other` (A); gone `the folder match on an agent` (B)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/workflow-gaps/workflow-gaps.test.js` | update | "R5: a story branch that moved on" commits a file the job changes | A |
| `test/codex/codex-collect-gaps.test.js` | keep | the "Job HEAD moved" text keeps its start | A |
| `test/unit/early-tests.test.js` | keep | exports only add | B |

**Lanes**: `codex` (gets both new test files), `workflow-gaps`
**Build items**: 5
**In flight**: no open PR on `scripts/codex/`

## Alternatives and non-goals

| Not taken | Why |
|---|---|
| Run only the card's tests | a break elsewhere would pass |
| A second clone, matching by line | more code, little more proof |
| A folder match for agents | the logged folder is the session's |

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
  1. a spec commit after `run` → collected on the new tip, the commit kept, with a checkout and without one; the job clone's `git status --porcelain` is empty
  2. Refused before any lane: a shared file (named), a dirty checkout, a rewritten branch, a job with a clean merge of main on a moved branch, a moved job HEAD → each text with its way out; nothing moved, the job's state unchanged
  3. Race: the branch moves during the lanes → "again", not moved, the job's state unchanged
  4. Cleanup: `discard` → the printed path holds the clone
  5. A collect stopped after the move, run again → finished with no lane; a commit of the same subject and tree that is not the saved sha is not taken
Journey part (`test/codex/codex-collect-parts.test.js`):
  1. collect with a later part's red file → line printed, no green saved, `built` has concerns
  2. Refused: a passing test broken; a helper the job broke under a later test; a lane red naming no file → red, branch untouched
  3. Refused: the tests-first stage fails in no card-named file → red
Rules (with Journey part): each condition false alone; the two cases let through (a forgotten own test, a file that could not load) pass and are printed; a quiet, stopped or handed agent passes; a live entry blocks, and so does a live background row, a handed agent's too; an agent woken a minute ago with no tool call yet blocks (a real SubagentStart to an entry with an old `doingAt`, once with `stoppedAt` and once without, then the collect); no green saved is tested under `builderCheck all` (`new` saves none)
Test files: `test/codex/codex-collect-moved.test.js`, `test/codex/codex-collect-parts.test.js`, `test/codex/codex-partial.test.js`

| Can fail | Test |
|---|---|
| crash halfway | moved 2, moved 5 |
| stale state | Rules: dead entry, late card edit |
| two at once | moved 3 |
| clean merges in the job, branch not moved | row 1 of `codex-collect-gaps.test.js` |
| a resumed agent | Rules: a woken entry |
| a manual change | moved 2 |

## Critique

Critic: spec-reviewer r1 at f6aabc58f, 7 findings
- 1: no second clone or reporter change needed → Spec value 1
- 2: a lane can be red with no failed file → Spec value 1
- 3: value 1 loosens what a collect proves → owner: open question 1
- 4: when to refuse, two trees, an unheld branch → Spec value 2
- 5: the folder match misses and over-blocks → Spec value 3
- 6: background rows; the quiet time as a setting → Spec value 3
- 7: no threat model, tests missing → Spec value 1
Critic: builder's read for Part A, 6 findings
- 1: a job with clean merges of main, branch moved or not → Spec value 2
- 2: which commit replaces `job.base`, how the expected tree is made → Spec value 2
- 3: the job clone shows the branch's files as reverted after the move → Spec value 2
- 4: refusal texts not given → Spec value 2
- 5: `collect.js` has no room for the code → Spec value 2
- 6: touches not split by part → Spec value 2
Critic: spec-reviewer r2 at 90bb5c346, only the wake line, 3 findings
- 1: a dead entry without `stoppedAt` kept its old `doingAt` → Spec value 3
- 2: the promised test could pass without the hook change → Test plan, Rules
- 3: the old tool would show as just used → Spec value 3
Owner: recommended answers, unattended 27-12, values 4bb48acf, main c77d41abc

## Status

27-12: specced, critic taken in; question 1 answered yes. Part A built. Part B: tests first, not built.

<!-- template: spec v4 -->
# Tests-first counts a story's own tests, also after a rebase (story #1216, with #1227 in it)

Feature: the tests-first check accepts only the story's own earlier tests, and keeps them through a rebase.
Goal: code written before its tests stops passing, and a rebased branch is not refused.
Concepts: problem test-first proof; design fail closed; implementation patch identity; code `checkFeatureTests`, `laterTests`
What it is: The check before ship and merge knows which earlier tests belong to your story.
Why: Today another story's or part's tests let code through, and a rebase refuses honest work.
How it works for you: Code with no own tests before it is refused; a rebased branch passes unchanged.
Who: every builder, `check`, `ship` and `merge`.
Use case: a part's code is committed before its tests and passes; an honest branch is rebased and refused.
Settings: none. Notifications: none.
Reuse: `scripts/checks/feature-tests.js` (`testsFirst`, `laterTests`, `branchCommits`, `inspectFeatureTests`); the `built` fact as "this code is finished". New: none exists for patch identity.
Not included: see the table under Alternatives.
Open questions: one, at the end.

## Use cases
- A builder rebases a branch and ships it → Spec value 1
- A story's code lands before its tests, after a sibling's tests → Spec value 3
- A part adds its tests after a sibling's finished code → Spec value 3

## User journeys
First and daily:
- 1. tests 2. code 3. rebase 4. check passes → test: own
Failure and recovery:
- 1. code 2. its tests 3. refused, naming the uncovered commit 4. the sibling's `built` line recorded, or the commits reordered → test: own
Another person or machine: a clone without the old commit refuses a rebased fact, as today → test: own
Leaving and off: none: a safety gate, no switch

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | whose tests count | 4 |

## Build items
1. Rebased commit found again (value 1).
2. Own tests, in the gate and the fact line (values 2 to 4).
3. Light recorder (value 5).
4. Missing tests, old tests, change note (value 6).

## Spec values
1. A recorded commit (`tests-written` or `built`) that is no longer in the judged ref's history is replaced by a branch commit only when all rows are true. Otherwise it is judged as today.

| Proof | Exact rule |
|---|---|
| gone | `git merge-base --is-ancestor <recorded> <ref>` says no, and the old object is still readable |
| same words | the whole commit message is equal, so the `Tests first:` line too |
| same change | equal `git patch-id --verbatim`, equal paths, status and file modes; a binary file also equal blob id |
| same place | the new commit is the branch's own and passes the same order rules as any commit |

2. A tests commit belongs to the story whose `tests-written` fact named it first. For any other story it is not its tests. A story put into this one counts as this one.
3. A `Tests first:` commit after code still counts only when it changes tests only (as today) and every earlier code commit of the branch is covered. Covered: it is reachable from the commit of a `built` fact on this branch, from either:
   - another story; or
   - this story (an earlier part), with one of its `tests-written` commits before that code.
4. Kept: a tests commit before the first code commit is still required on every branch. The refusal for value 3 is the old line plus `code <sha9> before it has no built fact`.
5. Light: `check` records the first qualifying `Tests first:` commit that no other story owns, by the same rules; none: nothing is recorded.
6. New tests for behaviour that has none: `factBranch` in `scripts/checks/cheap-gates.js` end to end; a sync merge that adds a chmod or a symlink is refused the docs-only and test-only exemption. Not tried: whether both pass today.

## Touches
**Files and callers**:
- `scripts/checks/feature-tests.js`: new twin lookup; `laterTests`; `checkFeatureTests`; `inspectFeatureTests` (callers `cheap-gates.js`, `scripts/ship/merge.js`, `run`).
- `scripts/story/fact-check.js` `testsProblem` (callers: the hand-back, the stop, `refact.js`).
- `scripts/checks/tool-facts.js` `recordTestsWritten` (caller `cheap-gates.js`).
- `docs/specs/workflow-gaps-2012.md` rule R3; `docs/changes/1216-own-tests-first.md`.

**Gone or changed**: changed `function laterTests` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/workflow-gaps/workflow-gaps.test.js | update | the three R3 tests: the sibling's code needs a `built` fact | A |
| test/story/story-facts-by-check.test.js | keep | one story per branch | A |
| test/story/phase4-tests-first.test.js | keep | tests come before code | A |
| test/story/fact-recording.test.js | keep | same | A |

**Lanes**: those the files select (workflow-gaps, story, ship among them).
**Build items**: 4
**In flight**: PRs #700 and #701 change none of these files (`gh pr list`, 26-12). Branches without a PR: not checked.

## Alternatives and non-goals
Rebase proof:

| Way | Result |
|---|---|
| compare at check time (value 1) | chosen: also works for facts already written; a changed patch or a conflict fix stays refused |
| store the patch id in the fact | rejected: a new field, and helps no fact already written |
| the rebase renews the fact | rejected: needs a `post-rewrite` hook (`scripts/lib/git-hooks.js` has none) and misses a rebase made elsewhere |

Not included:

| Left open | Why |
|---|---|
| a part with no tests at all after an earlier part's tests | git and the facts name no part of a story |
| a part of one story that reports `built` before it has tests | same |
| early code under a later `built` commit of a sibling (Light records the branch head) | would need the start of each story's work, which nothing records |
| a foreign tests commit no story ever recorded (hand-written) | nothing says whose it is |
| `codex collect` reusing a rebased tests commit | it refuses, as today |
| `docs/CLAUDE.md` counted as docs | dropped: a reader is asked anyway |

## Design probe
Uncovered: the rows under Not included.
General form: one twin lookup and one cover rule in `feature-tests.js`, used by gate, fact line and Light recorder.
Wins: stacked and shared branches are judged by story; rebases cost no repair.
Cost: git calls for patch ids only when a recorded commit is gone.
Changeability: `feature-tests.js`.
Loop: a refusal at `check`, `ship` or `merge` opens it; a recorded `built` or `tests-written` line closes it; the refusal names the commit, so the builder or main conversation sees it.

## Rollout
| Branch on its way | Effect |
|---|---|
| tests before all code, own fact | none |
| rebased after its fact | passes now, if the old commit is still in the clone |
| part tests after a sibling's finished, `built` code | none |
| the same without that `built` fact | refused; record the sibling's line (its report, or `story refact`) |
| its fact names a commit another story recorded first | refused; write its own tests commit |

How many open branches fall in the last two rows: not checked. No state or config change; an older pinned copy judges as before. Undo: revert.

## Contract
- Kept: every refusal line, exit codes, fact shapes.
- Changed: the `tests-written commit is not a qualifying …` line may end with value 4's words.
- Route: risky (a safety gate; `CLAUDE.md` names the tests-first gate).

## Test plan
Journey own (test/story/own-tests-first.test.js, in its lane in the same commit):
  1. tests, code, base moves, rebase → passes; also after a second rebase
  2. Refused: rebased and the test file edited, whitespace only too; mode changed; message changed; old object pruned
  3. Refused: the recorded commit still in history but not qualifying, with an equal patch elsewhere
  4. Refused: sibling tests, sibling code, own code, own tests (with and without the sibling's `built` before the own code)
  5. sibling tests, sibling code, sibling `built`, own tests → passes
  6. Refused: another story's recorded tests commit as this story's; also after a rebase
  7. Light: a second story on a shared branch records its own commit or none
  8. value 6's two tests

Rules (unit tests, same file): the cover rule with no `built`, a foreign one, an own one with and without earlier tests.
Test files: `test/story/own-tests-first.test.js`, `test/workflow-gaps/workflow-gaps.test.js`

## Critique
Not run yet.

## Open question
How does the gate know code is finished sibling work, not this story's own?

| Way | Effect |
|---|---|
| the `built` fact (Recommended) | parts on a shared branch keep working; the three left-open cases remain |
| every commit subject names its story | catches more, but hand-written commits and project commit rules (`docs/specs/commit-rule.md`) break |
| no tests commit counts after any code | strictest and smallest; undoes the agreed R3 (#1121): each part needs its own branch |

## Status
26-12: drafted from the code; the story's probes cover rebase, sibling, foreign and solo order. Next: critic, then the owner's yes.

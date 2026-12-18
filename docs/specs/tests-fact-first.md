<!-- template: spec v4 -->
# A spec commit may precede the Tests first commit (#1012)

Goal: a spec-first branch records its tests-written fact; the tests-before-code proof stays.

## Root cause
`testsProblem` (scripts/story/fact-check.js) judged the fact line's commit against the branch's first own commit. A branch that commits its spec first (`docs/specs/…`, as #966 did on 17-12) then has a first commit that is not Tests first, so the test-writer's fact was refused and the card gate (`gateRefusal`, scripts/story/cards.js) kept the build waiting. `testsFirst()` already requires the Tests first commit to come before the first code commit; the "first commit" test added nothing.

## Behaviour
1. The fact names the first `Tests first:` commit that adds or changes a test file before the first code commit; docs and spec commits may precede it.
2. A line naming another commit is refused: "commit <x> is not the first commit (<first Tests first sha>) of <branch>".
3. No qualifying commit (code first, or no Tests first commit): refused: `first commit "<subject>" is not Tests first:`.
4. failing=0 stays refused. CLAUDE.md says "the branch's first `Tests first: …` commit … before any code".

## Use cases
- A story commits its spec, then its Tests first commit; the test-writer's fact is recorded → Spec value 1
- A builder commits code before any tests; the fact is refused → Spec value 2

## User journeys
First and daily:
- spec commit, Tests first commit, fact recorded. → test: fact-recording
Failure and recovery:
- code before tests: refused with the cause; the commit order is fixed and the line sent again. → test: fact-recording
Another person or machine:
- the check reads the branch's commits; no setup. → test: fact-recording
Leaving and off:
- no switch: the check always runs, and a wrong order is refused as before. → test: fact-recording

## Spec values
1. A spec commit before the Tests first commit is accepted. 2. A Tests first commit after the first code commit is refused. 3. Refusal texts unchanged.

## Touches
**Files and callers:** `testsProblem` in scripts/story/fact-check.js (caller: `factProblem`); CLAUDE.md.
**Old tests:** test/journeys/fact-recording.test.js, test/journeys/fact-refusals.test.js (texts kept).
**Lanes:** a story-store check, no protected path. **Build items:** 2. **In flight:** none found.
**Reuse:** `testsFirst` (scripts/checks/feature-tests.js).

## Alternatives and non-goals
Reorder every spec-first branch by hand: rejected, it is a workaround for a check that adds nothing. Non-goals: the merge gate, the Light-mode recorder (already uses `testsFirst`).

## Design probe
Uncovered: none found.
General form: one judgment of "tests before code" in `testsFirst`, no second one.
Wins: spec-first branches pass.
Cost: none.
Changeability: one function.

## Rollout
Next trickster version; no state change.

## Contract
The refusal texts stay as they are.

## Test plan
Journey fact-recording (`test/journeys/fact-recording.test.js`): spec then tests recorded; code then tests refused; the second-commit and not-Tests-first refusals keep their texts.

## Status
Owner: agreed 17-12 (rule: first Tests first commit; also CLAUDE.md wording). Tests first: see the branch's first commit.

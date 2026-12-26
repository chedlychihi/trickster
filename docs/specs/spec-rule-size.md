<!-- template: spec v4 -->
# The spec rule fits its size limit again (#1358)

Feature: a change of a rule text runs the test that measures the rule
What it is: The rule for writing specs is short enough again, and its size is checked where rules change.
Why: The rule grew past its limit in a pull request that never ran the size test, so main turned red.
How it works for you: Nothing to do; a rule that grows too long now fails before the merge.
What changes: main is green again, and this kind of red stops in the pull request.
Targets: none (no screen change)
Goal: main is green, and the same mistake fails in its own pull request.
Concepts: problem test in the wrong suite; design none known; implementation change-based test selection; code lanes `docs` and `story` in `trickster.config.json`
Who: everyone who changes `rules/feature-spec.md`.
Use case: a pull request changes only a rule text.

Cause: the size test "one-pr-per-story: the texts name one PR…" stands in `test/story/`, whose lane does not cover `rules/**`. PR #681 changed only texts, so the test first ran on main (run 51865215447): 264 bytes too many.

Flow:
  1. A pull request changes `rules/feature-spec.md` → the docs lane measures it → too long is red there.
Who can do what: as today.
Created / changed: one test file under `test/docs/`; the rule text.
Ends / cleanup: none: nothing new is stored.
Settings: none
Notifications: none
Reuse: the existing test, moved as it is; the docs lane.
Not included: a general check that every text is measured in the lane of its folder (#1321; for size limits its critic found only this one case).
Open questions: none.

## Use cases
- A rule grows past its limit → Spec value 2

## User journeys
First and daily:
- 1. A rule change is pushed. 2. The docs lane measures it. 3. Too long is red in that pull request. → test: size test in the docs lane
Failure and recovery: shorten the text and push again. → test: size test in the docs lane
Another person or machine: none: a test in the repository.
Leaving and off: none: nothing to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the rule fits and is measured where it changes | 2 |

## Spec values
1. `rules/feature-spec.md` is at most 16157 bytes and 200 lines, as before. No instruction is lost. One sentence goes because it is outdated: "The spec review's picks come in the last round"; the critic now reads before the Q&A, and the Order bullet puts its open points there. The cuts, 16125 bytes together: that sentence; the two intro paragraphs merged; "A Fix has no scope round." into the heading; ", to continue from"; the "already answers" and "Same Q&A outside a spec" lines tightened; "A behaviour refinement starts with its test…" (Workflow step 3 says it); "The owner never writes them from scratch." ("Draft first" says it); the picture path named a second time. "An update" and the labels of the Concepts line stay.
2. The size test stands in `test/docs/`, with the same limits and checks. The story lane no longer has it.

## Touches
**Files and callers**: `rules/feature-spec.md`; no code file.
**Gone or changed**: none: wording only, each instruction stays; the readers in other lanes are in the Test plan.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/one-pr-per-story-after.test.js` | update | its texts test moves unchanged to `test/docs/one-pr-per-story-texts.test.js` | A |

**Lanes**: docs, story.
**Build items**: 2: the test's place; the shorter text.

## Alternatives and non-goals
- Raise the limit: the limit keeps the rule readable for agents, and only the owner raises it.

## Design probe
Uncovered: another text measured in a foreign lane: Not included.
General form: a test stands in the lane that covers what it reads.
Wins: main stays green on text changes.
Cost: none.
Changeability: the limits stay in one test.
Loop: opened by a text change; closed by the docs lane in the same pull request.

## Rollout
Tests and text only; reverting the commit undoes it.

## Contract
None: no code, no format.

## Test plan
Journey size test in the docs lane (`test/docs/one-pr-per-story-texts.test.js`):
  1. The rule and the skill are at or under their limits; the texts name one pull request per story → fails on main today, passes with the shorter text.
  2. Cleanup: none: nothing is created.
Before the push, once: the tests in lanes this pull request does not select that read the rule: unit `design-probe-text`, `docs-neutral`, `job-card-builder-check`, `picture-steps`, `spec-use-cases`, `stale-specs`; lib `night-run-rules`; `workflow-gaps`; install `update`.
Test files: `test/docs/one-pr-per-story-texts.test.js`

## Critique
Critic: spec-reviewer 26-12 at a37e8dc1, 2 findings
- 1: → Spec value 1: every cut is named.
- 2: → Spec value 1: Test plan names the readers in other lanes, run before the push.
Owner: recommended answers, unattended 26-12, values 72c906a4, main 9fc70490c

## Status
Done: spec, critic, tests first a47eb3d5, fix. Next: ship. Build items: 2.

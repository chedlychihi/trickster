<!-- template: spec v4 -->
# A big story is built in parts on one branch (#1427)

Feature: a big story ships part by part to one draft pull request and merges once.
Targets: none.
Goal: big changes fail their first review far more often than small ones.
Concepts: problem large batch size; design stacked increments; implementation draft pull request; code part steps
What it is: you get big stories built in small pieces and merged once.
Why: a part needs hand work today, and the draft opens at the first green part.
How it works for you: you see one draft pull request per story; it opens when the last part is approved.
What changes: each part is shipped, checked and reviewed in turn; the base branch gets the whole story or nothing.
Who: stories with 2+ `## Parts` rows.
Use case: a story too big for one review is split without losing the one merge.
Flow: spec yes makes `Part <letter>:` steps → each built part ships to the draft, CI and review → tick, next part → last tick: the draft opens, one merge.
Who can do what: unchanged.
Created / changed: nothing new.
Ends / cleanup: the draft ends with the merge.
Settings: `partLines`, default 150, 0 off, work profile (beside `partItems`).
Notifications: none.
Reuse: `partSteps` (`spec-parts.js`), `shipParts`, `openPart`, `opens-green.js` `open`, `auto-next.startMerge`, `ready-check.js`.
Not included: `reads since` lines naming a part's files for the reviewers (a later step); part branches or PRs; a change to the merge gate, carry or overlap check; a refusal by size; parts for a shared spec (no steps there).
Open questions: see Status.

## Use cases
- Wants to hear a story is big before the build → Spec value 4
- Wants each part checked and reviewed in turn → Spec value 2
- Wants one merge for the whole story → Spec value 3

## User journeys
First and daily:
- 1. A built, shipped, approved, ticked 2. B the same 3. one merge. → test: parts-rounds
Failure and recovery:
- 1. A ticked, B not built 2. `next` says build B, never tick B. → test: parts-rounds
Another person or machine: none: same as First and daily
Leaving and off: none: a story without part steps behaves as today

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Rounds on one draft | 4 |
| B | Size notice and texts | 4 |

## Spec values

1. "if we split big work i dont want each or intodev or main i want big branch for that story"
2. "you can commit work there and use ci"
3. "merge to target only for the whole story"
4. Finding 1: split a story expected above about 150 code lines.

## Touches

**Files and callers**, part A:

| Where | Change |
|---|---|
| `scripts/ship/auto-ship.js` `decide` | no skip for an open part; adds `--part <first open letter>` |
| `scripts/story/steps-ship.js` `shipMore` | a part no longer makes `built-open`; sets `partOpen` and `partTicked` (a part step's `commit` is this head) |
| `scripts/story/workflow-map-events.js` | `approved` with `partOpen`: who is `main`, so no merge starts |
| `scripts/story/steps-merge.js` `textOf`, `next.js` `askedOf` | the two part texts; no `waiting-merge` or merge command while a part is open |
| `scripts/story/checklist.js` `mark` | the tick that closes the last part calls `auto-next.startMerge` |
| `scripts/story/watch-results.js` | a part no longer makes the head `held` |
| `scripts/ship/opens-green.js` `open` | a story with an open part stays draft (about 5 lines) |

Part B:

| Where | Change |
|---|---|
| `scripts/story/ready-check.js` `check`, `splitLine` | size notice |
| `scripts/lib/config-work.js`, `scripts/lib/migrations.js` | `partLines` |
| `scripts/story/cli-cards.js` `card save` | the split proposal names parts, not `story add` |
| `skills/orchestrate/plan.md`, `notice.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `card-reviewer.md`, `rules/feature-spec.md` | the texts in Contract |

**Gone or changed**: gone `suggest: split into part PRs` (B), `story add` lines at card save (B); changed auto-ship's `a part of the story is still open` (A).
**Old tests**:

| Test file | Do | What | Part |
|---|---|---|---|
| `test/ship/stopped-ship.test.js` | update | an open part ships | A |
| `test/unit/workflow-map-events.test.js:34` | update | a part no longer makes `built-open` | A |
| `test/story/one-pr-per-story.test.js` | update | `split into parts` | B |
| `test/story/night-sized.test.js` | update | parts proposal | B |

**Lanes**: by file; a new test file joins its lane.
**Build items**: 8, about 60 code lines (estimate)
**In flight**: #1408, #1078 declare `ship.js`; #1424, #1406 edit other files.

## Alternatives and non-goals
- A pull request per part: the owner said no.
- Refuse by size: the finding shows a link, not a cause.

## Design probe
Uncovered: a shared spec's parts: Not included.
General form: the part steps.
Wins: parts use today's path.
Cost: one CI run and review per part.
Changeability: `partLines` is data.
Loop: the yes opens part steps; a tick closes each, the last one starts the merge; `next` names an open one.

## Rollout
`partLines` is a default; its config step ships with a test. Revert undoes all.

## Contract

**Already true** (read, not tried):

| Need | Where |
|---|---|
| No merge while a part step is open | `review-refusal.js` `lines` |
| Ship reuses the open PR | `ship.js` `find` |
| Required check runs on a draft per push | `trickster-ci.yml` `synchronize`; other workflows not checked |
| Approval at the head or carried | `approval-carry.js`, unchanged |

**Size notice**

| When | Exact text |
|---|---|
| `spec-ready <id>` before the yes: estimate over `partLines`, under 2 rows (a warning) | `about <n> code lines, over <limit>: propose parts, one "## Parts" row per part` |
| After the yes (`splitLine`) | `suggest: split into parts (<why>)` |
| `card save`, over 4 code files, no part steps | `#<id> is too big for a night: <n> code files, at most 4 fit; split it into parts: one "## Parts" row per part in its spec, then trickster story spec-ready <id> --agreed` |

**`next`**, head approved and a part open:

| Case | Exact text |
|---|---|
| No part step ticked at this head | `part approved: tick it (trickster story tick <id>.<step> <head sha9>)` |
| One ticked at this head | `part done: build Part <letter> (save its card, then start the builder)` |

**Skill and agent texts**
- `plan.md`, replaces "one branch and one PR … owner's yes": `one branch and one draft PR per story (steps `Part <letter>:`), never a part PR or a part merge; each part gets its tests first, its own card, CI and review on that branch; the one merge is the whole story. The PR body grows by one part each time.`
- `notice.md`: `the split into parts is proposed at `card save`.`
- `ship-a-branch`, `pr-shipper`: `a part ships with `--part <letter>` to the story's one draft PR; keep the earlier parts in the body.`
- `card-reviewer.md`: `On a story with parts, check that the part under review has its own failing tests first; missing is a finding.` Text only: no gate (`cards.js` `testsRefusal` accepts any `tests-written` fact on the branch). Its brief names the commits of the part (`Part <letter>: <sha9>..<head>`); the rest is context.
- `feature-spec`: `**Build items**: the count (night size), about <n> code lines`; line 98: `over 8 items or `partLines` lines the spec proposes parts`.

**Other stories:** `overlap.js` already refuses the big branch's files; such a story waits or builds on top (`--after`).

## Test plan
Journey parts-rounds (`test/story/big-story-parts.test.js`):
  1. Built head, A and B open → auto-ship runs `ship --part A`
  2. A approved, B open → `next` prints the tick text, no merge command, no merge starts
  3. A ticked, B open → `next` says build Part B, never a tick for B
  4. Green head, B open → the PR stays draft
  5. B approved, B ticked → the tick alone starts the merge
  6. Refused: merge with B open → `waits for its checklist`, nothing merged
Rules (`test/story/ready-check.test.js`): `about 151 code lines` warns; 150, two rows, no estimate or `partLines: 0` do not.
Test files: `test/story/big-story-parts.test.js`, `test/story/ready-check.test.js`, those under Old tests

## Critique
Critic: spec-reviewer 27-12 at fa36231a, 6 findings
- 1: the `approved` text splits on the part step ticked at this head → Spec value 2
- 2: the last tick starts the merge → Spec value 3
- 3: `askedOf`, `steps-merge.js` and the unit test added to part A → Spec value 3
- 4: declined: the base-merge row is dropped, it could cost a second CI run per part
- 5: smaller version: `reads since` lines are a later step; the draft change stays (under 10 lines)
- 6: tests per part as text now; a gate (a `tests-written` fact newer than the last ticked part, risky route) is a later option
Owner: recommended answers, unattended 27-12, values 1c5d8861, main a7fdb5902

## Status
Done: spec, critique. Next: the owner's yes. Replaces "one card review, one security review" (`one-pr-per-story.md`).
Tried by the critic (temp project): A built and ticked, B open: `card save`, `can-start --as builder` and `card brief` for B exit 0, normal and risky route. Not tried: a real agent start through the hook, a GitHub run.
Taken: auto-ship ships the parts; `partLines` is a setting; security reads its whole list on the last part.
A part's card review gets its commits from the brief, written by the main conversation; printing them in `next` is the later step.

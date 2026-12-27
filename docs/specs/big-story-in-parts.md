<!-- template: spec v4 -->
# A big story is built in parts on one branch (#1427)

Feature: a big story ships part by part to one draft pull request and merges once.
Targets: none.
Goal: big changes fail their first review far more often than small ones.
Concepts: problem large batch size; design stacked increments; implementation draft pull request, delta review; code part steps, approval carry
What it is: you get big stories reviewed in small pieces and merged once.
Why: a part needs hand work today, and the draft opens at the first green part.
How it works for you: you see one draft pull request per story; it opens when the last part is approved.
What changes: each part is its own small change; the base branch gets the whole story or nothing.
Who: every story with 2+ rows in `## Parts`.
Use case: a story too big for one review is split without losing the one merge.
Flow: spec yes makes `Part <letter>:` steps → each built part ships to the draft, CI and review → tick, next part → last tick: the draft opens, one merge.
Who can do what: the main conversation ticks parts; rights unchanged.
Created / changed: nothing new.
Ends / cleanup: the draft ends with the merge.
Settings: `partLines`, default 150, 0 off, work profile (beside `partItems`).
Notifications: none.
Reuse: `partSteps` (`spec-parts.js`), `shipParts`, `openPart`, `opens-green.js` `open`, `approvedShas` and `deltaSince` (`approval-carry.js`), `ready-check.js`.
Not included: part branches or PRs; a change to the merge gate, carry or overlap check; a refusal by size; parts for a shared spec (no steps there).
Open questions: see Status.

## Use cases
- Wants to hear a story is big before the build → Spec value 4
- Wants each part checked and reviewed alone → Spec value 2
- Wants one merge for the whole story → Spec value 3

## User journeys
First and daily:
- 1. A built, shipped, approved, ticked 2. B the same 3. one merge. → test: parts-rounds
Failure and recovery:
- 1. B breaks a file of A 2. it is in B's change 3. fix round on the same draft. → test: parts-since
Another person or machine: none: same as First and daily
Leaving and off: none: a story without part steps behaves as today

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Rounds on one draft | 4 |
| B | Size notice and part-sized reading | 4 |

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
| `scripts/story/steps-ship.js` `shipMore` | a part no longer makes `built-open`; sets `partOpen` |
| `scripts/story/workflow-map-events.js`, `steps-plan.js` `textOf` | `approved` with `partOpen`: who is `main`, so no merge starts |
| `scripts/story/watch-results.js` | a part no longer makes the head `held` |
| `scripts/ship/opens-green.js` `open` | a story with an open part stays draft (GitHub route) |
| `scripts/ship/ship.js` | a story with part steps always merges the base in (`behindOk` does not skip it) |

Part B:

| Where | Change |
|---|---|
| `scripts/story/ready-check.js` `check`, `splitLine` | size notice |
| `scripts/lib/config-work.js`, `scripts/lib/migrations.js` | `partLines` |
| `scripts/story/cli-cards.js` `card save` | the split proposal names parts, not `story add` |
| `scripts/story/next.js` | the `reads since` lines |
| `skills/orchestrate/plan.md`, `notice.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `card-reviewer.md`, `security-reviewer.md`, `rules/feature-spec.md` | the texts in Contract |

**Gone or changed**: gone `suggest: split into part PRs` (B), `story add` lines at card save (B); changed auto-ship's `a part of the story is still open` (A).
**Old tests**:

| Test file | Do | What | Part |
|---|---|---|---|
| `test/ship/stopped-ship.test.js` | update | an open part ships | A |
| `test/story/one-pr-per-story.test.js` | update | `split into parts` | B |
| `test/story/night-sized.test.js` | update | parts proposal | B |

**Lanes**: by file; a new test file joins its lane.
**Build items**: 8, about 110 code lines (estimate)
**In flight**: #1408, #1078 declare `ship.js`; #1424, #1406 edit other files.

## Alternatives and non-goals
- A whole final review: the large review again.
- A pull request per part: the owner said no.
- Refuse by size: the finding shows a link, not a cause.

## Design probe
Uncovered: a shared spec's parts: Not included.
General form: the part steps and the carry's path difference.
Wins: parts use today's ship and review.
Cost: one CI run and review per part.
Changeability: `partLines` is data.
Loop: the yes opens part steps; a tick closes each; `next` names an open one.

## Rollout
`partLines` is a default, never written for an older pinned copy; its config step ships with a test. Revert undoes all.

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

**`next`**

| Case | Exact text |
|---|---|
| Head approved, a part open | `part approved: tick it (trickster story tick <id>.<step> <commit>), then build the next open part` |
| A reviewer role approved at an ancestor of the head, story has parts | `<role> reads since <sha9>: <files>` |

- Files: `deltaSince(approved, head)`, so hand-resolved conflicts are in, untouched base files out.
- Not provable (rebase, unreadable git): no line, the reviewer reads everything.
- `security-reviewer`: no `since` line when only one part is open: its last pass reads its whole list, as today.
- No extra whole review at the final head.

**Skill and agent texts**
- `plan.md`, replaces "one branch and one PR … owner's yes": `one branch and one draft PR per story (steps `Part <letter>:`), never a part PR or a part merge; each part gets its tests first, its own card, CI and review on that branch; the base comes in with each part's ship; the one merge is the whole story. The PR body grows by one part each time.`
- `notice.md`: `the split into parts is proposed at `card save`.`
- `ship-a-branch`, `pr-shipper`: `a part ships with `--part <letter>` to the story's one draft PR; keep the earlier parts in the body.`
- Both reviewers: `With a `<your role> reads since <sha>: <files>` line from `trickster next <id>`, read `git diff <sha>..<head> -- <files>` and the code around it, and judge it against the whole spec; no line: the whole change.`
- `feature-spec`: `**Build items**: the count (night size), about <n> code lines`; line 98: `over 8 items or `partLines` lines the spec proposes parts`.

**Other stories:** `overlap.js` refuses a card on a file the branch changed or its card names; ship checks later parts' files. Kept: such a story waits, or is built on top (`story set <id> --after <big>`).

## Test plan
Journey parts-rounds (`test/story/big-story-parts.test.js`):
  1. Built head, A and B open → auto-ship runs `ship --part A`
  2. A approved, B open → `next` prints the tick text, no merge starts
  3. Green head, B open → the PR stays draft; B ticked → `pr ready`
  4. Part steps, base ahead, `behindOk: clean` → ship merges the base
  5. Refused: merge with B open → `waits for its checklist`, nothing merged
Journey parts-since (`test/story/big-story-parts.test.js`):
  1. Approved at A, B changes `a.js`, base changes `c.js` → the line names `a.js`, not `c.js`
  2. Rebased branch → no line
  3. One part open → no `security-reviewer reads since` line
Rules (`test/story/ready-check.test.js`): `about 151 code lines` warns; 150, two rows, no estimate or `partLines: 0` do not.
Test files: `test/story/big-story-parts.test.js`, `test/story/ready-check.test.js`, and the three under Old tests

## Status
Done: spec. Next: critic, answers. Replaces "one card review, one security review" (`one-pr-per-story.md`).
Not tried: a builder start and card save for part B on an already built story.
Open:

| Question | Recommendation |
|---|---|
| Security review of the last part: whole list or the change only? | Whole list: no weaker than today |
| Line limit a setting or fixed 150? | Setting `partLines` |
| Does auto-ship ship the parts? | Yes: else every part and fix round needs a hand-started `pr-shipper` |

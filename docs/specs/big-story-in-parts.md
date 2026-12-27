<!-- template: spec v4 -->
# A big story is built in parts on one branch (#1427)

Feature: a big story ships part by part to one draft pull request and merges once.
Targets: none.
Goal: big changes fail their first review far more often than small ones.
Concepts: problem large batch size; design stacked increments; implementation draft pull request; code part steps
What it is: you get big stories built in small pieces and merged once.
Why: a part needs hand work today, and the draft opens at the first green part.
How it works for you: you see one draft pull request per story; it opens when the last part is ticked. On the local route it is open from part A and only the merge waits.
What changes: each part is shipped, checked and reviewed in turn; the base branch gets the whole story or nothing.
Who: stories with 2+ `## Parts` rows.
Use case: a story too big for one review is split without losing the one merge.
Flow: spec yes makes `Part <letter>:` steps → each built part ships to the draft, CI and review → tick, next part → last tick: the draft opens, one merge (local route: review comes before the ship).
Who can do what: unchanged.
Created / changed: nothing new.
Ends / cleanup: the pull request ends with the merge.
Settings: `partLines`, default 150, 0 off, work profile (beside `partItems`).
Notifications: none.
Reuse: `partSteps` (`spec-parts.js`), `steps-ship.js` `openPart` (grows into `partState`), `shipParts`, `openPart`, `opens-green.js` `open`, `auto-next.startMerge`, `ready-check.js`.
Not included: `reads since` lines naming a part's files for the reviewers (a later step); part branches or PRs; a change to the merge gate, carry or overlap check; a refusal by size; parts for a shared spec (no steps there); the status word in `story status` and the dashboard while a part is open.
Open questions: should the story status view and the dashboard also stop saying "waiting merge" while a part is open (local route)? Recommended: later, the words start nothing.

## Use cases
- Wants to hear a story is big before the build → Spec value 4
- Wants each part checked and reviewed in turn → Spec value 2
- Wants one merge for the whole story → Spec value 3

## User journeys
First and daily:
- 1. A built, shipped, approved, ticked 2. B the same 3. one merge. → test: parts-rounds
Failure and recovery:
- 1. A ticked, B not built (B's tests may be committed) 2. `next` says build B, never tick B. → test: parts-rounds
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

One answer: where does a story with parts stand → `scripts/story/steps-ship.js`:`partState`; asked by next, next <id>, ship, opens-green, merge line, watch.

`partState(item, facts, { local, shipped })` → `{ state, part, step }`, or null (no part step, or nothing built or ticked yet). First row that holds:

| State | When |
|---|---|
| open and merge | no part step is open |
| build part X | no `built` fact names part X (a story whose `built` facts name no part: none exists) after X opened (rule A) |
| review part X | no `approved` fact after that `built` at a commit that is or holds it; on the GitHub route only once shipped |
| ship part X | not shipped at that `built`; on the local route only once approved |
| tick part X | shipped and approved |

X is the first open part step; a dropped, moved or parked step is not open. A `built` line names the first open part (`part=X`; another or none is refused). The head is not asked: a test commit or a base merge changes no state. One exception: a story whose `built` facts name no part is approved by one `approved` fact at the branch head. `story tick` refuses a part step unless X is that step and its state is tick; the owner's own tick on the dashboard is free.

| Rule (`steps-ship.js`) | Says |
|---|---|
| A: when part X opened | latest of its step's `addedAt`, `openedAt` (set on a move too) and, if `built` facts name parts, the earlier parts' `doneAt`; a `built` counts only when later; an unreadable time lets none count, a missing one is skipped |
| B: which yes counts (`sinceBuilt`) | with a part open: only a yes after the last `built`, for every reader of the current state |

**Files and callers**, part A:

| Who asks | Where | Change |
|---|---|---|
| all | `scripts/story/steps-ship.js` | `partState` replaces `openPart` for the askers below; `openPart` stays for `scripts/lanes/check-github.js:19` (the `partsOpen` field of its run row), unchanged; `shipMore` sets `story.part` (the `openPart: false` default in `open-steps.js` goes); a part no longer makes `built-open` |
| next, watch | `scripts/story/workflow-map-events.js` `rowsOf` | build: the build row only (no `shipped`, `run-missing`, `approved`); tick: the tick row in place of `approved`; ship, review: `approved` only where the local route still ships |
| next, watch | `scripts/story/steps-plan.js` line 154, `steps-merge.js` `textOf` | the two part texts; "a part still open" goes |
| next, next <id>, merge line | `scripts/story/next.js` `main`, `askedOf` | build, tick: the part text, no `next:` or `run:`; ship, review: never `waiting-merge` |
| ship | `scripts/ship/auto-ship.js` `decide` | no skip for an open part; ship X adds `--part X` |
| opens-green | `scripts/ship/opens-green.js` `open`, `readSaved` | story found by `link.branch` = the PR's head branch (the first ship has no `pr` fact yet); any state but open and merge stays draft, with `waits: true` |
| last tick | `scripts/story/checklist.js` `mark` | the tick that closes the last part calls `opens-green.readSaved`, then `auto-next.startMerge` |
| watch | `scripts/story/watch-results.js` | a part no longer makes the head `held` |

Part B:

| Where | Change |
|---|---|
| `scripts/story/ready-check.js` `check`, `splitLine` | size notice; the line estimate is checked outside `if (limit)` |
| `scripts/lib/config-work.js` | `partLines`: a default and a key type |
| `scripts/story/workflow-map-steps.js:14` | `partLines` beside `partItems` |
| `scripts/story/cli-cards.js` `card save` | the split proposal names parts, not `story add` |
| `skills/orchestrate/plan.md`, `notice.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `card-reviewer.md`, `rules/feature-spec.md` | the texts in Contract |

**Gone or changed**: gone `suggest: split into part PRs` (B), `story add` lines at card save (B); changed auto-ship's `a part of the story is still open` (A).
**Old tests**:

| Test file | Do | What | Part |
|---|---|---|---|
| `test/ship/stopped-ship.test.js` | update | an open part ships | A |
| `test/unit/workflow-map-events.test.js:34` | update | a part no longer makes `built-open` | A |
| `test/story/one-pr-per-story.test.js:87-98,119-123` | update | 9 items in 3 rows: no suggestion; `split into parts` elsewhere | B |
| `test/unit/work-profiles.test.js:45-56` | update | whole profiles gain `partLines` | B |
| `test/unit/ready-sets-rules.test.js:36,86-94` | update | `partLines` listed under "technical" | B |
| `test/story/night-sized.test.js` | update | parts proposal | B |

**Lanes**: by file; a new test file joins its lane.
**Build items**: 8, about 90 code lines (estimate)
**In flight**: #1408, #1078 declare `ship.js`; #1406 (PR 737) edits other files. #1288 and #1424 are on main.

## Alternatives and non-goals
- A pull request per part: the owner said no.
- Refuse by size: the finding shows a link, not a cause.

Spike: one function against a patch in each row, 5 synthetic cases: the function gave 5 of 5; the patch (read only) repeats the part test for six askers. Wiring not tried.

## Design probe
Uncovered: a shared spec's parts: Not included.
General form: the part steps.
Wins: parts use today's path.
Cost: one CI run and review per part.
Changeability: `partLines` is data.
Loop: the yes opens part steps; a tick closes each, the last one starts the merge; `next` names an open one.

## Rollout
`partLines` is a default in code, no migration step (as `partItems`). Revert undoes all.

## Contract

**Already true** (read, not tried):

| Need | Where |
|---|---|
| No merge while a part step is open | `review-refusal.js` `lines` |
| Ship reuses the open PR | `ship.js` `find` |
| Draft only on the GitHub route; the local PR is not a draft | `ship.js` `opensGreen` |
| Required check runs on a draft per push | `trickster-ci.yml` `synchronize`; other workflows not checked |
| Approval at the head or carried | `approval-carry.js`, unchanged |

**Size notice**

| When | Exact text |
|---|---|
| `spec-ready <id>` before the yes: estimate over `partLines`, under 2 rows (a warning) | `about <n> code lines, over <limit>: propose parts, one "## Parts" row per part` |
| After the yes (`splitLine`), `Split: suggested, <why>` line | `suggest: split into parts (<why>)` |
| After the yes, over 8 items and under 2 rows | `suggest: split into parts (<n> build items, over 8)` |
| `card save`, over 4 code files, no part steps | `#<id> is too big for a night: <n> code files, at most 4 fit; split it into parts: one "## Parts" row per part in its spec, then trickster story spec-ready <id> --agreed` |

The estimate `<n>` is read only from `about <n> code lines` on the `**Build items**` line.

**Part texts**

| State | Exact text |
|---|---|
| tick part X | `part approved: tick it (trickster story tick <id>.<step> <head sha9>)` |
| build part X | `part done: build Part <letter> (save its card, then start the builder)` |
| any but open and merge, draft held | `PR <n> stays a draft: Part <letter> is open` |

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
  7. A ticked with the commit that holds the work, not the head (green and approved one commit later) → `next <id>` says build Part B, never names step 2
  8. GitHub route, A ticked, one commit of B's tests, no new `built` → `next` and `next <id>` say build Part B; no `Start trickster:card-reviewer`, no `trickster ship`
  9. Local route, A approved, no ship row → no tick text, auto-ship runs `--part A`; after a green ship, PR not a draft → tick text, no `trickster merge`
  10. GitHub route, autoMerge off, B approved and green, draft → the tick of B runs one `gh pr ready`, no merge starts, `next <id>` names the merge
First ship (`test/ship/opens-green.test.js`): A and B open, branch linked, no `link.pr`, a green GitHub check row at the head → `ship --part A` leaves `isDraft` true, no `gh pr ready`.
Rules (`test/story/ready-check.test.js`): `about 151 code lines` warns, also with `partItems: 0`; 150, two rows, no estimate, an estimate off the `**Build items**` line or `partLines: 0` do not.
Rules (`test/unit/workflow-map-events.test.js`): the rows per part state, local and GitHub.
Test files: `test/story/big-story-parts.test.js`, `test/ship/opens-green.test.js`, `test/story/ready-check.test.js`, `test/unit/workflow-map-events.test.js`, those under Old tests

## Critique
Critic: spec-reviewer 27-12 at fa36231a, 6 findings
- 1: the `approved` text splits on the part step ticked at this head → Spec value 2
- 2: the last tick starts the merge → Spec value 3
- 3: `askedOf`, `steps-merge.js` and the unit test added to part A → Spec value 3
- 4: declined: the base-merge row is dropped, it could cost a second CI run per part
- 5: smaller version: `reads since` lines are a later step; the draft change stays (under 10 lines)
- 6: tests per part as text now; a gate (a `tests-written` fact newer than the last ticked part, risky route) is a later option
Critic: spec-reviewer 27-12 at 52a19efb4, 6 findings
- 1: ticked = a `doneAt` later than the latest `built` fact, never the step's commit → Spec value 2
- 2: from A's tick to B's `built` fact the story says build B, whatever the head → Spec value 2
- 3: local route: PR open from part A, only the merge waits; review before ship; `next.js` `main` added → Spec value 3
- 4: `open` finds the story by branch and says why it holds; the last tick opens the draft, also with autoMerge off → Spec value 3
- 5: the count form of the split hint only under 2 part rows → Spec value 4
- 6: Touches and Old tests gain the profile-setting places; no migration step; the estimate's line named → Spec value 4
Owner: recommended answers, unattended 27-12, values 1c5d8861, main 50da02319
Checked: 27-12 at main a05307caa, #1288 and #1401 change no behaviour of this spec; line places hold; check-github.js added as an openPart caller

## Status
Done: spec, critique, builder's read. Built: parts A and B; the two `rules/feature-spec.md` lines of the Contract are written by #1425. Replaces "one card review, one security review" (`one-pr-per-story.md`).
Tried by the critic (temp project): A built and ticked, B open: `card save`, `can-start --as builder` and `card brief` for B exit 0, normal and risky route. Not tried: a real agent start through the hook, a GitHub run.
Taken: auto-ship ships the parts; `partLines` is a setting; security reads its whole list on the last part.
A part's card review gets its commits from the brief, written by the main conversation; printing them in `next` is the later step.
Tests first: the branch's `Tests first:` commit of 27-12 (parts A and B).

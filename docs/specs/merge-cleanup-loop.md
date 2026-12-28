<!-- template: spec v4 -->
# A merge leaves nothing behind (story #1351)

Feature: what a merge could not clean up is cleaned up later, and no hand-off is lost doing it.
Goal: finished work stops piling up as folders and branches.
Concepts: problem resource leak (orphaned branches and worktrees), stale lock, data loss; implementation retry record, garbage collection; code the cleanup verdict (`judge`, `scripts/story/worktree-rule.js`)
What it is: the cleanup after a merge, finished for the cases that stay behind today.
Why: folders and branches pile up, and removing a folder can delete the only copy of an agent's report.
How it works for you: nothing to do; what a merge could not remove goes at a later sweep, and reports are moved to the main folder first.
What changes: from the next merges on; the old pile and the story branches wait for your yes (part B).
Who: the owner (PC and GitHub stay small); agents (the merge and `trickster cleanup` do it).
Use case: a merged story's folder and local branch stay for good.

Flow:
1. A PR merges, `trickster merge` cleans its story → each hand-off prints `Moved <file> to <path>`, then `Cleaned up #<id>: …`.
2. Something is in the way (a listed agent, an open session, a file in use) → `Kept #<id>: … (<why>)`, and the merge is recorded.
3. A later sweep, the reason gone → the recorded story's folder and branches go.

Who can do what: as today: the merge and the main conversation run the cleanup; nobody removes unmerged or uncommitted work through it.
Created / changed: `<state>/cleanup-kept.json` at a merge; hand-offs moved to the main checkout; folders and branches removed.
Ends / cleanup: a record goes when its story's folder and branches are gone (`cleanup: local`: the GitHub branch does not count).
Settings: none new; `work.profiles.<name>.cleanup` as today (`off`: no record either).
Notifications: the existing merge and sweep lines.
Reuse: extends `judge` and `judgeTree` (`worktree-rule.js`), `afterMerge` and `carryOut` (`worktree-do.js`), `stories` (`cleanup.js`), `dropFolder` and `takeHandoffs` (`worktrees.js`), `withLock` and `writeJson` (`scripts/lib/artifacts.js`). Record file: new, none exists.
Not included: part B; a branch no story links; a branch whose story now links another PR; the empty folder a held file leaves (`w1317`); the pre-push guard.

Open questions (all part B, nothing in part A waits for them):

| # | Question | Recommended |
|---|---|---|
| 1 | Should trickster stop opening story branches? This reverses your decision of 01-12 ("automatic by rule"). | Yes: nothing uses them |
| 2 | Remove the old backlog (84 branches, 72 folders) from one shown list on one yes? | Yes |
| 3 | Delete the 23 story branches from one shown list on one yes? | Yes |

## Use cases

- The owner wants an agent's report kept when its folder is removed → Spec value 1
- The owner wants a folder kept for a passing reason to go later → Spec value 2
- The owner wants the old pile left alone until they saw the list → Spec value 3
- The owner wants a folder gone whose creation was killed and left git's lock → Spec value 4
- The owner wants a lock that a person or program set to stay → Spec value 4
- The owner wants the story branches gone from GitHub → Not included

## User journeys

First and daily:
- 1. a PR merges 2. hand-offs move to the main folder 3. folder and branches go → test: handoffs-kept
Failure and recovery:
- 1. the merge keeps a folder for a listed agent 2. the agent goes 3. the next sweep removes it → test: sweep-retries
- 1. a hand-off cannot be moved 2. the folder stays with that reason → test: handoffs-kept
Another person or machine:
- 1. another clone's or a teammate's branch 2. no record here, untouched → test: sweep-retries
Leaving and off:
- 1. `cleanup` is `off` 2. a merge removes nothing and records nothing → test: sweep-retries

## Evidence (at origin/main 62ef7232)

| Claim | State | Proof |
|---|---|---|
| Version commit reads as "local branch moved" | Happens | 77 of the 84 branches behind the merged head are exactly one `Version` commit behind (PR 677: `w1346` at `62ec0361`, head `7048bfcf`) |
| Root cause | | The merge accepts that commit through `from` (`worktree-rule.js:153`); the sweep does not know `from`, so a folder kept at the merge never goes. Which passing reason hit the 77: not in the logs |
| A locked worktree stays | Happens | `w1326`: `locked initializing` since 24-12. A killed `git worktree add` leaves that lock (reproduced). What killed this one: not known |
| Story branches stay on GitHub | Happens (part B) | All 23 still at the sha they were opened with, all in main; no PR ever had one as base |
| A merge cleans its own worktree and branches | Solved | PRs 684, 686 |
| Removing a story folder loses hand-offs | Happens | `carryOut` and `remove` call `removeFolder`, not `dropFolder`. Critic's count: 28 folders hold 99 hand-offs found nowhere else |

## Spec values

1. **Hand-offs are never lost.** The merge, the sweep and `worktree remove` take a story folder out through `dropFolder`: hand-offs move to the main folder first, never over one. When the move fails, the folder and its local branch stay with that reason.
   - Moved are the default `.trickster/handoffs`, every profile's `handoffDir` and `handoff` at the top of the folder, each into the main folder's current hand-off folder. Their names are matched in any letter case.
   - A hand-off that changed or appeared while it was moved keeps the folder.
2. **A merge that keeps something is retried.** `afterMerge` writes `{ story, pr, head, from }` to `<state>/cleanup-kept.json` before it cleans, and removes it when nothing is left, so a crash leaves the record.
   - A record goes when its story no longer links its PR, or nothing of the story is left, also when the PR reads as not merged.
   - A record that cannot be read stops the cleanup; the line names `<state>/cleanup-kept.json` and says it may be deleted.
   - The sweep judges a recorded story with the merge's own allowance: the local branch may be at `head` or `from`, only while GitHub's merged head is `head`.
   - The sweep's 2-hour wait stays on: `judge` gets `wait` as its own argument (today `wait: !merged`).
3. **No record, no change.** A story without a record is judged as today, so the old backlog cannot go by itself. One exception: a folder whose only obstacle is a stale lock (value 4).
4. **Stale lock and stopped git.**
   - A story folder that is a link, or not a worktree of this repository by its own `.git` file, stays.
   - A lock is stale only when its reason is exactly `initializing` and its `locked` file is over 1 hour old. It is unlocked right before the removal, after every other check, for a loose folder also after "a commit no branch has".
   - Every other lock stays: `it is locked: <reason>`.
   - `git worktree add` (also the review copy) and `git worktree remove` get 10 minutes, not 20 s.
   - A folder whose only changes are deleted files stays: `only deleted files in it (a removal or checkout stopped halfway): restore or delete it by hand`.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | what a merge leaves from now on: hand-offs, record and retry, stale lock, time limits | 4 |

## Touches

**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/worktree-rule.js` | `wait` argument, stale lock, deleted count | `cleanup.js`, `cleanup-kinds.js`, `daily.js`, `worktree-do.js`, `worktrees.js` |
| `scripts/story/worktree-do.js` | `dropFolder` and `takeHandoffs` move here (no require cycle), record, unlock, time limit | `merge.js`, `train.js`, `train-github.js`, `cleanup.js`, `worktrees.js` |
| `scripts/story/cleanup.js` | reads and drops records, prints moved hand-offs | `bin/trickster.js`, `orchestrate.js` |
| `scripts/story/worktrees.js` | `remove` through `dropFolder`, time limit | `bin/trickster.js`, `cleanup.js` |

**Gone or changed**: changed `removeFolder` (A).

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/ship/own-cleanup-keeps.test.js`, `own-cleanup-remove.test.js`, `own-cleanup-github.test.js` | keep | a later commit still reads "moved since the merge" | A |
| `test/ship/own-cleanup-sweep-below.test.js` | keep | a lock stays with its reason | A |

**Lanes**: those the files select.
**Build items**: 4.
**In flight**: PRs 687 and 688 touch none of these files (critic).
**Docs**: `docs/specs/own-cleanup.md` values 2 and 3, `skills/worktree/SKILL.md`, `skills/project-cleanup/SKILL.md`.

## Later: part B, waits for open questions 1-3

Part B, on the owner's yes:

| Item | What | Condition |
|---|---|---|
| Stop opening story branches | `open` returns nothing unless the owner typed `on` | must not change only `storyBranchOf`: `ruleOf` keeps the frozen rule, and a reopened story would be refused as "missing" |
| Old backlog | one shown list, one yes; needs "any ancestor of the merged head" for that run | value 1 of this spec merged first |
| 23 story branches | one shown list, one yes (story-branches G16), GitHub refs API, others listed with reason | head in the base and equal to the sha in the `story-branch` fact |

## Alternatives and non-goals

| Option | Result |
|---|---|
| Record what the merge kept | chosen: same allowance as the merge, only later |
| Any ancestor of the merged head may go | not in part A: widens own-cleanup value 3, and frees the backlog by itself |
| Delete story branches from the sweep | not in part A: breaks G16's yes |
| Loosen the pre-push guard | no: fixed by the owner |

## Design probe

Uncovered: a merge whose cleanup never started (killed before it, or merged on GitHub) leaves no record; a merge run again after its Version commit records that commit as `from`. Both: Not included (part B's list shows them).
General form: what a step could not finish is written down with what it needs, and the sweep finishes it.
Wins: the main source of kept folders closes; hand-offs survive every removal.
Cost: one small file; the same GitHub calls per story as today.
Changeability: what may go stays in `worktree-rule.js`.
Loop: a merge opens a record; the merge or a later sweep closes it; an open one shows as a `kept` line with its reason.

## Rollout

- A new optional state file; an older pinned copy ignores it, so no migration.
- Until part A is merged, do not run `trickster cleanup` or reach the line: today's rules already remove 8 folders (critic's dry run) with their hand-offs.
- Undo: delete `cleanup-kept.json`, and the sweep is as before.

## Contract

| Item | Change |
|---|---|
| Merge output | `Moved <file> to <path>` lines for story folders too |
| `Kept #<id>` and sweep reasons | new: the deleted-files reason, a failed hand-off move |
| `trickster cleanup`, `worktree add/remove`, the knob | flags unchanged |

## Test plan

Journey handoffs-kept (`test/ship/merge-cleanup-loop.test.js`):
  1. A story folder with a hand-off merges → hand-off in the main folder, folder gone; the same through the sweep and `worktree remove`; a report in another profile's git-ignored folder is moved too.
  2. Refused: the hand-off cannot be moved → folder, hand-off and local branch stay, with the reason.

Journey sweep-retries (same file):
  1. Kept at the merge for a listed agent, local branch one behind → agent goes → next sweep removes folder and branches, record gone.
  2. The same without a record → goes, its tip being in the base ([tidy-once](tidy-once.md)); a tip that is not stays `local branch moved since the merge`.
  3. A file changed within 2 hours, a later commit, `--dry-run` → nothing removed; `off` → no record.
  4. Lock `initializing` 2 hours old, clean folder → removed; 1 minute old, another reason, or a changed file → stays; no record and one commit behind → goes ([tidy-once](tidy-once.md)).
  5. A folder with only deleted files → stays with its reason.

Rules (unit tests): stale lock (reason, age, unreadable file); deleted-only status.
Test files: `test/ship/merge-cleanup-loop.test.js`, `test/ship/merge-cleanup-loop-lock.test.js`

## Critique

Critic: spec-reviewer 26-12 at 2abf9c8a, 8 findings

- 1: Story folders are deleted with hand-offs found nowhere else → Spec value 1
- 2: Nothing holds the first run after the fix → Spec values 2 and 3; declined: a rule number in `cleanup-ran.json`, since part A widens nothing
- 3: Stop opening story branches, drop the delete code → delete code dropped; owner: open question 1
- 4: The delete broke G16 and allowed a head outside the base → delete code dropped; part B needs the base, the recorded sha and the yes
- 5: The cause is narrower: the sweep does not know `from` → Spec value 2
- 6: The merge cleans up before the story is done → declined: moot, part A has no story branch value
- 7: The lock fix covers half the interrupted cases → Spec value 4
- 8: Printing every GitHub branch changes own-cleanup value 4 → declined: moot, that value is dropped

Critic: spec-reviewer 26-12 at 203538fd, 2 findings

- 1: Value 4 contradicts "no record, no change" → Spec value 3 names the exception
- 2: Only the current profile's hand-off folder is moved → Spec value 1
Owner: recommended answers, unattended 26-12, values bdc3881c, main 62ef7232b

## Status

Part A is built; the tests-first cases and the extra relative-folder regression cover the merge, sweep and explicit removal in temporary repositories. Part B still waits for the owner.

| Check | State |
|---|---|
| Hand-offs, retry records, stale locks, deleted files and time limits | Verified with the fake GitHub service and real git in temporary repositories |
| Docs | own-cleanup values 2 and 3, worktree and project-cleanup skills updated |
| Review round 1 | Letter case, stale records, late hand-offs, linked or foreign folders and the record's name covered; a merge makes at most 9 more git starts than with the knob off |
| Offline audit | Nine existing findings outside the changed files; no increased smells or import cycles |
| Real checkout and lane runner | Real-checkout cleanup deliberately unrun; the runner's lane approval is missing in this clone, so Node runs the tests directly |

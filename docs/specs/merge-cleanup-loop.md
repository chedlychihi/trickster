<!-- template: spec v4 -->
# A merge leaves nothing behind (story #1351)

Feature: after a merge, the finished work's folder and branches go, on the PC and on GitHub.
Goal: finished work stops piling up as folders and branches that nobody can remove.
Concepts: problem resource leak (orphaned branches and worktrees), stale lock; implementation garbage collection, fast-forward ancestry check, compare-and-swap delete; code the cleanup verdict (`judge`, `scripts/story/worktree-rule.js`)
Who: the owner (PC and GitHub stay small); agents (the merge and `trickster cleanup` do it).
Use case: a merged story's folder and branches stay for good.

Flow:
1. A PR merges, `trickster merge` cleans its story → `Cleaned up #<id>: worktree, branch, GitHub branch, story branch`.
2. The sweep (`trickster cleanup`) takes what a merge missed → one line per kind; every GitHub branch it keeps is listed with its reason.

Who can do what: as today: the main conversation and the merge run the cleanup; nobody removes unmerged or uncommitted work through it.
Created / changed: branches and folders removed; `link.storyBranch` removed from a story whose story branch was deleted.
Ends / cleanup: this is the cleanup.
Settings: none new; `work.profiles.<name>.cleanup` (on | local | off) covers the story branch too.
Notifications: the existing merge and sweep lines.
Reuse: extends `judge` and `judgeTree` (`worktree-rule.js`), `carryOut` and `lines` (`worktree-do.js`), `stories` (`cleanup.js`), `add` (`worktrees.js`). Story branch delete: new, none exists (`scripts/story/`).
Not included:
- A branch no story links (1 today: `feature/spec-concepts-line`, PR 681 merged).
- A branch whose story now links another PR (10 local, "does not match").
- The empty folder left when another program holds a file during removal (`w1317`, seen tonight).
- Dropped stories' story branches (`docs/specs/story-branches.md` value 5, not built).
- The pre-push guard: unchanged.

Open questions (each with a recommendation):
1. A story branch never has a PR of its own (no PR ever had one as its base). Does "its pull request" mean the story's linked PR? Recommended: yes, and only when the story is done. Else none of the 23 may be deleted.
2. Story branches are still opened (`card brief`), but parts 2-4 that would use them are not built. Recommended: keep opening them here, since this cleanup removes them; decide on parts 2-4 apart.
3. The one run on the 23 and the first run after the fix (about 84 more branches, 76 folders). Recommended: the main conversation shows `trickster cleanup --dry-run`, then runs it on your yes.

## Use cases

- The owner wants a merged story's folder and local branch gone when GitHub added the version commit → Spec value 1
- The owner wants a folder gone whose creation was killed and left git's lock → Spec value 2
- The owner wants a lock that a person or program set to stay → Spec value 2
- The owner wants a done story's story branch gone from GitHub → Spec value 3
- The owner wants to know why a GitHub branch stayed → Spec value 4

## User journeys

First and daily:
- 1. a PR merges with a version commit 2. folder, local branch, GitHub branch and story branch go → test: merge-leaves-nothing
Failure and recovery:
- 1. a merge's cleanup did not run 2. the next sweep removes the same things → test: sweep-catches-up
- 1. GitHub refuses the delete or the branch moved 2. it stays, listed with the reason → test: story-branch-kept
Another person or machine:
- 1. another clone's or a teammate's branch 2. listed or untouched, never deleted → test: story-branch-kept
Leaving and off:
- 1. `cleanup` is `local` or `off` 2. no GitHub branch is deleted by a merge → test: story-branch-kept

## Evidence (at origin/main 62ef7232)

| Claim | Still happens? | Proof |
|---|---|---|
| Version commit counts as "local branch moved" | Yes, in the sweep and after a merge whose cleanup did not finish | PR 677: head `7048bfcf` is `Version 0.1.4-dev.480`; local branch and `w1346` still at its parent `62ec0361`. `judge` without `merged` accepts only the exact head. Today: 92 local branches kept this way; 84 are behind the merged head |
| A locked worktree stays | Yes | `w1326`: `locked initializing` since 24-12 23:43, story done, PR 673 merged, `git status` clean. Reproduced: `git worktree add` killed by a 1.2 s timeout leaves that lock; `worktrees.js` gives the add 20 s. What killed this one: not known |
| Merged story branches stay on GitHub | Yes | All 23 listed still on origin, all heads in main. Each is `link.storyBranch` of a done story with a merged PR. `judge` reads only `link.branch` |
| Merge of one story cleans its own branches | Solved | "Cleaned up #<id>: worktree, branch, GitHub branch" (PRs 684, 686) |

## Spec values

1. **Behind the merged head.** A local branch may go when its tip is the merged PR's head or an ancestor of it (and in the base, as today). This replaces "the tip is the head" and `merged.from`. Any other tip, or one that cannot be compared: `local branch moved since the merge`, as today. The GitHub rule for `link.branch` is unchanged.
2. **Stale lock.** A worktree lock is stale only when its reason is exactly `initializing` and its `locked` file is older than 1 hour. A stale lock is unlocked right before the removal, and only when every other check of the folder passes. Every other lock stays: `it is locked: <reason>`. `trickster worktree add` (also the review copy) gives `git worktree add` 10 minutes, not 20 s.
3. **Story branch.** The GitHub branch `link.storyBranch` is deleted, by merge and sweep, only when all hold:
   - it starts `story/`, is not protected, and this clone recorded its `story-branch` fact;
   - the story is done and its linked PR is merged on GitHub;
   - no open PR has it as base or head;
   - its head is that PR's head or lies in the freshly fetched base.
   It is deleted by GitHub's GraphQL `updateRefs` with `beforeOid` = the head read, so a moved branch is refused (not tried). No `git push`, no plain REST delete. Then `link.storyBranch` leaves the story, so a reopened story opens a new one instead of refusing with "missing". A link whose branch is already gone is removed the same way.
4. **Listed with a reason.** The sweep reads `story/*` from origin (`ls-remote`), not from the tracking refs. It prints every kept GitHub branch and story branch with its reason, past the 5-line limit; other kinds keep the limit. A `story/*` branch no story in this clone links: `no story of this clone has it`.

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1, one PR | nothing left after a merge | 4: values 1, 2, 3, 4 |

## Touches

**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/worktree-rule.js` | values 1, 2; story branch verdict | `cleanup.js`, `cleanup-kinds.js`, `daily.js`, `worktree-do.js`, `worktrees.js` |
| `scripts/story/worktree-do.js` | unlock, delete, lines | `merge.js`, `train.js`, `train-github.js`, `cleanup.js`, `worktrees.js` |
| `scripts/story/cleanup.js` | story branches, full GitHub list | `bin/trickster.js`, `orchestrate.js` |
| `scripts/story/worktrees.js` | timeout; `remove` passes a stale lock | `bin/trickster.js`, `cleanup.js` |
| `scripts/ship/merge.js`, `train.js`, `train-github.js` | only if `from` is dropped from the call | `bin/trickster.js` |

**Gone or changed**: gone `merged.from` (value 1); changed `kept` lines of the sweep (value 4).

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/ship/own-cleanup-keeps.test.js`, `own-cleanup-remove.test.js`, `own-cleanup-github.test.js` | keep | a later commit still reads "moved since the merge" | 1 |
| `test/ship/own-cleanup-sweep-below.test.js` | keep | a lock stays with its reason | 1 |
| `test/ship/own-cleanup-sweep-keeps.test.js` | update if red | GitHub lines past the limit | 1 |

**Lanes**: those the files select.
**Build items**: 4.
**In flight**: open PRs 682, 687, 688; overlap with these files not checked.
**Docs**: `docs/specs/own-cleanup.md` value 3, `docs/specs/story-branches.md` value 11, `story-branches-gates.md` G16 (its "owner's yes" no longer holds for a done story), `skills/project-cleanup/SKILL.md`, `skills/worktree/SKILL.md`.

## Alternatives and non-goals

| Option | Result |
|---|---|
| Extend the sweep and merge cleanup | chosen: one rule, two callers |
| A new command for story branches | no: a second rule to keep in step |
| Loosen the pre-push guard for deletes | no: fixed by the owner |
| Stop opening story branches | open question 2; alone it leaves the 23 |
| GitHub's "delete branches after merge" | no: no story branch has a merge of its own |

## Design probe

Uncovered: branches outside stories: Not included.
General form: one verdict per branch with `go` or a reason; a new kind of leftover adds one verdict.
Wins: about 100 branches and 77 folders go without hand work; later merges leave none.
Cost: one more `ls-remote` per sweep, one GraphQL call per story branch; the sweep already takes over 3 minutes here.
Changeability: what may go is in `worktree-rule.js` only.
Loop: a merge opens it; the merge's cleanup closes it, else the next sweep; an open one shows as a `kept` line with its reason.

## Rollout

- No config or state format change; no migration. An older pinned copy ignores a missing `link.storyBranch`.
- The sweep in this clone already runs by itself, so the first one after the update removes the backlog. Run `--dry-run` first (open question 3).
- Undo: a deleted branch's commits are in main; `git branch <name> <sha>` from the `story-branch` fact.

## Contract

| Item | Change |
|---|---|
| `Cleaned up #<id>: …` | may name `story branch` |
| Sweep's `GitHub branches` line | counts story branches; all its `kept` lines print |
| `local branch moved since the merge` | only for a branch with commits outside the merged head |
| `trickster cleanup`, `worktree add/remove`, the knob | unchanged |

## Test plan

Journey merge-leaves-nothing (`test/ship/merge-cleanup-loop.test.js`):
  1. A story with a story branch merges through a version commit → folder, local branch, GitHub branch, story branch gone; `link.storyBranch` removed; the next brief of a reopened story opens a new one.

Journey sweep-catches-up (same file):
  1. Local branch one and two commits behind the merged head → sweep removes folder and branch.
  2. Lock `initializing`, 2 hours old, clean folder → removed; `remove` does the same.
  3. Refused: lock `initializing` 1 minute old; a lock with another reason; a stale lock with a changed file → each stays with its reason.

Journey story-branch-kept (same file, fake gh with `updateRefs`):
  1. Story not done; PR not merged; head outside the base; an open PR on it; no `story-branch` fact; no story of this clone → each kept and named; more than 5 all print.
  2. Race: the head moves between read and delete → refused by `beforeOid`, kept.
  3. `local` and `off` → no story branch deleted by a merge; `--dry-run` deletes nothing.

Rules (unit tests): stale lock (reason, age, unreadable file); tip behind, ahead, diverged, unknown head.
First real run: `trickster cleanup --dry-run` here; its GitHub lines compared with the 23.
Test files: `test/ship/merge-cleanup-loop.test.js`

## Status

Drafted. Next: critic (security route, it deletes), then the owner's answers. Not tried: `updateRefs` against GitHub; whether a story is already done when its merge cleans up (journey 1 decides).

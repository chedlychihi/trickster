<!-- template: spec v4 -->
# Merging touches only its own work (#1512, #1226, #1231, #1232, #1319)

Feature: merging touches only its own work
Goal: A merge never acts on a pull request, branch or version that no story of this clone recorded.
Concepts: problem confused deputy; implementation optimistic concurrency (expected head); code `linkedStory`, merge queue entry
What it is: One rule for which pull request, branch and version a merge may touch.
Why: A name can hand a story someone else's pull request, an old queued merge still runs, and unlinked ones merge unreviewed.
How it works for you: Your own work merges as before. A pull request without a story gets one, then your usual gates.
What changes: No merge of unrecorded work, no push into another person's branch.
Who: everyone who merges, daily.
Use case: a user merges a pull request no story recorded.
Flow:
  1. User runs `trickster merge 7`, no story records PR 7 → one line names the story made for it.
  2. Reviews on → the merge stops and names the missing review; reviews off → it merges.
Who can do what: unchanged.
Created / changed: one story per such PR; the PR as open in the saved view; the head in a queue entry.
Ends / cleanup: the story is Done at the merge.
Settings: none
Notifications: unchanged.
Reuse: `story.js:fixStory`, `ship.js:211-212` (the view write), `behind-ok.js:ownerMerges`, `merge-queue.js:add`
Not included: a new option or switch; an age limit on queued merges.
Open questions: none

## Use cases

- A user wants a merge to touch only what the story recorded -> Spec value 1
- A user wants an outside PR merged without a command first -> Spec value 2
- A teammate wants nobody to push into their branch -> Spec value 3

## User journeys

First and daily:
- 1. Ship, review, merge a story's PR -> test: own
Failure and recovery:
- 1. Queue a merge 2. Branch changes 3. The queued run refuses -> test: queue
Another person or machine:
- 1. Merge a PR without a story 2. Review 3. Merge -> test: made
- 1. A teammate's PR is behind 2. The merge names who updates it -> test: theirs
Leaving and off: none: there is no switch to turn off

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Own story: `linkedStory` with a PR number takes the story whose `link.pr` it is; else the one whose `link.branch` is the head branch, when the PR is from this repository and the story records no other PR (a specs-only PR does not count) | 1 |
| B | No story: the merge makes one and saves the PR as open; the `!story` texts go | 1 |
| C | Pushes (base and Version commit) and branch removal (after a merge and in the sweep): only when the PR's author is the login `gh` is signed in with; else the branch stays and one line says why | 1 |
| D | Queue: the entry keeps `head`; another head refuses before any push | 1 |
| E | Pick-up: `moveOwn` keeps a hand-named branch that holds no spec of the story | 1 |
| F | Test cost: first list the failing files, then fix the fixture setup | 1 |

- Merge and watcher (`factsOf`) find a PR's story by one function: the record, else the unfinished story on its branch (this repository only, never a fork: `isCrossRepository`) that records no PR. An unfinished story there that records another PR: merge refuses and names the way on; the watcher marks nothing by branch. A finished story that records no PR still holds its gates when no unfinished one is there (#1180).
- C: `ownerMerges` compares authors, not stories. `author` joins `PR_FIELDS`; the login is one `gh api user` call (as `doctor.js:16`), only before a push.

**The story made (B)**

| Question | Answer |
|---|---|
| When | the PR is read, open, into the right target and names no other story; before any gate or push |
| How | `addStory` inside `store.change`, as `fixStory`; the PR number is looked up again under that lock, so two merges make one story |
| Kind | `other`, always |
| Title | `PR #7 by <login>: <PR title>`, clipped. The PR title is data: cleaned as in `review-refusal.js:33`, never read for a kind or story number |
| Branch | the head branch when it is a local branch here and not protected; else `pull/7/head`, GitHub's own name, fetched to `refs/remotes/origin/pull/7/head` at each merge |
| Review | `next` already reads that ref; `review-gate.js:headOf` learns it, so a reviewer's start and verdict work without a local branch |

## Spec values

1. One rule for all four: a merge only touches the pull request, branch and exact version its story recorded; otherwise it stops and says why (an old queued request whose branch changed does not run and asks to merge again).
2. A pull request without a story does not block: `trickster merge` creates the story itself (exactly this pull request, branch and version, kind `other`), says so in one line and goes on. With reviews on, the missing review is named as the next step; with reviews off, it merges. Creating a story is never an approval.
3. Linking a teammate's pull request never lets trickster push into their branch: the merge stops and says who has to update it.

## Other projects

| Case | Rule |
|---|---|
| Teammate, fork, automation, outside contributor, release PR, docs-only PR | now gets a story too |
| Reviews off | merges; risky files, steering or docs-only text still ask a reader, and `--auto` an approval |
| PR that names another clone's story | holds: "belongs to another clone" stays |
| PR that names a story here which does not record it | refused: a made story would skip that story's gates |
| Repository publishing dev versions (`publishes`) | an automation's or teammate's PR is merged on GitHub, as a fork's today |

## Touches

**Files and callers**:

| File, function | Callers |
|---|---|
| `scripts/ship/story.js` `linkedStory`, `fixStory` | `merge.js`, `away-merge.js`, `ship.js`, `profile-gate.js`, `review-refusal.js`, `cheap-gates.js` |
| `scripts/ship/review-refusal.js` `reviews`, `scripts/lib/own-gates.js` `refusals` | `merge.js` |
| `scripts/hooks/review-gate.js` `headOf` | `atStart`, `agent-gates.js`, `built-gate.js`, `fact-check.js` |
| `scripts/ship/bring-in.js`, `behind-ok.js` `ownerMerges`, `dev-release.js` `versionCommit` | `merge.js` |
| `scripts/ship/merge-queue.js` `add`, `own-start.js` `seen` | `merge.js` |
| `scripts/story/watcher.js` `factsOf` | `tick`, `watcher-merge.js` |
| `scripts/story/shared-branch.js` `moveOwn` | `cli-cards.js` |

Area page `docs/features/ship-and-merge.md`: "No story", the behind-base table, "One merge at a time".

**Gone or changed**: gone `nobody reviewed this` (B); gone `needs a story` (B); changed `the branch's owner merges the base in` (C)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/first-review.test.js` | update | fork and automation PRs get a story and need the review | B |
| `test/merge/gates-read-profile.test.js` | update | the strict no-story text | B |
| `test/ship/behind-ok-merge.test.js` | update | new text; the refused PRs get another author | C |
| `test/merge/own-start.test.js` | update | a moved head refuses | D |

- 101 test files run a merge, 79 without a link (critic).
- Expected to fail: a no-story text, exact output or counts. For pushes `test/helpers/fake-gh.js` answers one login and author.
- Links go into the fixture setup, not `openPr`.

**Lanes**: those the files select
**Build items**: 6
**In flight**: #1228, #1433, #1078 declare `merge.js` or its folder; their open PRs edit none.

## Alternatives and non-goals

- Rejected: print a linking command (user); one PR, one story (a dead end); prefixes alone (teammates use `feature/` too).

## Design probe

Uncovered: a hand-written queue entry -> left: its `by` decides who asks (`merge.js:122`), every merge gate still runs
General form: `linkedStory` alone finds a PR's story; the PR's author alone says whose branch it is.
Wins: nothing to type.
Cost: part F.
Changeability: one function.
Loop: closed by the merge; a PR closed unmerged shows on the board

## Rollout

An old queue entry (no head) is refused once.

## Contract

| When | Text |
|---|---|
| Story made | `PR #7 had no story: made #30 for it (kind other)` |
| It names #12, which does not record it | `PR #7 names #12, which does not record it: trickster story set 12 --pr 7, or fix the title` |
| Behind, another author | `PR #7 is behind main (<why>) and alice/fix is alice's: alice updates it, then trickster merge 7` |
| Dev channel, another author | `PR #7: channel "dev" commits the version on alice/fix, which is alice's: merge it on GitHub`; before a story is made |
| Login unreadable | `PR #7: your GitHub login cannot be read (<why>), so nothing is pushed into alice/fix` |
| Queued run, head differs (a direct start with a moved head needs approvals at the new head, like any ask: `own-start.test.js`, row "a head moved before") | `PR #7 changed since this merge was asked (abc1234, now def5678): nothing merged; run trickster merge 7 again` |
| Entry held by another caller | `PR #7 is already queued by <caller> at abc1234: your ask changed nothing` |

- Queue: the same caller at a new head updates the entry's head. Head unreadable: not queued, error shown.
- The prefix filter of `bring-in.js` stays, plus `claude/`; protected branches and forks are never pushed to.
- Approvals, red main and `--auto` stay. Tests first is not asked of an unlinked PR, as today.

## Test plan

Journey own (`test/merge/own-work.test.js`):
  1. A story's approved PR, behind cleanly or not -> merges.
  2. The user's own `claude/x` PR, behind with a shared file -> base merged in (fails today).
Journey made (`test/merge/own-work.test.js`):
  1. PR on `claude/x`, then a fork's PR, title "fix the cart", review `one` -> story of kind `other`, refused for the review only, nothing pushed (fails today).
  2. `next <id>` names the card-reviewer and the PR's head; `trickster verdict` records the approval (the test writes none) -> merges.
  3. Review `none` -> merges at once; `--auto` -> refused.
  4. Two merges at once -> one story.
  5. PR titled `a-1: x`, story #1 linked elsewhere -> refused, no story made (fails today: merges as #1).
Journey theirs (`test/merge/own-work.test.js`):
  1. Alice's linked PR on `feature/theirs`, behind with a shared file -> refused with her name, nothing pushed (fails today); login unreadable -> the same.
  2. The same on the dev channel -> no Version commit pushed (fails today).
Journey queue (`test/merge/own-work.test.js`):
  1. Queue, push a commit, run the queue -> refused (fails today); same head -> merges; no head -> refused. A direct start with a moved head is an agent's ask (`own-start.test.js`, row "a head moved before").
  2. Same caller asks again at the new head -> merges. Another caller -> told who holds it.
Rules (unit tests): `factsOf` leaves a story open when a fork's PR only carries its branch name; `moveOwn` keeps a hand-named branch (both fail today).
Test files: `test/merge/own-work.test.js`, and the four above

## Critique

Critic: spec-reviewer 28-12 at 4cb6d1b3d, 8 findings
- 1 `next` said "write the spec" → PR saved as open
- 2 one PR, one story → cut
- 3 second ask at a new head → Contract
- 4 push after linking → user: never → Spec value 3
- 5 who else has no story → user → Spec value 2
- 6 kind guessed from title words → always `other`
- 7 test cost → part F
- 8 Status wrong on dev → corrected, Part C
Owner: agreed 28-12, values 9d6168ce, main 745082c6c
## Status

- Built: parts A to F (#1512). A direct start by trickster whose head moved stays an agent's ask; the refusal for a changed head is the queued run's.
- Not tried: the clean-up on `pull/7/head`; the author GitHub gives a Claude app PR.
- tests first: 026efae7b; next: review; agreed by the user 28-12.

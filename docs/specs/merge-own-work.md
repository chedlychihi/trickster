<!-- template: spec v4 -->
# Merging touches only its own work (#1512, #1226, #1231, #1232, #1319)

Feature: merging touches only its own work
Goal: A merge never acts on a pull request, branch or version that no story of this clone recorded.
Concepts: problem confused deputy; implementation optimistic concurrency (expected head); code `linkedStory`, `samePr`, merge queue entry
What it is: One rule that says which pull request, branch and version a story's merge may touch.
Why: A title or branch name can hand a story someone else's pull request, a left-over queued merge runs later, and an unlinked pull request merges unreviewed.
How it works for you: Your own work merges as before. Anything else stops and names one command.
What changes: No merge of work no story recorded.
Who: everyone who merges, daily.
Use case: a user runs `trickster merge <pr>` for a pull request that is not the story's own.
Flow:
  1. User runs `trickster merge 7` in a terminal, no story records PR 7 → one refusal with the command that links it.
  2. User runs that command, then `trickster next <id>` → the reviewers the profile asks for; the merge then passes.
Who can do what: link a PR (`story add` or `story set`): whoever may run it today; merging on GitHub by hand stays with the user.
Created / changed: a queued entry also holds the PR head.
Ends / cleanup: unchanged.
Settings: none
Notifications: a refused queued merge tells the asking session, as today.
Reuse: see Parts.
Not included: a new option or switch; an age limit on queued merges; blocking merges on GitHub.
Open questions: below.

## Use cases

- A user wants a merge to touch only what the story recorded -> Spec value 1
- A user wants an unlinked PR reviewed before it merges -> Spec value 2

## User journeys

First and daily:
- 1. Ship, review, merge a story's PR -> test: own
Failure and recovery:
- 1. Merge an unlinked PR 2. Run the printed command 3. Review 4. Merge -> test: link
- 1. Queue a merge 2. Branch changes 3. The queued run refuses -> test: queue
Another person or machine:
- 1. A fork PR carries a story's branch name -> test: stranger
Leaving and off: none: there is no switch to turn off

## Parts

"Own" is answered by `linkedStory` (`scripts/ship/story.js`), asked with a PR number:

| Question | Answer |
|---|---|
| Which story | the one whose `link.pr` is this number; else the one whose `link.branch` is the head branch, when the PR is from this repository and the story records no other PR (a specs-only PR does not count) |
| Title or branch name | never picks a story; it only words the refusal. The existing refusal of a title naming another story stays |
| Version | a direct merge: the head judged, pinned by `--match-head-commit` (today). A queued one: the head read when it was asked |

Ship, profile and cheap-gate callers pass no PR number and stay as they are.

| Part | One concern | Build items |
|---|---|---|
| A | own story: `linkedStory` as above; the watcher (`factsOf`) asks the record first and reads `isCrossRepository` | 1 |
| B | no story: one refusal in `reviews` (`review-refusal.js`), replacing its whole `!story` block and the no-story line of `own-gates.js`; delete `ownerMerges` and the prefix filter of `bring-in.js` (the merge's gates run before every push) | 2 |
| C | queue: the entry keeps `head`; a queued run at another head, or an entry without one, refuses before any push. Head unreadable at queue time: not queued, error shown | 3 |
| D | one PR, one story: `samePr` refuses a PR number another open story records (parts of one main story share it) | 4 |
| E | pick-up: `moveOwn` keeps a hand-named branch that holds no spec of the story; `headingStory` skips a held story or one with an agent on it | 5 |

The watcher records a merge already made. It alone may still use a name, and only for a story that records no PR and no branch.

## Spec values

1. One rule for all four: a merge only touches the pull request, branch and exact version its story recorded; otherwise it stops and says why (an old queued request whose branch changed does not run and asks to merge again).
2. A pull request of no story: the merge stops and names the one command that links it to a story, so it gets a normal review; merging on GitHub by hand stays possible.

## Other projects

| Case | Rule |
|---|---|
| Teammate without trickster, fork, bot | stops: link it, or merge on GitHub (a fork's docs PR no longer merges by trickster) |
| Two clones of one person | holds: "belongs to another clone" stays, never a second story |
| Hotfix on `fix/` | holds: ship makes its story |
| Docs-only PR | holds with a story; without one it stops |
| Repair of a red main | holds; a revert PR made on GitHub is still no repair |
| Release PR, base into live | stops: link it by number, or merge on GitHub |
| Part PRs of one story | holds: parts share the main story's link |
| Stacked PR into another branch | holds: already refused (`merge.js`) |

## Touches

**Files and callers**:

| File, function | Callers |
|---|---|
| `scripts/ship/story.js` `linkedStory`, `headingStory` | `merge.js`, `away-merge.js`, `ship.js`, `profile-gate.js`, `review-refusal.js`, `scripts/checks/cheap-gates.js` |
| `scripts/ship/review-refusal.js` `reviews` | `merge.js` `ready`, `owed` |
| `scripts/lib/own-gates.js` `refusals` | `reviews` |
| `scripts/ship/merge-queue.js` `add` | `merge.js` `main` |
| `scripts/ship/bring-in.js`, `behind-ok.js` `ownerMerges` | `merge.js`, `dev-release.js` |
| `scripts/story/watcher.js` `factsOf` | `tick`, `watcher-merge.js` |
| `scripts/story/links.js` `samePr` | `stories.js`, `sync.js` (its "ignored" note says the returned reason), `typed-set.js`, `ship.js` |
| `scripts/story/shared-branch.js` `moveOwn` | `cli-cards.js` |

Area page `docs/features/ship-and-merge.md`: the "No story" row, the behind-base table, "One merge at a time".

**Gone or changed**: gone `ownerMerges` (B); gone `nobody reviewed this` (B); changed `needs a story` (B)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/first-review.test.js` | update | fork and bot PRs now stop; new command text | B |
| `test/merge/gates-read-profile.test.js` | update | strict no-story text | B |
| `test/ship/behind-ok-merge.test.js` | update | a no-story branch gets the no-story refusal | B |
| `test/helpers/ship.js` | update | `openPr` links a `--kind other` story unless the test wants none | B |

**Lanes**: those the files select
**Build items**: 5
**In flight**: #1228 declares `merge.js` and `review-refusal.js`, #1433 `merge.js`, #1078 `scripts/ship/**`; their open PRs edit none of these files.

## Alternatives and non-goals

- Rejected: more work prefixes (the next one slips through), an age limit on the queue (the head says enough), four separate checks (user).

## Design probe

Uncovered: a queue entry written by hand in the trust folder -> open question 3
General form: `linkedStory` is the one place a PR finds its story.
Wins: three push-ownership checks become one refusal.
Cost: many merge tests merge a PR with no story; the helper change covers those that use it.
Changeability: ownership changes in `linkedStory` only.
Loop: none: every refusal ends with the run that printed it

## Rollout

An entry queued by the old copy has no head and is refused once, with the way out. No config or state migration.

## Contract

Refusals, each with its way out:

| When | Text |
|---|---|
| No story (replaces "nobody reviewed this", the "needs a story" lines and "the branch's owner merges the base in") | `PR #7 belongs to no story, so nothing here reviews it: run trickster story add "<title>" --pr 7 --branch <head>, then trickster next <the number it prints>; or merge it on GitHub` |
| No story, and the title or branch names a story that records nothing | the same, with `trickster story set <id> --pr 7 --branch <head>` |
| Queued, head differs | `PR #7 changed since this merge was asked (abc1234, now def5678): nothing merged; run trickster merge 7 again` |
| PR held by another story | `PR #7 is #12's: one PR, one story; if that link is wrong: trickster story set 12 --pr none --force "<why>"` |

- `--branch` is printed only for a branch of this repository that is not protected and has only letters, digits, `_ . / -`. The title stays cleaned as today: both are another person's text in a command.

| Safety gate | Change |
|---|---|
| Unlinked PR | tighter: always stops |
| Queued merge | tighter: head must match |
| Base pushed into a branch | only after a story records it; protected and fork never. A recorded branch outside the work prefixes is now pushed to |
| Linking | a deliberate command; after it the profile's reviews apply, and `review: none` asks none |
| Tests first, approvals, red main, `--auto` | unchanged |

## Test plan

Journey own (`test/merge/own-work.test.js`):
  1. A linked story's approved PR, behind cleanly or not -> merges.
Journey link (`test/merge/own-work.test.js`):
  1. Unlinked PR on `claude/x`, profile review `one` -> refused with the command, nothing pushed (fails today: merges or names no command).
  2. Run the command as printed, record the approval -> merges.
  3. Unlinked PR titled `(a-1)`, story #1 linked elsewhere -> refused; story #1 unchanged (fails today: merges as #1).
Journey queue (`test/merge/own-work.test.js`):
  1. Queue PR 1, push a commit, run the queue -> refused, not merged (fails today: runs).
  2. Same head -> merges. An entry without a head -> refused.
Journey stranger (`test/merge/own-work.test.js`):
  1. Fork PR with a story's branch name, merged on GitHub, `story watch --once` -> the story stays open (fails today: Done).
Rules (unit tests): `samePr` refuses a PR another open story records and allows a sibling part; `moveOwn` keeps a hand-named branch (fails today: throws); `headingStory` skips a held story (fails today: links).
Test files: `test/merge/own-work.test.js`, `test/merge/first-review.test.js`, `test/ship/behind-ok-merge.test.js`, `test/merge/merge-pipeline.test.js`

## Open questions

1. A linked PR of someone else has no `Tests first:` commit, so a story with no kind refuses it. Recommended: same gates as any story, and the user merges on GitHub if it cannot pass. Other: the printed command adds `--kind other`, which asks no tests.
2. The watcher may still name a story that records nothing (a PR merged by hand, a two-clone catch-up). Recommended: keep it. Other: record only, so such a story stays open until linked.
3. An agent can write a queue entry file by hand. Recommended: leave it to its punch list, since all merge gates still run. Other: the fact guard also refuses writes into `merge-queue/`.

## Status

- Real today: a story takes a PR it did not record (`story.js:24-33`, `watcher.js:69-74`, `links.js:13-23`, `shared-branch.js:38`, `story.js:55`).
- Real today: a left-over queued merge runs at any head (`merge-queue.js:31` keeps none, `:36-44` checks none).
- Real today: a `claude/` or `patch-` PR merges with a remark (`review-refusal.js:24,35`).
- Closed: the push into a colleague's branch (#1483, `bring-in.js:35`, `dev-release.js:171`).
- Not tried: `trickster next` and a verdict on a linked fork or teammate PR; how many merge tests merge without a story. No tests or merges were run.
- Next: critic, then the user's answers.

<!-- template: spec v4 -->
# Old branches and folders go once (story #1396)

Feature: finished story branches and folders go with the existing cleanup; a story branch opens only when you turn it on.
Goal: finished work stops piling up; nothing unsaved or unmerged is lost.
Concepts: problem resource leak, data loss; design preview before destructive action; implementation reachability check; code cleanup verdict (`judge`)
What it is: you read what would go, say yes once, and the usual cleanup removes it.
Why: a local branch goes only at its PR's last commit (`scripts/story/worktree-rule.js:184`); many are in the base, one Version commit behind (`merge-cleanup-loop.md`).
How it works for you: ask to tidy up, read the dry run, say yes.
What changes: the pile shrinks and stays small; no empty story branches.
Who: you, once; later any project.
Flow:
  1. You ask to tidy → `trickster cleanup --dry-run` names every folder and branch that would go.
  2. You say yes → `trickster cleanup` removes them, each checked again.
  3. A later cleanup → a finished story's branch and clean folder go without asking.
Who can do what: as today (`own-cleanup.md`); no new refusal or question.
Created / changed: nothing new on disk.
Ends / cleanup: this is the cleanup.
Settings: none new; `cleanup` `off` and `local` work as today.
Notifications: the cleanup lines of today.
Reuse: `judge` (`worktree-rule.js`), `sweep`, `loose`, `lines` (`cleanup.js`), `carryOut` (`worktree-do.js`), `storyBranchOf` (`extras.js`).
Not included: a second list, code or removal command; squash merges; folders and branches no story links; ignored files (they go with a removed folder, as today); deleting GitHub `story/` branches.
Open questions: none.

## Use cases
- You want to see what would go before it goes → Spec value 2
- You want finished work gone without asking again → Spec value 3
- You want unsaved or unmerged work kept → Spec value 4
- A project's owner wants no branch opened unasked → Spec value 5

## User journeys
First and daily:
- 1. dry run 2. your yes 3. the named ones are gone → test: tidy-names
Failure and recovery:
- 1. a commit not in the base 2. cleanup 3. folder and branch stay, with the reason → test: tidy-behind
Another person or machine: same as First and daily above
Leaving and off:
- 1. you say no 2. nothing was removed → test: tidy-names

## Spec values
1. Yes, 26-12: "one cleaning from a list the owner confirms first (nothing unsaved or unmerged goes)".
2. Yes, 28-12: "The dry run names what would go and the user says yes once".
3. Yes, 28-12: "later clean-ups remove a finished story's branch and clean folder by itself once its last commit is in main". "main" is `origin/<base>`; finished is what `judge` asks today (linked PR merged), plus its other checks.
4. Stays kept: unmerged commits, changed or untracked files, folders with a recent session or agent, everything without a story. The sweep is never widened to unlinked folders: they hold ignored files such as `session-reports`.
5. Yes, 26-12: "Story branches on GitHub only when the setting is turned on, screen stories included; the branch of a pull request is always created."

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | finished branches go; no automatic story branch | 3 |

1. `judge`: a local tip that is in the base passes, instead of `local branch moved`.
2. `cleanup --dry-run` names every folder and branch that would go.
3. `storyBranchOf`: only `on` opens; the screen-file rule goes

## Touches
**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/worktree-rule.js` | item 1; the GitHub branch check is unchanged | `cleanup.js`, `worktree-do.js` (after a merge), `worktrees.js` (`worktree remove`) |
| `scripts/story/cleanup.js` | item 2; the first sweep in a clone prints the names too | `bin/trickster.js`, `orchestrate.js` |
| `scripts/story/extras.js` | item 3; a linked branch keeps working | `branch-setting.js` |

**Gone or changed**: changed `local branch moved`
**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/merge-cleanup-loop.test.js` | update | `:140` flips (folder goes); `:160`, a later commit, stays green; tidy-behind | A |
| `test/ship/merge-cleanup-loop-lock.test.js` | update | `:65` flips | A |
| `test/ship/own-cleanup-sweep.test.js` | update | adds tidy-names | A |
| `test/story/story-branches.test.js`, `test/story/story-branches-journey.test.js` | update | screen files alone open nothing; `on` opens | A |
| `test/unit/card-readers.test.js` | update | same | A |
| `test/ship/tidy-once.test.js`, `test/unit/tidy-rules.test.js`, `test/helpers/tidy.js` | drop | they test the cut design (added on this branch) | A |

**Lanes**: by files.
**Build items**: 3.
**In flight**: #1199, #1415 and #1439 declare `scripts/` paths; the second to build rebases.
**Docs**: `own-cleanup.md` (value 3), `story-branches.md` (Behaviour 1 and 2), `merge-cleanup-loop.md` (its "local branch moved" case).

## Alternatives and non-goals
Chosen: the existing cleanup, a dry run and one yes. Not: a numbered list with a code and `--remove`, which adds guards for a one-time job.

## Design probe
Uncovered: a merged story reopened on the same branch with no new commit loses folder and branch once quiet; its commits are in the base: Spec value 3.
General form: the existing verdict; "in the base" is the one test that no commit is lost.
Wins: the pile shrinks now and on every later cleanup.
Cost: one ancestor check per moved branch; run time of a full dry run not tried.
Changeability: what may go stays in `worktree-rule.js`.
Loop: none: the existing sweep opens and closes it.

## Rollout
- Before the merge: the dry run from the built branch, then your yes. The sweep also runs by itself when the line is reached.
- Your hand steps: delete the 23 story branches on GitHub (the push guard refuses them here); delete `feature/a-84-guardrails` if you want it gone (not in main).
- No state or config change, no migration. A removed branch's commits are in the base.

## Contract
| Item | Change |
|---|---|
| `trickster cleanup --dry-run` | changed: adds `  would remove <folder path \| branch <name> \| GitHub branch <name>>` for each, never cut at 5 |
| Kept reason `local branch moved since the merge` | changed: only for a tip that is not in the base |
| Story branch for screen files | changed: needs `--story-branch on` |

## Test plan
Journey tidy-names (`test/ship/own-cleanup-sweep.test.js`):
  1. Dry run with a finished story → its folder, branch and GitHub branch named, all still there.
Journey tidy-behind (`test/ship/merge-cleanup-loop.test.js`):
  1. Local tip one commit behind the merged head, no record → folder and branch go.
  2. Refused: a commit made after the merge → both stay.
Rules (unit tests): `storyBranchOf`: `on` opens; `off`, absent and screen files do not.
Test files: `test/ship/own-cleanup-sweep.test.js`, `test/ship/merge-cleanup-loop.test.js`, `test/story/story-branches.test.js`

## Critique
Critic: spec-reviewer 27-12 at b15b57770, 6 findings

- 1: The pile stays because `judge` wants the PR's last commit → Spec value 3
- 2: A numbered list, code and guards are too much for a one-time job → Spec value 2
- 3: The screen-file rule still opens story branches → Spec value 5
- 4: GitHub story branches need no code, only one hand step → owner: yes 28-12
- 5: Unlinked folders hold ignored files, so the sweep must not reach them → Spec value 4
- 6: The overlap change and the large test files serve nothing left → owner: yes 28-12
Owner: agreed 28-12, values 9421520e, main 1b8c84812

## Status
Built: the three items (tip in the base goes, the dry run names folders and branches, only `on` opens). Nothing deleted: the dry run and your yes come before the merge.

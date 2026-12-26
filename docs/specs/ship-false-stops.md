<!-- template: spec v4 -->
# Ship false stops (#1408)

Feature: a finished fix no longer stops at the ship when nothing is wrong
Targets: none (no screen changes).
Goal: a finished fix ships unless something is wrong.
Concepts: problem false positive; design merge gate; implementation trial merge; code `undeclaredChanges`.
What it is: A clean fix goes out, and the word check reads only project files.
Why: the ship stops on a shared file name, or on a drawing GitHub never sees.
How it works for you: you ship and see a warning; review and tests run as before.
What changes: fewer stops.
Who: every user of trickster, per fix (part 1); developers of trickster (part 2).
Use case: a fix is done and nothing is wrong, yet the ship stops before the push.
Flow:
  1. Claude ships a fix in a shared file → `Warning: Undeclared change: <file> is declared by #<id>; a trial merge of <branch> is clean`, then the pull request.
Who can do what: only a story of kind `fix` (or a kind like it) passes by this rule; any other keeps today's refusal.
Created / changed: nothing new; ship may fetch the other pull request's head.
Ends / cleanup: none: nothing is created that stays.
Settings: none new. `planner.overlap=warn` stays as it is.
Notifications: the warning or refusal line, in the chat.
Reuse: `scripts/story/overlap.js:undeclaredChanges` and `mergesCleanly`; `scripts/lib/gh.js:prsByBranch`; `likeOf` as `scripts/checks/hotfix.js` uses it; `test/helpers/neutral.js`.
Not included: the start check (`card save`, `card brief`); the merge command; other folder walks in tests.
Open questions: see below.

## Root causes

| | 1. Shared file | 2. Drawings |
|---|---|---|
| Root cause | `overlap.js` lifts a clash only for a short change or a hotfix; a fix with two code files is neither, so a name in common refuses without a trial merge | `test/helpers/neutral.js` and `test/unit/docs-neutral.test.js` walk the disk; `scripts/lib/shelf.js` keeps `docs/specs/pictures/` out of git, so this PC reads files CI does not have |
| Improve | the gate: a fix passes on a clean trial merge with the open pull request | the tests: one file lister that asks git; the lesson as a line in `CLAUDE.md`, "Code rules" |
| Fix | #1408 part 1 | #1408 part 2 (from #1401) |

## Use cases

- A user wants a fix shipped while an open pull request names the same file → Spec value 1
- A user wants a conflicting fix held back → Spec value 2
- A developer keeps drawings on the PC and ships → Spec value 3
- A user wants to start the fix on a claimed file → Not included

## User journeys

First and daily:
- 1. a fix changes a claimed file 2. ship warns 3. the pull request is reviewed → test: clean fix
Failure and recovery:
- 1. the trial merge conflicts 2. ship refuses and says why 3. Claude folds or waits → test: refused fix
Another person or machine:
- 1. the other head is only on GitHub 2. ship fetches it → test: clean fix
Leaving and off: none: nothing is switched on or left behind

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 Clean fix passes (safety gate, risky route) | loosens the overlap refusal | 2 |
| 2 Word checks read project files (ships alone) | tests only | 3 |

## Spec values

1. "Yes: a fix that touches the same file as another open pull request may go out when a trial merge has no conflict; review and tests stay." (26-12)
2. Refused as today: a conflict; a head that cannot be read; a story with only a card and no pull request.
3. "The check reads only files that belong to the project." Tracked files and files to be added, as CI does.

## Part 1: who passes

All of these, else refused:

| Condition | Read from |
|---|---|
| This story is a `fix`, or a kind like it | the story; `likeOf` |
| The other story's branch has an open pull request of this repository (no fork) | `gh pr list`, fields `headRefOid`, `isCrossRepository` added |
| That head commit is here, or `git fetch origin <branch>` brings it | `git rev-parse <oid>^{commit}` |
| `git merge-tree --write-tree HEAD <oid>` exits 0 | `mergesCleanly` |
| The file is not listed by a later part of this story's own spec | as today (`listed`) |

- The head is the pull request's, never the local branch: unpushed work there does not count.
- A refused fix line ends with `. Not passed: <conflict | head not read | no open pull request>`. This replaces the `Not a hotfix: …` tail for a fix.
- Short change and hotfix passes: unchanged.
- `gh` unread, fetch failed or git error: refused.

## Touches

**Files and callers**:

| File | Change | Callers |
|---|---|---|
| `scripts/story/overlap.js` `undeclaredChanges` | the fix pass | `scripts/ship/ship.js` (stops the ship); `scripts/lanes/end-check.js` `staticGreen` (builder end check): same pass in both; either may fetch |
| `scripts/lib/gh.js` `prsByBranch` | returns the open head and the fork mark too | `overlap.js` `scan`, `scripts/ship/base-sync.js`: added fields only |
| `test/helpers/neutral.js` | lists with `git ls-files -z -co --exclude-standard`, skips a file gone from disk | `test/docs/phase1-neutral.test.js` |
| `test/unit/docs-neutral.test.js` `docsFiles` | uses the same lister | its own tests |
| `CLAUDE.md` | one line: a check that reads project files lists them with git | agents |

**Gone or changed**: changed `Undeclared change:` refusal tail for a fix (1).

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/ship-undeclared-touches.test.js` | keep | new cases added | 1 |
| `test/docs/phase1-neutral.test.js` | update | the temp-folder test runs `git init` first | 2 |

**Lanes**: those the files select (ship, unit, docs).
**Build items**: 5.
**In flight**:

| Story | Clash | Order |
|---|---|---|
| #1396 Part D | edits `scripts/story/overlap.js` (`quiet`) | first to merge wins; the other merges main |
| #1288 (PR 728) | none | any |
| #1406, #1412, #1366 | none in their branch diffs | any |
| #1199, #1415, #1417 | declare whole folders | any |

Part 2 touches no file of these: it can ship alone, as its own pull request.

## Alternatives and non-goals

- Raise the hotfix size limit: loosens more than the clash. Rejected.
- Drop the refusal for every kind: more than the yes. Rejected.
- Skip `docs/specs/pictures/` by name in the checks: misses other excluded files. Rejected.

## Design probe

Uncovered: a fix refused at `card save` → Not included.
General form: git's file list, as `scripts/lanes/plan.js` uses it.
Wins: no folding of stories to ship a fix.
Cost: one `gh` call, one fetch per clash, fixes only.
Changeability: one condition in `undeclaredChanges`.
Loop: none: the ship ends or goes to review.

## Rollout

No config or state change. A revert restores the refusal.

## Contract

| Item | State |
|---|---|
| `Undeclared change:` warning line | kept |
| Refusal line for a fix | tail changed (Part 1) |
| Exit codes, `planner.*` | kept |

## Test plan

Journey clean fix (`test/ship/ship-undeclared-touches.test.js`):
  1. a fix changes a file another story declares, open pull request, clean → warning, exit 0, pushed
  2. the head exists only on the remote → fetched, same result
Journey refused fix (same file):
  1. conflict with the head; head not fetchable; no open pull request; `gh` unreadable; fork pull request → exit 2, the reason, nothing pushed
  2. Refused: the same clean case on a feature → exit 2
  3. Race: the other head moves after the read → judged on the read head; the merge gate still needs a mergeable pull request
Rules (`test/docs/phase1-neutral.test.js`):
  1. a word in a file excluded by `info/exclude` → not reported
  2. the same word in an untracked, not excluded file, and in a tracked one → reported
  3. a tracked file deleted on disk → no crash
Test files: `test/ship/ship-undeclared-touches.test.js`, `test/docs/phase1-neutral.test.js`

## Open questions

1. Does a fix on the risky route pass too? Recommended: yes; your words say "a fix", and its security review stays.
2. Ship part 2 first, alone? Recommended: yes; it is tests only and stops today's false red.

## Status

Done: draft. Next: critic, Q&A, failing tests. Not tried: any code.

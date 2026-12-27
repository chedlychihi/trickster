<!-- template: spec v4 -->
# Ship false stops (#1408)

Feature: a finished fix no longer stops at the ship over a shared file name
Targets: none (no screen changes).
Goal: a finished fix ships unless something is wrong.
Concepts: problem false positive; design merge gate; implementation trial merge; code `undeclaredChanges`, `mergesCleanly`.
What it is: A clean fix goes out, although it touches a file another open pull request names.
Why: the ship stops on a shared file name, although git can merge both.
How it works for you: you ship and see a warning; review and tests run as before.
What changes: fewer stops.
Who: every user of trickster, per fix.
Use case: a fix is done and nothing is wrong, yet the ship stops before the push.
Flow:
  1. Claude ships a fix in a shared file → `Warning: Undeclared change: <file> is declared by #<id>; a trial merge of <branch> is clean`, then the pull request.
Who can do what: a story of kind `fix` (or a kind like it) passes by this rule; an area page (`docs/features/*.md`) passes for every kind; short change and hotfix as today.
Created / changed: nothing.
Ends / cleanup: none: nothing is created that stays.
Settings: none new. `planner.overlap=warn` stays as it is.
Notifications: the warning or refusal line, in the chat.
Reuse: `scripts/story/overlap.js:mergesCleanly`, with one fix (below), as one more condition beside `short || hotfix?.fits`; `changedOn` for the other side; `likeOf` as `scripts/checks/hotfix.js` uses it.
Not included: the start check (`card save`, `card brief`); the merge command; a feature stopped by a file that came from a review fix or a red check; a story of kind `other` on a `fix/` branch; the word checks (#1401, `docs/specs/word-checks-read-git.md`).
Open questions: none.

Threat model: a sloppy agent, not a hostile one. A clash must not look clean (git error, no ref here, an unpushed commit on this PC). Two edits that merge cleanly but contradict each other are caught only by the second pull request's checks and review.

## Root cause

- `scripts/story/overlap.js` `undeclaredChanges` lifts a clash only for a short change or a hotfix.
- A fix with two code files is neither, so a name in common refuses without a trial merge.

## Use cases

- A user wants a fix shipped while an open pull request names the same file → Spec value 1
- A user wants a conflicting fix held back → Spec value 2
- A user wants to start the fix on a claimed file → Not included

## User journeys

First and daily:
- 1. a fix changes a claimed file 2. ship warns 3. the pull request is reviewed → test: clean fix
Failure and recovery:
- 1. the trial merge conflicts 2. ship refuses 3. Claude folds or waits → test: refused fix
Another person or machine:
- 1. the other story has an unpushed commit on this PC that conflicts 2. ship refuses → test: refused fix
Leaving and off: none: nothing is switched on or left behind

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 Clean fix passes (safety gate, risky route) | loosens the overlap refusal; the trial merge reads fail closed | 3 |

## Spec values

1. "Yes: a fix that touches the same file as another open pull request may go out when a trial merge has no conflict; review and tests stay." (26-12)
2. Refused as today: a conflict; another story whose branch has neither a commit nor a pull request. The user widened "another open pull request" on 27-12 to a branch with commits.
3. The trial merge is the one short changes and hotfixes use (`mergesCleanly`): local branch and origin's copy, each where present, must merge cleanly. No `gh` call added.
4. A fix on the risky route passes too; its card review and security review stay.
5. An area page, `docs/features/*.md`, passes on a clean trial merge for every kind of story, also when the own spec lists it (the user, 27-12). This reverses that part of `docs/specs/first-try.md` value 13.
6. Copied work is refused: "Refuse it" (the user, 27-12), asked about a fix that holds the other story's unfinished work, for example by a cherry-pick. It holds for every pass: fix, short change, hotfix, area page.

## Who passes

A clash passes when every row holds; else it is refused as today.

| Condition | Rule | Read from |
|---|---|---|
| Story kind | `fix`, or a kind like it; any kind for `docs/features/*.md` | the story; `likeOf` |
| Other side | its branch has commits, with or without a pull request: `changedOn` lists at least one file for the local branch or origin's copy; null on a copy that exists → refused; a commit with only a spec or tests counts | `changedOn`, on each copy `mergesCleanly` finds |
| Trial merge | clean; not clean when `git merge-base --all HEAD <copy>` fails or gives a commit that `origin/<base>` lacks (the fix branch holds the other branch's work, so git has nothing left to merge) | `mergesCleanly`; the same test as `proof` in `scripts/story/on-top.js` |
| Copied work | not clean when HEAD already holds part of the other branch's change to the clashing file, on either copy (local or origin): the same file in both while it differs from `origin/<base>` (local base when that is absent), or the trial merge would add less of that file than the other branch changed since the shared commit. So a cherry-pick stays refused with own edits before or after it, and after the other story commits again. Absent on both and present in the base counts as the same (a copied deletion); a failed read is not clean; the file name is read literally, so `[id]` is no pattern | `mergesCleanly`: `git diff --quiet`, then `git diff --numstat` from the shared commit to the copy against HEAD to the merged tree |
| Which files clash | every changed file of this story that a claim matches, not only the first: a folder or glob claim can match an area page and a second file | `scan` with `exact` |
| File on a later part of this story's own spec | refused, except `docs/features/*.md` | `listed`, as today |

- Short change and hotfix passes: same conditions; the `mergesCleanly` fix applies to them too (only stricter).
- `mergesCleanly` fix: only `git rev-parse` exit 1 means a copy is absent; any other failure (a timeout too) is not clean. Today it drops the copy, so an unpushed conflict can look clean.
- Value 2's "refused as today" keeps `docs/specs/draft-no-block.md` value 1: a draft only warns. A branch with no commit is refused when its story has a saved card.
- The warning says `declared by` or `changed by`, the same choice as the refusal line: an area page the own spec lists can be only changed by the other story.
- The refusal line, with its `Not a hotfix: …` tail, is unchanged.

## Touches

**Files and callers**:

| File | Change | Callers |
|---|---|---|
| `scripts/story/overlap.js` `undeclaredChanges` | the fix and area page conditions; the warning's `declared by` / `changed by` | `scripts/ship/ship.js`; `scripts/lanes/end-check.js` `staticGreen` (builder end check): same pass in both |
| `scripts/story/overlap.js` `mergesCleanly` | a failed `rev-parse` other than exit 1 is not clean; a shared commit the base lacks, or a failed `merge-base`, is not clean; the copied-work row | `undeclaredChanges` only |
| `scripts/story/overlap.js` `scan` | with `exact`, one hit for each matching file of mine | `undeclaredChanges`; `scripts/map/answers.js` and `scripts/ship/base-sync.js` read the story or their file, so their output is as before |
| `docs/specs/first-try.md` value 13 (about line 101) and journey 13 (about line 194) | note the `docs/features/*.md` exception to "a clean trial merge does not lift a listed file" | none |

**Gone or changed**: changed `function mergesCleanly` (1); changed `function undeclaredChanges` (1); changed `function scan` (1)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/ship-undeclared-touches.test.js` | keep | new cases added | 1 |
| `test/ship/hotfix.test.js` "journey not a hotfix" | update | the three fix cases ("31 changed lines", "a second code file", "raising tinyMaxLines") get a conflicting other branch, so they keep the refusal and its sentence; tail owned by `docs/specs/hotfix-suggestion.md` | 1 |
| `test/story/part-files.test.js` | update | line 65 pins the refusal with `docs/features/b.md`: it moves to a page outside that folder; new case added | 1 |
| `test/story/overlap-draft.test.js` | keep | new rule tests added | 1 |

**Lanes**: those the files select (ship, unit).
**Build items**: 3.
**In flight**:

| Story | Clash | Order |
|---|---|---|
| #1396 Part D | still open (27-12): declares `scripts/story/overlap.js` (`quiet`); its branch holds a spec and tests, no change to that file | first to merge wins; the other merges main |

## Alternatives and non-goals

- Read the pull request's head with new `gh` fields and a fetch: more code, and looser (an unpushed conflicting commit would not count). Rejected.
- Raise the hotfix size limit: loosens more than the clash. Rejected.
- Drop the refusal for every kind: more than the yes. Rejected.

## Design probe

Uncovered: a fix refused at `card save` → Not included.
General form: `mergesCleanly`, one condition list in `undeclaredChanges`.
Wins: no folding of stories to ship a fix.
Cost: one trial merge per clash; no `gh` call added.
Changeability: one condition in `undeclaredChanges`.
Loop: none: the ship ends or goes to review.

## Rollout

No config or state change. A revert restores the refusal.

## Contract

| Item | State |
|---|---|
| `Undeclared change:` warning and refusal lines | kept, plus `changed by` in the warning |
| Exit codes, `planner.*` | kept |

## Test plan

Journey clean fix (`test/ship/ship-undeclared-touches.test.js`):
  1. a fix changes two code files, one declared by another story with an open pull request, clean; a `Tests first:` commit and a `tests-written` fact (with one code file it is a hotfix and passes today) → warning, exit 0, pushed
  2. the builder's end check `check --no-post --story 1` on the same → warning, exit 0
  3. an extension kind with `like: "fix"`, two code files, clean → warning, pushed
Journey refused fix (same file):
  1. Refused: conflict; conflict only in an unpushed local commit → exit 2, nothing pushed
  2. Refused: the same clean case on a feature → exit 2
  3. Refused: two other stories claim the file, one clean and one conflicting → exit 2, nothing pushed
  4. Refused: the clean case passes the end check; then the other story's branch is merged into the fix branch, no `--after` mark → exit 2, nothing pushed
Journey other side without a pull request (same file):
  1. a fix; the other branch has commits, no pull request, clean → warning, pushed
  2. the other story's local branch has no commit, origin's copy has commits that merge cleanly → warning, pushed
  3. Refused: the other branch has no commit and its story has a saved card (without one it is a draft that only warns) → exit 2
Journey area page (same file):
  1. a feature and a fix each change a claimed `docs/features/*.md`, clean → warning, pushed; also when the own spec lists it
  2. Refused: that page with a conflict → exit 2
  3. Refused: a feature changes a claimed area page, a claimed code file and a claimed `docs/features/sub/x.md`, all clean → exit 2 naming the code file and the sub-folder file; the page only warns
  4. Refused: the other story claims `docs/**`; a feature changes a claimed area page and `docs/features/sub/x.md` → exit 2 naming the sub-folder file; the page only warns
  5. Refused: `planner.overlapGranularity: folder`, the other story declares the page; a feature changes it and `docs/features/x.js` → exit 2 naming `x.js`
Journey copied work (same file):
  1. Refused: a cherry-pick of the other story's commit; `git checkout <other> -- <file>`; a copied area page; a copied deletion → exit 2, nothing pushed
  2. both branches changed the same file differently and merge cleanly → warning, pushed (journey clean fix 1)
Part files (`test/story/part-files.test.js`):
  1. Refused: a fix changes a code file of its own later part, clean → exit 2
  2. Refused: one `docs/**` claim over a listed area page and a listed code file of a later part → exit 2 naming the code file
Rules (fake git, `test/story/overlap-draft.test.js`):
  1. the other branch is listed but its `diff` fails → refused (removing the branch cannot show this at ship: `branchOf` gives null and `scan` skips the story)
  2. `rev-parse` on a copy exits 1 → absent; times out or exits otherwise → not clean, for a fix, a short change and a hotfix
  3. a warning for a file the other story only changed says `changed by`
  4. `merge-base` fails → not clean, for a fix, a short change and a hotfix
  5. the read of the file fails, on the copy or on the base; only origin's copy holds the same file → refused, for a fix, a short change and a hotfix
  6. `origin/<base>` absent: a shared commit in the local base passes, one outside it is refused
Test files: `test/ship/ship-undeclared-touches.test.js`, `test/ship/hotfix.test.js`, `test/story/overlap-draft.test.js`, `test/story/part-files.test.js`

## Critique

- 1: a story with commits but no pull request still stops → Spec value 2
- 2: reuse `mergesCleanly`; no `gh` field, fetch or fork case → Spec value 3
- 3: the area page is a false stop → Spec value 2
- 4: `test/ship/hotfix.test.js` missing from old tests → Spec value 2
- 5: no threat model → Spec value 2
- 6: a review-fix file in a feature still stops → Spec value 1
- 7: two parts cannot ship as two pull requests → Spec value 1 (the word checks are #1401 again)
- 8: the file lister can pass by reading nothing → Spec value 1 (moved to #1401, `docs/specs/word-checks-read-git.md`)
Owner: agreed 27-12, values 0e7debb3, main 394e5f2f9

## Status

| Item | Status |
|---|---|
| Planning | Done: draft, critic (8 findings), both questions answered yes by the user on 27-12, last read as builder (6 points, 5 cases, taken) |
| Implementation | Built: fix kinds and area pages pass clean trial merges; unreadable copies, missing changes and shared commits outside the base refuse |
| Fix round 1 | Security review said changes: copied work and a page hiding a second claimed file; spec and failing tests written, not built |
| Tests first | The supplied tests reproduced all 24 expected failures before implementation; test files unchanged |
| Verification | Passed: 86/86 in the four affected test files, plus 1/1 existing short-change shipping journey; syntax and whitespace checks passed; audit reports no findings from this branch |
| Not tried | Later gates for an area page with `planner.overlap=warn`; full suite and GitHub CI |

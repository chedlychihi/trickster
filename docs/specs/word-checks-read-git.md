<!-- template: spec v4 -->
# Word checks read project files (#1401)

Feature: the quick word checks read only files that belong to the project
Targets: none (no screen changes).
Goal: a push stops only for a word in a file GitHub sees.
Concepts: problem false positive; implementation git file listing; code `filesOf`, `offenders`.
What it is: The word check reads only project files.
Why: it also reads drawings kept only on this PC, so a push stops for a file GitHub never sees.
How it works for you: you ship; local-only files are never reported.
What changes: fewer false stops.
Who: developers of trickster.
Use case: a clean branch ships, yet the word check is red on an excluded drawing.
Flow:
  1. A developer ships with an excluded file holding a forbidden word → the word check is green.
Who can do what: anyone running the tests; no permissions.
Created / changed: nothing.
Ends / cleanup: none: nothing is created that stays.
Settings: none.
Notifications: the failing test names the file, as today.
Reuse: `test/helpers/neutral.js:filesOf`, extended; git's file list as `scripts/lanes/plan.js` uses it.
Not included: product code; other folder walks in tests; the word patterns themselves, except the two broken lines of `docs-neutral.test.js`.
Open questions: none.

## Root cause

- `test/helpers/neutral.js` and `test/unit/docs-neutral.test.js` walk the disk.
- `scripts/lib/shelf.js` keeps `docs/specs/pictures/` out of git, so this PC reads files CI does not have.

## Use cases

- A developer keeps drawings on the PC and ships → Spec value 1
- A developer runs the check where git cannot list files → Spec value 2

## User journeys

First and daily:
- 1. a drawing is excluded in git 2. the developer ships 3. the check is green → test: project files
Failure and recovery:
- 1. git fails or a part lists no file 2. the check fails with an error → test: nothing read
Another person or machine: none: same as First and daily above
Leaving and off: none: a test helper has nothing to switch off

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 One file lister that asks git | tests only | 3 |

## Spec values

1. "The check reads only files that belong to the project." Tracked files, and new files git does not exclude.
2. A check that could not read is an error, never a pass.
3. Each word pattern finds its word: the backslashes in `docs-neutral.test.js` lines 10 and 11 are doubled. Nothing in the repository turns red by it.

## The lister

`filesOf(root, ...parts)`, exported by `test/helpers/neutral.js`:

| Case | Result |
|---|---|
| Listing | `git ls-files -z -co --exclude-standard` per part, run in `root` |
| Returns | absolute paths |
| A file gone from disk | skipped |
| Git fails, or a part lists no file | throws |

## Touches

**Files and callers**:

| File | Change | Callers |
|---|---|---|
| `test/helpers/neutral.js` | `filesOf` as above, exported | `offenders` (`test/docs/phase1-neutral.test.js`) |
| `test/unit/docs-neutral.test.js` `docsFiles` | uses `filesOf` | only `textFiles` (`agents`, `skills`, `rules`); its docs scan goes, `phase1-neutral` has it |
| `CLAUDE.md` | one line in "Code rules": a check that reads project files lists them with git | agents |

**Gone or changed**: changed `filesOf` (1): disk walk to git list.

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/phase1-neutral.test.js` | update | the temp-folder test runs `git init` first; new rule tests added | 1 |
| `test/unit/docs-neutral.test.js` | update | drop the docs scan, covered by `phase1-neutral`; new lister; patterns repaired | 1 |
| `test/helpers/neutral.js` | update | the lister itself: disk walk to git list | 1 |
| `test/unit/card-shape.test.js` | keep | name clash only: its `filesOf` comes from `scripts/story/cards` | 1 |

**Lanes**: those the files select (unit, docs).
**Build items**: 3.
**In flight**:

| Story | Clash | Order |
|---|---|---|
| #1408 | none: it touches none of these files | any |

## Alternatives and non-goals

- Skip `docs/specs/pictures/` by name: misses other excluded files. Rejected.

## Design probe

Uncovered: other tests that walk the disk → Not included.
General form: one lister, `filesOf`.
Wins: no false red on local-only files.
Cost: one git call per part.
Changeability: `filesOf`.
Loop: none: a test is green or red.

## Rollout

No config or state change. A revert restores the walk.

## Contract

| Item | State |
|---|---|
| `offenders(root, parts, pattern)` | kept; `root` must be a git checkout |

## Test plan

Journey project files (`test/docs/phase1-neutral.test.js`):
  1. a word in a file excluded by `info/exclude` → not reported
  2. the same word in an untracked, not excluded file, and in a tracked one → reported
  3. a tracked file deleted on disk → no crash
Journey nothing read (same file):
  1. a folder without git → an error, not a pass
  2. a part that lists no file → an error
Journey words are found (`test/unit/docs-neutral.test.js`):
  1. a sample text with each forbidden word, and one with a personal Windows path → each is found
Test files: `test/docs/phase1-neutral.test.js`, `test/unit/docs-neutral.test.js`

## Critique

Findings of the critic read of `docs/specs/ship-false-stops.md` (#1408), where this was part 2.

- 8: a new file lister can turn a word check green by reading nothing; name its shape → Spec value 2

Its own critic read, 27-12:

- 1: two rows missing in the old tests → Spec value 1
- 2: the docs scan stands twice, drop one → Spec value 1
- 3: two patterns never match → Spec value 3
- 4: value 1 contradicted itself → Spec value 1
Owner: recommended answers, unattended 27-12, values 03879a95, main f47d7d2de

## Status

Done: draft; tests first: 5c1c8a4d7. Next: build. Not tried: any code.

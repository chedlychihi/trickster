<!-- template: spec v4 -->
# A story holds only its own files (story #1290)

Feature: a card is refused only over files another story really changes or claims for itself.
Goal: planning a part of a big task is not stopped by files nobody in the clash touches.
Concepts: problem false conflict; design advisory lock; implementation overlap check; code `scan` (`scripts/story/overlap.js`)
What it is: A card that names its files is no longer refused over another story's share of a common spec or over inherited changes.
Why: Today two of the reported refusals still happen although nothing clashes.
How it works for you: You save the card and it is saved, with no hand edit of the spec.
Part of: none
Who: the main conversation and every agent that saves a card or ships.

## Use cases
- A story that shares a spec plans its own files while the other one's card names the rest → Spec value 1
- A story built on a lower one plans a file that a sibling only inherited from that lower one → Spec value 2
- Two stories change the same file → Spec value 3

## User journeys
First and daily:
- 1. #1 and #2 share a spec, #2's card names `b` 2. #1 saves a card on `a` 3. saved → test: shared
- 1. #2 and #3 are both built on #1, which changed `a` 2. #3 saves a card on `a` 3. saved → test: siblings
Failure and recovery: git cannot show what a story changed since the shared commit, so its whole change list counts, as today → test: siblings
Another person or machine: a story not yet on the lower branch is refused as today, with the `--after` line → test: siblings
Leaving and off: `planner.overlap=warn` still turns every refusal into a warning → test: shared

## Probes
Run 26-12 on `efed4ac0` in temporary projects (`test/helpers/parallel-builds.js`); exit of `card save`.

| Reported case | Tried | Result |
|---|---|---|
| 1. Parts of a big story | spec with `## Parts`, another story holds part B's file, card for part A | 0: gone (#1273 value 13) |
| 1, the story note of 24-12 | spec headed `(#1, #2)`, no Parts; #2's card names `A/b.txt`, #1 saves `A/a.txt` | 1: still refused |
| 2. Spec only mentions the story | heading `(#9, a part of #1)` | 0: gone (#1273 value 1) |
| 2. Spec the story refers to | #1's spec text names another story's spec and its file, outside Touches | 0: gone |
| 3. Third story, unrelated | #2 built on #1 | 1: refused over #1 too, so a real clash |
| 3. Third story also built on #1 | #2 and #3 built on #1, #3 saves #1's file | 1: still refused over #2 |
| 3. Lower one merged (merge commit) | #3 saves #1's file | 0: gone |

- Case 2 is dropped: only a story's own spec declares files (`scripts/story/spec-heading.js`, `ownersOf`).
- "A file no part claims counts for every part" needs no rule: the card names the files, and ship stops on a missed one (`later`).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The files a story holds are decided in `scan` alone | 3 |

## Spec values
1. A card that names files is the story's own claim when its spec lists 2 or more stories, as it already is with a `## Parts` table. The spec's other files are checked at ship and end check: a change to one that another story declares or changed stops, with no trial-merge pass. No card, or a card without files: the whole spec, as today.
2. When the checking story and another story are both built on the same lower story (the `--after` mark and the git proof, `scripts/story/on-top.js`), the other one's changed files count only if it changed them since the commit it shares with the lower one. Its declared files count as today. Anything git cannot tell: all its changes count.
3. A file two open stories both change stays refused. Merge, review and CI checks do not change. What other stories see of a shared spec does not change either.

## Touches
**Files and callers**: `scripts/story/overlap.js` (`scan`; callers `card-list.js`, `cli-cards.js`, `ship.js`, `end-check.js`, `base-sync.js`, `answers.js` need no edit); `docs/specs/first-try.md` (value 4, "any third story"); new `docs/changes/1290-own-files-only.md`; new `test/story/overlap-own.test.js`.
**Gone or changed**: changed `function scan` (A)
**Old tests**: none to change, by reading; not tried against a build.
**Lanes**: story, ship, plus those the docs files select (not tried).
**Build items**: 3 (value 1, value 2, docs).
**In flight**: not checked.

## Alternatives and non-goals
| Way | Result |
|---|---|
| Leave out the other card's files that the shared spec names (note of 24-12) | rejected: two cards naming one file would both save, a real clash |
| Drop every file the lower story changed, for any third story | rejected: a held lower story's change still reaches main through the upper one |
| A file column in `## Parts`, counted per part | rejected: the card already names the files |
| Card is the claim for every spec | rejected: ship would no longer stop a change to a spec file another story declares, unless more code is added |

Non-goals, each seen and left:
- A number in a heading's text with no list owns the spec (`# what replaces #1's board`, probe: refused). The fix is a list in that heading.
- Every path in a spec's own `## Touches` is declared, also a "keep" test row (`scripts/story/specs.js`, `parseSource`).
- Three or more levels of `--after`: only the direct lower story counts.

## Design probe
Uncovered: the three non-goals.
General form: `scan` alone says which files a story holds.
Wins: no spec is edited by hand to get a card saved.
Cost: one `git diff` per sibling story.
Changeability: both rules sit in `scan`.
Loop: a card save or ship opens it; the saved card or a `refused:` line closes it; the one who saves or ships sees it.

## Rollout
No config or state format change. An older pinned copy refuses as before. Undo: revert.

## Contract
- Kept: every message, exit code and `planner.*` key.
- Changed: a shared spec without Parts now gives ship's "add it to the card and save it again" line.

## Test plan
`test/story/overlap-own.test.js`:
Journey shared (value 1):
- #2's card names `b`, #1 saves `a`: exit 0. #1 saves `b`: refused. #1 changes `b` without its card: ship stops.
Journey siblings (value 2):
- #3 saves the lower one's file: exit 0. #2 changed it again after the shared commit: refused. #3 not on the lower branch: refused. A failed diff: refused.

## Status
Draft 26-12: probes run, not built, no critic yet. Open questions: none.

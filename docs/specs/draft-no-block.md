<!-- template: spec v4 -->
# A story with nothing built refuses no other story (story #1367)

Feature: the start and ship checks refuse only for a story that is really being built.
Goal: finished or running work is not stopped by a story that is only a draft.
Concepts: problem false conflict; design advisory lock; implementation overlap check; code `scan`, `quiet` (`scripts/story/overlap.js`)
What it is: A story that so far holds only a spec or tests warns other stories about shared files and no longer stops them.
Why: Today any open story with a branch counts, so a draft nobody builds stops finished work until someone puts it on hold.
How it works for you: Your work goes on with a warning, and the draft says at its first job card which files another story was changing.
Part of: none
Who: the main conversation and every agent that saves a card or ships.
Use case: a built story's card save or ship is refused because a draft spec names the same file.

## Use cases
- The main conversation wants to start or ship a story although a draft names its files → Spec value 1
- Two stories really being built want the same file → Spec value 3
- The draft wants to know what changed before it starts → Spec value 5

## User journeys
First and daily:
- 1. a draft names `src/a.js` 2. another story saves its card on it: saved, with a warning 3. the draft's first card save says to look again → test: draft
Failure and recovery: git or gh cannot be read, so the draft counts as built and the refusal stays → test: draft
Another person or machine: none: another clone's unpushed work and card are not visible, as today
Leaving and off: `planner.overlap=warn` still turns every refusal into a warning → test: draft

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | A draft warns and no longer refuses | 3 |
| B | The draft learns of it | 2 |

## Spec values

1. A story with nothing built never refuses another story's card save, card brief or ship, and needs no trial merge there. It gives one warning per story and file: `Warning: #<d> has nothing built and declares <file>; it must look again before it starts`.
2. A story has nothing built only when all four rows below are true. Anything git or gh cannot tell counts as built.

| Condition | Read from | Why |
|---|---|---|
| no saved job card | `Cards.readCard` | the claim at start; a Codex job needs one (`scripts/codex/jobs.js` refuses without) |
| the branch changes only specs and tests | `changedOn`, `specOrTest`; an empty diff passes | a tests-first commit is no build |
| its worktree has no other uncommitted file | `git status --porcelain -uall`; no worktree passes | a build without a card (Light) |
| no open pull request | `prsByBranch` | a shipped story |

3. Two stories with something built stop each other as today.
4. Two drafts: neither stops the other. The first saved card makes its story built, so the other one's card save is then refused. The start lock `story-start` gives a tie one winner.
5. A card save that passes over a draft adds one log note to that draft, by trickster: `Look again before it starts: #<id> is changing <files>`. The same note is not added twice; `--check` writes none.
6. The draft's card save prints its `Look again` notes as warnings while it has no saved card. That save is refused (warned under `planner.overlap=warn`) if another story is still being built on the file.
7. The `freed` mark no longer decides whether a branch counts (value 2 covers #931 value 5). It still drives the `Free again:` line.

## Touches

**Files and callers**: `scripts/story/overlap.js` (`quiet`; `scan` returns `drafts` beside `hits`; `decide`; `undeclaredChanges`; callers `card-list.js`, `cli-cards.js`, `ship.js`, `end-check.js`, `base-sync.js`, `answers.js`); `scripts/story/cli-cards.js` (the note, after `saveCard`); `scripts/map/answers.js` (lists `hits` and `drafts`); `docs/specs/parallel-builds.md`; `docs/specs/checked-waits.md`; `docs/changes/1367-draft-no-block.md`.
`scripts/ship/base-sync.js` stays unchanged: a draft branch is not caught up, as a freed one today; it syncs at its ship.
**Gone or changed**: changed `function quiet` (A); changed `item.freed` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/story/overlap-refuse.test.js | update | rows 8 and 9: story 1 has a spec and no card; give it built code | A |
| test/story/part-files.test.js | update | "with no card the whole spec counts": give story 1 built code | A |
| test/story/checked-waits-2.test.js | keep | the freed cases still hold under value 2 | A |
| test/story/checked-waits.test.js | keep | checks the mark itself, which stays | A |
| test/unit/checked-waits.test.js | keep | checks the mark itself, which stays | A |

**Lanes**: story, plus those `map` and the docs files select.
**Build items**: 5. Part A: rule, warnings with `map`, docs with old tests. Part B: the note, its print.
**In flight**: the branches of #1223, #1247, #1306 and #1351 change none of these files (checked 26-12).

## Alternatives and non-goals

| Way | Result |
|---|---|
| Delete the `item.freed` line in `quiet` (1 line) | rejected: a started story with a card and only a tests-first commit stops counting, so two builds collide (#742) |
| Replace that line with the card and worktree checks | chosen: a few lines in the one place every check uses |
| `--after` or a new flag lifts the refusal | rejected: still needs a person each time, as a hold does |

Non-goals: no new setting; no change to merge, review or CI gates; no dashboard line.

## Design probe

Uncovered: a Light build saves no card and ships over a draft: warned, no note on the draft (Open question 1).
General form: one test "nothing built" in `overlap.js`, used by every check through `scan`.
Wins: no hold is needed to free finished work; the draft learns of the clash by itself.
Cost: one `git status` and at most the one `gh` call per scan, only for branches holding specs and tests alone.
Changeability: the four conditions live in `quiet`.
Loop: a card save over a draft opens it (the note), the draft's first card save closes it (printed), `story show` of the draft shows it meanwhile.

## Rollout

No config or state format change: the note is an ordinary log entry. An older pinned copy reads it and refuses as before. Undo: revert.

## Contract

- New: the warning of value 1, the note of value 5, the warning lines of value 6.
- Kept: `refused: #<other> declares <file>` and its fold lines, `Undeclared change:`, exit codes, `planner.*`.
- `trickster map touches`: still lists drafts.
- Route: normal. `overlap.js` and `cli-cards.js` are not in `LIGHT_EXCLUDED`, the `riskyPaths` defaults or `runtime.protected`. This is a planner check (`planner.overlap`), not a safety gate.

## Test plan

Journey draft (test/story/overlap-draft.test.js):
  1. a draft (spec and tests, no card), another card save on its file → exit 0, warning, one note on the draft; saved twice → still one note
  2. a draft with a card, committed code, uncommitted code, an open PR, or gh down → refused as today
  3. Race: two drafts save the same file at once → one saved, one refused
  4. the draft's own card save → prints the note, and is refused while the other is built
  5. ship of the built story with an undeclared file only a draft declares → warning, no stop

Test files: `test/story/overlap-draft.test.js`, `test/story/overlap-refuse.test.js`, `test/story/part-files.test.js`

## Status

Spec drafted 26-12; not critiqued, not agreed, nothing built.
Open questions, each with a recommendation:
1. Note at ship too, for a build without a card? Recommended: no; the warning shows, and the draft's critic reads current main.
2. Without GitHub, gh cannot answer, so drafts still refuse. Recommended: keep (unknown counts as built).
3. This loosens a refusal. Recommended: yes, only for stories with nothing built.

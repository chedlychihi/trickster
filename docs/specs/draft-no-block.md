<!-- template: spec v4 -->
# A story with nothing built refuses no other story (story #1367)

Feature: the start and ship checks refuse only for a story that is really being built.
Goal: finished or running work is not stopped by a story that is only a draft.
Concepts: problem false conflict; design advisory lock; implementation overlap check; code `scan`, `quiet` (`scripts/story/overlap.js`)
What it is: A story that so far holds only a spec or tests warns other stories about shared files and no longer stops them.
Why: Today any open story with a branch counts, so a draft nobody builds stops finished work until someone puts it on hold.
How it works for you: Your work goes on with a warning that names the draft and the file.
Part of: none
Who: the main conversation and every agent that saves a card or ships.
Use case: a built story's card save or ship is refused because a draft spec names the same file.
Not included: two known limits, where the other story's warning is the signal. A Light build without a card that ships its own declared file counts as nothing built; so does a story whose whole work is tests, until its pull request is open. Also not seen: a build without a card in a worktree with a detached HEAD or mid-rebase, since the worktree list names no branch for it.

## Use cases
- The main conversation wants to start or ship a story although a draft names its files → Spec value 1
- Two stories really being built want the same file → Spec value 3
- The draft wants a note about what another story changed → Not included

## User journeys
First and daily:
- 1. a draft names `src/a.js` 2. another story saves its card on it: saved, with a warning 3. after its merge, the draft's branch gets main and its agreed spec is named stale → test: draft
Failure and recovery: git or gh cannot be read, so the draft counts as built and the refusal stays → test: draft
Another person or machine: a branch found only as `origin/…` counts as built, so another PC's build is refused as today → test: draft
Leaving and off: `planner.overlap=warn` still turns every refusal into a warning → test: draft

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A draft warns and no longer refuses | 4 |

## Spec values
1. A story with nothing built never refuses another story's card save, card brief or ship, and needs no trial merge there. It gives one warning per story and file: `Warning: #<d> has nothing built and declares <file>; it must look again before it starts`. `startCheck` returns the line with `Warning: `; `undeclaredChanges` returns it without, since ship and the end check add it. `<file>` is `hit.file` at card save and brief, `hit.mine` at ship and end check. Such a file is not also counted in the note about files outside the declared Touches.
2. A story has nothing built only when all four rows are true. Anything git or gh cannot tell counts as built. A running or finished test-writer is no build: it writes tests only, and the built story's card save checks again. The closed or merged filter (`finishedBranches`) applies to `hits` and `drafts` alike: such a story gives neither a refusal nor a warning.

| Condition | Read from | Why |
|---|---|---|
| no saved job card, or the story carries `freed` | `Cards.readCard`, `item.freed` | the card is the claim at start; a Codex job needs one (`scripts/codex/jobs.js`) |
| a local branch that changes only specs and tests, and `origin/<branch>` too when it exists; a branch found only as `origin/…` counts as built; a failed diff counts as built | `changedOn`, `specOrTest`; an empty diff passes | cards are local files; a tests-first commit is no build; another PC can push code before its pull request is open |
| every uncommitted file in its worktree is a spec or test; of a rename both paths count | `git status --porcelain -uall`; no worktree passes, but a failed `git worktree list` or `git status` counts as built (`worktreeOf`'s null does not tell the two apart) | a build without a card (Light) |
| no open pull request; no `origin` remote means none | `git remote`, `prsByBranch` | an `origin` that gh cannot read counts as built |

3. Two stories with something built stop each other as today.
4. Two drafts: neither stops the other. The first saved card makes its story built, so the other one's card save is then refused. The start lock `story-start` gives a tie one winner.
5. `freed` voids an older saved card until the mark goes; the other three rows still apply. The next card save or brief removes the mark, and the story claims again.
6. Catch-up after a merge counts `hits` and `drafts`, so a draft still gets main merged in. `scan` puts a story carrying `freed` with nothing built in `drafts` too, so it warns and the map lists it; only `base-sync.js` leaves it out.
7. "Nothing built?" is asked only for a story that has a clashing file.

## Touches
**Files and callers**: `scripts/story/overlap.js` (`quiet`; `scan` finds the clashes first and returns `drafts` beside `hits`, on its early return too; `decide`; `undeclaredChanges`; callers `card-list.js`, `cli-cards.js`, `ship.js`, `end-check.js`, `base-sync.js`, `answers.js`); `scripts/ship/base-sync.js` (`touching`: `hits` plus `drafts`); `scripts/map/answers.js` (lists both); `docs/specs/parallel-builds.md`; `docs/specs/checked-waits.md`; `skills/orchestrate/notice.md` (the start check: a draft only warns); `docs/changes/1367-draft-no-block.md`.
**Gone or changed**: changed `function quiet` (A); changed `item.freed` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/story/overlap-refuse.test.js | update | rows 8 and 9: story 1 has a spec and no card; give it built code | A |
| test/story/part-files.test.js | update | "with no card the whole spec counts": give story 1 built code | A |
| test/story/story.test.js | update | "card save (#326, #742 …)": #313 is a draft, so expect "has nothing built and declares rules/stories.md"; `specProject` stays, other tests share it | A |
| test/story/checked-waits-2.test.js | keep | the mark voids the old card (value 5); freed stays out of catch-up (value 6) | A |
| test/story/checked-waits.test.js | keep | checks the mark itself, which stays | A |
| test/unit/checked-waits.test.js | keep | checks the mark itself, which stays | A |

**Lanes**: story, ship, plus those `map` and the docs files select.
**Build items**: 4 (rule, warnings with `map`, catch-up, docs with old tests).
**In flight**: the branches of #1223, #1247, #1306 and #1351 change none of these files (checked 26-12).

## Alternatives and non-goals
Seen 26-12:

| Stopped | By | What the stopping story held |
|---|---|---|
| #1356's ship, 02:34 | #1223 | spec and tests, no card |
| #1356's ship, 02:58 | #1247 | agreed spec, no card, its test-writer running |
| #1223's card, about 03:30 | #1306 | spec only |

| Way | Result |
|---|---|
| Delete the `item.freed` line in `quiet` (1 line) | rejected: a started story with a card and only a tests-first commit stops counting, so two builds collide (#742) |
| Only stories with a saved card claim files | rejected: a build without a card (Light) or on another PC would claim nothing |
| Replace the `freed` line with the four rows | chosen: in the one place every check uses |
| `--after` or a new flag lifts the refusal | rejected: still needs a person each time, as a hold does |

Non-goals: no new setting; no note on the draft; no change to merge, review or CI gates; no dashboard line.

## Design probe
Uncovered: the two limits under `Not included:`.
General form: one test "nothing built" in `overlap.js`, used by every check through `scan`.
Wins: no hold is needed to free finished work.
Cost: `git status`, `git remote` and at most the one `gh` call, only for clashing stories.
Changeability: the four conditions live in `quiet`.
Loop: a warning over a draft opens it; catch-up after a merge names each agreed spec the merge touched, and card save refuses a stale spec, which closes it; those two notice it.
## Rollout
No config or state format change. An older pinned copy refuses as before. Undo: revert.
## Contract
- New: the warning of value 1.
- Kept: `refused: #<other> declares <file>` and its fold lines, `Undeclared change:`, the catch-up lines, exit codes, `planner.*`.
- `trickster map touches`: still lists drafts.
- Route: risky, because `scripts/ship/base-sync.js` is in `LIGHT_EXCLUDED` (`scripts/ship/**`). The check plans work (`planner.overlap`) and is none of the safety gates `CLAUDE.md` lists.

## Test plan
Journey draft (test/story/overlap-draft.test.js):
  1. a draft (spec and tests, no card), another card save on its file → exit 0, one warning
  2. a draft with a card, committed code, uncommitted code, only `origin/…`, an open PR, or an unreadable `origin` → refused as today; no `origin` remote → warned; a draft whose PR is merged or closed → no warning
  3. Race: two drafts save the same file at once → one saved, one refused
  4. ship of the built story with an undeclared file only a draft declares → warning, no stop
  5. catch-up after a merge on a draft's file → the draft's branch is synced; a freed one is not

Test files: `test/story/overlap-draft.test.js`, `test/story/overlap-refuse.test.js`, `test/story/part-files.test.js`, `test/story/story.test.js`
## Critique
Critic: spec-reviewer 26-12 at f3eb6724, 8 findings
- 1: an old card makes a freed story block again → Spec value 5
- 2: another PC's build looks like a draft → Spec value 2
- 3: the note on the draft repeats catch-up and the stale check → Spec value 1
- 4: two builds pass as nothing built → Spec value 1
- 5: drafts drop out of catch-up → Spec value 6
- 6: "nothing built?" is asked before any clash → Spec value 7
- 7: no `origin` must mean no pull request → Spec value 2
- 8: the incident evidence and the test-writer case → Spec value 2

Read as its builder 26-12 at c2550db6, 5 points, all taken: the warning's wording and paths (value 1), the worktree row and closed pull requests (value 2), `freed` (value 6), one more old test.
Owner: recommended answers, unattended 26-12, values 338518de, main b2be4152c

## Status
Built 26-12: values 1 to 7; critiqued at f3eb6724, read as its builder at c2550db6, revised 26-12; tests first: 62999a063. Open questions: none.

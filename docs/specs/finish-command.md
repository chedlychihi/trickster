<!-- template: spec v4 -->
# From "built" to "merged" without steps to remember (#1157)

Feature: `trickster ship` says who must read this PR and when; `trickster merge` does the catch-up itself and says who is next. Two commands, each with all its own steps, nothing between them to remember.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a merge without a reader who was needed, a reader started too early whose work is void after the next merge, "done" said of a catch-up that did nothing, a reviewer that died and nobody noticed.
Goal: after a build the conversation has to know which reviewers, in which order, and what to run after the merge. It forgets some of it.
Who: the main conversation, once or twice a story. The user sees less waiting. Notifications: none new. Settings: none.
Grouped in: none.
Not included: starting the builder; fixing findings or conflicts; starting a reviewer (the conversation does, from the printed line); the choice of the next story (the list with its line).
Built after `story-list-line.md` (the order) and `story-three-things.md` (the checklist).

## Measured
This project, 17-12 to 23-12, 90 merged PRs.

| What | Number |
|---|---|
| Ships per PR | median 2, one in ten 5 or more |
| Last reviewer's word to the merge | median 6 min, one in ten over 30 min, longest 70 min |
| Last green check to the merge | under 1 min: the merge waits by itself |
| `pr-shipper` runs, most of them one command and its report | 75 since 20-12, 3.9% of all cost |

The machine's wait is solved. What is left are the hand-overs between the steps.

## What is wrong today

| Place | Today | Effect |
|---|---|---|
| `review-refusal.js:40` | a normal story that was never reviewed is not asked for its card-reviewer | `ready()` names nobody |
| The two lens reviews of a risky story | only a line in `notice.md` | no merge check misses them |
| `notice.md:36` | reviewers start right after each ship | another PR merges first, the review is partly void |
| `notice.md:41` | the conversation runs the catch-up after each merge | forgotten, or run twice |
| `notice.md:45` | the conversation never ships; an agent does | 75 agent runs for one command each |
| An open checklist line | found by the merge, after reviews and checks | the line is built, all reviews start again |

## Use cases
- Has shipped and wants to know who reads it → Spec value 1
- Has two PRs open and starts the reviewers of the right one → Spec value 2
- Left a checklist line open → Spec value 3
- Has merged and wants the other branches up to date → Spec value 4
- Has a reviewer that stopped without an answer → Spec value 5
- Ships a plain branch without an agent → Spec value 6
- Works without GitHub checks → Spec value 1
- Has a profile without reviews → Spec value 1

## User journeys
First and daily:
- 1. "Login form" is built, the conversation ships it 2. "Readers: card-reviewer. Its turn: now." 3. it approves 4. `trickster merge 12 --auto` merges, does the catch-up, says who is next. → test: ship-to-merge
- 1. "Search" is shipped while "login form" waits for its merge 2. "Its turn: after login form" 3. that merge ends with "Next: search, start card-reviewer". → test: ship-to-merge
Failure and recovery:
- 1. A reviewer stops without a verdict 2. the conversation gets "start again: card-reviewer for search at 3f2a91c" at once. → test: reader-again
- 1. The catch-up meets a conflict 2. the merge stays done, the conflict is named with story and file. → test: ship-to-merge
Another person or machine:
- 1. A PR merged by a teammate on GitHub 2. the next ship or merge works out the turn from GitHub's state. → test: ship-to-merge
Leaving and off:
- 1. A story on hold keeps its PR 2. it holds up nobody's turn. → test: ship-to-merge

## Spec values
1. **Who must read it: one function**, `rolesNeeded()`, asked by ship, by the merge check and by `trickster next`. So what ship names is exactly what the merge asks for.

   | Change | Readers |
   |---|---|
   | normal, never reviewed or reviewed before | card-reviewer |
   | short text | card-reviewer; a steering text: security-reviewer |
   | long text with a steering text | both |
   | strict profile | card-reviewer and security-reviewer |
   | risky story | card-reviewer, security-reviewer, and card-reviewer with `Lens: windows-process` and with `Lens: performance` |
   | profile with `review: none` | as today: only the readers of a steering or risky change |

   - The merge check refuses with every missing reader in one message, the lenses by their name. A lens approval stays over a clean merge of the base like the other two.
   - Fixed in `review-refusal.js:40`: a story never reviewed is asked for its card-reviewer. An approval the user gave counts as today.
   - A diff that cannot be read names card-reviewer and security-reviewer.
   - A screen story: ship names the picture check first and the readers after it, as the start check demands today.
2. **When**: a review starts only at the PR's turn to merge. The turn goes by the story order: the first shipped, unmerged story that is not on hold and does not wait for the user.
   - Ship ends with two lines:
     `Readers for "search" at 3f2a91c04: card-reviewer, security-reviewer`
     `Its turn: after "login form" (PR 12)` or `Its turn: now, start them`
   - Readers who already approved this head, or whose approval still counts, are left out. None left: `Readers: none missing`.
   - It is a line, not a gate: a reviewer started earlier is not refused.
3. **Open checklist lines first.** Ship asks the same check as the merge. With open lines it ships, then prints them with their commands instead of the readers: `No review yet: 2 lines open`. After the last tick the next ship, or `trickster next <id>`, names the readers.
4. **The merge does the catch-up**, after it released its lock, for a single, a queued and a train merge (there once for each merged PR, at the end).
   - It prints the catch-up's own lines, word for word. In a project with `syncScope: none` that is "skipped: syncScope none", never "branches up to date".
   - A conflict, a dirty folder or a failure never makes the merge fail: `catch-up not finished: trickster story catch-up --merged <sha>`. Running it again does no harm.
   - Then one line for the next PR in order: `Next: "search" (PR 14), start card-reviewer`, or `ship it again first` when the catch-up moved its branch.
5. **A reviewer that stopped without a verdict** is named again at once: the stop hook queues `start again: <role> for <title> at <head>` for the conversation. Not while its own background command still runs. At the second silent stop the question of today comes instead.
6. **Who ships**: `notice.md` and the skill say: the conversation runs `trickster ship` in the background when nothing is red. `trickster:pr-shipper` is for a conflict or a red check only.
   - `notice.md:36` says "review only at the PR's turn to merge"; line 41 no longer asks for the catch-up command.
   - The conversation starts the reviewers and reads each report first, as today.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `rolesNeeded()`, the merge check, the lens approvals | 2 |
| B | Ship's lines: readers, turn, open lines | 1 |
| C | Merge: catch-up and next | 1 |
| D | A silent reviewer is named again; texts | 1 |

One PR. The parts are its checklist. D's texts can ship first: they alone save most shipper runs.

## Touches
**Files and callers**:
- A: `scripts/checks/short-path.js` (home of `rolesNeeded`; callers `scripts/hooks/review-settle.js`, `scripts/ship/approval-carry.js`, `scripts/story/next.js`, `scripts/story/mains.js`, `scripts/story/overlap.js`); `scripts/ship/review-refusal.js`; `scripts/ship/approval-carry.js`
- B: `scripts/ship/ship.js`; new `scripts/ship/turn.js` (order in, whose turn out)
- C: `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/ship/train-github.js`; `scripts/ship/base-sync.js` is called, not changed
- D: `scripts/hooks/agent-gates.js`

**Texts**: `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `docs/checks.md`; new `docs/changes/1157-built-to-merged.md`
**Old tests**: `test/unit/short-path.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/unit/phase5c-checks-router.test.js`; `test/story/guardrails-rounds.test.js`, `test/ship/dropped-verdicts.test.js`; `test/docs/orchestrate-skill.test.js`, `test/docs/phase4b-docs.test.js`, `test/docs/phase4b-docs-targets.test.js`, `test/docs/switch-part-f.test.js`; the merge tests listed below
**Lanes**: ship, merge, story, unit, docs
**Build items**: 5
**Route**: risky (the merge check)
**In flight**: `story-list-line.md` gives the order, `story-three-things.md` the checklist check in `ready()`; #1190 edits `notice.md` too

**Reuse**: `readersOf`, `askedOf`, `verdictAt`, `catchUp`, `afterMerge`'s place in both trains, the hook's queue to the conversation. New: none exists that says whose turn it is; `turn.js`.

**Merge tests without a card-reviewer's verdict**: measured 23-12 on a scratch copy with value 1's check for a never reviewed story: 71 tests in 20 of the 60 files of `test/merge/` turn red, 13 more in 9 files elsewhere, none in `test/ship/`. They keep what they check and only get an approval.

| Get it from | Files (red tests) |
|---|---|
| `test/helpers/secured.js`, which records the card-reviewer beside the security-reviewer | `test/merge/`: `ci-route-merge` 2, `ci-route-review` 2, `gates-read-profile-ci` 4, `lane-folder-gate` 1, `lane-reuse-guards` 10, `lane-reuse-review` 1, `local-gate-switch-merge` 6, `local-gate-switch-prints` 1, `merge-wait` 6, `profile-proof-compare` 2, `profile-proof-merge` 2, `required-ci-run-merge` 5, `ship-merge-fixes` 4, `ship-merge` 4; `test/unit/lane-reuse-3` 1 |
| their own setup | `test/merge/`: `design-gate` 6, `gates-read-profile` 3, `look-ok-stale-merge` 6, `merge-pipeline` 1, `phase5b-merge` 3, `ship-merge-test-only` 2; `test/story/`: `story-check` 3, `story` 2, `words-only` 1; `test/unit/`: `import` 1, `look-ok-chat-guards` 1, `look-ok-chat` 2, `review-approval-head` 1, `ui-look` 1 |

Not measured: a risky story's lens approvals.

## Not taken
| What the bigger version adds | Reason |
|---|---|
| `trickster finish <story>`: one command that ships, waits for reviewers, merges and catches up, with a lock, exit codes, `finishWait` and `--dry` | it has to stop for each reviewer anyway, because the conversation starts them. So it is still typed twice, and needs its own lock, wait, crash recovery and queue rules. Everything it would know is in the two commands |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The command starts the reviewers | they would run outside the session: not seen, not stoppable from the app |
| Refuse a review before its turn | sometimes an early read is wanted; a line is enough |
| A hook that ships when the builder ends | the report is read first |

## Design probe
Uncovered: a story shipped outside the order (a hotfix) → it goes first when it stands first in the list; the line follows the list.
General form: each command ends with who does what next.
Wins: about 70 agent runs fewer in three days; no review that is void before it counts.
Cost: a merge takes up to a minute longer in projects with a catch-up; a normal story without a review no longer merges.
Changeability: a new kind of reader is one row in `rolesNeeded()`.

## Rollout
- No state, config or format change.
- PRs open at the update: a normal story without a verdict now needs one; the refusal names it. Lens reviews of a risky story that were given count.
- Undo: the older version; no data differs.

## Contract
| Item | Change |
|---|---|
| `trickster ship` | two more lines at the end; codes as today |
| `trickster merge` | runs the catch-up, two more kinds of lines; codes as today |
| the merge's refusal | names the card-reviewer of a never reviewed story, and the lenses |
| `trickster story catch-up --merged <sha>` | kept |

## Test plan
Journey ship-to-merge (`test/ship/ship-to-merge.test.js`), fake `gh`, real git:
  1. Each row of value 1: ship's names and the merge's missing names are the same list; all approved → merged
  2. Two shipped stories → "now" and "after …"; the first merges → "Next: …"; the first on hold, or waiting for the user → the second's turn is now
  3. Two open lines → shipped, no readers named; ticked, `next` → the readers
  4. Merge with `syncScope` touching, none, a conflict, a dirty folder → merged each time, the catch-up's own words
  5. Killed between merge and catch-up → the command by hand gives the same end; race: two merges at once → each catch-up runs once
  6. Train of three, one left out → a catch-up for each merged one, none for the other
Journey reader-again (`test/story/reader-again.test.js`):
  1. A stop without a verdict → one line with role, title and head; a background command still running → none; the second stop → the question of today
Rules (`test/unit/roles-needed.test.js`): each row; `review: none`; an unread diff; a lens approval over a clean base merge, and over one that touches the PR's files
Test files: `test/ship/ship-to-merge.test.js`, `test/story/reader-again.test.js`, `test/unit/roles-needed.test.js`

## Status
- 23-12: answered 23-12, ready to agree: two commands, `ship` and `merge`, each with all its own steps. The tests that merge without a verdict are listed under Touches.

## Critique
Critic: spec-reviewer at 76b2a8531e383a20bfc1057c75c56faeb29f0e76, 7 findings; its smaller version is taken
- 1 taken: no second queue; the merge's own queue stays, its catch-up runs inside it → value 4.
- 2 taken: reviews start at the PR's turn → value 2.
- 3 taken: one `rolesNeeded()`, with never reviewed stories and lenses → value 1.
- 4 falls away: no exit codes → Not taken.
- 5 taken: a silent reviewer is named again; the wait falls away → value 5.
- 6 taken: open lines are read before the reviews → value 3.
- 7 taken: the catch-up's own words, the text for shipping, no `finishWait`, no `--dry` → values 4 and 6.

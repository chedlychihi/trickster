<!-- template: spec v4 -->
# From "built" to "merged" without steps to remember (#1157)

Feature: `trickster merge` finishes by itself and brings the other branches up to date; `trickster ship` names every reader still missing.
Targets: none (no screen change).
Goal: after a build, no step between shipping and merging depends on somebody remembering it.
Concepts: problem prospective memory failure; implementation post-merge hook
Who: the main conversation and the merge it starts by itself, at every PR.
Flow:
  1. The conversation or trickster runs `ship` → the last line names who still has to approve, lenses included.
  2. `merge` meets a draft whose check is still running → it waits, opens the draft and merges.
  3. `merge` has merged → it brings the other open story branches up to date and prints the catch-up's lines.
Who can do what: nothing new; who may ship, approve or merge stays as today.
Created / changed: merge commits of the base in other stories' local worktrees, after a merge; nothing is pushed.
Ends / cleanup: nothing new is stored.
Settings: none new; `merge.syncScope`, `syncMax` and `syncTimeoutSeconds` tune the catch-up as today.
Notifications: none new.
Reuse: `catchUp` (`scripts/ship/base-sync.js`), `afterMerge` (`scripts/story/worktree-do.js`, the one place all three merge paths call), `open` (`scripts/ship/opens-green.js`), `owedLine` (`scripts/ship/review-refusal.js`), `has` (`scripts/ship/merge-queue.js`). New: `scripts/ship/after-merge.js`, the loop over merged commits.
Not included: see Alternatives and non-goals.
Open questions: see Design probe, "Uncovered".

## Compared with main (26-12)

Read from the code at `origin/main`; no command was run against it.

| Row of the 23-12 spec | Now |
|---|---|
| 1 a never reviewed story is not asked for its card-reviewer | solved: PR 670 (#1307), `review-refusal.js` |
| 2 code without a story merges unread | solved for this project's work branches: PR 670 (#1307); a fork or automation PR is a person's plain merge, by choice |
| 3 the two lens reviews are only a line in `notice.md` | still true |
| 4 reviewers start right after each ship | still true |
| 5 the conversation runs the catch-up after each merge | still true |
| 6 the conversation never ships, an agent does | solved: PR 642 (#1256), trickster ships a built head itself |
| 7 an open line or low is found by the merge | still true |

| Value of the 23-12 spec | Now | Here |
|---|---|---|
| 1 one `rolesNeeded()` | changed: `reviews()` and `owed()` are that function; lenses are not in it | value 2 |
| 2 reviews at the PR's turn | changed: ship ends with "still to approve" (PR 670); no turn | turn dropped |
| 3 open lines first | still true | dropped: merge refuses with the commands |
| 4 merge does the catch-up | still true | value 3 |
| 5 a silent reviewer is named at every stop | still true; the second stop asks (`agent-gates.js`) | dropped |
| 6 who ships | solved: PR 642 | value 3, one stale line |

Rows and values together: 7 still true, 4 solved, 2 changed.

## Use cases
- Merges while the last check job still runs → Spec value 1
- Has a risky story and forgets a lens review → Spec value 2
- Merges and has other stories open → Spec value 3
- Queues two merges → Spec value 3
- Runs a merge train → Spec value 3
- Wants the lens reviews enforced → Not included
- Was cut off between merge and catch-up → Not included

## User journeys
First and daily:
- 1. A story is shipped 2. "still to approve 3f2a91c: card-reviewer" 3. it approves 4. `merge 12 --auto` merges and prints the catch-up's lines. → test: finish
Failure and recovery:
- 1. The catch-up meets a conflict 2. the merge stays done, the story and file are named. → test: finish
Another person or machine:
none: a catch-up only touches worktrees of this clone
Leaving and off:
- 1. `syncScope: none` 2. the merge prints "skipped: syncScope none". → test: finish

## Spec values
1. **A merge waits for the last check job, then merges.** A shipped draft that the merge's own wait turned green is opened before the Version commit is pushed. It never ends with "draft until its check is green; run merge again" for a check the merge waited for.
2. **Ship names a lens that never read a risky story**: the "still to approve" line also lists `card-reviewer/windows-process` and `card-reviewer/performance`. Ship and `trickster next <id>` print it. A lens that gave any verdict on the story is not listed again. It is a line, never a refusal.
3. **The merge runs the catch-up**, for a single merge and both trains, after the cleanup, once per merge commit.
   - It prints the catch-up's lines word for word.
   - A branch whose PR waits in the merge queue is skipped: "skipped: queued to merge".
   - A conflict, a dirty folder or a failure never changes the merge's exit code: `catch-up not finished: trickster story catch-up --merged <sha>`.
   - `notice.md` and the orchestrate skill stop asking the conversation to run it. Re-ship and delta review stay as written there.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A draft opens after the merge's own wait | 1 |
| B | Ship and next name a lens that never read | 1 |
| C | The merge runs the catch-up; texts | 3 |

Each ships alone, in any order. B edits a gate file and takes the security review; A and C change no gate.

## Touches
**Files and callers**:
- A: `scripts/ship/dev-release.js` `devHead` (caller: `merge.js`): after `waitChecks` on the PR's own head, call `open` of `opens-green.js`. Cause, read and not reproduced: a carried Version commit's checks are pending when `merge.js` tries to open the draft.
- B: `scripts/ship/review-refusal.js` `owedLine` (callers: `sayOwed` for `ship.js`, `scripts/story/next.js`); `owed` stays as it is.
- C: new `scripts/ship/after-merge.js`; `scripts/story/worktree-do.js` `afterMerge` (callers: `merge.js`, `train.js`, `train-github.js`); `scripts/ship/base-sync.js` (queued skip); `scripts/ship/train-github.js` (the merged commit on each `landed` entry: its members have none on GitHub).

**Texts**: C: `skills/orchestrate/notice.md` (the catch-up; the tiny route no longer ends at `pr-shipper`), `skills/orchestrate/SKILL.md`; one `docs/changes/` note.
**Gone or changed**: none: no command, key or message is removed.
**Old tests**: `| Test file | Do | What, or into which test | Part |`

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/opens-green.test.js` | keep | gets the Version commit case | A |
| `test/story/catch-up.test.js` | keep | the command by hand | C |
| `test/ship/own-cleanup-keeps.test.js` | keep | runs `afterMerge`; extra catch-up lines | C |

**Lanes**: ship, story, unit, docs (not checked with `trickster map touches`).
**Build items**: 5
**In flight**: #1351 (cleanup) may edit `worktree-do.js`; C lands first. Open PRs not checked.

## Alternatives and non-goals
| Left out | Cost higher than gain |
|---|---|
| Reviews only at the PR's turn, with a turn order | new ordering logic; void reviews were never measured, and approvals carry over a clean merge |
| Lens approvals required by the merge | gate and carry code; without the carry every catch-up voids them |
| Ship prints open lines and lows first | the merge already refuses with the commands |
| A silent reviewer named at every stop | the second stop already asks; the completion notice shows the first |
| The owner's accept no longer covers a steering text's security review | only the owner's own accept does that (`accept.js`) |
| `merge` on a merged PR redoes the catch-up; a "Next:" line | rare; `story catch-up --merged` and `trickster next` exist |
| One `finish` command | two commands, the owner's choice 23-12 |
| #1351, the merge keeping its own branch and worktree | stays its own story: it deletes branches, needs its own review, and shares no rule with these parts. Its Version commit half would fit one part (`worktree-rule.js`); `merged.from` already covers one such commit, so its cause needs a reproduction first |

## Design probe
Uncovered: an own merge logs the catch-up, not the chat: Not included; an old head's lens review counts: Not included; a base merge under a clean busy worktree: Not included (as today).
General form: each command does its own follow-up, at the one place all its paths pass.
Wins: one remembered command less per merge; no second `merge` after a late check job (three times in two days).
Cost: a merge takes up to `syncTimeoutSeconds` longer and holds the merge lock that long; later merges queue.
Changeability: a new step after a merge is one call in `after-merge.js`.
Loop: none: every step ends inside the command that opens it

## Rollout
- No state, config or format change; the older version undoes it.
- The catch-up runs only when the clone has an open story with a branch.

## Contract
| Item | Change |
|---|---|
| `trickster merge`, `merge --train` | print the catch-up's lines; exit codes as today |
| `trickster ship`, `trickster next <id>` | "still to approve" may name the lenses |
| `trickster story catch-up --merged <sha>` | kept; one new line, "skipped: queued to merge" |

## Test plan
Journey finish (`test/story/merge-catch-up.test.js`), fake `gh`, real git:
  1. Merge with another story open on a shared file → that branch holds the base, its lines are printed, nothing is pushed
  2. A conflict, a dirty folder, a failing catch-up → merged, exit 0, the line says what to run
  3. `syncScope: none` → "skipped: syncScope none"
  4. Two queued merges → the queued PR's branch is skipped and its worktree is cleaned after its own merge
  5. Local train of two, GitHub train → a catch-up per merge commit, one for the GitHub train
Rules:
- `test/ship/opens-green.test.js`: a dev-channel merge `--auto` on a draft with the check pending → waits, opens, merges; a red check → still refused, stays a draft
- `test/unit/owed-lenses.test.js`: risky story, no lens verdict → both named; one verdict → the other; normal story → none; the merge's refusals unchanged
Test files: `test/story/merge-catch-up.test.js`, `test/ship/opens-green.test.js`, `test/unit/owed-lenses.test.js`

## Status
- 26-12: compared with main and cut to three parts. Next: a critic reads the changed values, then `spec-ready`.
- Recommended answers taken, unattended 26-12: keep values 1 to 3 as written; drop the rows under "Alternatives and non-goals"; #1351 stays apart.

## Critique
The first three reads were of the longer spec; "dropped 26-12" marks what has since left it.

Critic: spec-reviewer at 76b2a8531e383a20bfc1057c75c56faeb29f0e76, 7 findings
- 1 taken: no second queue → value 3.
- 2 dropped 26-12: the PR's turn.
- 3 done on main, PR 670: one function names the readers.
- 4 falls away: no exit codes.
- 5 dropped 26-12: the silent reviewer.
- 6 dropped 26-12: open lines first.
- 7 taken: the catch-up's own words → value 3.

Critic: spec-reviewer 23-12 at 7a452869, 8 findings
- 1 done on main, PR 670: code without a story.
- 2 dropped 26-12: `review: none`, main's rule stands.
- 3 dropped 26-12: rerun after a kill, the command by hand stays.
- 4 taken: the queued branch is not moved → value 3.
- 5 dropped 26-12: the turn's table.
- 6 dropped 26-12: the silent reviewer's line.
- 7 dropped 26-12: lens approvals in the gate; lens names → value 2.
- 8 taken: the 260-line files get no lines → Touches C.

Critic: spec-reviewer 23-12 at 14c03677, 6 findings
- 1 dropped 26-12: the turn after a CHANGES.
- 2 dropped 26-12: open lines' check.
- 3 taken: one caller of the catch-up → value 3.
- 4 dropped 26-12: inputs of `rolesNeeded()`.
- 5 dropped 26-12: turn outputs.
- 6 dropped 26-12: approvals in the merge tests, no gate change now.

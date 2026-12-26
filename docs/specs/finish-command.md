<!-- template: spec v4 -->
# From "built" to "merged" without steps to remember (#1157)

Feature: `trickster merge` finishes in one run when the last check is still running.
Targets: none (no screen change).
Goal: a merge started while the last check is still running ends merged, without a second start.
Concepts: problem race condition
Who: the main conversation and the merge it starts by itself, in a project that publishes dev versions on the GitHub route.
Flow:
  1. The conversation runs `merge` on a shipped draft whose check is running → it waits, opens the draft and merges.
  2. The draft cannot be opened after the wait → nothing is pushed, and the output says why.
Who can do what: nothing new; who may ship, approve or merge stays as today.
Created / changed: nothing new; the Version commit is pushed only once the draft is open.
Ends / cleanup: nothing new is stored.
Settings: none.
Notifications: none new.
Reuse: `open` (`scripts/ship/opens-green.js`), called from `devHead` (`scripts/ship/dev-release.js`) after its own wait.
Not included: re-ship and delta review after a catch-up run by hand; a train that leaves out a draft whose check is pending (`opens-green.js:107`).
Open questions: none.

## Compared with main (26-12)

Read from the code at `origin/main`; no command was run against it.

| Row of the 23-12 spec | Now |
|---|---|
| 1 a never reviewed story is not asked for its card-reviewer | solved: PR 670 (#1307), `review-refusal.js` |
| 2 code without a story merges unread | solved for this project's work branches: PR 670 (#1307); a fork or automation PR is a person's plain merge, by choice |
| 3 the two lens reviews are only a line in `notice.md` | solved: #1256, the next step names both lenses (`steps-review.js:32-33`, `steps-plan.js:144`, `test/story/open-steps.test.js:116-142`); the merge does not require them |
| 4 reviewers start right after each ship | still true |
| 5 the conversation runs the catch-up after each merge | still true |
| 6 the conversation never ships, an agent does | solved: PR 642 (#1256), trickster ships a built head itself |
| 7 an open line or low is found by the merge | still true |

| Value of the 23-12 spec | Now |
|---|---|
| 1 one `rolesNeeded()` | changed: `reviews()` and `owed()` name the readers; lenses are the next step's |
| 2 reviews at the PR's turn | changed: ship ends with "still to approve" (PR 670); no turn |
| 3 open lines first | still true, dropped: merge refuses with the commands |
| 4 merge does the catch-up | still true, dropped |
| 5 a silent reviewer is named at every stop | still true, dropped: the second stop asks (`agent-gates.js`) |
| 6 who ships | solved: PR 642 |

Rows and values together: 6 still true, 5 solved, 2 changed.

## Use cases
- Starts a merge while the last check is still running → Spec value 1

## User journeys
First and daily:
- 1. A story is shipped as a draft 2. `merge 12 --auto` while its check runs 3. the check passes 4. the draft opens and the PR merges. → test: merge-waits
Failure and recovery:
- 1. The draft cannot be opened 2. nothing is pushed, the reason is printed 3. the same command again merges. → test: merge-waits
Another person or machine:
none: the wait and the draft are read from GitHub
Leaving and off:
none: nothing to switch off or to leave behind

## Spec values
1. **A merge waits for the last check, then merges.** After the merge's own wait on the PR's head, a shipped draft is opened before the Version commit is pushed.
   - It never ends with "draft until its check is green; run merge again" for a check the merge waited for.
   - Still a draft: the merge stops before the push, nothing is pushed, and it says why.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The draft opens after the merge's own wait, before the push | 1 |

## Touches
**Files and callers**:
- `scripts/ship/dev-release.js` `devHead` (caller: `merge.js`): after `waitChecks` (`dev-release.js:161`), a draft PR goes to `open` of `opens-green.js` with `required`; the PR object `merge.js` holds gets the result. Still a draft: throw before `push`.
- Cause, read and not reproduced: a carried Version commit's checks are still pending when `merge.js` tries to open the draft.

**Gone or changed**: none: no command, key or message is removed.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/opens-green.test.js` | keep | gets the two new cases | A |

**Lanes**: ship (not checked with `trickster map touches`).
**Build items**: 1
**In flight**: open PRs not checked.

## Alternatives and non-goals
| Left out | Reason |
|---|---|
| The merge runs the catch-up | `syncScope: none` here makes it a no-op, and the merge already handles a behind PR (`bring-in.js`, #756; `upToDate` on the dev channel; `behindOk`) |
| Ship and `next` name a lens that never read | row 3: the next step already names both |
| Reviews only at the PR's turn | new ordering logic; void reviews were never measured |
| Open lines at ship; a silent reviewer named at every stop | the merge refuses with the commands; the second stop asks |
| One `finish` command | two commands, the owner's choice 23-12 |
| #1351, the merge keeping its own branch and worktree | its own story: it deletes branches and needs its own review |

## Design probe
Uncovered: a merge with `--no-wait` and the train's left-out draft: Not included.
General form: whoever waits for a check acts on it in the same run.
Wins: no second `merge` after a late check job (three times in two days).
Cost: two or three GitHub calls more for a draft.
Changeability: the one place is after the wait in `devHead`.
Loop: none: the step ends inside the command that opens it

## Rollout
- No state, config or format change; the older version undoes it.
- Opening the draft earlier may start a CI run on the old head: not tried.

## Contract
| Item | Change |
|---|---|
| `trickster merge` | waits and merges where it refused; a draft it cannot open: refused before the push, nothing pushed |

## Test plan
Journey merge-waits (`test/ship/opens-green.test.js`), fake `gh`, real git, dev channel:
  1. `merge --auto` on a draft: the parent's check goes from pending to green, the Version commit's own check stays pending → opened, merged
  2. `FAKE_GH_READY_DOWN`: `pr ready` fails → refused with the reason, no Version commit on the PR's branch; the same command again, `pr ready` working → merged
Rules: none beyond the journey.
Test files: `test/ship/opens-green.test.js`

## Status
- 26-12: compared with main, cut to one part after the critic's read. Next: `spec-ready`.
- Unattended 26-12: the catch-up and the lens line are dropped; the story's old checklist lines are handled by the orchestrator.
- tests first: eca4076a

## Critique
The first three reads were of the longer spec; "dropped" marks what has since left it.

Critic: spec-reviewer at 76b2a8531e383a20bfc1057c75c56faeb29f0e76, 7 findings
- 1 dropped: no second queue, no catch-up now.
- 2 dropped: the PR's turn.
- 3 done on main, PR 670: one function names the readers.
- 4 falls away: no exit codes.
- 5 dropped: the silent reviewer.
- 6 dropped: open lines first.
- 7 dropped: the catch-up's own words.

Critic: spec-reviewer 23-12 at 7a452869, 8 findings
- 1 done on main, PR 670: code without a story.
- 2 dropped: `review: none`, main's rule stands.
- 3 dropped: rerun after a kill.
- 4 dropped: the queued branch, no catch-up now.
- 5 dropped: the turn's table.
- 6 dropped: the silent reviewer's line.
- 7 dropped: lens approvals in the gate.
- 8 dropped: the 260-line files are not touched.

Critic: spec-reviewer 23-12 at 14c03677, 6 findings
- 1 dropped: the turn after a CHANGES.
- 2 dropped: open lines' check.
- 3 dropped: the catch-up's caller.
- 4 dropped: inputs of `rolesNeeded()`.
- 5 dropped: turn outputs.
- 6 dropped: approvals in the merge tests, no gate change.

Critic: spec-reviewer 26-12 at 46c9bc5e, 6 findings
- 1 taken: still a draft after the wait stops before the push → value 1, test 2.
- 2 taken: the catch-up is dropped → Alternatives.
- 3 taken: the lens line is dropped, row 3 is solved → Alternatives.
- 4 declined: the story's old checklist lines are not the spec's; the orchestrator handles them.
- 5 taken: Feature and Goal say only the one run → Not included names the rest.
- 6 falls away with the catch-up.
Owner: recommended answers, unattended 26-12, values 28dd4d4f, main 9fc70490c

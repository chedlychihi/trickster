<!-- template: spec v4 -->
# One command from "built" to "merged" (#1157)

Feature: `trickster finish <story>` ships the branch, gets the reviews, waits for GitHub, merges and brings the other branches up to date. It stops only where somebody has to think, and says who.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a merge asked by an agent, a merge at a head nobody reviewed, "merged" said of a queued merge, two runs for one story, a red check hidden behind a wait.
Goal: after a build the conversation types about five commands and reads each answer; the steps between them are always the same.
Who: the main conversation, once or twice a story. The user reads one line at the end. Notifications: none new. Settings: value 9.
Grouped in: none.
Not included: starting the builder; fixing findings or conflicts; several stories in one call (each has its own run, merges queue as today); the choice of the next story (the list with its line).

## Measured
This project, 17-12 to 23-12, 90 merged PRs; cost 20-12 to 23-12, in fresh-input units (a re-read token 0.1, a written one 1.25, an answer token 5).

| What | Number |
|---|---|
| Ships per PR | median 2, one in ten 5 or more |
| Last reviewer's word to the merge (70 of them) | median 6 min, one in ten over 30 min, longest 70 min |
| Last green check to the merge | under 1 min: the merge already waits by itself |
| `pr-shipper` runs, most of them one command and its report | 74 since 20-12, 3.9% of all cost |

So the machine's wait is solved. What is left are the hand-overs between the steps.

## What exists and stays

| Step | Today | Here |
|---|---|---|
| Ship | `trickster ship`; `auto-ship.js` only for a first PR without GitHub checks | called |
| Which readers a change needs | `review-refusal.js` `reviews`, `short-path.js` `readersOf` | asked, never decided again |
| Reviews by Codex | `trickster codex review`, roles in `codexReviews` | called |
| An approval over a clean merge of the base | `approval-carry.js` | used |
| Wait for GitHub, every gate, the merge, the queue | `trickster merge <pr> --auto` | called |
| Catch-up | `trickster story catch-up --merged <sha>` | called |
| Clean-up of the merged story | `worktree-do.js` | runs inside the merge |

## Use cases
- Has a finished build and wants it merged without steering it → Spec value 1
- Gets the reviewers it still needs named, ready to start → Spec value 3
- Gets a red check and all findings as one list → Spec value 4
- Has a risky story by day and wants to be asked once → Spec value 5
- Comes back after a crash or a closed session → Spec value 2
- Works without GitHub checks → Spec value 8
- Runs two stories at the same time → Spec value 7

## User journeys
First and daily:
- 1. "Login form" is built 2. `finish 12` ships it and names two reviewers to start 3. they are started, `finish 12` runs again in the background 4. "login form: merged; 2 branches up to date". → test: finish
Failure and recovery:
- 1. A reviewer finds a fault while the check is red 2. the run waits for both and ends with one list 3. the builder fixes it 4. `finish 12` starts at the ship again. → test: finish
- 1. The session closes during the wait 2. `finish 12` later goes on where the facts say. → test: finish
Another person or machine:
- 1. A subagent types it 2. refused, nothing shipped. → test: finish-guards
Leaving and off:
- 1. The user's autoMerge is off 2. everything runs up to "ready, waits for you". → test: finish-guards

## Spec values
1. **The command**: `trickster finish <story> [--dry]`. It does the first step below that is not done, then the next, until one stops it. `--dry` names the step and does nothing.

   | # | Step | Done when | Stops with |
   |---|---|---|---|
   | 1 | Ship | the branch head is the PR's head, or only a merge of the base or a version commit is between them | a conflict, an unapproved test group, no PR text |
   | 2 | Reviews | each needed reader approved this head (carried approvals count) | "start these" or the findings |
   | 3 | Look | no screen changed, or the user said Look OK | "yours: look at the picture" |
   | 4 | Merge | GitHub says merged | the merge's own refusal, word for word |
   | 5 | Catch-up | it ran for this merge | nothing: a conflict is named in the last line |

2. **No memory of its own.** The step is worked out from the facts, git and the PR at every start. Only a lock names the running process; a dead one's is taken over.
3. **Reviews.**
   - Roles listed in `codexReviews` run at once, one after the other.
   - For the others it prints one line each (role, model from the agent settings, first line of the brief, the head) and ends: `start: security-reviewer for "login form" at 3f2a91c…`.
   - Started again while they work, it waits for their verdicts. None running and none given: it prints the line again.
   - On a screen story the picture check comes first, as today; only then the others are named.
4. **One fix list.** A CHANGES or a red check does not end the wait: it ends when the check and every started reader have an answer. Then it prints the failing tests and all findings together, with the builder's hand-off file. It never answers a finding.
5. **The merge is the one of today**, with `--auto`: the switch, the night run, two reviewers on risky work, no merge past a red check, a config or workflow change only by the user, open checklist lines. `finish` has no option that passes one of them. By day a risky story ends "ready, waits for you".
6. **Only the main conversation.** The caller is read once at the start and handed to ship and merge. A subagent is refused by the guard and by the command.
7. **Merged means merged.** A merge that was queued behind another is watched until GitHub shows it merged or the queue has dropped it. A second `finish` of the same story answers "already running since 14:02".
8. **Without GitHub checks** the ship's own local check takes the place of the wait; the steps are the same.
9. **Setting**: `work.profiles.<name>.finishWait`, minutes it waits for running reviewers, default 60, 0 to 240 (0: never wait, only name them). The wait for GitHub keeps `prGate.ciWaitMinutes`.
10. **Ends**: one last line, always `<title>: <state>; <who does what>`.

    | Code | Meaning | Example |
    |---|---|---|
    | 0 | merged | `login form: merged; 2 branches up to date, "search" has a conflict in src/list.js` |
    | 3 | the conversation is next | `login form: start security-reviewer` |
    | 4 | the user is next | `login form: ready, waits for you (risky, by day)` |
    | 1 | it broke | `login form: ship failed: <the command's own line>` |

11. **The shipper agent stays for work that needs thinking**: a conflict, a red local check. The plain ship is this command, run in the background by the main conversation; the text that forbids it to ship says so.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The step reader: facts, git and PR in, next step out | 1 |
| B | The command: runs, waits, lock, last line | 2 |
| C | Guard and caller; the setting | 2 |
| D | Texts | 1 |

One PR. The parts are its checklist.

## Touches
**Files and callers**: new `scripts/ship/finish.js`, `scripts/ship/finish-step.js`; `bin/trickster.js`; `scripts/ship/merge.js` and `scripts/ship/ship.js` (take the caller, return the PR and sha); `scripts/ship/merge-queue.js` (is this PR still queued); `scripts/hooks/fact-guard.js`; `scripts/lib/config-work.js`; `scripts/story/workflow-map-steps.js` (command of review, shipped, merged)
**Texts**: `skills/orchestrate/notice.md`, `skills/orchestrate/SKILL.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `docs/checks.md`; new `docs/changes/1157-finish.md`
**Old tests**: `test/story/workflow-map.test.js`, `test/unit/workflow-map.test.js`, `test/unit/work-profiles.test.js`; those of merge and ship stay as they are
**Lanes**: ship, merge, story, unit, lib, docs
**Build items**: 6
**Route**: risky (it merges)
**In flight**: agent settings (#1101) gives the model of value 3; the two stories of the story model change the texts and the merge's checklist gate first

**Reuse**: `linkedStory`, `readHandoff` (branch, PR text), `waitChecks`, `verdictAt`, `atGate`, `catchUp`, `agent` of `away-merge.js`, the stale lock helper. New: none exists that names the next step from facts and then does it; `trickster next` names it for people and only reads.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A longer `trickster merge` that also ships and reviews | the merge is a gate; a gate that starts work is harder to trust |
| A hook that starts it after the builder | see question 2 |
| One run for all stories | one stuck story would hold the others; the merge queue already orders them |
| A saved list of done steps | it could differ from the facts |

## Design probe
Uncovered: a fix commit by hand between two runs → Spec value 1, step 1 ships it.
General form: "facts in, next step out" as one function; `trickster next` can read it later.
Wins: about 70 shipper runs less in three days; one line to read instead of five.
Cost: one waiting process a story, no tokens while it waits.
Changeability: a new step is one row in `finish-step.js`.

## Rollout
- No state or config format change; the setting is optional. An older version does not know the command and works as before.
- First real run: a docs story, then a normal one, then a risky one at night.
- Undo: stop using it; the single commands stay.

## Contract
| Item | Change |
|---|---|
| `trickster finish <story> [--dry]`, exit codes 0, 1, 3, 4, last line | new |
| `work.profiles.<name>.finishWait` | new, optional |
| `ship`, `merge`, `codex review`, `story catch-up` | kept: words, codes, output |

## Test plan
Journey finish (`test/ship/finish.test.js`), fake `gh`, fake `codex`, real git:
  1. Built, not shipped → a PR exists, two start lines, code 3; both verdicts recorded, run again → merged, catch-up ran for that sha, code 0
  2. Codex allowed for one role → that review ran, only the other is named
  3. Red check and a CHANGES that comes later → one list with both, code 3; a fix commit → shipped again, only the voided approvals are asked
  4. Killed during the wait, started again → no second PR, no second review, merged
  5. A merge queued behind another → no "merged" before GitHub says so; dropped from the queue → code 1 with its line
  6. Race: two runs of one story → one works, the other says since when
  7. A screen story → the picture check is named alone, then the readers, then "yours: look at the picture"
  8. No GitHub checks → the local check decides, merged
Journey finish-guards (`test/merge/finish-guards.test.js`):
  1. Refused: a subagent, by the guard and by the command → nothing shipped
  2. autoMerge off; risky by day; a config change; an open checklist line; a red check → never merged, the merge's own words, code 4 or 3
  3. An hour of waiting → the caller of the start still counts
Rules (`test/unit/finish-step.test.js`): each row of value 1 from facts alone; an approval of an older head; a moved head during the wait
Test files: `test/ship/finish.test.js`, `test/merge/finish-guards.test.js`, `test/unit/finish-step.test.js`

## Decided, not asked
| Decision | Because |
|---|---|
| The name `finish` | `ship` and `merge` are taken and mean one step each |
| It never sends a fix brief | findings need a look at the code first |
| A catch-up conflict does not make it fail | the story is merged; the other one has its own next step |
| `auto-ship.js` stays | projects without GitHub checks still use it |

## Status
- 23-12: draft, not read by a critic, not agreed. Next: critic, then the questions. Built after the story model.

## Questions for the user
1. **Who starts the Claude reviewers?**
   - The conversation, from the printed lines (Recommended). You see them run as today. Example: `finish` says "start security-reviewer"; one start, then `finish` again.
   - The command starts them as Claude processes of its own. One call instead of two, but they run outside the session: you do not see them work and cannot stop them from the app.
2. **Does it start by itself when a builder says DONE?**
   - No, the conversation reads the report first (Recommended). Example: "done, but the empty list is not handled" is caught before anybody reviews it.
   - Yes. A few minutes faster at night; a half-done build then costs two reviews.

<!-- template: spec v4 -->
# Risky work starts, gets a third round and merges by the owner's rules (#1289)
Feature: risky work by itself
Goal: finished or ready risky work no longer waits without saying why.
Concepts: problem lost caller identity, silent failure; implementation process id as proof of origin, work queue; code `away-merge.js:agent`, `merge-queue.js:add`, `steps-merge.js:refusalOf`, `next-start.js:startsOf`, `round-cap.js:unattendedRefusal`
What it is: trickster's own merge counts as the main conversation's, a night run starts risky stories, and a night fix round may follow an open security finding.
Why: the automatic merge of a risky pull request refuses itself, and a night run never starts a risky story.
How it works for you: approved and green risky work merges by itself where your switches allow it, or the reason reaches the main conversation.
What changes: less work stands still; no check, review or switch is dropped.
Who: an owner who lets trickster merge or run at night.
Use case: the owner expects an approved, green risky pull request to merge by itself, and it is refused unseen.
Flow:
  1. trickster starts `merge <pr> --auto` after the last approval → it merges, or the story's `merge refused` line says why and what to run.
Who can do what: main conversation and trickster's own start merge; an agent asking on its own is refused as today.
Created / changed: `pr` in a `starts` row of `merge-state.json`; a queued refusal is added to `auto-merge-<id>.log`.
Ends / cleanup: both go with the files that hold them today.
Settings: none new; `autoMerge`, `riskyMerge`, `nightRun` as today.
Notifications: a refusal is told once through the existing `merge refused` row.
Reuse: the functions under `Concepts:`; nothing new beside them.
Not included: the merge of 24-12 that died while waiting and left its lock (not reproduced); a merge typed with a shell variable or from a script still reads as unknown and is refused.
Open questions:
1. At night, does a risky spec whose line reads `Owner: recommended answers, unattended` count as agreed? Recommended: no, only `Owner: agreed` (your yes, from the night's question round), so nobody builds and merges risky work you never read.

## Use cases
- The owner's risky pull request is approved and green and merges by itself → Spec value 1
- The owner starts a night run and an agreed risky story is built → Spec value 2
- A security finding stays open at night and one more fix round runs → Spec value 3

## User journeys
First and daily:
- 1. both reviewers approve, check green 2. trickster's own merge merges it → test: own-start
- 1. type a night run 2. the agreed risky story is offered and built → test: night-start
Failure and recovery:
- 1. a queued merge is refused 2. the story's line says why and what to run → test: queued-refusal
Another person or machine: none: same as First and daily above
Leaving and off: none: with the switches off, risky work waits as today

## Spec values
1. "By day an approved (both reviewers) and green risky pull request merges by itself, as in a night run."
2. "A night run also starts risky stories with an agreed spec, never Away."
3. "At night, more may be answered once per story also while a security finding is open; it still merges only after the security reviewer's approval."

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the automatic merge keeps its caller and says why it stops | 1 |
| B | a night run starts risky stories | 1 |
| C | a fix round over an open security finding | 1 |

### A: the automatic merge
Ways the caller is lost, read in the code, not reproduced:

| Way | Where | Fix |
|---|---|---|
| The own start marks itself `auto-merge`, which reads as an agent | `auto-next.js:startMerge`, `away-merge.js:agent` | the mark reads as the main conversation only when `merge-state.json` `starts` holds this process id; read under its lock, which `startMerge` holds while it writes the id |
| A queued PR keeps the first asker; a later ask is dropped | `merge-queue.js:add` | an ask by the main conversation replaces an entry queued by an agent |
| A queued run's refusal leaves the story silent: its log says `queued behind` | `steps-merge.js:refusalOf` | `merge-queue.js:tell` adds its `trickster:` line to that log, and `refusalOf` reads it |

- An agent that sets `TRICKSTER_AGENT=auto-merge` itself is in no `starts` row: refused.
- The `merge refused` line ends with `trickster merge <pr>`; today its 200-character cut can drop the command.
- `riskyMerge` off: the sentence in `auto-merge.js:mayMerge` does not reach the user, since `next.js` then starts no merge. The approved row of a risky story adds `Risky work is a second switch that only you can allow: type "risky merge on".` where `riskyWaits` is true, once per clone (`offered` fact, `offers.js`).
- Follows from value 1: in Away, trickster's own start now merges as `work.awayMerge` allows; today it is refused as a subagent. A risky PR still never merges by day in Away.

### B: night start
- One predicate `riskyHeld` in `next-start.js`, used by `startsOf` (line 40) and `ready-list.js:rowOf`.
- A risky story is free only with `nightRun` on, not Away, and an agreed spec (open question 1).
- Card, tests first and security review stay (`cards.js:chainOf`).
- `skills/orchestrate/modes.md` says it.

### C: more at night
- `round-cap.js:unattendedRefusal`: `more` passes an open security `CHANGES` when `nightRun` is on and not Away.
- `accept` and `split` stay refused; the one answer per story and night stays.
- No approval is written, so the merge still needs the security reviewer's.
- The refusal sentence in `skills/orchestrate/notice.md` (Round cap) changes with it.

## Touches
**Files and callers**

| File | Function | Callers |
|---|---|---|
| `scripts/ship/away-merge.js` | `agent` | `hold`, `merge.js`, `auto-merge.js:mayMerge` |
| `scripts/ship/auto-next.js` | `startMerge` | `autoShip`, `ship.js:askMerge` |
| `scripts/ship/merge-queue.js` | `add`, `tell` | `merge.js`, `around` |
| `scripts/story/steps-merge.js` | `refusalOf`, `textOf` | `keysOf`, `steps-plan.js` |
| `scripts/story/next-start.js` | `startsOf` | `ready-list.js`, `cli-line.js`, `cli-status.js`, `orchestrate.js`, `points-apply.js`, `steps-plan.js` |
| `scripts/story/round-cap.js` | `unattendedRefusal` | `cli-inbox.js` |

**Gone or changed:** changed the meaning of the `auto-merge` mark (A); changed the refusal over security `CHANGES` for `more` (C).

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/next-step-merge.test.js` | update | the own start and the queued refusal | A |
| `test/story/ready-list.test.js` | keep | risky stays left out without a night run | B |
| `test/merge/gaps-run-22-12-unattended.test.js` | keep | Away keeps the refusal | C |

**Lanes:** not checked.
**Build items:** 3.
**In flight:** PR 704 (#1293) changes which built stories ship by themselves; not checked for shared files. PR 716 (#1391) is about lanes.

## Alternatives and non-goals
- The queue stores who asked and the own start stores the story's last asker: rejected, a hook start has no asker.
- Treat every `auto-merge` mark as the main conversation: rejected, any agent could set it.
- A switch for night risky starts: rejected, the night run is the owner's typed yes.

## Design probe
Uncovered: a merge child that dies while waiting → Not included
General form: one proof that trickster itself started a process, usable by another automatic start.
Wins: finished risky work merges without a typed command.
Cost: one file read per own merge.
Changeability: who may start risky work is one predicate, `riskyHeld`.
Loop: opened by the automatic merge start; closed by the `merged` fact or the `merge refused` row; if neither, the main conversation sees the approved story in `trickster next` and the watch (not tried).

## Rollout
- No config change. A `starts` row without `pr` is read as before.
- A head whose automatic merge was already refused is not started again: run `trickster merge <pr> --auto` once.
- Undo: revert.

## Contract
- Changed: `story answer --unattended "more"` passes an open security finding in a night run.
- Changed: `story orchestrate --ready` no longer says `left out: risky route` for an agreed risky story in a night run.
- Added: the risky switch sentence on the approved row; the command at the end of `merge refused`.
- Kept: every other refusal line.

## Test plan
Journey own-start (`test/merge/next-step-merge.test.js`):
  1. trickster starts the merge of an approved, green risky PR with `riskyMerge` on → merged
  2. Refused: an agent with `TRICKSTER_AGENT=auto-merge` → `asked by auto-merge`, nothing merged
  3. Race: the own start queues, then the main conversation asks → one queued run, judged as main
Journey queued-refusal (`test/merge/next-step-merge.test.js`):
  1. a queued own merge is refused → `merge refused` with the reason and `trickster merge <pr>`
Journey night-start (`test/story/next-start.test.js`):
  1. night run on → the agreed risky story is next and reads `ready`
  2. Refused: Away, no night run, or no agreed spec → held as today
Rules (unit tests): `more` over security `CHANGES` passes only in a night run without Away, once; `accept`, `split` refused (`test/story/gaps-run-22-12-unattended.test.js`). The risky switch sentence shows with `riskyMerge` off, once, never with it on.
Test files: `test/merge/next-step-merge.test.js`, `test/story/next-start.test.js`, `test/story/ready-list.test.js`, `test/story/gaps-run-22-12-unattended.test.js`

## Status
- Draft. Not tried: no code path above was run, except that `merge $p --auto` in a shell loop matches no logged call.
- Next: critic, then open question 1.

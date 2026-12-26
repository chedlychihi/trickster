<!-- template: spec v4 -->
# Risky work starts, gets a third round and merges by the owner's rules (#1289)
Feature: risky work by itself
Goal: finished or ready risky work no longer waits without saying why.
Concepts: problem lost caller identity, silent failure; implementation process id as proof of origin, work queue; code `auto-merge.js:mayMerge`, `merge-queue.js:add`, `steps-merge.js:refusalOf`, `next-start.js:startsOf`, `round-cap.js:unattendedRefusal`
What it is: trickster's own merge counts as the main conversation's, a night run starts risky stories, and a night fix round may follow an open security finding.
Why: the automatic merge of a risky pull request refuses itself, and a night run never starts a risky story.
How it works for you: approved and green risky work merges by itself where your switches allow it, or the reason reaches the main conversation.
What changes: less work stands still; no check, review or switch is dropped.
Who: an owner who lets trickster merge or run at night.
Use case: the owner expects an approved, green risky pull request to merge by itself, and it is refused unseen.
Flow:
  1. trickster starts `merge <pr> --auto` after the last approval → it merges, or the story's `merge refused` line says why and what to run.
Who can do what: main conversation and trickster's own start merge; an agent asking on its own is refused as today.
Created / changed: `pr`, `risky` and `again` in a `starts` row of `merge-state.json`; `own` on a queue entry; a queued refusal in `auto-merge-<id>.log`.
Ends / cleanup: each goes with the file that holds it.
Settings: none new; `autoMerge`, `riskyMerge`, `nightRun` as today.
Notifications: a refusal is told once through the existing `merge refused` row.
Reuse: the functions under `Concepts:`; new only the proof of the own start and `riskyHeld`.
Not included: the merge of 24-12 that died while waiting and left its lock (not reproduced); a merge typed with a shell variable or from a script still reads as unknown and is refused.
Threat model: a sloppy agent, not a hostile one (it could write `merge-state.json` itself). Classes to test: mark set by hand; mark plus an old row's id; right id but another PR; head moved; state file unread.
Open questions: none.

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

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the automatic merge keeps its caller and says why it stops | 2 |
| B | a night run starts risky stories | 1 |
| C | a fix round over an open security finding | 1 |

### A: the automatic merge
Proven: ten `.trickster/auto-merge-<pr>.log` files hold `is risky, asked by auto-merge` (read by the critic). The other ways are read in the code, not reproduced.

| Way | Where | Fix |
|---|---|---|
| The own start reads as an agent | `auto-next.js:startMerge`, `auto-merge.js:mayMerge` | the risky question accepts a proven own start, outside Away only |
| A queued PR keeps the first asker | `merge-queue.js:add` | a later ask of the main conversation (a proven own start counts) replaces the entry: arguments, caller, session. `--auto` never replaces a plain one; an agent's ask never replaces |
| A queued refusal stays silent | `merge-queue.js:tell`, `steps-merge.js:refusalOf` | see below |

- **Proof:** right after reading the arguments, `merge.js` matches process id and PR to one `merge-state.json` `starts` row, under the lock `startMerge` holds while writing, and keeps the row's head as `ctx.own`. Anything unread is an agent.
- That head is compared once, with the first `gh pr view`, before `bringIn` pushes; a different head makes it an agent's ask. Later `mayMerge` calls use that answer.
- An agent's stop, check or ship may cause the start; the gate then protects the merge: both approvals at the head and a green check.
- `away-merge.js:agent` and `hold` stay: in Away the own start is refused as today, night run on or not.
- A queue entry keeps `by: "auto-merge"` plus `own: "<head>"`; `take`, `around` and `main` hand it on in `cause`. Away turned on while it waits still refuses.
- `mayMerge` throws its by-day risky refusal with `error.risky`; `merge.js` then sets `risky: true` on the matching `starts` row.
- `startMerge` also takes a `merge-refused` row whose start is marked, once `riskyTimes` allows it, with the same checks (green ship at the head, nothing waiting on the user). It writes the new row without the mark and with `again: true`; a row with `again` is never marked.
- Every `autoShip` and every watch round also asks `startMerge` for all marked stories, not only its own.
- The error text of `mayMerge` stays. Only the `merge refused` row shows the short reason, read from the mark, also for a story risky only by its files: `risky: waits for you, type "risky merge on"`.
- The `merge refused` row ends with `trickster merge <pr> --auto`, added after the 200-character cut. A refusal that waits for the owner keeps its own words ("with their yes, …") and gets no command added.
- `refusalOf`, in this order: (1) a `trickster: ` line after the last `queued behind` line is the refusal; (2) the PR's entry is in the queue, or the merge lock's process is alive: quiet; (3) else `its queued merge never ran`, with that command.
- `tell` also gets the head of the first `gh pr view` (`cause.head` changes when `bringIn` pushes). Before it asks for a session, it appends `trickster: <first line of the reason>` to `auto-merge-<id>.log`. No `starts` row with that PR and head: no log line.

### B: night start
- `critiqueOf` also returns `owner.by`: `agreed` or `unattended`.
- One predicate `riskyHeld` in `spec-ready.js`, beside `readRefusal`, reads the Owner line of every spec of the story, never `item.agreed`. It reads the night run and Away itself.
- It returns null or a text that all readers show: `risky route` (Away, or no night run) or `risky: its spec needs your yes` (night run, a spec without `Owner: agreed`).
- It applies only while unattended, plus always in `--ready`. By day nothing changes. Work with a tests-written or built fact goes on.
- It is asked in `cards.js:gateReasons` where `start` is true (start hook, `can-start`, Codex) and in `next-start.js:startsOf`, in place of the `risky route` line. `steps-plan.js` passes no `unattended`, which would also switch on `needs you`.
- `ready-list.js:rowOf` uses its text. Only `risky route` is left out before the spec check. In a night run the spec rows come first; a spec with `Owner: recommended answers, unattended` reads `needs your answer: <text>`.
- Card, tests first and security review stay (`cards.js:chainOf`). `skills/orchestrate/modes.md` says it.

### C: more at night
- `round-cap.js:unattendedRefusal`: `more` passes an open security `CHANGES` when `nightRun` is on and not Away.
- `accept` and `split` stay refused; the one answer per story and night stays.
- No approval is written, so the merge still needs the security reviewer's.
- The refusal sentence in `skills/orchestrate/notice.md` (Round cap) changes with it.

## Spec values
1. "By day an approved (both reviewers) and green risky pull request merges by itself, as in a night run."
2. "A night run also starts risky stories with an agreed spec, never Away."
3. "At night, more may be answered once per story also while a security finding is open; it still merges only after the security reviewer's approval."

## Touches
**Files and callers**

| File | Function | Callers |
|---|---|---|
| `scripts/ship/auto-merge.js` | `mayMerge` | `merge.js`, `train.js` |
| `scripts/ship/merge.js` | proof, mark, queue entry | the CLI, `merge-queue.js:around` |
| `scripts/ship/auto-next.js` | `startMerge`, `autoShip`, `askShips` | hooks, the watch, `ship.js:askMerge` |
| `scripts/ship/merge-queue.js` | `add`, `take`, `tell`, `around` | `merge.js` |
| `scripts/story/steps-merge.js` | `refusalOf`, `textOf` | `keysOf`, `steps-plan.js` |
| `scripts/story/spec-ready.js` | `critiqueOf`, `riskyHeld` | `steps-plan.js`, `card-spec-reasons.js`, `cards.js`, `next-start.js`, `ready-list.js` |
| `scripts/story/next-start.js` | `startsOf` | `ready-list.js`, `steps-plan.js`, `cli-line.js`, `cli-status.js`, `orchestrate.js`, `points-apply.js` |
| `scripts/story/ready-list.js` | `rowOf` | `lines` |
| `scripts/story/cards.js` | `gateReasons` | `start-list.js`, `codex/jobs.js` |
| `scripts/story/round-cap.js` | `unattendedRefusal` | `cli-inbox.js` |
| `skills/orchestrate/modes.md`, `notice.md` | text | agents |

**Gone or changed**: changed `asked by auto-merge` (A); changed `queued behind` (A); changed `left out: risky route` (B)

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/next-step-merge.test.js` | update | the own start and the queued refusal | A |
| `test/merge/merge-pipeline.test.js` | keep | a queued merge keeps its caller | A |
| `test/merge/merge-train-lock.test.js` | keep | a held lock queues the merge | A |
| `test/merge/gaps-23-12-queue.test.js` | keep | `tell` with no session prints as today | A |
| `test/merge/away-merge.test.js` | keep | Away's merges as today | A |
| `test/merge/auto-merge-switch.test.js` | keep | risky refused by day, switches, the second-switch sentence | A |
| `test/merge/settings-and-day-merge.test.js` | keep | `riskyMerge` by day | A |
| `test/story/ready-list.test.js` | keep | risky stays left out without a night run | B |
| `test/story/gaps-run-22-12-unattended.test.js` | update | `more` passes at night over a security `CHANGES`, still refused in Away; `accept` and `split` stay refused | C |

**Lanes:** merge, ship, story, workflow-gaps, docs.
**Build items:** 4.
**In flight:** PR 716 (#1391) changes none of these files (read 26-12).

## Alternatives and non-goals
- The queue stores who asked and the own start stores the story's last asker: rejected, a hook start has no asker.
- Treat every `auto-merge` mark as the main conversation: rejected, any agent could set it.
- A switch for night risky starts: rejected, the night run is the owner's typed yes.

## Design probe
Uncovered: a merge child that dies while waiting and keeps its lock → Not included
General form: one proof that trickster itself started a process, usable by another automatic start.
Wins: finished risky work merges without a typed command.
Cost: one file read per own merge.
Changeability: who may start risky work is one predicate, `riskyHeld`.
Loop: opened by the automatic merge start; closed by the `merged` fact or the `merge refused` row, which a queued merge that never ran shows too.

## Rollout
- No config change. A `starts` row without `pr` is read as before and proves nothing.
- A head refused before this change carries no mark and is not started again: run `trickster merge <pr> --auto` once.
- Undo: revert.

## Contract
- Changed: `story answer --unattended "more"` passes an open security finding in a night run.
- Changed: `story orchestrate --ready` no longer says `left out: risky route` for an owner-agreed risky story in a night run.
- Changed: unattended, `next` and the start hook hold a risky story without `Owner: agreed`.
- Added on `merge refused`: the risky reason, `its queued merge never ran`, and `trickster merge <pr> --auto`.
- Kept: the words of a refusal that waits for the owner; every other refusal line.

## Test plan
Journey own-start (`test/merge/next-step-merge.test.js`):
  1. trickster starts the merge of an approved, green risky PR with `riskyMerge` on, or in a night run → merged
  2. Refused: the mark by hand, with an old row's id, for another PR, at a moved head, with the head moved while the entry waits, or with the state unread → `asked by auto-merge`, nothing merged
  3. Refused: Away, and Away plus a night run → the own start merges nothing
  4. Race: the own start queues, then the main conversation asks → one queued run, judged as main
  5. refused by day, then a night run starts and an event of another story comes → the same head merges, once
Journey queued-refusal (`test/merge/next-step-merge.test.js`):
  1. a queued own merge is refused → `merge refused` with the reason and `trickster merge <pr> --auto`
  2. the lock holder is killed → `its queued merge never ran`
  3. a refusal that waits for the owner → no command added
  4. a queued refusal while another merge runs → the reason shows
Journey night-start (`test/story/next-start.test.js`):
  1. night run on → the owner-agreed risky story is next and reads `ready`
  2. Refused: Away, no night run, or no agreed spec → held
  3. Refused: unattended with `Owner: recommended answers, unattended` → no test-writer or builder call; the start hook refuses both, and a Codex job is refused
  4. night run on, a risky spec with every finding answered and no Owner line → `needs your answer`
Rules (unit tests): `more` over security `CHANGES` passes only in a night run without Away, once; `accept`, `split` refused. A queue entry is replaced only as Part A says.
Test files: `test/merge/next-step-merge.test.js`, `test/story/next-start.test.js`, `test/story/start-list.test.js`, `test/story/ready-list.test.js`, `test/story/gaps-run-22-12-unattended.test.js`

## Critique
Critic: spec-reviewer 26-12 at e54123111, 8 findings
- 1: → Spec value 1
- 2: → Spec value 1
- 3: → Spec value 1
- 4: → Spec value 2
- 5: → Spec value 1
- 6: → Spec value 1
- 7: → Spec value 3
- 8: → Spec value 1
Critic: spec-reviewer 26-12 at 16d04c825, 5 findings
- 1: → Spec value 1
- 2: → Spec value 1
- 3: → Spec value 2
- 4: → Spec value 2
- 5: → Spec value 1
Owner: agreed 26-12, values f5d31a91, main c1d561114

## Status
- Draft, both reads' findings taken. Not tried: no code path above was run, except that `merge $p --auto` in a shell loop matches no logged call.
- Next: the owner's yes.

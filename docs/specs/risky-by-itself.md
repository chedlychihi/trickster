<!-- template: spec v4 -->
# Risky work starts, gets a third round and merges by the owner's rules (#1289)
Feature: risky work by itself
Goal: finished or ready risky work no longer waits without saying why.
Concepts: problem lost caller identity, silent failure; implementation process id as proof of origin, work queue; code `mayMerge`, `refusalOf`, `startsOf`, `unattendedRefusal`
What it is: trickster's own merge counts as yours, a night run starts risky stories, a night fix round may follow a security finding.
Why: the automatic risky merge refuses itself, and a night run starts no risky story.
How it works for you: approved, green risky work merges where your switches allow it, or you get the reason.
What changes: less work stands still; no check, review or switch is dropped.
Who: an owner who lets trickster merge or run at night.
Use case: the owner expects an approved, green risky pull request to merge by itself, and it is refused unseen.
Flow:
  1. trickster starts `merge <pr> --auto` after the last approval → it merges, or the story's `merge refused` line says why and what to run.
Who can do what: main conversation and trickster's own start merge; an asking agent is refused.
Created / changed: `pr`, `used`, `risky`, `again` in a `starts` row of `merge-state.json`; `own` on a queue entry; a queued refusal in `auto-merge-<id>.log`.
Ends / cleanup: each goes with the file that holds it.
Settings: none new; `autoMerge`, `riskyMerge`, `nightRun` as today.
Notifications: a refusal is told once through the existing `merge refused` row.
Reuse: the functions under `Concepts:`; new only the proof of the own start and `riskyHeld`.
Not included: the 24-12 merge that died waiting and left its lock (not reproduced); a merge typed with a shell variable or from a script stays unknown and refused.
Threat model: a sloppy agent, not a hostile one (it could write `merge-state.json`). Classes: the attack list.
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
Proven: ten `.trickster/auto-merge-<pr>.log` files hold `is risky, asked by auto-merge` (critic). The rest is read in code, not run.


`merge.js` is at 259 of 260 lines: proof, mark and head write go in new `scripts/ship/own-start.js`.

**Proof**
- After reading the arguments, `merge.js` matches process id and PR to a `merge-state.json` `starts` row, under `startMerge`'s write lock. The row's head is `ctx.own`. Anything unread is an agent.
- Matched only with `--auto`, `TRICKSTER_AGENT` `auto-merge` and no `cause.fromQueue`. A queued run is own only by its entry's `own`.
- The match uses the row up (`used`), so a reused process id proves nothing.
- The head is compared once, with the first `gh pr view`, before `bringIn` pushes; a different head makes it an agent's ask.
- Only that comparison is kept: every `mayMerge` call reads Away, the night run and `riskyMerge` again.
- An agent's stop, check or ship may cause the start; the gate still wants both approvals (at the head or carried) and a green check.
- `away-merge.js:agent` and `hold` stay: Away refuses the own start, night run or not.

**Queue**
- A later main-conversation ask replaces the entry (arguments, caller, session); `--auto` never replaces a plain one.
- A proven own start replaces only an agent's `--auto` entry, never main's. An agent's ask never replaces.
- An own entry keeps `by: "auto-merge"` plus `own: "<head>"`; `take`, `around` and `main` hand it on in `cause`.

**Mark and retry**
- `mayMerge` throws its by-day risky refusal with `error.risky`. Only a proven own run (direct or queued) then sets `risky: true`, on the row with its PR and head.
- `startMerge` also takes a marked `merge-refused` row, once `riskyTimes` allows it. In one `change()` call it reads the mark, clears it and writes the new row with `again: true`; a row with `again` is never marked.
- The retry asks `story.waitingOnUser` itself and needs, as the `approved` row does, green ship, green `run` at the head and `review` APPROVED.
- An approval the merge gate carries to that head counts as APPROVED (`approval-carry.js:atHead`).
- No retry starts while `awayHold(…, "merge")` is not null; the row keeps its mark.
- Each `autoShip` and watch round asks `startMerge` for all marked stories.

**Refusal**
- After each own push (`bringIn`, the Version commit of `devHead`), a proven own run writes the new head into its `starts` row.
- The error text of `mayMerge` stays. Only the `merge refused` row shows the short reason, read from the mark, also for a story risky only by its files: `risky: waits for you, type "risky merge on"`.
- The row ends with `trickster merge <pr> --auto`, added after the 200-character cut. A refusal that waits for the owner keeps its own words ("with their yes, …") and gets no command. The throw marks it (`owner`), and `merge-queue.around` writes the mark into the `starts` row.
- `refusalOf`, in this order: (1) a `trickster: ` line after the last `queued behind` line is the refusal; (2) the process that line names (`queued behind PR 7 (pid N)`, it runs the queue after it released the lock) or the merge lock's process is alive: quiet, a queued entry alone is not (a holder that died first left it, seen 26-12); (3) else `its queued merge never ran`, with that command.
- `tell` gets the head the run's row holds. Before it asks for a session, it appends `trickster: <first line of the reason>` to `auto-merge-<id>.log`. No `starts` row with that PR and head: no log line.

### B: night start
- `critiqueOf` also returns `owner.by`: `agreed` or `unattended`.
- One predicate `riskyHeld` in `spec-ready.js`, beside `readRefusal`, reads the Owner line of every spec of the story, never `item.agreed`. It reads the night run and Away itself.
- It returns null or: `risky route` (Away, or no night run), `risky: its spec needs your yes` (night run, no `Owner: agreed`).
- Applies unattended, and always in `--ready`; not by day, nor to work with a tests-written or built fact.
- Asked in `cards.js:gateReasons` where `start` is true (start hook, `can-start`, Codex) and in `next-start.js:startsOf`, replacing its `risky route` line. `steps-plan.js` passes no `unattended` (it would switch on `needs you`).
- `ready-list.js:rowOf` uses its text. Only `risky route` is left out before the spec check. In a night run the spec rows come first; a spec with `Owner: recommended answers, unattended` reads `needs your answer: <text>`.
- `needs-you.js:awayPlan` keeps its own `risky route`: it plans Away only.
- Card, tests first, security review stay (`cards.js:chainOf`); `skills/orchestrate/modes.md` says it.

### C: more at night
- `round-cap.js:unattendedRefusal`: `more` passes an open security `CHANGES` when `nightRun` is on and not Away.
- `accept` and `split` stay refused; the one answer per story and night stays.
- No approval is written: the merge still needs the security reviewer's.
- The refusal sentence in `skills/orchestrate/notice.md` (Round cap) changes with it.

## Spec values
1. "By day an approved (both reviewers) and green risky pull request merges by itself, as in a night run."
2. "A night run also starts risky stories with an agreed spec, never Away."
3. "At night, more may be answered once per story also while a security finding is open; it still merges only after the security reviewer's approval."

## Touches
**Files and callers**

| File | Function | Callers |
|---|---|---|
| `scripts/ship/own-start.js` (new) | proof, mark, head write | `merge.js`, `merge-queue.js` |
| `scripts/ship/auto-merge.js` | `mayMerge` | `merge.js`, `train.js` |
| `scripts/ship/merge.js` | calls, queue entry | the CLI, `merge-queue.js:around` |
| `scripts/ship/auto-next.js` | `startMerge`, `autoShip`, `askShips` | hooks, the watch, `ship.js:askMerge` |
| `scripts/ship/merge-queue.js` | `add`, `take`, `tell`, `around` | `merge.js` |
| `scripts/story/steps-merge.js` | `refusalOf`, `textOf` | `keysOf`, `steps-plan.js` |
| `scripts/story/spec-ready.js` | `critiqueOf`, `riskyHeld` | `steps-plan.js`, `card-spec-reasons.js`, `cards.js`, `next-start.js`, `ready-list.js` |
| `scripts/story/next-start.js` | `startsOf`, `lines` | `ready-list.js`, `steps-plan.js`; `lines`: `cli-line.js`, `cli-status.js`, `orchestrate.js` |
| `scripts/story/ready-list.js` | `rowOf` | `lines` |
| `scripts/story/cards.js` | `gateReasons` | `hooks/start-list.js`, `codex/jobs.js` |
| `scripts/story/round-cap.js` | `unattendedRefusal` | `cli-inbox.js` |
| `skills/orchestrate/modes.md`, `notice.md` | text | agents |

**Gone or changed**: changed `asked by auto-merge` (A); changed `queued behind` (A); changed `left out: risky route` (B)

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/next-step-merge.test.js` | update | the own start and the queued refusal | A |
| `test/merge/merge-pipeline.test.js` | keep | queued caller | A |
| `test/merge/merge-train-lock.test.js` | keep | held lock | A |
| `test/merge/gaps-23-12-queue.test.js` | keep | `tell`, no session | A |
| `test/merge/away-merge.test.js` | keep | Away | A |
| `test/merge/auto-merge-switch.test.js` | keep | switches | A |
| `test/merge/settings-and-day-merge.test.js` | keep | `riskyMerge` | A |
| `test/story/ready-list.test.js` | keep | no night run | B |
| `test/story/gaps-run-22-12-unattended.test.js` | update | `more` at night over a security `CHANGES` | C |

**Lanes:** merge, ship, story, workflow-gaps, docs.
**Build items:** 4.
**In flight:** PR 716 (#1391) changes none of these files (read 26-12).

## Alternatives and non-goals
- The queue and the own start store who asked: rejected, a hook start has no asker.
- Every `auto-merge` mark counts as main: rejected, any agent could set it.
- A night risky switch: rejected, the night run is the typed yes.

## Design probe
Uncovered: the dead merge child's lock → Not included
General form: one proof that trickster started a process itself, reusable.
Wins: finished risky work merges without a typed command.
Cost: a file read per own merge.
Changeability: one predicate, `riskyHeld`.
Loop: the automatic start opens it; `merged` or the `merge refused` row closes it.

## Rollout
- No config change. A `starts` row without `pr` is read as before and proves nothing.
- A head refused before this change has no mark: run `trickster merge <pr> --auto` once.
- Undo: revert.

## Contract
- Changed: `story answer --unattended "more"` (Part C); `story orchestrate --ready`, `next` and the start hook on risky stories (Part B).
- Added on `merge refused`: the risky reason, `its queued merge never ran`, the command.
- Kept: other refusals.

## Test plan
Journey own-start (`test/merge/next-step-merge.test.js`):
  1. trickster starts the merge of an approved, green risky PR with `riskyMerge` on, or in a night run → merged
  2. Refused: the mark by hand, with an old row's id, for another PR, at a head moved before or while queued, or with the state unread → `asked by auto-merge`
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

Attack list (`test/merge/own-start.test.js`, with own-start step 2), one test per security finding:

| Test | Case → must happen |
|---|---|
| `queued-agent-not-own` | own process takes an agent's entry for its PR, or a used row is matched again → agent |
| `retry-waits` | marked row with an open question or a new `CHANGES` → no start, mark kept; carried approval → one start |
| `away-during-wait` | Away turned on during the CI wait, night run on → refused |
| `mark-own-only` | agent's by-day ask → no mark; two hooks on a marked row → one start |
| `retry-not-in-away` | marked, Away plus night run → no start, mark kept; Away ends → one start |
| `refused-after-push` | refused after a base merge or a Version commit → the row shows the reason |
| `own-keeps-main` | main asks, then the own start queues → judged as main |

Isolation list:
- `merge-state.json` (shared by all worktrees): one `change()` lock per decision.
- `merge-queue/` (git common dir): entries taken by rename.
- `auto-merge-<id>.log`: one per story, matched by PR and head.
- No home folder, port or global git config.

Rules (unit tests): Part C's `more`, `accept`, `split`; Part A's queue replacement.
Test files: `test/merge/next-step-merge.test.js`, `test/merge/own-start.test.js`, `test/story/next-start.test.js`, `test/story/start-list.test.js`, `test/story/ready-list.test.js`, `test/story/gaps-run-22-12-unattended.test.js`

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
Security spec pass 26-12 at 1651537df, 7 findings
- 1: → Spec value 1
- 2: → Spec value 1
- 3: → Spec value 1
- 4: → Spec value 1
- 5: → Spec value 1
- 6: → Spec value 1
- 7: → Spec value 1
Owner: agreed 26-12, values f5d31a91, main c1d561114

## Status
- Built (26-12): parts A, B and C; tests first, then the code.
- Not tried: no real pull request has merged this way yet; after the merge the main conversation looks at the next approved, green risky one.

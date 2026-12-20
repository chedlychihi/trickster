<!-- template: spec v4 -->
# Heavy-job slots: one session's long job no longer blocks the others (#1107, issue #548)

Goal: a check or ship in one project does not wait 40 minutes on another session's job.

## Root cause
| Cause | Where |
|---|---|
| a Codex run takes a slot for the whole run, mostly waiting on the model | `scripts/codex/jobs.js` |
| a Light session starts only while no job at all holds a slot | `scripts/lib/heavy-slot.js`, `machine.js` |
| the wait line names holders, not the place in the queue; the queue order covers one clone | `scripts/lib/heavy-slot.js` |

## Behaviour
### 1. Codex
- A Codex run takes no heavy slot. Tests it runs inside its own job are not counted.
- `codex collect` keeps its slot: it runs the job's tests here.

### 2. Light mode limits its own session
| Case | Today | New |
|---|---|---|
| Light session, another session's job holds a slot, machine free | waits | takes a second slot |
| Light session, its own job holds a slot | waits | waits |
| machine under load | 1 slot in total | unchanged |
| Normal session beside a Light one | may take another slot | unchanged |

- A session is its clone and worktree.

### 3. Waiting line
`waiting for a heavy-job slot: 2nd of 3, held by check #1092 for 12 min`
- One queue across all clones and projects: ship rank inside a clone as today, then request time.
- A waiter whose process is gone is skipped.

## Use cases
- A Codex run is long and another project ships. → Spec value 1
- A Light session starts a check while another session checks. → Spec value 2
- A job waits. → Spec value 3

## User journeys
First and daily:
- ship while a Codex run works elsewhere: no wait. → test: heavy-slot-sharing
Failure and recovery:
- a holder or waiter process died: its row is skipped. → test: heavy-slot-sharing
Another person or machine:
- two projects share the queue and see their place. → test: heavy-slot-sharing
Leaving and off:
- machine under load: one job in total, as today. → test: heavy-slot-sharing

## Spec values
1. A running Codex job holds no heavy slot; collect does.
2. A Light session runs at most one heavy job of its own and is not stopped by another session's; under load the total is 1.
3. The wait line gives place, queue length, holder and how long it has held.

## Touches
scripts/codex/jobs.js, scripts/lib/heavy-slot.js, scripts/lib/machine.js, docs/checks.md, test/heavy-slot.test.js, test/journeys/heavy-slot-sharing.test.js, the test lane in trickster.config.json

**Reuse:** the slot and wait rows of `heavy-slot.js`, `pidAlive`, `process-start`.

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| A separate Codex slot | the run itself uses little of this PC |
| A second slot under load | owner: load means one job in total |
| A time estimate | owner: place and holder are enough |

## Design probe
Uncovered: Codex's inner tests add load nobody counts; the load reading covers it only after a job ends.
General form: a slot is held by work that loads this PC, and a mode limits its own session.
Wins: no 40-minute blocks; a visible queue.
Cost: a busier PC while Codex tests; one session field on the slot rows.
Changeability: who takes a slot stays at the `acquireHeavy` call sites.

## Rollout
Next trickster version; no key, no migration. An older clone still holds a slot for its Codex run until updated.

## Contract
No new command or key; slot and wait files gain a session field, old rows without it count as another session's.

## Test plan
Journey heavy-slot-sharing (`test/journeys/heavy-slot-sharing.test.js`, temp lock folder, fake codex): a running Codex job leaves the slot free; a Light session takes a second slot beside another session's job and not beside its own; under load one in total; the wait line shows place, length, holder and minutes across two clones; a dead waiter is skipped.

## Status
Draft from the owner's Q&A (20-12). Next: critic.

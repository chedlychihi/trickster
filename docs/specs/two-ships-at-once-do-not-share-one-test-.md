<!-- template: spec v4 -->
# Lanes that share one test database share one lock, so a second ship waits (#1153)

Goal: two ships of one project never run lanes that use the same test database at the same time; the second ship waits and says which lane and worktree it waits for.

Targets: none (no screen change).

Owner decision 21-12: take the recommended option everywhere (GitHub feedback #577 item 1).

## Root cause
| Cause | Where |
|---|---|
| each lane holds a lock named by its own name, per user and per main checkout; two lanes that touch one database (`db` and `unit`) hold two locks, so ship 1's `unit` runs beside ship 2's `db` | `scripts/lanes/runner.js:90` `acquireLane(lane.name, ...)`; `scripts/lib/artifacts.js:221-226` lock file `lane-<key>-<name>.json` |
| nothing in the lane config says "these lanes share a resource": `lock` is a bool, `alone` only orders lanes inside one check | `scripts/lib/config.js:52` `LANE`; `scripts/lanes/schedule.js:35-36` |
| the heavy slot counts jobs, not resources: ship 2 gets its slot while ship 1 still runs its other lanes | `scripts/lib/heavy-slot.js:90` `acquireHeavy`; `scripts/ship/ship.js:147` |
| the overlap is the likely cause of the 900 s unit-lane timeout (`timeoutMinutes` default 15, `runner.js:60`); the only source is feedback #577 item 1, not reproduced here. Default `lockWaitSeconds` 1800 is longer than 900 s: a second ship can wait about 30 min, then red `lock timeout`; a ship-level red for that wait is intended | `scripts/lanes/runner.js:60,90`; `scripts/lib/config.js:225` |
| the lock file holds only `{ pid, worktree, startedAt, start }`, never the holder's lane, so a wait line cannot name the lane | `scripts/lib/artifacts.js:233` |
| the test database path and temp folder are the project's own (its lane command and `env.pass`); trickster chooses none, so it cannot give each ship its own | `scripts/lanes/runner.js:77-100` |

## Use cases
- Two ships, lanes `db` and `unit` both set `lockGroup: "testdb"`: ship 2 waits until ship 1's lane of that group ends → Spec value 1
- No `lockGroup` set: every lane locks by its own name, as today → Spec value 2
- Two lanes of one group in one ship: they run one after the other → Spec value 3
- The holder is slow or never ends: ship 2 waits `lockWaitSeconds`, then red naming the holder → Spec value 4
- A group name that is no valid lane name: the config is refused → Spec value 5
- One ship, two lanes of one group, run side by side by `runtime.parallelLanes` (same pid holds the lock): the second waits for the first → Spec value 3
- A group named like another lane: they share that lane's lock → Spec value 8
- Lanes of one group with different `lockWaitSeconds`: each waits its own limit → Spec value 4
- Names differing only in case (`TestDB`, `testdb`): one lock on Windows and elsewhere → Spec value 9

## User journeys
First and daily:
- `db` and `unit` both `lockGroup: "testdb"`; ship 1 holds `db`; ship 2's `unit` prints exactly `waiting for testdb (lane db, held by <worktree>, pid <n>, since <time>)`, starts after it ends. → test: lane-lock-group
- No `lockGroup`: two lanes of different names run at once. → test: lane-lock-group
Failure and recovery:
- Holder process dead: lock taken over as today. → test: lane-lock-group
- Wait over `lockWaitSeconds`: red `lock timeout`, holder lane and worktree named; lanes of one group with different limits each wait their own. → test: lane-lock-group
- `lockGroup: "bad name"` or `"__proto__"`: config refused, key named. → test: lane-lock-group
Another person or machine:
- Another clone with its own main checkout: own lock key, no wait. → test: lane-lock-group
- One ship, `parallelLanes` on, two lanes of one group: never overlap (same-pid path). → test: lane-lock-group
Leaving and off:
- `lock: false`: no lock, group ignored. → test: lane-lock-group
- Group `db` on lane `unit`: shares lane `db`'s lock; `TestDB` and `testdb` are one lock file. → test: lane-lock-group
- After a wait, `reuse` may return ship 1's green of the same lane key: intended, as today. → test: lane-lock-group

## Behaviour
| Rule | What |
|---|---|
| R1 | New lane key `lockGroup` (string, lane-name pattern, optional). The lane lock file is `lane-<key>-<lockGroup ?? name>.json`, the name lower-cased; lanes with the same value share one lock |
| R2 | `lock: false` wins: no lock, group ignored |
| R3 | The lock fields gain `lane: <lane.name>` (a new `acquireLane` option `lane`); the wait line is exactly `waiting for <lock name> (lane <holder lane>, held by <worktree>, pid <n>, since <time>)`; an old lock with no `lane` prints `lane unknown` |
| R4 | `lockWaitSeconds` and stale-holder rules are unchanged; read per lane, so lanes of one group may differ in wait time |
| R5 | Name rule: same pattern as lane names (`config.js:50`); a group may equal a lane name, then they share that lane's lock; the lock file name is lower-cased (Windows is case-insensitive: `TestDB` and `testdb` are one lock; other systems follow, one rule) |
| R7 | `reuse` after a wait is unchanged: a green saved by the other ship under the same lane key may be reused (intended); another branch has another key |
| R6 | Trickster does not pick or isolate the project's database; the project's own `lockGroup` decides which lanes exclude each other |

## Spec values
1. Lanes with the same `lockGroup` run one at a time per user and main checkout; the second ship waits.
2. A lane without `lockGroup` locks by its own name, no change.
3. Two lanes of one group in one ship run in turn.
4. Wait past `lockWaitSeconds` (default 1800, per lane, longer than the 900 s lane timeout): red `lock timeout`, holder lane and worktree named; a ship-level red for a wait is intended.
5. `lockGroup` follows the lane-name pattern; anything else is a config error naming the key.
6. No default and no migration: the key is optional; this repo has no shared database, so its config does not change.
7. The waiting line names the lock name and the holder's lane; no extra "before starting" line.
8. A group may equal a lane name; they share that lane's lock.
9. The lock file name is lower-cased (recommended over refusing names that differ in case).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | config key, lock name and holder lane | 2 |
| B | texts | 1 |

Build items: A1 `scripts/lib/config.js:52` `LANE.lockGroup` (R1, R5) · A2 two edits: `scripts/lanes/runner.js:90` calls `acquireLane(lane.lockGroup ?? lane.name, { lane: lane.name, ... })` (the name is the lock name, so the wait line shows the group); `scripts/lib/artifacts.js:221-233` lower-cases the name in the file name, stores `lane` in the lock fields and prints it in `waitLine` (R1-R3, R5) · B1 `docs/specs/trickster.md` lane keys (line 341, block at 373) and `docs/changes/1153-lock-group.md`. Total 3: one PR.

## Reuse
`acquireLane`, `tryMachineLock`, `laneName` rule, `lockWaitSeconds`, `reapLaneLocks` (needs no change: it reads the pattern `lane-*.json`).

## Touches
| What | Files |
|---|---|
| Config | `scripts/lib/config.js:52` (`LANE`), `:225` lane defaults (no `lockGroup` default; unchanged) |
| Lock | `scripts/lanes/runner.js:90`, `scripts/lib/artifacts.js:221-233` (caller of `acquireLane`: `runner.js` only; `scripts/install/latest.js:44` reads `lane-*.json` locks by pattern and `worktree`: stays fine with the new `lane` field and lower-cased names) |
| Cache key | `scripts/ship/status.js:16` `entryKey` hashes the whole lane object: adding `lockGroup` to a lane changes its key once (one re-run), then it is stable; stated in the changes note |
| Docs | `docs/specs/trickster.md`, `docs/changes/1153-lock-group.md` (new) |
| Lanes | `test/lane-lock-group.test.js` gets a lane in `trickster.config.json` |
| Tests | `test/lane-lock-group.test.js` (new; helpers `test/helpers/lanes.js`, pattern of `test/lane-lock.test.js`) |
| Old tests | `test/lane-lock.test.js`, `lane-lock-rules.test.js`, `lane-locks-reap.test.js` (wait line text): search for "waiting for" before build |
| In flight | `gh pr list` 21-12: only #575 (test-suite move, draft); it moves test files, so rebase the new test's lane glob after it merges |
| Build items | 3 (A1, A2, B1) |

## Alternatives and non-goals
- Not chosen: one lane using `parts` (its commands run in turn under one lock, zero code): it loses per-lane cache and per-lane report granularity.
- Not chosen: lock the whole ship (the second ship waits even when lanes do not collide); a per-ship database path (the project's own).
- Not in scope: the heavy-slot queue; `timeoutMinutes`; a default group; naming other ships before a wait starts.

## Threat model
None: no process start, hook or gate changes. The group name goes into a file name, so it keeps the lane-name pattern (Windows first: no path characters, no `Object.prototype` name).

## Design probe
Screens: none.
Test: the journeys above, real runners in two worktrees as `lane-lock.test.js`.
Uncovered: two different projects sharing one machine database (locks are per main checkout).
General form: any resource lanes share (a port, a database, a folder).
Wins: one key stops the collision for any project.
Cost: the project names its group once.
Changeability: one optional key; removing it restores per-lane locks.
Holder death: the holder is the runner pid; a dead runner is taken over by the pid and start identity check (`artifacts.js` ~:170); `reapLaneLocks` and a worker kill leave no lock.

## Rollout
One PR (3 items). Optional key: no migration, no `REPAIRS` step.

## Contract
`lanes[].lockGroup` in `trickster.config.json`; the wait line gains the group name.

## Test plan
Journey `lane-lock-group` (`test/lane-lock-group.test.js`). Red today: shared-group wait across two worktrees; the exact wait line with lane and group; one ship with two lanes of one group; per-lane `lockWaitSeconds`; group equal to a lane name; case-only names; invalid group; wait over the limit names the holder lane. Guards (pass today, kept): no key runs both at once; `lock: false` ignores the group; dead holder taken over; another main checkout does not wait; `reuse` after a wait.
Guards in old tests: `test/lane-lock.test.js`, `lane-lock-rules.test.js`, `lane-locks-reap.test.js` stay green.

## Critique
Critic: spec-reviewer 21-12 at 034ca5b, 8 findings
- 1 taken: the lock file gets `lane`; A2 and Touches name `artifacts.js` (R3).
- 2 taken: A2 settled: `runner.js:90` passes the group as lock name, `artifacts.js` stores and prints the holder lane.
- 3 taken: journeys marked red or guard; the Test plan lists which.
- 4 taken: one-ship parallel case, exact wait line, per-lane `lockWaitSeconds`, group equal to a lane name, `reuse` after a wait (R7, intended).
- 5 taken: lock file name lower-cased (R5, Spec value 9).
- 6 taken: Touches in the required form: `config.js:225`, `install/latest.js:44`, `status.js:16` cache key, old tests, lanes, in flight, count.
- 7 taken: `parts` option added to Alternatives; Design probe names holder death handling.
- 8 taken: the 900 s claim cites #577 only; `lockWaitSeconds` 1800 against the 900 s timeout stated; a ship-level red for a wait is intended.
Owner: agreed 21-12, values c181bdd5, main 6e1bc5c04

## Status
Drafted 21-12, revised after the critic. No open owner questions. Agreed 21-12. Tests first: 27367fba. Built: Part A and B.

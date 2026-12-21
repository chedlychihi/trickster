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
| the overlap slowed the unit lane to its 900 s limit (`timeoutMinutes` default 15) | `scripts/lanes/runner.js:60` |
| the test database path and temp folder are the project's own (its lane command and `env.pass`); trickster chooses none, so it cannot give each ship its own | `scripts/lanes/runner.js:77-100` |

## Use cases
- Two ships, lanes `db` and `unit` both set `lockGroup: "testdb"`: ship 2 waits until ship 1's lane of that group ends → Spec value 1
- No `lockGroup` set: every lane locks by its own name, as today → Spec value 2
- Two lanes of one group in one ship: they run one after the other → Spec value 3
- The holder is slow or never ends: ship 2 waits `lockWaitSeconds`, then red naming the holder → Spec value 4
- A group name that is no valid lane name: the config is refused → Spec value 5

## User journeys
First and daily:
- Config: `db` and `unit` both `lockGroup: "testdb"`; ship 1 holds `db`; ship 2's `unit` prints `waiting for testdb (held by <worktree>, pid <n>, since <time>)` and starts after ship 1's lane ends. → test: lane-lock-group
- No `lockGroup`: two lanes of different names run at once. → test: lane-lock-group
Failure and recovery:
- Holder process dead: the lock is taken over as today. → test: lane-lock-group
- Wait over `lockWaitSeconds`: red `lock timeout`, holder named, no lock left. → test: lane-lock-group
- `lockGroup: "bad name"` or `"__proto__"`: the config is refused with the key named. → test: lane-lock-group
Another person or machine:
- Another clone with its own main checkout: its own lock key, no wait, as today. → test: lane-lock-group
Leaving and off:
- `lock: false` on a lane: no lock at all, its `lockGroup` is ignored. → test: lane-lock-group

## Behaviour
| Rule | What |
|---|---|
| R1 | New lane key `lockGroup` (string, lane-name pattern, optional). The lane lock file is `lane-<key>-<lockGroup ?? name>.json`; lanes with the same value share one lock |
| R2 | `lock: false` wins: no lock, group ignored |
| R3 | The wait line names the group when set: `waiting for <group> (held by <worktree>, pid <n>, since <time>)` |
| R4 | `lockWaitSeconds` and stale-holder rules are unchanged; read per lane, so lanes of one group may differ in wait time |
| R5 | Name rule: same pattern as lane names (`config.js:50`); a group may equal a lane name, then they share that lane's lock |
| R6 | Trickster does not pick or isolate the project's database; the project's own `lockGroup` decides which lanes exclude each other |

## Spec values
1. Lanes with the same `lockGroup` run one at a time per user and main checkout; the second ship waits.
2. A lane without `lockGroup` locks by its own name, no change.
3. Two lanes of one group in one ship run in turn.
4. Wait past `lockWaitSeconds` (default 1800): red `lock timeout`, holder named.
5. `lockGroup` follows the lane-name pattern; anything else is a config error naming the key.
6. No default and no migration: the key is optional; this repo has no shared database, so its config does not change.
7. The waiting line names the group; no extra "before starting" line.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | config key and the lock key | 2 |
| B | texts | 1 |

Build items: A1 `scripts/lib/config.js` `LANE.lockGroup` (R1, R5) · A2 `scripts/lanes/runner.js:90` passes `lane.lockGroup ?? lane.name`; `artifacts.js:215` wait line (R2-R3) · B1 `docs/specs/trickster.md` lane keys (line 341, block at 373) and `docs/changes/1153-lock-group.md`. Total 3: one PR.

## Reuse
`acquireLane`, `tryMachineLock`, `laneName` rule, `lockWaitSeconds`, `reapLaneLocks` (needs no change: it reads the pattern `lane-*.json`).

## Touches
| What | Files |
|---|---|
| Config | `scripts/lib/config.js` |
| Lock | `scripts/lanes/runner.js`, `scripts/lib/artifacts.js` |
| Docs | `docs/specs/trickster.md`, `docs/changes/1153-lock-group.md` (new) |
| Tests | `test/lane-lock-group.test.js` (new; helpers `test/helpers/lanes.js`, pattern of `test/lane-lock.test.js`) and its lane in `trickster.config.json` |

## Alternatives and non-goals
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

## Rollout
One PR (3 items). Optional key: no migration, no `REPAIRS` step.

## Contract
`lanes[].lockGroup` in `trickster.config.json`; the wait line gains the group name.

## Test plan
Journey `lane-lock-group` (`test/lane-lock-group.test.js`), each fails today:
- Two lanes with one `lockGroup` in two worktrees: the second does not start while the first holds; it starts after.
- Without the key both run at once.
- `lock: false` ignores the group.
- Invalid group refused; wait over the limit: `lock timeout`.
Guards: `test/lane-lock.test.js`, `lane-lock-rules.test.js`, `lane-locks-reap.test.js` stay green.

## Critique
Critic: pending

## Status
Drafted 21-12 from the code. No open owner questions. Next: critic, agree, tests first.

<!-- template: spec v4 -->
# Fix spec: a hard-killed lane worker leaves no lane processes behind (story #340)

Use case: a lane worker is killed hard (task manager, `taskkill /F`, `SIGKILL`, out-of-memory) while its lane runs; the lane's tree lives on, holds files and ports, and the next `setAside` fails with EPERM. This spec OWNS #340 (`docs/specs/test-layout-move.md` names it as not a part, built once here). Checked against `origin/main` aae817d8.
Not included: runner and worker both dead; on Windows a lane whose shell is gone (Known gaps; POSIX fixes it, owner 21-12).

## Root cause

- Runner (`runner.js`) starts the worker (`worker.js`), which starts the lane command. Only the worker kills the lane tree (`killTree`), from `abandon()`, the timeout or `close`.
- A hard kill runs no handler and no job dies with the worker: the tree survives, the runner sees `close` with no result (`runner.js:44`), nobody kills the lane.
- `abandon()` can leave survivors: after the `treeGone` timeout (`worker.js:68`, 10 s) it writes one stderr line and `finish(1)` runs (`worker.js:87`).

## Design (owner decision 21-12): a runner-side kill, no extra process per lane

The worker sends `{ lanePid, start }` at the lane spawn; the runner kills the lane at a result-less `close` (R1 to R4). No watcher process.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | A runner-side kill of a hard-killed lane worker's processes, built as one part (the one-part rule for a sub-story; owner 21-12). Build items: (1) shared tree-kill: `killTree(pid)` (new signature; the old one closes over the module-level `child`), `treeGone(pids)` (returns the survivors, writes nothing), `WAIT_MS`, and the `TRICKSTER_TREE_KILL` fake loading move out of worker.js (new `scripts/lanes/tree-kill.js`); (2) the worker sends `{lanePid, start}` once, and its `treeGone` caller writes its own stderr line, the `shortcut:` comment goes (`scripts/lanes/worker.js`); (3) record the lane pid and its start, at a result-less close reap (`watch`, `laneStart` in `scripts/lanes/tree-kill.js`, `scripts/lanes/runner.js`; one file, the module budget); (4) test, Known gaps line, changes note (`test/unit/lane-worker-reaper.test.js`, `docs/specs/trickster.md`, `docs/changes/`) | 4 |

## Use cases

- A worker is killed hard: the runner kills the lane's tree at `close` (R4, Spec value 10) → Spec value 6
- A worker killed with its tree: the pid is dead, nothing is killed (R4) → Spec value 6
- The runner is killed (existing path): the worker kills the tree as today → Spec value 9
- A lane times out or ends normally: the pid is never touched (R5) → Spec value 7
- Runner and worker both die: the tree lives on (Known gap) → Not included
- The lane's shell is gone, a backgrounded server runs on: POSIX group kill ends it (R4, R9) → Spec value 6
- The same on Windows: no tree found (Known gap, R9) → Not included
- The pid went to another program: start differs, nothing is killed (R3, R4) → Spec value 5
- The kill fails or survivors remain: one stderr line, no crash (R6) → Spec value 8
- `abandon()` left survivors: the runner kills again if the start matches (R6) → Spec value 6
- Tests and the runner use the fake kill `TRICKSTER_TREE_KILL` (R8) → Spec value 9

## User journeys

First and daily:
- 1. the owner ends a stuck lane worker 2. at `close` the runner kills the lane's tree 3. `server.js` is gone, the next `setAside` hits no EPERM → test: lane-worker-reaper
Failure and recovery:
- 1. the kill fails 2. one stderr line names the pid, the check is red as usual, no hang → test: lane-worker-reaper
- 1. a background server outlives its shell 2. the worker is killed 3. POSIX: server gone; Windows: it runs on (Known gap) → test: lane-worker-reaper
Another person or machine: none.
Leaving and off: none.

## Behaviour (the rules; the Contract below names them)

- R1: At the lane's `spawn` event (not at the `spawn` call: a spawn `error` sends nothing) the worker sends `{ lanePid, start }` once,
  only while `process.connected`; `start` comes from the clock at that event (`ownStart`-style, a digit string); a failed send is
  ignored (the lane runs on, nothing is reaped). A spawn `error` after the send is the R5 case.
- R2: The runner handles a `lanePid` message before its result branch (`runner.js:40`: any other message is taken as the result).
  It accepts the first one only: `Number.isSafeInteger`, above 1, at most `2**31 - 1`, neither its own pid nor the worker's, and
  `start` a digit string. When recording on Linux it also checks that the lane pid's ppid (field 4 of `/proc/<pid>/stat`, read as
  `statTicks` reads it) equals the worker's pid; a mismatch or unreadable file refuses it. Windows has no cheap parent check, so
  there a stranger's pid stays accepted as the worker's word (abuse row 1, the security-reviewer decides). `lanePid` arriving after
  the result is ignored (R5).
- R3: The runner records `{ pid, start }` from the message at once (a memory write); it reads `processStart(pid)` only at `close`
  (R4). Nothing is read at spawn, so no PowerShell runs per lane and the lane's start path is untouched.
- R4: At `close`, with no result and no `error` event, and a recorded pid: Windows: the pid is alive and its start read now matches
  the recorded one (`sameStart`, 2 s tolerance, settled: the worker's clock-derived start and the queried start differ by well
  under it); then `killTree(pid)` and `treeGone`. POSIX: the runner signals `kill(-pid, "SIGKILL")` (ESRCH ignored) whether the
  pid is alive or not, and when the pid is alive its start must still match first; then `treeGone` on the group's survivors.
  Then it reports as before. A pid dead on POSIX with an empty group: ESRCH, nothing killed.
- R5: A pid is never killed after the lane ended normally: any result message, or a spawn `error`, ends the watch. No record
  (read pending, `null`, or unreadable) means nothing is killed.
- R6: A kill that throws, or survivors after `WAIT_MS`, give one stderr line `lane process <pid> left: <reason>`. `treeGone` only
  returns the survivors; each caller writes its own line (the worker keeps its `lane processes still alive after N ms: ...` line
  of `worker.js:68`, asserted by `safety.test.js` near line 185; the runner writes the R6 line). `finish(1)` after
  the worker's own `treeGone` timeout leaves survivors; the runner's R4 is the second try for them.
- R7: The runner kills nothing but the recorded lane pid and that pid's tree: never by name, never by port, never a second pid.
- R8: `TRICKSTER_TREE_KILL` is read per call in `tree-kill.js` (not once at module load), so the runner uses the tests' fake too.
  A result-less close with no recorded pid (the `{stop}` path, `rerun-failed.test.js:139`, a worker that sent nothing) calls
  nothing, fake or not, so a test's "one call" counts only real kills.
- R9: Windows: a lane whose shell is gone is not reaped and adds no output beyond today's. POSIX: it is reaped by R4's group kill.

## Abuse and failure rows

| # | Input | Result |
|---|-------|--------|
| 1 | `lanePid` that is not the lane's child | Linux: refused by the ppid check (R2). Windows: no cheap check, start must match at close; the security-reviewer decides |
| 2 | `lanePid` of the runner or the worker | refused, nothing recorded |
| 3 | Start differs at kill (pid reuse) | nothing killed |
| 4 | A second `lanePid` message | ignored; only the first is recorded |
| 5 | The worker lies: sends a result, then dies | R5: nothing killed |
| 6 | Not a safe integer, negative, zero, above `2**31 - 1`, a string | ignored |
| 7 | Any other pid | R7: never killed |
| 8 | `lanePid` after the result, or after a spawn `error` | ignored (R5) |
| 9 | `{stop}` or abort with a live lane | `abandon()` kills; a second kill of a dead tree is ESRCH, silent |

## Spec values
1. Wait for the tree to be gone: `WAIT_MS` 10 s (moves to `tree-kill.js`) (same bound as the worker)
2. New file `tree-kill.js` (kill and reap) under `scripts/lanes/`; each under 260 lines (CLAUDE.md)
3. Cost per lane: one IPC message and one clock read in the worker; no query at spawn, no PowerShell per lane; at a result-less close only, one start read (Windows: one PowerShell, up to 20 s) and the kill
4. Line counts after: worker.js about 135 (from 150), runner.js about 135 (from 112) (limit 260)
5. A start the platform cannot read means no record, no kill; a start that differs at close means no kill (fail closed, no pid reuse)
6. The runner kills only at a result-less close, with a recorded pid that is alive and whose start matches (R4) (the one case: the worker died hard or left survivors)
7. A result message or a spawn `error` ends the watch: the pid is never killed after a normal end (R5) (pid reuse after a clean end)
8. A failed kill: one stderr line `lane process <pid> left: <reason>`, never a throw (R6) (the check is red already)
9. Unchanged paths: runner killed, `abandon()`, the timeout, the fake tree kill (R8) (no behaviour change)
10. Time bound of a reap: the start re-read at close up to 20 s (Windows, `QUERY_MS`), then `killTree` plus `treeGone` up to `WAIT_MS` 10 s,
    then on POSIX the group kill plus `treeGone` up to 10 s: at most 40 s on Windows (20 + 10), 20 s on POSIX; test 1 waits 45 s
11. Windows start: sent by the worker from the clock at `spawn`, compared with `sameStart` (2 s) (no per-lane PowerShell)

## Touches

| Path | Change |
|------|--------|
| `scripts/lanes/worker.js` | sends `{lanePid, start}`; imports `killTree`, `treeGone`, `WAIT_MS`; writes its own survivors line; the `shortcut:` comment goes; the stale comment at line 145 is fixed |
| `scripts/lanes/tree-kill.js` (new) | fake read per call, `killTree(pid)`, `treeGone(pids)`, `WAIT_MS` |
| `scripts/lanes/tree-kill.js` (new, also) | `watch` (record pid and start; the reap at close), `laneStart` |
| `scripts/lanes/runner.js` | handles `lanePid` before the result branch; `close` awaits the reap |
| `test/unit/lane-worker-reaper.test.js` (new) | selected by the `unit` lane; config untouched |
| `docs/specs/test-layout-move.md` | names #340 as not a part, built here |
| `docs/specs/trickster.md` | ADD a Known gaps section (three gaps) |
| `docs/changes/340-worker-reaper.md` (new) | changes note |

Old worker-kill tests kept green: `test/lane-times-leak.test.js`, `test/journeys/safety.test.js`, `test/journeys/codex-reviews.test.js`, `test/unit/rerun-failed.test.js`.


## Alternatives and non-goals

| Option | Verdict | Why |
|--------|---------|-----|
| Runner-side kill on a result-less close | yes | no extra process |
| Reaper process per lane | no | owner 21-12 |
| Windows job object | no | no Node API; native helper is an unsigned program |
| Parent-pid watchdog in the lane | no | the lane is the user's command |

Non-goals: a watcher; the Windows Known gaps; orphans of workers that died before this shipped.

## Design probe

Uncovered: runner and worker both dead; Windows shell gone (Known gaps).
General form: the runner kills any child whose owner dies without a result.
Wins: no extra process.
Cost: Spec value 3.
Changeability: a later job-object or watcher replaces only `watch` in `tree-kill.js`.

## Rollout

One PR, no config key, no migration. The security-reviewer reads it (a kill of a pid that came over IPC). A running lane's old worker sends no `lanePid`: nothing is reaped (R5). Rollback: revert the PR.

## Contract

The rules R1 to R9 above, the abuse rows, and: the message `{ lanePid, start }`; the stderr line `lane process <pid> left: <reason>`;
`TRICKSTER_TREE_KILL` read per call by `tree-kill.js`; the kill reaches only the pid recorded at spawn and its tree (POSIX: its process group).

## Test plan

Journey lane-worker-reaper (`test/unit/lane-worker-reaper.test.js`). Real seams: a runner script patches `child_process.spawn` before requiring `runner.js` (learns the worker's pid, or swaps in a fake worker) and calls `attempt()`; a `require.cache` stub of `process-start.js` installed before `runner.js` loads; fake kill `TRICKSTER_TREE_KILL` appending to `kills.log`; a dead-pid helper (`2 ** 31 - 2`, `pidAlive` false). No fake clock. Temp folders with spaces and non-ASCII letters.

| # | Test | Checks |
|---|------|--------|
| 1 | `a hard-killed worker leaves no lane process` | real worker, real kill; the lane starts a grandchild; kill the worker; within 45 s lane and grandchild are gone |
| 2 | `a lane that ends normally is never killed` | fake worker sends `lanePid` then a result; `kills.log` empty |
| 3 | `a pid with another start is not killed` | live pid and `start`; counting `processStart` stub (call 1 A, later B); `kills.log` empty, one stub call |
| 4 | `a dead pid is not killed and prints nothing` | no `kills.log` line, no stderr line |
| 5 | `bad lanePid values are refused` | the runner's pid, the worker's pid, `2**31`, `1.5`, `"7"`; `kills.log` empty; Linux: a live non-child pid too |
| 6 | `only the first lanePid counts` | two live sleepers; at a result-less close only the first is killed |
| 7 | `a failed kill gives one stderr line` | fake kill throws; one `lane process <pid> left` line, red result, no hang |
| 8 | `a lane timeout is killed by the worker only` | real worker, `timeoutMinutes: 0.02`, fake kill; one `kills.log` call |
| 9 | `a backgrounded server with no shell` | POSIX: the lane backgrounds a `sleep`, its shell exits, the worker is killed; the sleep is gone within 20 s. Windows: it stays alive |
| 10 | `{stop}` or abort with a live lane | real worker, fake kill; one `abandon()` kill, none from the runner; no stderr line |
| 11 | `lanePid after the result is ignored` | result, then `lanePid`; `kills.log` empty |
| 12 | `lanePid then a spawn error` | `lanePid` then an `error` result; `kills.log` empty |

Run: `node --test test/unit/lane-worker-reaper.test.js`, then `test/lane-times-leak.test.js`, `test/journeys/safety.test.js`; the full suite once after the last edit.

## Critique

- 1 taken: #340 owned here.
- 2 taken: runner-side kill.
- 3 taken: start read at close.
- 4 taken: real test seams.
- 5 taken: tree-kill split.
- 6 taken: Known gap named.
- 7 taken: template v4.
- 8 taken: abuse rows.
- N2-1 taken: start sent from worker clock.
- N2-2 taken: time bound in Spec value 10.
- N2-3 taken (owner): POSIX group kill.
- N2-4 taken: `treeGone` returns survivors.
- N2-5 taken: fake read per call.
- N2-6 taken: tests 3, 5, 9; rows 9 to 12.
- N2-7 taken: R2 pid validation.
- N2-8 taken: Known gaps section added.
Owner: agreed 21-12, values 78edd1bc, main aae817d87

## Decisions

Owner 21-12 (recommended taken): Windows normal-end gap is a separate story; runner-side kill replaces the reaper; silent unless it fails; POSIX kills the process group.

## Known gaps

- Runner and lane worker both killed hard: the lane's processes live on (no watcher or job object is built).
- Windows: a backgrounded server whose shell is gone is not found after a hard-killed worker; POSIX ends it by the group kill.
- Windows: the reported lane pid is checked by its start only, not its parent (Linux also checks the parent).
- Built here instead of `docs/specs/trickster.md`: that file is over its docs size limit and may not grow.

## Status

Revised 21-12 after two critics (16 findings, all taken). One part (A), 4 build items. Not verified: the Windows `taskkill` path of test 1, the PowerShell start cost.

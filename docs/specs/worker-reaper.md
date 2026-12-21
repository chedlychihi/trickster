<!-- template: spec v4 -->
# Fix spec: a hard-killed lane worker leaves no lane processes behind (story #340)

Use case: a lane worker is killed hard (task manager, `taskkill /F /PID`, `SIGKILL`, out-of-memory) while its lane runs; the lane's
tree (a `server.js`, a test run) lives on, holds files and ports, and the next `setAside` fails with EPERM. This spec OWNS #340:
`docs/specs/test-layout-move.md` (its old part D) points here and builds nothing of its own. Checked against `origin/main` aae817d8.
Not included: runner and worker both dead (no watcher process), and on Windows a lane whose shell is already gone (Known gaps). On POSIX the shell-gone case is fixed (owner 21-12: process-group kill).

## Root cause

- The chain: runner (`scripts/lanes/runner.js`, `spawnWorker`) starts the worker (`scripts/lanes/worker.js`, 150 lines); the worker
  starts the lane command as its child (shell `cmd.exe /c` on Windows, `/bin/sh -c` on POSIX); the lane starts its own children.
- Who kills the lane tree today: only the worker (`killTree`: `taskkill /T /F` on Windows, `kill(-pgid)` on POSIX), from `abandon()`
  (runner gone, IPC disconnect, SIGINT, SIGTERM, `{stop}`), the timeout, or the normal `close`.
- A hard kill of the worker runs no handler: `abandon()` never starts. The lane child is not in a job that dies with the worker
  (the worker is `detached` on Windows, see `spawnWorker`; on POSIX the lane has its own process group), so the lane tree survives.
- The runner survives it (it is a different process). It sees the worker `close` with no result and reports "lane worker stopped
  before reporting a result" (`runner.js:44`); nobody kills the lane.
- `abandon()` itself can leave survivors: after the `treeGone` timeout (`worker.js:68`, 10 s) it writes one stderr line and
  `finish(1)` still runs (`worker.js:87`).
- Known and deferred: the `shortcut:` comment above `abandon()` (`worker.js:71`) names this ("a job object or a reaper process").

## Design (owner decision 21-12): a runner-side kill, no extra process per lane

- At the lane's `spawn` event the worker sends `{ lanePid, start }` to the runner over the IPC it already has. `start` is derived
  from the clock at that event, as `ownStart` in `scripts/lib/process-start.js` does (UTC ticks on Windows); `sameStart` allows 2 s.
  No PowerShell runs per lane at spawn: the runner queries the start once, at `close`, and only when it needs it.
- The runner outlives a hard-killed worker. In its `close` path, when the worker ended with no result, it kills the lane:
  Windows: `taskkill /T /F` on the pid, after its start read at close matches the sent `start` (`sameStart`); POSIX: it signals the
  lane's process group, `kill(-pid)` (the lane is `detached`, so pgid = pid), ESRCH ignored. A group kill reaches a backgrounded
  server whose shell is gone, because the group outlives its leader (the kernel does not reuse a pid that is a live group id).
- No watcher process is built (non-goal, "runner and worker both die").

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | A runner-side kill of a hard-killed lane worker's processes, built as one part (the one-part rule for a sub-story; owner 21-12). Build items: (1) shared tree-kill: `killTree(pid)` (new signature; the old one closes over the module-level `child`), `treeGone(pids)` (returns the survivors, writes nothing), `WAIT_MS`, and the `TRICKSTER_TREE_KILL` fake loading move out of worker.js (new `scripts/lanes/tree-kill.js`); (2) the worker sends `{lanePid, start}` once, and its `treeGone` caller writes its own stderr line, the `shortcut:` comment goes (`scripts/lanes/worker.js`); (3) record the lane pid and its start, at a result-less close reap (new `scripts/lanes/lane-reap.js`, `scripts/lanes/runner.js`); (4) test, Known gaps line, changes note (`test/unit/lane-worker-reaper.test.js`, `docs/specs/trickster.md`, `docs/changes/`) | 4 |

## Use cases

- The owner kills a lane worker hard (taskkill /F, SIGKILL) while its lane runs, and the runner kills the lane's tree at `close`, within the bound of Spec value 10 (R4) → Spec value 6
- The owner kills a worker with its tree (`taskkill /T`), the lane died with it, and the runner finds the pid dead and kills nothing (R4) → Spec value 6
- The runner is killed (the existing path): the worker kills the tree as today, nothing runner-side runs → Spec value 9
- A lane times out or ends normally: a result is in, and the runner never touches the pid again (R5) → Spec value 7
- Runner and worker both die: the tree lives on (Known gap, non-goal) → Not included
- The lane's shell is already gone, a backgrounded server runs on: POSIX: the runner signals the lane's process group and the server dies (R4, R9) → Spec value 6
- The same on Windows: the recorded pid is dead, `taskkill /T` finds no tree, nothing to kill (Known gap, R9) → Not included
- The lane pid went to another program before the kill, and the start must match the one recorded at spawn or nothing is killed (R3, R4) → Spec value 5
- The kill fails (access denied, survivors after `WAIT_MS`): one stderr line, the check stays red, never a crash (R6) → Spec value 8
- `abandon()` leaves survivors after its `treeGone` timeout (`finish(1)`), and the runner sees a result-less close and kills again if the pid is alive and its start matches (R6) → Spec value 6
- A test uses the fake tree kill (`TRICKSTER_TREE_KILL`) and the runner uses the same fake (R8) → Spec value 9

## User journeys

First and daily:
- 1. the owner ends a stuck lane worker in the task manager 2. at the worker's `close` the runner kills the lane's tree 3. the
  lane's `server.js` is gone, and the next `setAside` or worktree cleanup does not hit EPERM → test: lane-worker-reaper
- 1. a normal run 2. no extra console output, no extra wait at the end of a lane → test: lane-worker-reaper

Failure and recovery:
- 1. the kill fails (a process that refuses, an unreadable start) 2. the runner prints one stderr line naming the pid 3. the check
  is red with its usual "lane worker stopped before reporting a result" text, never a hang → test: lane-worker-reaper
- 1. a background server outlives its shell 2. the worker is killed 3. POSIX: the server is gone; Windows: it runs on, no free port
  promised (Known gap) → test: lane-worker-reaper

Another person or machine: none: the lanes of one repo run on one machine and no lane is shared.

Leaving and off: none: nothing to switch, no setting and no state kept beyond one run.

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
| 1 | `lanePid` that is not the lane's child (a stranger's pid) | Linux: refused, ppid is not the worker's (R2). Windows: no cheap check; accepted as the worker's word (the runner's and worker's own pids refused), and its start must match at close. The worker is trickster's own code, same user; the security-reviewer decides |
| 8 | `lanePid` after the result, or after a spawn `error` | ignored (R5) |
| 9 | `{stop}` or abort with a live lane | the worker's `abandon()` kills; the close has a result or none: a result-less close reaps by R4, a second kill of a dead tree is ESRCH, silent |
| 2 | `lanePid` of the runner or the worker | refused, nothing recorded |
| 3 | Start time differs at kill (the pid went to another program) | nothing killed |
| 4 | A second `lanePid` message | ignored; only the first is recorded |
| 5 | The worker lies: sends a result, then dies | R5: result seen, nothing killed |
| 6 | Not a safe integer, negative, zero, above `2**31 - 1`, a string | ignored |
| 7 | The runner kills nothing but the lane pid recorded at spawn | R7: one pid, its tree |

## Spec values
1. Wait for the tree to be gone: `WAIT_MS` 10 s (moves to `tree-kill.js`) (same bound as the worker)
2. New files `tree-kill.js`, `lane-reap.js` under `scripts/lanes/`; each under 260 lines (CLAUDE.md)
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
| `scripts/lanes/worker.js` | sends `{lanePid, start}`; imports `killTree`, `treeGone`, `WAIT_MS` from `tree-kill.js`; writes its own survivors line; the `shortcut:` comment is replaced; the comment at line 145 "spec, Known gaps" is stale (that section did not exist) and points at the added section |
| `scripts/lanes/tree-kill.js` (new) | fake read per call, `killTree(pid)` (takes the pid; POSIX group kill), `treeGone(pids)` returns survivors, `WAIT_MS` |
| `scripts/lanes/lane-reap.js` (new) | record the pid and its start; the reap at close |
| `scripts/lanes/runner.js` | handles `lanePid` before the result branch; `close` awaits the reap |
| `scripts/lib/process-start.js`, `scripts/lib/parent-watch.js` | none (`processStart`, `sameStart`, `pidAlive` reused) |
| `test/unit/lane-worker-reaper.test.js` (new) | in `test/unit/`, so the `unit` lane's `files` (`test/unit/**`) and `testGlob` (`test/unit/**/*.test.js`) select it; `trickster.config.json` stays untouched |
| `docs/specs/test-layout-move.md` | part D becomes a pointer to this spec |
| `docs/specs/trickster.md` | has no Known gaps section (checked on `origin/main`): the section is ADDED with three gaps: Windows lane shell gone, runner and worker both dead, Windows lane that ends normally and leaves background processes |
| `docs/changes/340-worker-reaper.md` (new) | changes note |

Old tests that use the worker and its kill: `test/lane-times-leak.test.js`, `test/journeys/safety.test.js` (both set
`TRICKSTER_TREE_KILL`; safety.test.js is in Touches: its survivors-line assert near line 185 must stay green), `test/journeys/codex-reviews.test.js`, `test/unit/rerun-failed.test.js`.

## Alternatives and non-goals

| Option | Verdict | Why |
|--------|---------|-----|
| Runner-side kill on a result-less close | yes | the runner already outlives the worker; no extra process |
| Reaper process per lane | no | one more process per lane; replaced by the runner (owner 21-12) |
| Windows job object (`KILL_ON_JOB_CLOSE`) | no | Node has no API; no dependency allowed; a native helper is an unsigned program (Smart App Control) |
| Parent-pid watchdog in the lane | no | the lane is the user's approved command, not trickster code |

Non-goals:
- A watcher process for "runner and worker both die" (answer: not built, the Known gap stays).
- Windows: a lane whose shell is gone, with a background server left (Known gap); POSIX is built.
- A lane that ends normally and leaves background processes on Windows (Known gaps in `trickster.md`).
- Orphans of a worker that died before this change shipped.

## Design probe

Uncovered: runner and worker both dead (Not included, Known gap); on Windows a lane's shell gone first (Not included, Known gap).
General form: any child the runner starts is killed by the runner when its owner dies without a result; this is the first.
Wins: no extra process, the same kill code in one module.
Cost: Spec value 3.
Changeability: the pid-and-start record is one object and the group kill is one call; a later job-object or watcher change replaces only `lane-reap.js`.

## Rollout

- One PR, no config key, no state-format change, no migration step. The security-reviewer reads it (a process start and a kill
  of a pid that came over IPC), next to the card-reviewer, before shipping.
- A lane already running keeps its old worker: it sends no `lanePid`, so nothing is reaped (R5).
- Rollback: revert the PR.

## Contract

The rules R1 to R9 above, the abuse rows, and: the message `{ lanePid, start }`; the stderr line `lane process <pid> left: <reason>`;
`TRICKSTER_TREE_KILL` read per call by `tree-kill.js`; the kill reaches only the pid recorded at spawn and its tree (POSIX: its process group).

## Test plan

Journey lane-worker-reaper (`test/unit/lane-worker-reaper.test.js`): the rows below. Seams, all real: a runner script written to the test's temp folder that
patches `child_process.spawn` before requiring `scripts/lanes/runner.js` (the `require.cache` stub of `process-start.js` is installed before `runner.js` loads) (to learn the worker's pid, or to swap `worker.js` for a
fake worker script with the mode as an extra argument), then calls `attempt()`; a stub of `scripts/lib/process-start.js` put
into `require.cache` for the start-mismatch row; `TRICKSTER_TREE_KILL` for the fake kill, which appends each call to a named file
`kills.log` in the temp folder. A dead-pid helper gives a pid above every OS maximum (`2 ** 31 - 2`); its first assert is that
`pidAlive` is false for it. No fake clock: a timeout row uses `timeoutMinutes: 0.02`. Folders have spaces and non-ASCII letters;
each test stops every child it starts (kill by pid, retried, never throws) and removes its folder with retries.

| # | Test | Checks |
|---|------|--------|
| 1 | `a hard-killed worker leaves no lane process` | real worker, real tree kill on Windows (taskkill without the fake) and POSIX; the lane starts a grandchild that writes its pid; kill the worker by its recorded pid; within 45 s (Spec value 10: 40 s bound plus margin) lane and grandchild are gone |
| 2 | `a lane that ends normally is never killed` | fake worker sends `lanePid` then a result; `kills.log` stays empty |
| 3 | `a pid with another start is not killed` | fake worker sends a live pid and `start`; a counting stub of `processStart` (first call returns A, later calls B) differs at close; `kills.log` empty, the process runs; the stub counted exactly one call |
| 4 | `a dead pid is not killed and prints nothing` | dead-pid helper; no `kills.log` line, no stderr line |
| 5 | `bad lanePid values are refused` | fake worker sends in turn the runner's own pid, the worker's pid, `2**31`, `1.5`, `"7"`; nothing recorded (`kills.log` empty), the runner finishes; Linux only: a live pid that is not the worker's child is refused too |
| 6 | `only the first lanePid counts` | two live sleepers, first sent then second; at a result-less close only the first is killed |
| 7 | `a failed kill gives one stderr line` | fake kill throws; exactly one `lane process <pid> left` line, the result is red, no hang |
| 8 | `a lane timeout is killed by the worker only` | real worker, `timeoutMinutes: 0.02`, fake kill; one call in `kills.log` |
| 9 | `a backgrounded server with no shell` | real worker, POSIX: the lane starts a background `sleep` in its own session-less group and its shell exits; the worker is killed hard; the sleep is gone within 20 s (group kill, differs from test 4's dead pid with no group). Windows: the same setup leaves the server alive and the result text is today's |
| 10 | `{stop}` or abort with a live lane | real worker, fake kill; abort at once; one `abandon()` kill, the runner's close adds no second call; no stderr line |
| 11 | `lanePid after the result is ignored` | fake worker sends a result, then `lanePid`; `kills.log` empty |
| 12 | `lanePid then a spawn error` | fake worker sends `lanePid` then an `error` event result; `kills.log` empty |

Run: `node --test test/unit/lane-worker-reaper.test.js`, then `test/lane-times-leak.test.js`, `test/journeys/safety.test.js`; the
full suite once after the last edit.

## Critique

- 1 taken: the spec owns #340 (Use case line, title); `test-layout-move.md` part D became a one-line pointer in the same pass; the new test is `test/unit/lane-worker-reaper.test.js`, selected by the `unit` lane's existing `test/unit/**` rows, so `trickster.config.json` is not touched (Touches).
- 2 taken: the design is a runner-side kill (Design section, R1 to R4); the cost is counted in Spec value 3; the watcher is a non-goal.
- 3 taken: R3 reads the start asynchronously with `processStart` and `sameStart`, never on the worker's start path; R5 stops after a normal end; the last use case and R6 say `finish(1)` after the `treeGone` timeout leaves survivors and the runner retries.
- 4 taken: Test plan names only real seams (the `child_process.spawn` patch, a fake worker script, `require.cache`, `kills.log`, a dead-pid helper); test 1 uses the real kill; test 8 uses `timeoutMinutes: 0.02`.
- 5 taken: worker.js has 150 lines; `tree-kill.js` owns the fake loading, `killTree(pid)`, `treeGone` and `WAIT_MS` (Part A, Touches).
- 6 taken: the shell-gone use case and Known gap name the lane whose shell is gone as not fixed; the journey promises no free port; the failing-kill journey gives one stderr line.
- 7 taken: `<!-- template: spec v4 -->`, `Use case:` as the first head line, Behaviour rules are named in `## Contract`.
- 8 taken: Rollout requires the security-reviewer; the abuse rows cover a pid that is not the lane's child, a start mismatch and a lying worker; row 7 states the kill reaches only the lane pid recorded at spawn.

- N2-1 taken: on Windows the worker sends `{lanePid, start}`, the start derived from the clock at its `spawn` event as `ownStart` does; the runner queries only at close; no per-lane PowerShell at spawn; the 2 s `sameStart` tolerance is kept and settled (Design, R1, R3, R4, Spec values 3 and 11).
- N2-2 taken: the real bound is stated (Spec value 10: re-read up to 20 s on Windows plus `killTree`/`treeGone` up to 10 s each via `WAIT_MS`); test 1 waits 45 s; "within about a second" is dropped.
- N2-3 taken (owner 21-12): on POSIX the runner signals the lane's process group, `kill(-pid)`, ESRCH ignored, lane detached so pgid = pid; the shell-gone case is fixed there, the gap stays on Windows only (Use cases, R4, R9, journeys, Not included).
- N2-4 taken: `treeGone(pids)` returns the survivors and each caller writes its own line (R6, worker.js:68 line kept for `safety.test.js` near 185); new signature `killTree(pid)` replaces the one that closes over `child` (Part A); `safety.test.js` added to Touches.
- N2-5 taken: `TRICKSTER_TREE_KILL` is read per call, not at module load; a result-less close with no recorded pid (the `{stop}` path, `rerun-failed.test.js:139`) calls nothing, so test 8's one call holds (R8).
- N2-6 taken: test 9 runs the POSIX group kill of a backgrounded server (not test 4 again); test 3 uses a counting stub (A first, then B); test 5's worker-pid clause is reworded to a refused-values list; rows added: `{stop}`/abort with a live lane (10), `lanePid` after the result (11), `lanePid` then a spawn `error` (12); the `require.cache` stub is installed before `runner.js` loads.
- N2-7 taken: R2 validates `Number.isSafeInteger`, at most `2**31 - 1`; on Linux the lane pid's ppid (field 4 of `/proc/<pid>/stat`) must equal the worker's pid; Windows has no cheap check, said so (R2, abuse row 1).
- N2-8 taken: `trickster.md` has no Known gaps section (checked on `origin/main`): the section is ADDED with three gaps (Windows shell gone, runner and worker both dead, Windows normal end); the "line goes" wording is dropped; the stale `worker.js` comment "spec, Known gaps" is noted (Touches).
Owner: agreed 21-12, values 78edd1bc, main aae817d87

## Decisions

Owner answers 21-12 (recommended taken):

- The Windows "lane ended normally, background processes left" gap stays a separate story.
- The runner-side kill replaces the reaper process (owner 21-12).
- The kill is silent unless it fails: one stderr line then.
- POSIX: the runner kills the lane's process group, so the shell-gone case is fixed there; Windows keeps the gap (owner 21-12).

## Status

Revised 21-12 after the critic (8 findings, all taken) and the second critic (8 findings, all taken; owner chose the POSIX group kill). One part (A), build items: 4 (tree-kill.js split, lane-reap.js with runner wiring, worker.js
send, test and changes note). Not verified here: the Windows `taskkill` path of test 1 and the PowerShell start time cost.

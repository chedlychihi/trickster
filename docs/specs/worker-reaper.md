<!-- template: spec v4 -->
# Fix spec: a hard-killed lane worker leaves no lane processes behind (story #340)

Use case: a lane worker is killed hard (task manager, `taskkill /F /PID`, `SIGKILL`, out-of-memory) while its lane runs; the lane's
tree (a `server.js`, a test run) lives on, holds files and ports, and the next `setAside` fails with EPERM. This spec OWNS #340:
`docs/specs/test-layout-move.md` (its old part D) points here and builds nothing of its own. Checked against `origin/main` aae817d8.
Not included: runner and worker both dead (no watcher process), and a lane whose shell is already gone (Known gaps).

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

- Right after spawning the lane, the worker sends `{ lanePid }` to the runner over the IPC it already has.
- The runner records the pid and, asynchronously, the pid's start time (`processStart`, `scripts/lib/process-start.js`).
- The runner outlives a hard-killed worker. In its `close` path, when the worker ended with no result, it runs the shared
  tree-kill on the recorded lane pid, after checking the pid's start time again.
- No watcher process is built (non-goal, "runner and worker both die").

## Parts

| Part | What | Where |
|------|------|-------|
| A | Shared tree-kill: `killTree(pid)`, `treeGone`, `WAIT_MS` and the `TRICKSTER_TREE_KILL` fake loading move out of worker.js | new `scripts/lanes/tree-kill.js` |
| B | The worker sends `{lanePid}` once; the `shortcut:` comment goes | `scripts/lanes/worker.js` |
| C | Record the lane pid and its start; at a result-less close, reap | new `scripts/lanes/lane-reap.js`, `scripts/lanes/runner.js` |
| D | Test, Known gaps line, changes note | `test/unit/lane-worker-reaper.test.js`, `docs/specs/trickster.md`, `docs/changes/` |

## Use cases

- The owner kills a lane worker hard (taskkill /F, SIGKILL) while its lane runs, and the runner kills the lane's tree at `close`, within about a second (R4) → Spec value 6
- The owner kills a worker with its tree (`taskkill /T`), the lane died with it, and the runner finds the pid dead and kills nothing (R4) → Spec value 6
- The runner is killed (the existing path): the worker kills the tree as today, nothing runner-side runs → Spec value 9
- A lane times out or ends normally: a result is in, and the runner never touches the pid again (R5) → Spec value 7
- Runner and worker both die: the tree lives on (Known gap, non-goal) → Not included
- The lane's shell is already gone (a backgrounded server, no shell, either platform): the recorded pid is dead, nothing to kill (Known gap) → Not included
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
- 1. a server was started in the background and its shell has gone 2. the worker is killed 3. nothing is reaped and no free port
  is promised: the server runs on until the owner ends it (Known gap) → test: lane-worker-reaper

Another person or machine: none: the lanes of one repo run on one machine and no lane is shared.

Leaving and off: none: nothing to switch, no setting and no state kept beyond one run.

## Behaviour (the rules; the Contract below names them)

- R1: After the lane child has a pid, the worker sends `{ lanePid }` once, only while `process.connected`; a failed send is ignored
  (the lane runs on, nothing is reaped).
- R2: The runner handles a `lanePid` message before its result branch (`runner.js:40`: any other message is taken as the result).
  It accepts the first one only, an integer above 1 that is neither its own pid nor the worker's.
- R3: Right after accepting it, the runner reads `processStart(lanePid)` asynchronously and records `{ pid, start }` when the read
  returns a value. The read never delays the lane or the worker's start path (Windows PowerShell takes 1 to 14 s).
- R4: At `close`, with no result and no `error` event, and with a recorded pid whose pid is alive and whose start read now matches
  (`sameStart`) the recorded one, the runner runs `killTree(pid)` and waits for `treeGone`, then reports as before.
- R5: A pid is never killed after the lane ended normally: any result message, or a spawn `error`, ends the watch. No record
  (read pending, `null`, or unreadable) means nothing is killed.
- R6: A kill that throws, or survivors after `WAIT_MS`, give one stderr line `lane process <pid> left: <reason>`. `finish(1)` after
  the worker's own `treeGone` timeout leaves survivors; the runner's R4 is the second try for them.
- R7: The runner kills nothing but the recorded lane pid and that pid's tree: never by name, never by port, never a second pid.
- R8: `TRICKSTER_TREE_KILL` is read in `tree-kill.js` by whichever process loads it, so the runner uses the tests' fake too.
- R9: A lane whose shell is gone (the shell-gone use case) is not reaped and adds no output beyond today's.

## Abuse and failure rows

| # | Input | Result |
|---|-------|--------|
| 1 | `lanePid` that is not the lane's child (a stranger's pid) | accepted only as the worker's word: R2 refuses the runner's own pid and the worker's, a stranger's pid is killed after a hard worker death. Accepted: the worker is trickster's own code, same user; the security-reviewer decides whether a parent check is wanted |
| 2 | `lanePid` of the runner or the worker | refused, nothing recorded |
| 3 | Start time differs at kill (the pid went to another program) | nothing killed |
| 4 | A second `lanePid` message | ignored; only the first is recorded |
| 5 | The worker lies: sends a result, then dies | R5: result seen, nothing killed |
| 6 | Not an integer, negative, zero, a string | ignored |
| 7 | The runner kills nothing but the lane pid recorded at spawn | R7: one pid, its tree |

## Spec values
1. Wait for the tree to be gone: `WAIT_MS` 10 s (moves to `tree-kill.js`) (same bound as the worker)
2. New files `tree-kill.js`, `lane-reap.js` under `scripts/lanes/`; each under 260 lines (CLAUDE.md)
3. Cost per lane: one IPC message; one async start read (Linux: a file read; Windows: one short PowerShell, 1 to 14 s, off the lane's path); at a kill, a second read and the kill (no process stays running per lane; Windows still starts one PowerShell per lane, async)
4. Line counts after: worker.js about 135 (from 150), runner.js about 135 (from 112) (limit 260)
5. A start the platform cannot read means no record, no kill; a start that differs at close means no kill (fail closed, no pid reuse)
6. The runner kills only at a result-less close, with a recorded pid that is alive and whose start matches (R4) (the one case: the worker died hard or left survivors)
7. A result message or a spawn `error` ends the watch: the pid is never killed after a normal end (R5) (pid reuse after a clean end)
8. A failed kill: one stderr line `lane process <pid> left: <reason>`, never a throw (R6) (the check is red already)
9. Unchanged paths: runner killed, `abandon()`, the timeout, the fake tree kill (R8) (no behaviour change)

## Touches

| Path | Change |
|------|--------|
| `scripts/lanes/worker.js` | sends `{lanePid}`; imports `killTree`, `treeGone`, `WAIT_MS` from `tree-kill.js`; the `shortcut:` comment is replaced |
| `scripts/lanes/tree-kill.js` (new) | fake loading, `killTree(pid)`, `treeGone`, `WAIT_MS` |
| `scripts/lanes/lane-reap.js` (new) | record the pid and its start; the reap at close |
| `scripts/lanes/runner.js` | handles `lanePid` before the result branch; `close` awaits the reap |
| `scripts/lib/process-start.js`, `scripts/lib/parent-watch.js` | none (`processStart`, `sameStart`, `pidAlive` reused) |
| `test/unit/lane-worker-reaper.test.js` (new) | in `test/unit/`, so the `unit` lane's `files` (`test/unit/**`) and `testGlob` (`test/unit/**/*.test.js`) select it; `trickster.config.json` stays untouched |
| `docs/specs/test-layout-move.md` | part D becomes a pointer to this spec |
| `docs/specs/trickster.md` | Known gaps: the killed-worker line goes; the lane-shell-gone gap stays |
| `docs/changes/340-worker-reaper.md` (new) | changes note |

Old tests that use the worker and its kill: `test/lane-times-leak.test.js`, `test/journeys/safety.test.js` (both set
`TRICKSTER_TREE_KILL`), `test/journeys/codex-reviews.test.js`, `test/unit/rerun-failed.test.js`.

## Alternatives and non-goals

| Option | Verdict | Why |
|--------|---------|-----|
| Runner-side kill on a result-less close | yes | the runner already outlives the worker; no extra process |
| Reaper process per lane | no | one more process per lane; replaced by the runner (owner 21-12) |
| Windows job object (`KILL_ON_JOB_CLOSE`) | no | Node has no API; no dependency allowed; a native helper is an unsigned program (Smart App Control) |
| Parent-pid watchdog in the lane | no | the lane is the user's approved command, not trickster code |

Non-goals:
- A watcher process for "runner and worker both die" (answer: not built, the Known gap stays).
- A lane whose shell is gone, with a background server left (Known gap).
- A lane that ends normally and leaves background processes on Windows (Known gaps in `trickster.md`).
- Orphans of a worker that died before this change shipped.

## Design probe

Uncovered: runner and worker both dead (Not included, Known gap); a lane's shell gone first (Not included, Known gap).
General form: any child the runner starts is killed by the runner when its owner dies without a result; this is the first.
Wins: no extra process, the same kill code in one module.
Cost: Spec value 3.
Changeability: the pid-and-start record is one object; a later job-object or watcher change replaces only `lane-reap.js`.

## Rollout

- One PR, no config key, no state-format change, no migration step. The security-reviewer reads it (a process start and a kill
  of a pid that came over IPC), next to the card-reviewer, before shipping.
- A lane already running keeps its old worker: it sends no `lanePid`, so nothing is reaped (R5).
- Rollback: revert the PR.

## Contract

The rules R1 to R9 above, the abuse rows, and: the message `{ lanePid }`; the stderr line `lane process <pid> left: <reason>`;
`TRICKSTER_TREE_KILL` read by `tree-kill.js`; the kill reaches only the pid recorded at spawn and its tree.

## Test plan

Journey lane-worker-reaper (`test/unit/lane-worker-reaper.test.js`): the rows below. Seams, all real: a runner script written to the test's temp folder that
patches `child_process.spawn` before requiring `scripts/lanes/runner.js` (to learn the worker's pid, or to swap `worker.js` for a
fake worker script with the mode as an extra argument), then calls `attempt()`; a stub of `scripts/lib/process-start.js` put
into `require.cache` for the start-mismatch row; `TRICKSTER_TREE_KILL` for the fake kill, which appends each call to a named file
`kills.log` in the temp folder. A dead-pid helper gives a pid above every OS maximum (`2 ** 31 - 2`); its first assert is that
`pidAlive` is false for it. No fake clock: a timeout row uses `timeoutMinutes: 0.02`. Folders have spaces and non-ASCII letters;
each test stops every child it starts (kill by pid, retried, never throws) and removes its folder with retries.

| # | Test | Checks |
|---|------|--------|
| 1 | `a hard-killed worker leaves no lane process` | real worker, real tree kill on Windows (taskkill without the fake) and POSIX; the lane starts a grandchild that writes its pid; kill the worker by its recorded pid; within 15 s lane and grandchild are gone |
| 2 | `a lane that ends normally is never killed` | fake worker sends `lanePid` then a result; `kills.log` stays empty |
| 3 | `a pid with another start is not killed` | fake worker sends a live pid; the stub returns a different start at close; `kills.log` empty, the process runs |
| 4 | `a dead pid is not killed and prints nothing` | dead-pid helper; no `kills.log` line, no stderr line |
| 5 | `the runner's and the worker's own pid are refused` | fake worker sends each in turn; nothing recorded, the runner finishes |
| 6 | `only the first lanePid counts` | two live sleepers, first sent then second; at a result-less close only the first is killed |
| 7 | `a failed kill gives one stderr line` | fake kill throws; exactly one `lane process <pid> left` line, the result is red, no hang |
| 8 | `a lane timeout is killed by the worker only` | real worker, `timeoutMinutes: 0.02`, fake kill; one call in `kills.log` |
| 9 | `a backgrounded server with no shell is not reaped` | fake worker sends the pid of an already ended shell; nothing killed, the result text is today's |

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

## Decisions

Owner answers 21-12 (recommended taken):

- The Windows "lane ended normally, background processes left" gap stays a separate story.
- The runner-side kill replaces the reaper process (owner 21-12).
- The kill is silent unless it fails: one stderr line then.

## Status

Revised 21-12 after the critic (8 findings, all taken). Build items: 4 (tree-kill.js split, lane-reap.js with runner wiring, worker.js
send, test and changes note). Not verified here: the Windows `taskkill` path of test 1 and the PowerShell start time cost.

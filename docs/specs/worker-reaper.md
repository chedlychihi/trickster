<!-- template: spec -->
# Fix spec: a hard-killed lane worker leaves no lane processes behind (story #340)

## Root cause

- The chain: runner (`scripts/lanes/runner.js`, `spawnWorker`) starts the worker (`scripts/lanes/worker.js`), the worker starts the
  lane command as its child (`spawn` at worker.js, shell `cmd.exe /c` on Windows, `/bin/sh -c` on POSIX), the lane starts its own
  children (a `server.js`, a test run).
- Who kills the lane tree: only the worker's own code (`killTree`: `taskkill /T /F` on Windows, `kill(-pgid)` on POSIX), run from
  `abandon()` (runner gone, IPC disconnect, SIGINT, SIGTERM, a `{stop}` message), the timeout, or the normal `close`.
- The parent watch (`exitWithParent` in `scripts/lib/parent-watch.js`, 100 ms) watches the runner, never the worker.
- Orphan on paper:
  - A hard kill of the worker (`taskkill /F /PID <worker>`, `SIGKILL`, the Windows task manager, an out-of-memory kill) ends it
    with no handler run. `abandon()` never starts.
  - The lane child is a separate process: on Windows it is not in a job that dies with the worker (the worker itself is
    `detached` and outside libuv's kill-on-close job, see the comment in `spawnWorker`); on POSIX it has its own process group
    (`detached: !windows`). Both survive the worker.
  - Left: the lane shell (usually it ends when its child ends), the lane's grandchildren (an orphan `server.js` that holds a
    port and the open files of the worktree), parented to nothing. The runner sees its worker `close` and reports
    "lane worker stopped before reporting a result"; nobody removes the `trickster-times-*` folder either.
  - Seen: an orphan `server.js` held a file open, and `setAside` (`scripts/lib/artifacts.js`, `fs.renameSync`) failed with EPERM
    on Windows.
- Known and deferred: the `shortcut:` comment above `abandon()` in worker.js names this and its upgrade
  ("a job object or a reaper process"). Same gap on the other exit: a lane that ends normally on Windows leaves its
  background processes, because `taskkill /T` can no longer find a tree whose shell is gone (spec "Known gaps"). That one is
  NOT in this story (see Non-goals).

## Parts

| Part | What | Where |
|------|------|-------|
| A | A reaper process: watches the worker's pid, kills the lane's tree when the worker died and the lane still runs | new `scripts/lanes/reaper.js` |
| B | The worker starts the reaper right after the lane child runs and disarms it on every clean end | `scripts/lanes/worker.js` |
| C | The tree-kill code moves out of worker.js so worker and reaper share it (worker.js has 224 lines; the limit is 260) | `scripts/lanes/tree-kill.js` |
| D | The `shortcut:` comment is replaced by the real behaviour; the spec's Known gaps line and a changes note say it | worker.js, `docs/changes/` |

## Use cases

| # | Case | Today | After |
|---|------|-------|-------|
| 1 | Worker hard-killed by pid (taskkill /F, SIGKILL) while the lane runs | lane tree lives on | reaper kills the tree within ~1 s |
| 2 | Worker killed together with its tree (`taskkill /T`) | the lane dies, the reaper dies with it | same, nothing left either way |
| 3 | Runner killed (the existing path) | worker kills the tree | unchanged; the reaper is disarmed after |
| 4 | Lane times out | worker kills the tree | unchanged; reaper disarmed |
| 5 | Lane ends normally | worker closes | reaper disarmed, it exits and never kills |
| 6 | Worker and reaper both hard-killed | tree lives on | same; accepted gap (Threat model) |
| 7 | Lane pid reused after a clean end | n/a | never happens: the reaper is stopped before the worker exits |
| 8 | Fake tree kill (`TRICKSTER_TREE_KILL`, tests) | worker uses the fake | reaper uses the same fake |

## User journeys

- Owner (or an agent run) kills a stuck lane worker from the task manager. A second later the lane's `server.js` is gone, the
  port is free, and the next `setAside` or worktree cleanup does not hit EPERM.
- The runner reports "lane worker stopped before reporting a result" as before; the check is red, never a hang.
- Nothing changes on a normal run: no extra console output, no extra wait at the end of a lane.

## Behaviour

- R1: After the lane child has a pid, the worker starts one reaper (`process.execPath reaper.js <workerPid> <lanePid>`),
  `detached`, `windowsHide`, stdio `["pipe","ignore","ignore"]`, `unref()` after the pipe is set up. A start failure writes one stderr line and
  the lane runs on (no reaper is better than no lane).
- R2: The reaper polls `pidAlive(workerPid)` every 200 ms (`pidAlive` from `scripts/lib/parent-watch.js`).
- R3: When the worker is gone and the lane pid is alive, the reaper runs the shared `killTree(lanePid)`, waits (bounded) until the
  pids are gone, then exits. When the lane pid is already gone it exits without killing.
- R4: The worker disarms the reaper on every clean end: in `finish()` (normal close) and after `treeGone` in `abandon()` and the
  timeout path, it calls `reaper.kill()`. Disarm happens before the worker exits, so the reaper never sees a "dead worker" it
  should avenge.
- R5: The reaper treats an `end` on its stdin as an immediate worker-death signal (the pipe closes when the worker dies; no
  pid-reuse risk). The poll stays as the backup.
- R6: The reaper kills only the pid it was given and that pid's tree; it never kills by name or by port.
- R7: `TRICKSTER_TREE_KILL` reaches the reaper through the environment the worker already has, so tests use the same fake.
- R8: A reaper is never in the lane's tree: it is started by the worker, not by the lane, so the worker's own `taskkill /T <lane>`
  never reaches it.

## Spec values

| # | Value | Why |
|---|-------|-----|
| 1 | Reaper poll 200 ms | a hard-killed worker's tree dies within about a second; a pid check is cheap |
| 2 | Wait for the tree to be gone: the worker's `WAIT_MS` (10 s) | same bound as the worker |
| 3 | New files: `reaper.js`, `tree-kill.js` under `scripts/lanes/`; each under 260 lines | CLAUDE.md |
| 4 | Reaper arguments: two integer pids, validated, else exit 2 | no shell string, no untrusted text |
| 5 | Never enforced for a lane without a pid (spawn failed) | nothing to kill |

## Touches

| Path | Change |
|------|--------|
| `scripts/lanes/worker.js` | start and disarm the reaper; `killTree` imported from `tree-kill.js` |
| `scripts/lanes/reaper.js` (new) | new |
| `scripts/lanes/tree-kill.js` (new) | new: `killTree(pid, fake)` moved out of worker.js (taskkill / group kill / fake) |
| `scripts/lanes/runner.js` | none (spawnWorker unchanged; its comment may point to the reaper) |
| `scripts/lib/parent-watch.js` | none (`pidAlive` reused) |
| `test/lane-worker-reaper.test.js` (new) | new |
| `docs/specs/trickster.md` | the Known gaps line for a lane that ends normally keeps its entry; Status note |
| `docs/changes/340-worker-reaper.md` (new) | changes note |

## Alternatives and non-goals

| Option | Verdict | Why |
|--------|---------|-----|
| Windows job object (`KILL_ON_JOB_CLOSE`) | no | Node has no API for it and no dependency is allowed (CLAUDE.md); a PowerShell or native helper is an unsigned program (Smart App Control) and slower to start |
| Process-tree kill by someone else after the fact | no | that is what `taskkill /T` does, but nobody is left to run it: the killer must outlive the worker, which is the reaper |
| Parent-pid watchdog in the lane itself | no | the lane is the user's approved command, not trickster code |
| Reaper process (a small node script watching the worker) | yes | pure node, same pid-watch idea the repo already uses (`exitWithParent`), same tree kill; matches the upgrade named in the old shortcut |
| Windows `detached` lane with the worker as job owner | no | detached children escape the worker's job, the opposite of the goal |

Non-goals:
- The reaper dying too (both hard-killed): no third watcher.
- A lane that ends normally and leaves background processes on Windows (Known gaps).
- Orphans of a worker that died before this change shipped.

## Threat model

- Sloppy-agent model (owner decision 05-12): the failure is an accident, not an attacker.
- The reaper kills a pid it got in argv from its own worker: two validated integers, no shell. Worst case, a reused lane pid
  gets killed; R4 and R5 close the window (disarm before exit, stdin end as the signal).
- The reaper never reads the lane's environment, secrets, or output.
- Safety gates (secret scan, protected branches) are untouched.

## Design probe

None.

## Rollout

- One PR, no config key, no state-format change, no migration step.
- Applies to every lane run after the update; a lane already running keeps its old worker.
- Rollback: revert the PR; the worker returns to the old behaviour.

## Test plan

All tests use a fake node lane script and a fake node process for every child; each test stops every child it starts (`t.after`:
kill by pid, retried, never throws), removes its temp folder with retries, uses a folder with spaces and non-ASCII letters, and
waits only on files and pids it started.

| # | Test (in `test/lane-worker-reaper.test.js`) | Checks |
|---|---------------------------------------------|--------|
| 1 | `a hard-killed worker leaves no lane process` | start the worker with `spawnWorker()`, send a lane that starts a grandchild that writes its pid; hard-kill the worker (SIGKILL on POSIX, `taskkill /F /PID` without `/T` on Windows); within 15 s lane and grandchild are gone |
| 2 | `a lane that ends normally disarms the reaper` | lane exits 0; the reaper pid is gone and no kill ran (fake tree kill records its calls: none) |
| 3 | `a runner that dies still kills the tree through the worker` | existing path kept: the worker kills, the reaper does not also kill (the fake records one call) |
| 4 | `a lane timeout disarms the reaper` | `timeoutMinutes` tiny via the fake clock value; one kill |
| 5 | `the reaper takes only two integer pids` | `reaper.js` with `abc`: exit 2, nothing killed |
| 6 | `the reaper does not kill when the lane is already gone` | worker killed after the lane ended: reaper exits 0, fake records no call |
| 7 | `a failed reaper start leaves the lane running` | a fake that makes the spawn fail: one stderr line, the lane finishes |

The Windows pid-kill (test 1) runs on the Windows path; Ubuntu CI covers the POSIX path. Run: `node --test test/lane-worker-reaper.test.js`
and `test/lane-times-leak.test.js`, `test/journeys/safety.test.js` (they use the worker); full suite once after the last edit.

## Critique


## Decisions

Owner answers 21-12 (recommended taken):

- The Windows "lane ended normally, background processes left" gap stays a separate story; this one fixes a killed worker only.
- The reaper stays silent when it fires: stdio ignored, no new file.
- Poll interval 200 ms (cheap, kill within about a second).

## Status

Draft 21-12, critic next. Open questions answered. Build items: 4 (reaper.js, tree-kill.js split, worker.js wiring, test + changes note).

<!-- template: spec v3 -->
# Fix spec: a dashboard of this checkout that holds the port without a pid file (story #841)

## Problem

11-12: the pin moved dev.235 -> dev.236. A `--watcher` dashboard of dev.235 kept listening on 127.0.0.1:7777, its pid
file was gone, so `isOurs` (launch.js) was false. `dashboard --ensure` ended "the dashboard exited (code 1) before it
started" and `dashboard --restart` "port 7777 is taken by another program". Only a manual Stop-Process helped.

Causes found by reading the code:

1. The watcher never retried. `watchPin` (self-update.js) adds the new SHA to `tried` before it starts the copy and
   never sees the child's result. The child (`dashboard --restart --watcher` of the new copy) finds no pid file, takes
   the port for another program, exits 1, and the SHA is marked done: the old dashboard is never asked again.
2. The pid file is the only proof of "ours" (launch.js `isOurs`, ensure.js `decide`), and it can be lost: an update's
   `restore` (install/backup.js) removes every state entry except `pkg` and `backups` and puts the backup's copy back
   (the backup holds no file, or an older one), and a hard kill (Windows `process.kill`) skips the exit handler that
   removes it. Nothing re-creates the file for a live dashboard and nothing looks at the port without it.
   (Read from the code; the exact deleter of the 11-12 file was not observed.)

## Decision

- `launch.js` gets `findOurs({ record, port, main })`: the pid file's dashboard when it proves itself (as today), else
  the answer of `/api/ping` on the configured port when it names this main checkout (`samePath`) and a live pid:
  `{ pid, sha, url }`. An answer for another checkout, or no answer, is never ours and never stopped.
- `dashboard --restart` stops what `findOurs` finds, with or without a pid file, then starts.
- `ensureDashboard` takes `port` (launch.js passes `dashboard.port`) and uses the same rule: an unrecorded orphan is
  replaced when its SHA differs (outside Away) and kept when it matches (or in Away).
- `watchPin`: `start` may return a promise of the child's exit status; a non-zero status gives the SHA another try at a
  later tick, at most 3 starts per SHA. A zero status, or no promise, is final as today.

## Spec values

1. Proof: ping answer with `main` equal (realpath, case-insensitive) to this main checkout and `pid` alive.
2. The port searched is the config's `dashboard.port`; `--port 0` searches nothing.
3. Never stop: a pid that did not answer, or answered for another main checkout.
   The starter of a self-update is the dashboard to replace, so its parent pid may be stopped once the ping and the socket owner prove it; this process and pid 1 stay refused (#259, docs/specs/dashboard-session-start.md, value 6).
4. Watcher: 3 starts per SHA at most, one per tick (60 s); an Away refusal (non-zero) is retried after Away ends.

## Touches

- `scripts/dashboard/launch.js`, `scripts/dashboard/ensure.js`, `scripts/dashboard/self-update.js`
- `scripts/dashboard/port-owner.js` (new): the stop gate; nothing is stopped unless the pid owns the listening socket.
- `test/dashboard-orphan.test.js` (new).
- Two older tests edited for the stop gate: `test/story-readers.test.js` and `test/switch-part-c-start.test.js` (their fake dashboards now own the port).

## Alternatives and non-goals

- Not chosen: a Stop-Process by name or a port scan for other ports; only the configured port, and only a ping answer that proves this checkout.
- Non-goals: the pid file format, `/api/ping`, the Away rules, the pinned-copy SHA check.

## Design probe

Uncovered: an older-version dashboard with no pid file; a watcher whose restart child failed.

General form: this checkout's dashboard on the port is proven by `/api/ping` (pid, main); the pid file is a hint.

Wins: `--ensure`, `--restart` and the watcher heal any orphan after an update.

Cost: one more ping when the pid file proves nothing.

Changeability: one function (`findOurs`) decides, the callers use it.

## Rollout

Ships with the next pinned version; no migration. A leftover dashboard is replaced on the next `--ensure` or `--restart`.

## Contract

`dashboard --ensure` and `--restart` stop a dashboard answering on `dashboard.port` for this main checkout even without a pid file, and never one of another checkout or a foreign program. `watchPin` starts a SHA at most 3 times.

## Test plan

- Unit `test/dashboard-orphan.test.js`, ensure: no pid file + orphan of another SHA -> stopped by the pinged pid
  and replaced; orphan of the same SHA (or Away) -> kept, nothing started; orphan answering for another checkout ->
  never stopped.
- Journey: a real dashboard started from the CLI, its pid file deleted, `dashboard --restart` on the same port takes
  its place (old process gone, new pid file, no "taken by another program").
- Unit, `watchPin`: a failed start (status 1) is retried at a later tick; a good start (0) once; always failing: 3.

## Status

11-12: specced. Tests first: see the branch's first commit "Tests first: dashboard orphan holds the port (#841)".

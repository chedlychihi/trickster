<!-- template: spec v3 -->
# Stale lock taken by two waiters (#823)

Goal: after a stale-lock reading, `withLock` (`scripts/lib/artifacts.js`) and `acquireCoordinator`
(`scripts/lib/coordinator.js`) both remove the lock with an unconditional `rmSync` and then create it. Two waiters that
read the same stale lock can interleave: A removes and takes the lock, B (its reading is old) removes A's live lock and
takes it too, so two holders run at once. Owner answer 09-12: a waiter takes a stale lock over by atomic rename; no new
dependency, no heartbeat.

## Spec values

1. **The rename rule**: a waiter that read a stale lock renames it to a unique name in the same folder,
   `<lock>.stale-<pid>-<random hex>`, with `io.renameSync` (withLock's `io`; the coordinator uses fs). Only the waiter
   whose rename succeeds goes on to create the lock (`wx`, as today). One shared helper in `artifacts.js`
   (`takeOverStale(lock, readText, io)` → true when this waiter won) serves both callers; `rmSync(lock)` of a stale
   lock is gone from both.
2. **Verify what was renamed**: the winner reads the renamed file. If its text is not the text the waiter read as stale,
   the waiter renamed a lock that a faster waiter had already taken over; it puts the file back with `linkSync` to the
   lock name (fails when the name is taken again), removes the renamed name, and counts as lost. Residual limit: in the
   microseconds between that rename and the link-back the live holder's lock name is empty (shortcut, comment
   `shortcut:` in the code); the live holder's own release only removes a lock whose pid is its own.
3. **What counts stale**: unchanged: `lockHolder` (a dead pid, or an unreadable lock older than 2 s). A lock read as
   not stale is never renamed.
4. **The loser retries**: a lost rename (ENOENT: another waiter moved it first; EPERM, EACCES or EBUSY on Windows:
   another process holds the lock open) is not an error. `withLock` loops with the same deadline, pause and error text
   as today. `acquireCoordinator` uses one of its 3 attempts; the next attempt sees the new live holder and throws
   `Another coordinator (pid N)`, so the loser never holds the lock.
5. **Cleanup**: the winner removes its renamed file (`rmSync`, force) right after the rename and the check. A renamed
   file left by a crash (the winner died between rename and remove) matches `<lock>.stale-*`; the next winner of that
   lock removes any `<lock>.stale-*` older than 1 hour in the same folder. No other file is touched.
6. **Windows**: a lock another process holds open refuses the rename (EPERM or EBUSY): lost the race, retry (value 4).
   The folder is read with `fs.realpathSync.native`; no path is compared as a string. Names are built with
   `path.join` from the lock's own folder, never from a string split.

## Touches

`scripts/lib/artifacts.js` (`withLock`, new `takeOverStale`, export), `scripts/lib/coordinator.js`
(`acquireCoordinator`), `test/lib/stale-lock-race.test.js`, `test/helpers/stale-lock-child.js`. Existing callers of
`withLock` (about 20) keep their signature; no config key, no migration.

## Alternatives and non-goals

- Delete only when the content still equals the stale text: a check then an unlink is still two steps, the same race.
- A heartbeat or lock lease: owner said no.
- A reused pid keeping a dead holder's lock alive until the timeout: a known `shortcut:` in `withLock`, not this story.

## Design probe

Uncovered: a third waiter, or a waiter that read an unreadable (half-written) lock older than 2 s; both take the same
path (rename, verify).
General form: any file-name lock in this repo that removes a lock another waiter may also be removing.
Wins: at most one holder after a stale reading, with no new dependency.
Cost: one rename and one read per takeover; a crash between rename and remove leaves one small file, cleaned later.
Changeability: one helper; a stronger scheme (lease) changes only `takeOverStale`.

## Rollout

No key, no migration; the next run of any command uses the new takeover.

## Contract

After a stale reading at most one waiter holds the lock; a loser never runs its critical section while another holds it.
Threat model: a sloppy agent. Bug classes: two holders; a live lock displaced and lost; renamed files piling up.

## Test plan

`test/lib/stale-lock-race.test.js` (lane `lib`, pattern `test/lib/**`), child `test/helpers/stale-lock-child.js`:

- Two children (withLock, then coordinator) read the same stale lock: child b stops inside its stale reading until child
  a is inside the lock, then goes on. Events from log.txt: withLock `a-in, a-out, b-in, b-out`; coordinator
  `a-in, b-refused, a-out`. No sleep is the proof: markers and ordered events.
- withLock renames the stale lock once to `<lock>.stale-…` and leaves no file behind.
- A rename refused with EPERM is retried and the lock is taken.

Failing today: both waiters enter (events interleave); `io.renameSync` is never called.

## Status

Built: tests pass (test/lib/stale-lock-race.test.js 4 of 4); the sweep of old `.stale-*` files has no test of its own.

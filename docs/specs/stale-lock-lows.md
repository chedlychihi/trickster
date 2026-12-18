<!-- template: spec v3 -->
# Stale-lock takeover lows (#849)

Goal: the security review of #823 (`docs/specs/stale-lock-race.md`) left four lows in `takeOverStale`. Owner answer
09-12: take the recommended, safest choice (fail closed, keep the lock).

## Spec values

1. **Read error on the renamed lock**: if reading or statting the renamed file fails (EBUSY or EPERM from a Windows
   scanner), the waiter cannot tell whose lock it holds. It counts as lost and links the file back to the lock name
   (as when the text differs). The lock is never removed unseen.
2. **Empty or unreadable stale text**: an empty (or whitespace-only, or not JSON) text equals a half-written new lock.
   Such a text counts as stale only when the renamed file's mtime is older than 2 s (the same age `lockHolder` uses);
   a younger one is lost and linked back. A readable text with a pid keeps today's rule (equal text wins).
3. **The sweep measures the aside's age**: a rename keeps the lock's mtime, so a crash leftover looked as old as the
   lock. Right after the rename the winner sets the aside's mtime to now (after reading the age for value 2); the
   1-hour sweep then measures time since the takeover.
4. **The sweep has a test of its own**: an aside older than 1 hour is removed by the next winner; a younger one, other
   locks' asides and other files are kept.
5. **The aside's removal never throws**: a failed `rmSync` of the aside (scanner holding it) leaves it for the sweep;
   the result of the takeover is kept.

## Touches

`scripts/lib/artifacts.js` (`takeOverStale` moves out; re-export stays, file stays under 260 lines),
`scripts/lib/stale-lock.js` (new: `takeOverStale`), `test/lib/stale-lock-lows.test.js`, `docs/changes/849-stale-lock-lows.md`.
Callers (`withLock`, `acquireCoordinator`) keep their signature; no config key, no migration.

## Alternatives and non-goals

- Put the time in the aside's name instead of touching it: breaks old-format leftovers (`pid-hex`); a touch works for both.
- A lease or heartbeat, and the reused-pid `shortcut:` of `withLock`: not this story (owner said no in #823).

## Design probe

Uncovered: a read error that is permanent (the scanner never lets go): the lock is linked back, the waiter retries
until its deadline, then throws the usual "is locked" error. Fails closed.
General form: any step after the rename that cannot prove whose file it holds must put the file back.
Wins: no live lock destroyed; no empty-lock double holder; a leftover is swept 1 hour after its takeover.
Cost: one stat and one utimes per takeover.
Changeability: all in one helper file.

## Rollout

No key, no migration; the next run uses the new takeover.

## Contract

A takeover never deletes a file it has not read and matched; a leftover aside lives at most about 1 hour after its
takeover. Threat model: a sloppy agent and a Windows scanner. Bug classes: live lock destroyed, two holders, leftovers.

## Test plan

`test/lib/stale-lock-lows.test.js` (lane `lib`):

- Read of the aside fails with EBUSY (mocked `fs.readFileSync`): takeover is lost, the live lock is back.
- Empty text with a fresh lock: lost, lock kept; empty text with an old lock: won.
- The aside's mtime is now at read time although the lock was 2 hours old.
- The sweep removes only `<lock>.stale-*` older than 1 hour.

Failing today: the first three; the sweep test passes today and pins value 4.

## Status

Built: see the tests-first and fix commits.
Later: a permanently unreadable aside is retried only until the deadline; a lease would close the empty-name window
of #823 (`shortcut:` in `stale-lock.js`).
Review round 1 (#849): the link-back is tried 3 times, 20 ms apart. The aside is removed only when the takeover won,
the link succeeded, or the link met EEXIST (a third waiter's lock stands). On any other link error (EPERM, EBUSY, no
hard links) the aside is KEPT and the takeover is lost; the 1-hour sweep removes it later. Fail closed.

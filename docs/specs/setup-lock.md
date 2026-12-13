<!-- template: spec v4 -->
# The background setup check always removes its lock (story #926)

Feature: a fix. At session start the welcome hook starts a setup check in the background and marks it with a lock file. On a busy PC that file can stay behind when the check is done; after the fix it goes.
Goal: main's Windows run 49130036920 (13-12) was red on `test/unit/dashboard-session-start.test.js`, "timed out waiting for the runner to finish". It is a fault of the product, not only of the test.
Who: everyone who starts a Claude Code session; whoever waits for main to be green.
Flow: unchanged: the hook starts the check, the check runs, its lines show once, the lock is gone.
Who can do what: unchanged; no command and no setting.
Created / changed: `<state>/setup-check.lock`, a temporary file that exists today.
Ends / cleanup: the check removes its own lock at its end, also when it fails.
Settings: none.
Notifications: none.
Reuse: `removeLock` and `writeJson` of `scripts/lib/artifacts.js` (both retry when Windows briefly denies the file).
Not included: the two other tests main was red on that day (#924, #925, merged); why this PC ran on four of its twenty cores for an hour.
Open questions: none.

## Use cases

- A user's session starts on a busy PC and the check's lock is gone when the check is done → Spec value 1
- A second session holds the lock and the first check leaves it alone → Spec value 2
- A user's check is done before the hook gets to write, and no lock comes back → Spec value 4
- A developer wants main green on Windows unless something is broken → Spec value 1

## User journeys

First and daily:
- 1. a session starts 2. the hook's write of the lock lands after the check's own 3. the check ends 4. the lock is gone → test: setup-lock
Failure and recovery:
- 1. the check fails or is stopped at its time limit 2. its lock goes all the same → test: setup-lock
Another person or machine:
- 1. another session has taken the lock 2. the first check ends 3. that lock stays → test: setup-lock
Leaving and off:
- 1. the dashboard start is switched off 2. the check runs alone and its lock goes → test: setup-lock

## Spec values

1. The check removes `setup-check.lock` at its end when the lock names its own process number, whoever wrote the text last: the hook writes that number too, right after it started the check.
2. A lock with another process number is never touched.
3. The check writes its lock in one step (a temporary file, then a rename), as the hook does, so neither reads or meets half a file. If Windows denies that write to the end, the check runs all the same: the lock then holds the hook's text with the same number.
4. The hook writes the check's number only while the lock still holds the hook's own number. A check that has written already, or is done and has removed the lock, is left alone.

## Touches

**Files and callers**: `scripts/hooks/setup-runner.js` (its start and its `finally`; started only by `scripts/hooks/setup-check.js`: one condition before its write), `scripts/lib/artifacts.js` (one more export).
**Old tests**: none change; `test/unit/dashboard-start-runner.test.js` gets two tests.
**Lanes**: unit.
**Build items**: 1.
**In flight**: none of the open stories touch these files.

## Alternatives and non-goals

The hook writes nothing after the start: then, until the check has started (seconds on a busy PC), the lock holds the number of a hook that has ended, and a second session starts a second check. Only a longer wait in the test: the lock would still stay.

## Design probe

Uncovered: none: one file, two writers, one reader
General form: a lock with two writers of one owner is known by the owner's number, not by its text.
Wins: the fault that made the test wait two minutes is gone.
Cost: none.
Changeability: one place, the runner's `finally`.

## Rollout

No format step. Sessions already running keep the old check until the plugin is reloaded.

## Contract

Kept: the file's place and fields; `tryMachineLock` takes over a lock whose process is gone, as today. Left over: the moment between the hook's look and its write, far under a millisecond; a lock left there is taken over by the next session, as today.

## Test plan

Journey setup-lock (`test/unit/dashboard-start-runner.test.js`, the real runner with a fake check):
  1. A check that overwrites the lock with its runner's number, as the hook's late write does → the lock goes; with another live number → it stays
  2. The check has removed the lock, or written its own text, before the hook writes → the hook writes nothing
  3. A check that hangs or fails, and the switch off → the tests of today, unchanged
First real run: main's next Windows run, and one session start here.
Test files: `test/unit/dashboard-start-runner.test.js`

## Critique

Scope: one fault, two files.
Critic: spec-reviewer 13-12 at 5dc86bcb, 4 findings
- the hook's write after the check is done leaves a lock whose number Windows may reuse → Spec value 4
- no test for that order → Test plan, step 2
- a denied start write would stop the check → Spec value 3
- the reason for the hook's write was wrong → Alternatives and non-goals
Owner: agreed 13-12, values c73bf08f, main 6d5e36b0f

## Status

agreed 13-12. Tests first: 3a151245 (values 1 and 2), c924db94 (value 4). The test (3a151245) and the fix (3765f550) were written before this spec, by the main conversation: the order was wrong, so a test-writer checked that test on its own and wrote the ones for value 4.

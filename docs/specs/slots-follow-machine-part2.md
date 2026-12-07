<!-- template: spec -->
Feature: heavy slots follow the machine, part 2: timeouts and the load red (story #714)
Goal: under load a lane gets longer timeouts, and a red that is only a timeout is rerun once, never hidden.
Base: `docs/specs/slots-follow-machine.md` (part 1: the verdict, the sample, the `load` keys, the wording).
  Built after part 1 and after #703 (`docs/specs/red-evidence.md`: the `file-fails.js` reporter, `saveRedLanes`).
Reuse: `withLoadFactor`, `attempt`, `runLane` (`scripts/lanes/runner.js`); `scaled`
  (`scripts/lib/load-factor.js`); `testParts` (`scripts/lanes/approval.js`); the reporter wiring of
  `scripts/lanes/slowest.js` (`timesSetup`, `readTimes`); `saveCause` (`scripts/lib/causes.js`).
Touches: `scripts/lanes/runner.js`, `scripts/lanes/file-times.js`, `scripts/lanes/slowest.js`,
  `scripts/lanes/check.js`, `scripts/ship/merge-gate.js`, `scripts/codex/collect.js`, `scripts/lib/causes.js`.
  `runLane` has no config: its three callers (check, merge gate, Codex collect) pass the verdict and
  `load.timeoutFactor` as a new option. Old tests: `test/load-safe.test.js` "a capped check runs its lane with
  TRICKSTER_LOAD_FACTOR=3", "an uncapped check sets no load factor on its lane"; `test/journeys/slowest.test.js`.
Not included: Codex's `timeoutMinutes`; `lockWaitSeconds`; the rerun on the next check (#700).

## Spec values

**Timeouts**
1. The verdict is read at each lane's start, as part 1 reads it: usable CPUs now, busy from the last
   holder-free sample (the job itself holds a slot, so no new sample). It replaces the `cpuCap().capped`
   test of `withLoadFactor`. Under load, F = `load.timeoutFactor`:
   - scaled: the lane's `timeoutMinutes` (default 15) x F;
   - scaled: `--test-timeout=N` → N x F, in the run command only, when `testParts` or a `testGlob` lane names
     it; the approved command, the cache key and the saved record keep the config's text;
   - scaled: `TRICKSTER_LOAD_FACTOR=F` in the lane's environment (a value passed by `env.pass` wins), so
     every product and test timeout written with `scaled()` follows;
   - not scaled, cannot be: a test's own literal (`{ timeout: 5000 }`, a `spawnSync` timeout, a fixed wait);
     a lane command of another shape (an npm script, another runner) gets the environment value only;
     the generated workflow's `timeout-minutes` is `prGate.ciJobMinutes` (default 30, #751).
2. Free at the lane's start: F is 1 and nothing is set, as today on an uncapped machine.
3. The three load lines of part 1's value 13 gain `, timeouts x3` (the factor's value).

**Reporter data**
4. The reporter appends one JSON line per finished top-level test, as it ends: `{ file, outcome,
   failureType }`, the type read from `event.data.details.error.failureType`. Today's `file-times.js` writes
   one line only when the stream ends, so a lane killed at its timeout leaves nothing; with #703 merged the
   lines join its `file-fails.js`. The reader skips a cut last line.
5. A file is finished only when node reported the end of that file's run. The first test pins on Node 22
   (and 24) which event says so, the field path of 4, and the type names `testCodeFailure`,
   `testTimeoutFailure`, `subtestsFailed`. If Node 22 has no such event, a lane cut by its timeout treats
   every file as not finished. "Did not finish" = the lane's expanded file list minus the finished files.

**Load red**
6. A red lane is `load` only when all hold:
   a. it is a test-file lane (1, second row) with reporter data;
   b. the machine was under load at the lane's start, or a new raw sample at the red says so. That sample
      is taken whatever the holders, our own jobs included: a timeout beside five busy jobs is load;
   c. the worker's reason is `timeout`, or a failed test has the type `testTimeoutFailure`;
   d. every failed test has the type `testTimeoutFailure` or `subtestsFailed`.
   Any other type (`testCodeFailure`: a failing assertion, a throw, a file that exits by itself), a missing
   type, a non-zero exit with no failed test and no timeout, or no data → red. Never parsed from text.
7. The single rerun: the same runner head with only the files that hold a timed-out test or did not finish,
   in the same slot, under the same lane lock, timeouts scaled, once per lane per job. Green → the lane is
   green with `load: true` and two `attempts`. Red for any reason → red, with the rerun's result.
8. A lane cut by timeout that fails 6a (no file list): red, reason `timeout (machine under load)`.
9. Printed: `<lane>: load (timeout, no failing assertion): running <n> files again alone`, then the usual
   result line. The check's final summary line adds `N lanes recovered from load` when N is over 0.
10. Each `load` leaves a cause record (`saveCause`): reason `load: lane <name> timed out with no failing
    assertion`, the rerun files, the first attempt's output. The exit code is the final result's.
11. Never changes: a failing assertion is red on the first run; the merge gate and exit codes; no lane is
    green without a green run of every file.

**Known limits**
12. A real hang that comes and goes (a race, a deadlock) passes the rerun: the lane is green with `load:
    true`. This is the cost of owner decision 3; the cause record and the summary count keep it visible.
13. A branch whose own test burns the CPU can make the sample at the red say "load". It is bounded by the
    one rerun alone; a hang with a fixed cause times out again and stays red.
14. A killed first run may leave temp folders or ports the rerun trips on: that rerun is red, the safe side.
15. Load that starts after the job was admitted does not scale that run's timeouts (part 1, value 16).

## Test plan

Fakes as in part 1 (`FAKE_CPUS`, `FAKE_BUSY`, the 0 ms sample wait). A timeout is made by a fixture test
that outlives a short `--test-timeout`, never by load.

Journey part 2 (`test/slots-follow-machine-load.test.js`):
  1. Pin: a fixture with a failing assertion, a timed-out test and a parent of one → the types
     `testCodeFailure`, `testTimeoutFailure`, `subtestsFailed` at `details.error.failureType`; the event
     that ends a file. Runs on the CI's Node 22.
  2. Under load → the worker gets `timeoutMinutes` x 3, the run command `--test-timeout` x 3, the environment
     `TRICKSTER_LOAD_FACTOR=3`; the saved record and the approval hold the config's command.
  3. Free → none of the three changes; under load with `load.timeoutFactor: 1` → none changes.
  4. Under load a file times out once (a marker file makes its second run pass) → the `load` line, only that
     file runs again, lane green, exit 0, a cause record, the summary says `1 lanes recovered from load`.
  5. Under load the lane is cut by its own timeout with two of three files finished → the reporter's lines
     exist, only the third file runs again.
  6. Refused: a failing assertion beside a timeout → red, no rerun. Refused: a timeout on a free machine
     whose sample at the red is free → red.
  7. Free at the start, the sample at the red says load → `load`, one rerun.
  8. The rerun times out again → red, two attempts, no third run.
  9. A lane of another command shape cut by timeout under load → red, `timeout (machine under load)`.
Rules (unit): value 6 per type, a missing type, a cut last line, no data; value 5's file list.
Test files: `test/slots-follow-machine-load.test.js`

## Status

Written 06-12 with spec review 1 folded in (findings 2, 7, 8). Not built. Next: part 1, then #703's merge,
then this part's failing tests, the pin of row 1 first.

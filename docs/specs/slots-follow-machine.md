<!-- template: spec -->
Feature: heavy slots follow the machine (story #714; with #703 red evidence, #700 rerun, #706, #708)
Targets: none (no screen; terminal lines only)
Goal: a heavy job never goes red only because the machine was busy, and a free machine uses all its slots.
Who: every heavy job (check, ship, merge gate, Codex run and collect), on every start; nobody types anything.
Flow:
  1. A heavy job asks for a slot → a precheck reads usable CPUs and a 2 s load sample → one line says the verdict.
  2. Free → the config's slot count. Under load → 1 slot; lane and test timeouts are multiplied.
  3. A lane red by timeout only, under load → named `load`, its timed-out files run once more alone.
  4. A failing assertion → red, as today.
Who can do what: anyone who starts a heavy job; a branch cannot raise the ceiling for itself (value 6).
Created / changed: `<lock folder>/machine.json` (the last reading); config keys `load.*`; cause reason `load`.
Ends / cleanup: `machine.json` is one file, overwritten; a stale or broken one is ignored and re-read.
Settings: `heavySlots` (kept) and `load.*` in `trickster.config.json` (value 12).
Notifications: one terminal line per decision; one more only when the verdict changes while waiting.
Reuse: `cpuCap` (`scripts/lib/cpu.js`: usable, total, the half rule); `acquireHeavy`, `slotsOf`
  (`scripts/lib/heavy-slot.js`); `lockFolder` (`scripts/lib/artifacts.js`); `withLoadFactor`
  (`scripts/lanes/runner.js:62`) and `scaled` (`scripts/lib/load-factor.js`, #323) already give a capped
  machine factor 3: the verdict replaces their `cpuCap().capped` test; `testParts` (`scripts/lanes/approval.js`);
  `scripts/lanes/slowest.js`'s reporter wiring; `saveCause` (`scripts/lib/causes.js`). New: the 2 s sample
  (search `os.cpus`, `loadavg` in `scripts/`: only `cpu.js` reads CPUs).
Not included: setting affinity or priority of any other program (read only, ever); parallel lanes (#706);
  splitting long files (#708); rerun on the next check (#700); Codex's `timeoutMinutes`; `lockWaitSeconds`.
Touches: `scripts/lib/machine.js`, `scripts/lib/cpu.js`, `scripts/lib/heavy-slot.js`, `scripts/lib/config.js`,
  `scripts/lib/migrations.js`, `scripts/lanes/runner.js`, `scripts/lanes/file-times.js`; detail in `## Touches`.
Open questions: three, at the end of Spec values.

## Spec values

The owner's four decisions of 06-12 (story #714's log) are final; these values fill them in.
**Readings (Node >= 22, no dependency, read only)**
1. Usable CPUs: `os.availableParallelism()`. Windows: the process affinity mask (a cap shows as few: 2 of
   20). Linux: the thread's affinity mask (a container CPU quota may lower it too). macOS: the online CPUs;
   no affinity exists there, so only the load sample can say "under load".
2. All CPUs: `os.cpus().length`.
3. Load: two `os.cpus()` reads 2000 ms apart (a timer), summed over all CPUs: busy % = 100 x (1 - idle delta /
   (user + nice + sys + idle delta)), rounded. `irq` is left out (Windows counts it inside `sys`).
   `os.loadavg()` is not used (always 0 on Windows).
4. Free = `usable x 100 >= total x load.minUsablePercent` AND `busy < load.maxBusyPercent`; else under load.
   Exactly half the CPUs is free (today's `cpuCap` boundary); exactly 50% busy is under load.
5. A number that cannot be read (empty `os.cpus()`, a zero delta, a throw) → under load: 1 slot and longer
   timeouts cost time, never a red.

**Where the count is decided**
6. One function, `machine(root)` in `scripts/lib/machine.js`, called by `acquireHeavy` before the first slot
   try. The ceiling is `heavySlots` of the **main checkout's** `trickster.config.json` (`mainCheckout(root)`),
   one value for every worktree of the clone; a worktree's own value is used only when that file cannot be
   read. A branch with an older config: its `heavySlots` is not read, its missing `load` keys are defaults.
7. The reading is shared: `<lock folder>/machine.json` `{ at, usable, total, busy, free }`, written as a temp
   file then renamed. A reading under 5 s old is reused by any process: jobs that start together agree and
   sample once. A missing, broken or older file → a new sample. A failed write is ignored.
8. Count = free ? ceiling : 1; Light mode stays 1 (`slotsOf`). A job takes slot n only when n <= count AND
   the live holders are fewer than the count; after taking, it counts again and, over the count, releases
   and waits (two jobs at the same second).
9. A job already running when load starts: nothing. It keeps its slot; its next lane reads the verdict (13).
10. A waiting job reads the verdict again every 10 s and prints a line only when it changes. When load ends
    it sees the config's count within about 12 s. The wait order (`waiting`, rank) is unchanged.
11. `TRICKSTER_HEAVY_HELD` (a check inside a held slot): no slot decision, no line; its lanes follow 13.

**Config**
12. `heavySlots`: int 1-8, default 2, unchanged (this repo: 5, already set). The default stays 2: an unknown
    machine, and rule `test-quality` asks tests to pass with the suite twice in parallel. New, optional:
    `load: { minUsablePercent: int 0-100 (50), maxBusyPercent: int 1-100 (50), timeoutFactor: int 1-10 (3) }`.
    Format 10: a step `to: 10` in `scripts/lib/migrations.js` writes no key (defaults fill) and tells a config
    with `heavySlots` over 1: "heavy slots now follow the machine: 1 while it is under load". This repo's
    config moves to version 10 in the same PR (part 1).

**Timeouts (part 2)**
13. The verdict is read at each lane's start (shared reading, 7). Under load, F = `load.timeoutFactor`:
    - scaled: the lane's `timeoutMinutes` (default 15) x F;
    - scaled: `--test-timeout=N` → N x F, in the run command only, when `testParts` or a `testGlob` lane names
      it; the approved command, the cache key and the saved record keep the config's text;
    - scaled: `TRICKSTER_LOAD_FACTOR=F` in the lane's environment (a value passed by `env.pass` wins), so
      every product and test timeout written with `scaled()` follows;
    - not scaled, cannot be: a test's own literal (`{ timeout: 5000 }`, a `spawnSync` timeout, a fixed wait);
      a lane command of another shape (an npm script, another runner) gets the environment value only;
      the generated workflow's `timeout-minutes: 15` is fixed text.
14. Free at the lane's start: F is 1 and nothing is set, as today on an uncapped machine.

**Load red (part 2)**
15. A red lane is `load` only when all hold:
    a. it is a test-file lane (13, second row) with reporter data;
    b. the machine was under load at the lane's start, or a new precheck at the red says so;
    c. the worker's reason is `timeout`, or a `test:fail` has `failureType` `testTimeoutFailure`;
    d. every `test:fail` has `failureType` `testTimeoutFailure`, `cancelledByParent` or `subtestsFailed`.
    Any other type (`testCodeFailure`: a failing assertion or a throw), a missing type, a file that exits
    non-zero with no `test:fail`, or no data → red. The data is the reporter's (`file` and `failureType`
    added to `file-times.js`'s output; if #703 lands first, to its `file-fails.js` lines), never parsed text.
16. The single rerun: the same runner head with only the files that timed out or did not finish, in the same
    slot, under the same lane lock, timeouts scaled, once per lane per job. Green → the lane is green with
    `load: true` and two `attempts`. Red for any reason → the lane is red with the rerun's result.
17. A lane cut by timeout that fails 15a (no file list): red, reason `timeout (machine under load)`.
18. Each `load` leaves a cause record (`saveCause`): reason `load: lane <name> timed out with no failing
    assertion`, the first attempt's output. The exit code is the final result's.

**What is printed**
19. `machine under load: 2 of 20 CPUs usable, 1 slot, timeouts x3`; when the sample is the reason: `machine
    under load: 20 of 20 CPUs usable, 71% busy, 1 slot, timeouts x3`; unreadable: `machine under load: CPU
    reading failed, 1 slot, timeouts x3`. Free: `machine free: 20 of 20 CPUs usable, 12% busy, 5 slots`.
    Part 1 prints no `, timeouts x3` (a capped machine keeps today's fixed factor until part 2).
20. Load red: `<lane>: load (timeout, no failing assertion): running <n> files again alone`, then the usual
    result line. `capWarning`, `capReason`, `capLine` lose the words naming a cause: the start warning becomes
    line 19, a timeout reason `timeout (machine under load)`, doctor keeps the counts.

**What never changes**
21. A failing assertion is red on the first run, no rerun. The merge gate, the tests-first gate, required
    checks and exit codes are as today. No lane is green without a green run of every file.

**Failure modes and known limits**
22. Our own heavy jobs raise the sample (question 1). The precheck adds up to 2 s per heavy job, and per
    lane start when the reading is stale.
23. A forged or stale `machine.json` moves the count only between 1 and the ceiling and F between 1 and the
    key: no gate reads it. Load starting mid-lane: that lane keeps F = 1; rule 15b still catches its red.
24. A slow test that fails an assertion under load (05-12 `picture-steps`: 116 s) stays red; #700 reruns it.
    Over 64 CPUs on Windows the counts may read low; a container CPU quota may read as a cap: 1 slot, the
    safe side. `failureType` names are node's: part 2's first test pins them on Node 22.

**Open questions (owner)**
1. Do our own running heavy jobs count as load? Recommended: yes: the sample cannot tell whose load it is,
   and the 05-12 reds came from two other heavy jobs. Cost: five slots fill only beside light jobs.
2. The ceiling's one place: the main checkout's committed config (recommended: no new command), or a
   machine-local file in the trust folder set by a command (fits a team with different PCs)?
3. A loaded lane may run 45 min plus one rerun. Cap the scaled timeout? Recommended: no; #708 cuts long files.

## Touches

**Files and callers**: `scripts/lib/machine.js` (new); `scripts/lib/cpu.js` `capWarning`, `capReason` (callers
`scripts/lanes/check.js:54`, `:72`), `capLine` (doctor); `scripts/lib/heavy-slot.js` `acquireHeavy`, `slotsOf`
(callers `scripts/lanes/check.js:215`, `scripts/ship/ship.js:107`, `scripts/ship/merge-gate.js:234`,
`scripts/codex/jobs.js:93`, `scripts/codex/collect.js:149`: each passes `root`, no `heavySlots`);
`scripts/lib/config.js` (`SCHEMA`, `DEFAULTS`, `FORMAT`; 236 lines, limit 260); `scripts/lib/migrations.js`;
`trickster.config.json`. Part 2: `scripts/lanes/runner.js` `withLoadFactor`, `attempt`, `runLane` (callers:
check, merge gate, Codex collect); `scripts/lanes/file-times.js`; `scripts/lanes/slowest.js` `readTimes`.
**Old tests**: `test/cpu-cap.test.js` "a capped machine gets the start warning naming the counts", "a capped
machine's lane timeout names the cap in its reason", "doctor names a cap with its counts ...";
`test/load-safe.test.js` "a capped check runs its lane with TRICKSTER_LOAD_FACTOR=3";
`test/heavy-slots-config.test.js` "heavySlots 3 in Normal mode: ...", "default heavySlots (2): ...";
`test/heavy-slot.test.js` "Normal mode: two heavy jobs both run, a third waits" (each must fake a free
machine); format readers `test/check-profiles-migration.test.js`, `test/config-format-8.test.js`,
`test/journeys/update.test.js`; `test/journeys/slowest.test.js` (part 2).
**Lanes**: lib, ship, merge, codex, unit (fallback), docs.
**Build items**: part 1: 6; part 2: 5.
**In flight**: #703 `fix/a-703-red-evidence` (built, not merged; `docs/specs/red-evidence.md`) adds the
`file-fails.js` reporter and `saveRedLanes`: part 2 lands after it; part 1 touches none of its files.
PR #249: docs only. #706, #700: no spec yet; they read values 8 and 16.

## Alternatives and non-goals

- Usable CPUs only (today's `cpuCap`): misses three heavy jobs on an uncapped machine (05-12).
- A fixed lower `heavySlots`: wastes a free machine. Rerun every red once: hides real failures (decision 3).
- Non-goals: per-process, memory or disk load; a dashboard view; a `--slots` flag; touching other programs.

## Rollout

- Part 1: precheck, shared reading, count, the lines of 19 without the timeouts text, config keys, format 10
  with its step and this repo's config, the neutral wording of 20.
- Part 2: timeouts (13-14), the load red and its rerun (15-18), `, timeouts x3` in line 19; after #703.
- Pin window: a pinned copy older than format 10 refuses a version-10 config with "update trickster"; the new
  package reads a version-9 config as before. Undo: `load: { minUsablePercent: 0, maxBusyPercent: 100,
  timeoutFactor: 1 }` gives a fixed count again (a sample at 100% busy aside).

## Contract

- Kept: `heavySlots` (key, range, default); `TRICKSTER_LOAD_FACTOR`; `TRICKSTER_HEAVY_HELD`;
  `TRICKSTER_LOCKS_DIR`; both "waiting for a heavy ... slot" lines; exit codes; lane result fields.
- Changed: the capped start warning, the capped timeout reason, doctor's cap line (20); a capped lane's
  factor comes from `load.timeoutFactor` (was the literal 3); config format 9 → 10.
- Added: `load.*` keys; `machine.json`; lane result `load`; the lines of 19 and 20; cause reason `load: ...`.

## Test plan

Readings are faked: unit tests pass `machine`'s injectable `read`; journeys preload `test/helpers/fake-cpu.js`
(`FAKE_CPUS`, plus a new `FAKE_BUSY=<percent>`). No test makes real load.

Journey part 1 (`test/slots-follow-machine.test.js`):
  1. Free machine (20/20, 10% busy), ceiling 3, two holders → a bare check runs at once; prints the free line.
  2. Capped (2/20) → the check waits behind one holder; prints the exact under-load line of 19.
  3. Busy (20/20, 71%) → waits behind one holder; the line names `71% busy`.
  4. Under load, slot 1 free, slots 2 and 3 held → waits (the holders are not under the count).
  5. Race: two jobs at the same second under load → exactly one runs; one sample (one `machine.json` write).
  6. A running holder, then load starts → the holder ends normally; a waiter's count falls to 1.
  7. Load ends while waiting → the waiter prints the free line once and takes a slot.
  8. Worktree with `heavySlots: 2`, main checkout 5 → count 5; main checkout config unreadable → 2.
  9. Light mode, free machine, ceiling 5 → 1 slot.
  10. Cleanup: a broken or 6 s old `machine.json` → ignored, re-read, overwritten.
Rules part 1 (unit): the verdict at 10/20 and 49% (free), at 9/20, at 50% (load); empty `os.cpus()`, a zero
  delta, a throwing read → load; the busy formula without `irq`; the three keys' ranges; migration `to: 10`
  (keys untouched, the notice only over 1 slot).

Journey part 2 (`test/slots-follow-machine-load.test.js`):
  11. Under load → the worker gets `timeoutMinutes` x 3, the run command `--test-timeout` x 3, the environment
      `TRICKSTER_LOAD_FACTOR=3`; the saved record and the approval hold the config's command.
  12. Free → none of the three changes; under load with `load.timeoutFactor: 1` → none changes.
  13. Under load a file times out once (a marker file makes its second run pass) → the `load` line, only that
      file runs again, lane green, exit 0, a cause record with reason `load: ...`.
  14. Refused: a failing assertion beside a timeout → red, no rerun. Refused: a timeout on a free machine → red.
  15. The rerun times out again → red, two attempts, no third run.
  16. A lane of another command shape cut by timeout under load → red, `timeout (machine under load)`.
Rules part 2 (unit): rule 15 per `failureType`, a missing type, a crash with no `test:fail`, no data.
Test files: `test/slots-follow-machine.test.js`, `test/slots-follow-machine-load.test.js`

## Status

Spec written 06-12 from the owner's four decisions. Not reviewed. Next: the owner answers the three
questions, spec review, then part 1's failing tests. No code or test exists.

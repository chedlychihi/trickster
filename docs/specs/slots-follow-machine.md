<!-- template: spec -->
Feature: heavy slots follow the machine (story #714; with #703 red evidence, #700 rerun, #706, #708)
Targets: none (no screen; terminal lines only)
Goal: a heavy job never goes red only because the machine was busy, and a free machine uses all its slots.
Who: every heavy job (check, ship, merge gate, Codex run and collect), on every start; nobody types anything.
Flow:
  1. A heavy job asks for a slot → a precheck reads usable CPUs and a 2 s load sample → one line says the verdict.
  2. Free → the config's slot count. Under load → 1 slot; lane and test timeouts are multiplied (part 2).
  3. A lane red by timeout only, under load → named `load`, its timed-out files run once more alone (part 2).
  4. A failing assertion → red, as today.
Who can do what: anyone who starts a heavy job; a branch cannot raise the ceiling for itself (value 6).
Created / changed: `<lock folder>/machine.json` (the last sample); config keys `load.*`; cause reason `load`.
Ends / cleanup: `machine.json` is one file, overwritten; a stale, broken or out-of-range one is ignored.
Settings: `heavySlots` (kept) and `load.*` in `trickster.config.json` (value 12).
Notifications: one terminal line per decision; one more only when the verdict changes while waiting.
Reuse: `cpuCap` (`scripts/lib/cpu.js`: usable, total, the half rule); `acquireHeavy`, `slotsOf`, `holdsSlot`'s
  start check (`scripts/lib/heavy-slot.js`); `lockFolder` (`scripts/lib/artifacts.js`); `mainCheckout`
  (`scripts/lib/main-checkout.js`); `withLoadFactor` (`scripts/lanes/runner.js:62`) and `scaled`
  (`scripts/lib/load-factor.js`, #323) already give a capped machine factor 3. New: the 2 s sample (search
  `os.cpus`, `loadavg` in `scripts/`: only `cpu.js` reads CPUs).
Not included: setting affinity or priority of any other program (read only, ever); parallel lanes (#706);
  splitting long files (#708); rerun on the next check (#700); Codex's `timeoutMinutes`; `lockWaitSeconds`.
Touches: `scripts/lib/machine.js`, `scripts/lib/cpu.js`, `scripts/lib/heavy-slot.js`, `scripts/lib/config.js`,
  `scripts/lanes/unapproved.js`, `scripts/lanes/check.js`, `scripts/ship/ship.js`, `scripts/ship/merge-gate.js`,
  `scripts/codex/jobs.js`, `scripts/codex/collect.js`; detail in `## Touches`.
Open questions: two, at the end of Spec values.

## Spec values

The owner's four decisions of 06-12 (story #714's log) are final; these values fill them in. Part 2's values
(timeouts, the load red and its rerun) are in `docs/specs/slots-follow-machine-part2.md`.

**Readings (Node >= 22, no dependency, read only)**
1. Usable CPUs: `os.availableParallelism()`, read at every decision (instant). Windows: the process affinity
   mask (a cap shows as few: 2 of 20). Linux: the thread's affinity mask (a container CPU quota may lower it
   too). macOS: the online CPUs; no affinity exists there, so only the sample can say "under load".
2. All CPUs: `os.cpus().length`. Usable may read above or below it; an empty list is value 5.
3. Busy: two `os.cpus()` reads 2000 ms apart (a timer; the wait is an option of `machine`, as `read` is),
   summed over all CPUs: busy % = 100 x (1 - idle delta / (user + nice + sys + idle delta)), rounded. `irq`
   is left out (Windows counts it inside `sys`). `os.loadavg()` is not used (always 0 on Windows).
4. The sample is taken only when no heavy slot is live (value 8's count), so it never measures our own
   jobs. With zero live holders a sample under 5 s old is reused, else a new one is taken. While holders are
   live every job reuses the last holder-free sample, whatever its age; with none readable, busy is unknown.
5. Free = `usable x 100 >= total x load.minUsablePercent` AND `busy < load.maxBusyPercent`; else under load.
   Exactly half the CPUs is free (today's `cpuCap` boundary); exactly 50% busy is under load. A number that
   cannot be read (empty `os.cpus()`, a zero delta, a throw, unknown busy) → under load: it costs time,
   never a red.

**Where the count is decided**
6. One function, `machine(root)` in `scripts/lib/machine.js`, called by `acquireHeavy`, which gains a `root`
   argument from its five callers. The ceiling is `heavySlots` of the **main checkout's**
   `trickster.config.json`, as are the `load` keys: one value for every worktree of the clone, read once
   per acquire (`mainCheckout` runs git). The caller's own `heavySlots` stays as the fallback when that file
   cannot be read. A branch with an older config: its `heavySlots` is not read.
7. The sample is shared: `<lock folder>/machine.json` holds raw numbers only, `{ at, usable, total, busy,
   holders }` (`holders` is 0), written as a temp file then renamed. The lock folder is machine-wide, so a
   reader derives free or loaded itself, with its own clone's keys and its own live usable count; it never
   reads a verdict or a count from the file. A reader accepts only finite integers with `0 <= busy <= 100`,
   `1 <= usable <= total` and `at` not in the future; anything else is ignored. A failed write is ignored.
8. Count = free ? ceiling : 1; Light mode stays 1 (`slotsOf`). A job takes slot n only when n <= count AND
   the live holders are fewer than the count. A holder is live as `holdsSlot` says: its pid alive and its
   start the one saved in the slot (an unanswered start query counts as live), so a stale slot file whose
   pid now runs another program blocks nobody. No recount after taking: under load only slot 1 is tried and
   its exclusive create gives exactly one winner.
9. A job already running when load starts: nothing. It keeps its slot and is never stopped or slowed.
10. A waiting job reads the verdict again every 10 s, by a timer inside the existing wait loop: usable CPUs
    each time, a new sample only when no holder is live. It prints a line only when the verdict changes. The
    wait order (`waiting`, rank) is unchanged.
11. `TRICKSTER_HEAVY_HELD` (a check inside a held slot): no slot decision, no line. In part 1 the lanes are
    as today: `cpuCap().capped` alone sets the widened mask and the literal factor 3 (`scripts/lanes/check.js:53`,
    `scripts/lanes/runner.js:50`, `:62`). So part 1 has two sources: the verdict for the count, the cap for lanes.

**Config**
12. `heavySlots`: int 1-8, default 2, unchanged (this repo: 5, already set). The default stays 2: an unknown
    machine, and rule `test-quality` asks tests to pass with the suite twice in parallel. New, optional, in
    `SCHEMA` and `DEFAULTS`: `load: { minUsablePercent: int 0-100 (50), maxBusyPercent: int 1-100 (50),
    timeoutFactor: int 1-10 (3) }`; a partial `load` is filled by the defaults. No format bump, no migration
    step, no repair: an optional key with a default needs none (`scripts/lib/migrations.js:8`). `load` joins
    `UNSELECTING` (`scripts/lanes/unapproved.js:30`), so editing it re-runs no lane. This repo's config does
    not set `load`. `timeoutFactor` is read by part 2 only.

**What is printed**
13. `machine under load: 2 of 20 CPUs usable, 1 slot`; when the sample is the reason: `machine under load:
    20 of 20 CPUs usable, 71% busy, 1 slot`; unreadable: `machine under load: CPU reading failed, 1 slot`.
    Free: `machine free: 20 of 20 CPUs usable, 12% busy, 5 slots`. Part 2 adds `, timeouts x3` to the three
    load lines. These lines and a CHANGELOG fragment are how a user learns that slots follow the machine.
14. `capWarning`, `capReason`, `capLine` lose the words naming a cause, in part 1: the start warning becomes
    line 13, a capped timeout reason reads `timeout (machine under load)` (the factor stays the literal 3
    until part 2), doctor keeps the counts.

**What never changes**
15. A failing assertion is red on the first run, no rerun. The merge gate, the tests-first gate, required
    checks and exit codes are as today. No lane is green without a green run of every file.

**Failure modes and known limits**
16. Load from another program that starts after the first job was admitted is not seen until every holder
    has ended: later jobs fill up to the ceiling (today's behaviour), and that run's timeouts are not scaled;
    part 2's load-red rule catches only the red. A CPU cap is still seen at every decision.
17. A forged or stale `machine.json` moves the count only between 1 and the ceiling: the ceiling comes from
    config, and no gate reads the file.
18. Two clones with different ceilings share the slots: a job may start beside holders in slots above its
    own count, once (no recount). Over 64 CPUs on Windows the counts may read low; a container CPU quota may
    read as a cap: 1 slot, the safe side. Node facts were checked on Node 24 and the docs, not run on 22:
    the first test pins them on the CI's Node 22.
19. A slow test that fails an assertion under load (05-12 `picture-steps`: 116 s) stays red; #700 reruns it.

**Decided at night by the orchestrator (owner: confirm)**: value 4 (our own jobs never count as load; the
sample is taken only with no holder live); value 12 (no format bump); value 8 (no recount).

**Open questions (owner)**
1. The ceiling's one place: the main checkout's committed config (recommended: no new command), or a
   machine-local file in the trust folder set by a command (fits a team with different PCs)?
2. A loaded lane may run 45 min plus one rerun. Cap the scaled timeout? Recommended: no; #708 cuts long files.

## Touches

**Files and callers**: `scripts/lib/machine.js` (new); `scripts/lib/cpu.js` `capWarning`, `capReason` (callers
`scripts/lanes/check.js:54`, `:72`), `capLine` (doctor); `scripts/lib/heavy-slot.js` `acquireHeavy` (signature
`:36` gains `root`; `heavySlots` stays, as the fallback), `slotsOf`, the holder count (`notice`, `:44`, counts
by `pidAlive` only today); its five callers each add `root`: `scripts/lanes/check.js:215`,
`scripts/ship/ship.js:107`, `scripts/ship/merge-gate.js:234`, `scripts/codex/jobs.js:93`,
`scripts/codex/collect.js:149`; `scripts/lib/config.js` (`SCHEMA`, `DEFAULTS`; 236 lines, limit 260);
`scripts/lanes/unapproved.js:30` (`UNSELECTING`); `test/helpers/fake-cpu.js` (`FAKE_BUSY`). Part 2: its file.
**Old tests**: `test/cpu-cap.test.js` "a capped machine gets the start warning naming the counts", "a capped
machine's lane timeout names the cap in its reason", "doctor names a cap with its counts ...";
`test/heavy-slots-config.test.js` "heavySlots 3 in Normal mode: ...", "default heavySlots (2): ...";
`test/heavy-slot.test.js` "Normal mode: two heavy jobs both run, a third waits" (each must fake a free
machine: with `FAKE_CPUS` alone every CPU row is equal, the delta is zero and the verdict is load).
`FORMAT` stays 9: no format reader changes.
**Docs**: `docs/specs/trickster.md` "Config file" (`load.*`, and `heavySlots` as a ceiling); a CHANGELOG
fragment (`changelog.fragments`).
**Lanes**: lib, ship, merge, codex, unit (fallback), docs.
**Build items**: part 1: 6; part 2: 5.
**In flight**: #703 `fix/a-703-red-evidence` (built, not merged; `docs/specs/red-evidence.md`): part 2 lands
after it; part 1 touches none of its files. `docs/specs/story-truth-migration.md` claims `MIGRATIONS` `to: 10`:
no clash, this spec adds no step. PR #249: docs only. #706, #700: no spec yet; they read value 8.

## Alternatives and non-goals

- Usable CPUs only (today's `cpuCap`): misses load from other programs on an uncapped machine.
- Sampling at every decision, own jobs included: one running check lifts a 20-CPU machine past 50%, so the
  five slots would never fill (spec review 1, finding 3).
- A fixed lower `heavySlots`: wastes a free machine. Rerun every red once: hides real failures (decision 3).
- A format bump for `load`: every older pinned copy would refuse every config, for no data change.
- Non-goals: per-process, memory or disk load; a dashboard view; a `--slots` flag; touching other programs.

## Rollout

- Part 1: the precheck, the shared sample, the count, the lines of 13, the `load` keys, the neutral wording
  of 14, `root` in the five callers. Buildable and useful alone.
- Part 2 (`docs/specs/slots-follow-machine-part2.md`): timeouts, the load red and its rerun; after #703.
- Pin window: no format change. A pinned copy older than this one reads any config that does not set `load`
  as before, and refuses one that sets it with `load: unknown key` (`scripts/lib/config-check.js:39`); the
  fix is `trickster update`. Undo: `load: { minUsablePercent: 0, maxBusyPercent: 100 }` gives a fixed count
  again (a sample at 100% busy aside).

## Contract

- Kept: `heavySlots` (key, range, default); config format 9; `TRICKSTER_LOAD_FACTOR`; `TRICKSTER_HEAVY_HELD`;
  `TRICKSTER_LOCKS_DIR`; both "waiting for a heavy ... slot" lines; exit codes; lane result fields.
- Changed: the capped start warning, the capped timeout reason, doctor's cap line (14); `acquireHeavy` takes
  `root`.
- Added: `load.*` keys; `machine.json`; the lines of 13.

## Test plan

Readings are faked, never real load. Unit tests pass `machine`'s injectable `read` and `wait`. Journeys preload
`test/helpers/fake-cpu.js`: `FAKE_CPUS`, plus a new `FAKE_BUSY=<percent>` that makes each `os.cpus()` call
return counters advanced by that share (equal rows would read as a zero delta). Tests set the sample wait
to 0 ms through its option; one test runs the real 2000 ms timer.

Journey part 1 (`test/slots-follow-machine.test.js`):
  1. Free machine (20/20, 10% busy), ceiling 3, two holders → a bare check runs at once; prints the free line.
  2. Capped (2/20) → the check waits behind one holder; prints the exact first line of 13.
  3. Busy (20/20, 71%), no holder → the job runs in slot 1 and prints `71% busy, 1 slot`; a second job waits.
  4. A holder live, a holder-free sample of 10% from before it started, `FAKE_BUSY` now 90 → still free: the
     next job runs beside it and `machine.json` is not rewritten.
  5. Under load, slot 1 free, slots 2 and 3 held by live holders → waits.
  6. Under load, a stale `heavy-3.json` whose pid is alive with another start → the job still gets slot 1.
  7. Race: two jobs at the same second under load → exactly one runs; one `machine.json` write.
  8. A running holder, then a cap starts → the holder ends normally; a waiter's count falls to 1.
  9. The cap lifts while waiting → the waiter prints the free line once and takes a slot.
  10. Worktree with `heavySlots: 2`, main checkout 5 → count 5; main checkout config unreadable → 2.
  11. Light mode, free machine, ceiling 5 → 1 slot. `TRICKSTER_HEAVY_HELD` → no line, no slot taken.
  12. Refused: `machine.json` broken, with `busy` 140, with `usable` over `total`, or with a future `at` →
      ignored, sampled again, overwritten. Cleanup: a 6 s old one with no holder → sampled again.
  13. A config that sets only `load.maxBusyPercent` → valid, the other two keys are defaults; editing `load`
      selects no lane.
Rules part 1 (unit): the verdict at 10/20 and 49% (free), at 9/20, at 50% (load); empty `os.cpus()`, a zero
  delta, a throwing read, unknown busy → load; the busy formula without `irq`; `os.loadavg` is never called;
  the three keys' ranges; `FORMAT` is still 9; no printed line names a cause of load.
Part 2's rows: its file.
Test files: `test/slots-follow-machine.test.js`, `test/slots-follow-machine-load.test.js`

## Status

Spec written 06-12 from the owner's four decisions. Spec review 1 (CHANGES, 10 findings) folded in the same
day, with the orchestrator's night rulings marked above for the owner to confirm. Next: the owner confirms
them and answers the two questions, spec review 2, then part 1's failing tests.

tests first: 1d997312. Part 1 built (precheck, shared sample, slot count, decision lines, optional `load` keys,
neutral cap wording); part 2 is in its own file.

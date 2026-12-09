<!-- template: spec v3 -->
# Feature spec: lanes side by side inside one check (#706)

Goal: `trickster check` takes less wall time because independent lanes (for example `ship` and `merge`) run at the
same time, on this PC and inside each CI job.

## Spec values

1. Setting `runtime.parallelLanes`: `false` (default, owner 09-12), `true` (trickster picks the number), or a number
   1 to 8. One setting for `check` and `ship`, on the PC and in CI.
2. `true` = one lane per 4 usable processors (a CPU cap counts), at least 2, at most 4.
3. A lane with `alone: true` runs with no other lane beside it.
4. Lanes running side by side share the processors: a `node --test` lane gets `--test-concurrency` of processors
   divided by the lanes at once, unless its command sets one. It is added only to the started process, never to
   `lane.command` (approval, cache and `testGlob` read that) and never through `NODE_OPTIONS` (refused there). The
   processors counted are the ones the lane may use (a capped lane on Windows may use more than its parent). Every
   side-by-side lane gets `TRICKSTER_LOAD_FACTOR` = the larger of today's value and the lanes at once.
5. A red lane never stops the running ones. With the ship's fail-fast, no new lane starts after a red.
6. Each lane's output and result line print together when it ends; the running line prints when it starts. The record,
   the dashboard, the reused greens and the exit code are as today.
7. Lanes start longest first, from the last recorded wall time; unknown ones keep config order.
8. One check still takes one heavy slot.
9. This repository turns it on.
10. Order: the other lanes first; then, one at a time, the `alone` lanes, the local-check handler and the screenshot
    lane. The last two never start after a red.
11. A lane that throws starts nothing new, stops and awaits the running ones, then the error goes on: the record and
    the heavy slot are never released while a lane still runs.

## Touches

**Files and callers**: `scripts/lanes/check.js` (`lanes`; callers `runCheck`, merge gate if it uses it),
`runner.js`, `check-record.js` (several lanes running), `scripts/lib/config.js` (`runtime`, lane `alone`),
`migrations.js`, `trickster.config.json`, docs; new `scripts/lanes/schedule.js` (`check.js` is near its line limit),
added to `riskyPaths` (`scripts/lib/config-router.js`).
**Test files**: new `test/lib/parallel-lanes.test.js` and `test/journeys/parallel-lanes.test.js`.
**Old tests**: the check, ship and slowest journeys; `test/phase2-config.test.js`.
**Lanes**: lib, unit, ship, merge. **Build items**: 6. **In flight**: #704 edits `check.js` and `runner.js` too; it
lands first.
**Reuse**: `runCachedLane`, `cpuCap`, the load factor, the check record, the lane lock per name.

## Alternatives and non-goals

Separate CI jobs per lane (#705): parked. One shared worker pool over all lanes' files: bigger change, breaks lane
commands that are not node. The merge gate's own run: unchanged.

## Design probe

Uncovered: two lanes writing the same build folder or port (they set `alone`).
General form: a small scheduler over the lane list; any runner.
Wins: a lane no longer waits for the slowest file of the lane before it.
Cost: more load at once, so a load-sensitive test can fail where it passed alone.
Changeability: the number rule is one function.

## Rollout

New optional keys with a migration step; off is today's behaviour. An older pinned copy refuses the keys, so this
repository turns it on in a second PR after the pin moves.

## Contract

Output lines and the check record keep their shape. A green check never covers fewer lanes than today.

Threat model: a sloppy agent or a flaky test. Classes: green with a lane not run or still running, mixed-up output or
results between lanes, a stop that leaves a child alive, the source changing under one lane unseen.

## Test plan

- Journey: a temp project with three lanes writing start and end marks: on, they overlap and the output stays
  grouped; off, they run in order.
- Rules: `alone` never overlaps; a red does not stop the others; fail-fast starts nothing new; the number rule with a
  CPU cap; a stop from the dashboard leaves no child; one red lane makes the exit code red; a throwing lane leaves no
  child running.

## Status

09-12: specced (owner: off by default, by processor count, running lanes finish, PC and CI). Next: spec review,
tests first.
09-12: tests first: 6c6d0326. Next: build.
09-12: built, off by default, config format 13. Next: review; then turn it on here after the pin moves.

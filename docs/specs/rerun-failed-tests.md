<!-- template: spec -->
# Feature spec: a red lane reruns its failed files first (#700)

Goal: after a red lane the next check runs the whole lane again (dashboard: 34 files, 142 s for one flaky file),
and the cause log, cut at 64 KB, can lose the error. After this the failed files and their output are kept, and
they run first.

## Spec values

1. A red `node --test` lane records its failed test files, each with its own output (each cut at
   `prGate.redLogBytes`), in the clone's trust folder, next to the lane cache.
2. **After a fix** (content changed): the next check runs the recorded files first. Still red: the lane is red at
   once and records the new set. Green: the rest of the lane runs too; the lane is green only when all are green.
3. **Nothing changed** (same lane key, a flaky red): only the recorded files run; the lane's other files count as
   green, only when that earlier run finished every file (not stopped, timed out or cut).
4. A recorded file that no longer exists is dropped. No readable failed file, a lane that is not `node --test`, or
   an unreadable record: the whole lane runs, as today.
5. A green lane removes its record. `check --all` and a release run ignore records. `--no-post` writes none.
6. The check says in one line what it did: `<lane>: 1 failed file first, then 33`.
7. A lane's saved green still means every file of the lane passed on that content.

Not in this story: the CI runner keeps nothing between runs, so CI reruns whole lanes.

Reuse: `scripts/lanes/cache.js` keys, `lib/failing-tests`, `testParts`.

## Test plan

Red lane records the files and their output; fixed content runs them first, then the rest, and saves green only
then; still red stops before the rest; unchanged content runs only them; a run that timed out reruns the whole lane;
a deleted recorded file is skipped; a non-node lane is unchanged; `--all` ignores the record.

## Status

Owner Q&A 07-12. Next: tests first.

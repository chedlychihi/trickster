<!-- template: spec v3 -->
# Feature spec: a red lane reruns its failed files first (#700)

Goal: after a red lane the next check runs the whole lane again (dashboard: 34 files, 142 s for one flaky file).
After this the failed files run first, and alone when nothing changed.

## Spec values

1. A red `node --test` lane records, in the clone's trust folder: its failed test file paths, the content
   fingerprint, and whether the record is **complete**. Output stays where it is today (the cause record).
2. **Content changed** since the record: the recorded files run first. Still red: the lane is red at once. Green: the
   rest of the lane runs too; the lane is green only when both parts are green.
3. **Nothing changed** (a flaky red) and the record is complete: only the recorded files run and the others count as
   passed. "Nothing changed" = the whole repository's source fingerprint, the lane command, the `env.pass` names, the
   platform and the node major equal the record's, with or without `lane.cache`. The fingerprint is taken before the run and read
   fresh after it (#744 lands first); if they differ the record is not complete.
4. **Complete** only when every lane file ran on that content: the run ended by itself (no timeout, stop or runner
   error), the failure report hit no size cap or read cut, and every failed file is one of the lane's test paths. A
   red in the failed-first part is not complete; a red rerun of only the recorded files stays complete. Any doubt:
   not complete, and the whole lane runs, failed files first.
5. Only `check` and `ship` read and write records. The merge gate, `--all` (whatever `releaseRunsAll` says) and
   `--no-post` do neither. A forced lane (config changed,
   fallback) reads and writes too but never skips: it runs every file, failed files first (owner, 07-12). In a
   per-file cache lane the order is the failed files, then the other files to run; files are saved green only when both parts are green.
6. A recorded file that is gone is dropped; no file left, a lane that is not `node --test`, or an unreadable record:
   the whole lane, as today. A green lane removes its record.
7. The check says in one line what it did: `<lane>: 1 failed file first, then 33`.
8. A lane's saved green still means every file of the lane passed on that content.

Not in this story: the CI runner keeps nothing between runs, so CI reruns whole lanes.

Reuse: the runner's `result.failed`, `lib/causes.js`, `lanes/cache.js` keys and file saves, `sourceVersion`,
`testParts`.

## Touches

`scripts/lanes/cache.js`, `check.js`, `runner.js` (pass `failed` through), a small new file for the record. Callers
of `runLane` not meant to change: `ship/merge-gate.js`, `codex/collect.js`.

## Alternatives and non-goals

- Only the order (never skip files): simpler, but a flaky red still costs the whole lane.
- Skip by the import map: needs #677; later.

## Design probe

Uncovered: a second worktree of the clone with other content reads the record; the fingerprint differs, so
  nothing is skipped.
General form: the record is per lane, for any `node --test` lane of any project.
Wins: a flaky red costs its files only; a real red shows again first.
Cost: one more file in the trust folder and a two-part run.
Changeability: other test runners can write the same record later.

## Rollout

A new file in the trust folder, no config key, no migration. Deleting the record gives today's behaviour.

## Contract

A green lane never means less than today: every file passed on that content.

Threat model: a sloppy agent or a flaky test in this clone. Bug classes: lane green with a file not run or not passed
(cut or partial record, edit during a run, record from another worktree sharing the trust folder, record path outside
the lane); a record read by `--all` or the merge gate.

## Test plan

Fixed content runs the failed files first, then the rest, and saves green only then; still red stops before the rest;
unchanged content runs only them; an unchanged rerun after a failed-first red runs the rest too; a timed-out run, a
capped failure report and a failure from a non-lane file all rerun the whole lane; an edit outside the lane's globs
counts as changed; a record from another content is not complete; a deleted file is dropped; a non-node lane is
unchanged; `--all`, `--no-post` and the merge gate ignore the record; a forced red lane
writes the record, a forced lane still runs every file, and a forced green removes the record.

## Status

Owner Q&A 07-12; spec review 07-12, its five findings taken. Next: tests first, after #744 is on main.

tests first: eb55b1ea (`test/unit/rerun-failed.test.js`).

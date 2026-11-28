<!-- template: spec -->
# Feature spec: test quality, robust tests and one test run per lane per machine

Feature: test quality (a product rule for tests, its ratchet checks, a machine-wide lane lock, no flaky retry)
Goal: tests that pass alone and under load, built to one written standard. On 25-11 a `ship` failed at the 900 s lane
  limit while other agents ran their suites: a clean run takes about 130 s, and two test files failed under load but
  passed alone. The product has rules on when tests are written (tests first) but none on how a test is built, and
  the lane's "one flaky retry" hides flakes instead of fixing them.
Who: every project's `trickster:test-writer`, `trickster:builder` and `trickster:card-reviewer`; every lane run.
Flow:
  1. A test-writer or builder writes a test → it follows rule `test-quality` (Spec values), read with rule
     `no-shortcuts`.
  2. The card-reviewer reviews a branch → it checks the new and changed tests against the rule; a violation is a
     high finding.
  3. `trickster doctor --audit` → the ratchets name new violations; the baseline only goes down.
  4. A lane runs (`check`, `ship`, `codex collect`) while a run of the same lane holds the machine's lock → it waits,
     printing "waiting for <lane> (held by <worktree>, pid N, since T)", then re-checks the result cache: a green
     result for the same files is reused, otherwise it runs.
  5. A red lane → reported red once; no automatic retry.
  6. A heavy job (a Codex run, a `codex collect`, a ship check) starts while the machine's heavy-job slots are taken
     (1 in Night and Light mode, 2 in Normal and Turbo) → it waits, printing "waiting for a heavy-job slot (held by
     <job> #<story>, since T)", then runs; the lane lock stays underneath.
Who can do what: anyone runs lanes; the lock is per user and machine and per lane name, never across machines.
Created / changed: one lock file per lane in the per-user lock folder; `rules/test-quality.md`; the audit baseline.
Ends / cleanup: the lock is released when the lane ends, fails, times out (the timeout kill releases it) or its
  process dies (a dead holder's lock is removed by the next runner, after the pid-reuse check).
Settings: `lanes[].lock` (default `true`; `false` for a lane safe to run in parallel); `lanes[].lockWaitSeconds`
  (default 1800). `lanes[].retry` is removed.
Notifications: the waiting line in the run's output and on the dashboard's checks page.
Touches: `scripts/lib/heavy-slot.js` (new `acquireHeavy`, used by the Codex run, `codex collect` and the ship check);
  `scripts/lanes/runner.js` (retry removed, lock taken); `scripts/lanes/cache.js` (re-check after the wait);
  `scripts/lib/artifacts.js` (new `acquireLane`); `scripts/lib/config.js`; `scripts/lib/migrations.js` (REPAIRS);
  `scripts/dashboard/checks.js` (the "green after a retry" insight and attempts display); `scripts/codex/collect.js`
  (`retry: 0`); `scripts/audit/` (ratchets); `test/helpers/project.js` fixtures; agents `test-writer`, `builder`,
  `card-reviewer`; `rules/`; `skills/ci-failure/SKILL.md`; `README.md`; `docs/specs/trickster.md` (the "one flaky
  retry" lines and the Config file). Story #56 (a green collect certifies the commit) also decides when a lane runs:
  this story builds after it and keeps its rule.
Reuse: `lockHolder` and `pidAlive` in `artifacts.js` and its `wx` create; the coordinator lock's holder line
  (`coordinator.js`); the audit's ratchets and baseline (`scripts/audit/baseline.js`, `run.js`); the result cache.
Not included: a lock across machines; parallel lanes inside one run; a flake check that re-runs new tests (not
  picked); a per-test flake rate (needs run history per test, which the runs file does not keep); a framework change
  (stays `node:test`); this repo's suite clean-up and the `test/<area>/` move (their own story).
Open questions: none (decisions below). The rule's lines cite web sources now; they move to the testing references
  once the references story's picks land (`docs/specs/references.md`).

## Spec values

- Rule `rules/test-quality.md` (read by test-writer, builder and card-reviewer; one line each, each citing its source):
  - isolation: a test makes its own temp folder and state, never reads another test's or the machine's;
  - time: every test has a bounded timeout; never a fixed-time wait: wait on the event, or poll with a deadline;
  - processes: a test stops every child it starts, in a cleanup that runs on failure too; no server it did not start;
  - cleanup: removal retries and never throws;
  - one behaviour per test, named for it ("refuses X when Y"); arrange, act and assert read in order;
  - load: a test passes with the whole suite running twice in parallel on the machine; a load-sensitive test proves
    behaviour by what happened (output, files written, order of events), never by elapsed time; a process just
    stopped is checked with a deadline poll, never at once (#64);
  - flakes: a flaky test is fixed, or skipped with an issue linked in the skip reason; never re-run.
- Ratchets (`doctor --audit`, counted per call site in `test/**`, baseline in the audit file, same shape as the
  existing ratchets):
  - a literal-delay wait: `setTimeout(` or a `sleep(` whose delay is a number literal over 50 ms, outside a helper
    that polls with a deadline, a `while` loop on `Date.now()` or a `for` loop whose condition has `Date.now()` or a
    number-literal bound;
  - a child not stopped: `spawn(`, `fork(` or `execFile(` in a test file whose result is not passed to a kill or to
    the shared helper's cleanup (`test/helpers/project.js` counts as cleaned);
  - a temp folder not removed: `mkdtemp` outside the shared helper with no matching removal in the same file;
  - a test with no timeout: a `test(`/`it(` call with no `timeout` option in a file with no file-level timeout
    (`--test-timeout` in the lane's command counts for every file).
- Lane lock: `acquireLane(name, { onWait })`, async, polling with `setTimeout` (never a blocking wait), in the per-user
  folder `<os.homedir()>/.trickster/locks/` (shared by every clone; `TRICKSTER_LOCKS_DIR` moves it, and the test
  helper points it into each temp project), file `lane-<repo key>-<lane>.json`, where the
  repo key is a short hash of the main checkout's `realpathSync.native`. It holds `{ pid, worktree, startedAt,
  start }` (`processStart` read for old locks); a holder whose pid is alive but whose process start is more than 2 s
  from the stored one is dead (pid reuse). Created with
  `wx`; two runners starting in the same second leave exactly one holder. The waiting line prints once (for a live
  pid, before its start query answers: that query can take seconds under load), then every
  60 s; past `lockWaitSeconds` the waiter gives up red, naming the holder. Windows `EPERM` on delete retries. Each
  acquire first removes the other lanes' locks whose pid is dead, and unreadable ones older than 1 hour (#64).
- Heavy-job slots: `acquireHeavy({ mode, job, story, onWait })`, async, returns `{ release }`; the same per-user folder and
  holder check as the lane lock (dead holder or reused pid freed); one file per slot, `heavy-<n>.json` holding `{ pid,
  job, story, startedAt, start }` (`processStart` read for old locks); slots: Light and Night 1, Normal and Turbo 2; the waiting line prints once, then
  every 60 s. `mode` is the clone's current mode (`currentMode`).
- Retry: the runner runs a lane once; old run records with `attempts` stay readable, new ones write one attempt. The
  dashboard's "green after a retry" insight is removed. A REPAIRS step drops `lanes[].retry` and notices "removed
  lanes[].retry from <lane>: a flaky test is fixed, never re-run", with its test.

## Test plan

Journey lock (`test/lane-lock.test.js`):
  1. Two runners of lane `unit` start together (fake lane scripts) → exactly one holds; the other prints the waiting
     line naming it, then runs; both green.
  2. The waiter gets the lock after a green run on the same files → the cached result is used, no second run.
  3. The holder is killed, or its pid is reused by another process → the next runner removes the lock and runs.
  4. A lane past its own timeout → killed, the lock released.
  5. Refused: the wait passes `lockWaitSeconds` → red, the holder named, no lock left by the waiter.
  6. A lane with `lock: false` → both run at once.
  7. The dashboard's checks page shows the waiting line.
Journey no retry (`test/lane-lock.test.js`): a lane red on its first run → red, run once; an old run record with two
  attempts still shows.
Journey audit (`test/test-quality-audit.test.js`): each ratchet flags its pattern; the shared helper, a deadline poll and
  a file-level timeout are not flagged; the baseline at its count passes.
Journey heavy jobs (`test/heavy-slot.test.js`): Night and Light, two heavy jobs → the second waits and names the holder; Normal
  and Turbo, two run and a third waits; a dead holder's slot is freed.
Rules (unit tests): config (`lock` boolean, `lockWaitSeconds` positive, `retry` refused); the REPAIRS step drops `retry`
  and notices it once; rule `test-quality` cites a source on each line; the three agents name the rule.
Test files: `test/lane-lock.test.js`, `test/lane-lock-rules.test.js` (test 7 and the rules),
  `test/test-quality-audit.test.js`, `test/heavy-slot.test.js`
The real run: two worktrees on this PC run `trickster check` at once; the second waits, then reuses or runs; both pass.

## Status

Built on `feature/a-63-test-quality` after tests-first commit `2ae9b57`: rule and audit ratchets, asynchronous
per-user lane locks, cache re-check while locked, heavy-job slots using the clone's mode, one attempt and the retry
config repair. The audit is clean and the full suite is green. Files also touched: `scripts/lanes/check.js` (runs
the lanes through the cached, locked runner), `scripts/lib/process-start.js` (new: a process's OS start time, for
the pid-reuse check; a waiter caches a live holder's start for 5 s, never a failed query) and
`.trickster-baselines/test-quality.json` (the ratchet baseline). Two test fixes: the lock fixture's late release
tolerates the folder the project cleanup removed first, and test 6 allows lane B's waiting line. Regression test 3c
(a pid reused while a waiter polls) came after review. The orchestrator still owns the real two-worktree check on
this PC. This repo's suite clean-up and `test/<area>/` move are their own story. Fix #280: the waiter's line no
longer waits for the holder's start query (test 3d); test 3b therefore allows a waiting line before a reused pid's lock
is freed. Test 7 and the rules moved to `test/lane-lock-rules.test.js`.

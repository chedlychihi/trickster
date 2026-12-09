<!-- template: spec v3 -->
# Git fixtures built once per file (#711)

Feature: a shared git fixture template for the tests, and a ratchet that stops new per-test builds.
Goal: the merge lane (about 380 s on Ubuntu CI, the slowest) and the others spend their time on git starts: each test
calls `project(t)` and rebuilds the same repository (init, 4 config calls, add, commit, worktree add, about 8 to 25 git
starts with the files a test adds). Build it once per test file, copy it for each test, and leave no temp folder behind.
Who: every test author; the lanes' wall time.
Flow:
  1. A test file calls `projectTemplate(options)` once, at the top of the file.
  2. A test calls `tpl.copy(t)` and gets the same `{ dir, main, wt, git }` that `project(t)` returns, in its own folder.
  3. The file ends with `tpl.check()` and `tpl.dispose()` (in a file-level `after`): a template a test changed fails
     the file and names the file.
Who can do what: a test changes only its copy; the template is changed by nobody after it is built.
Created / changed: test helpers and tests only; the one product fix is value 8.
Ends / cleanup: every copy and the template are removed (retries, never throws); no child is left alive.
Settings: none (a budget list in a test helper, not a config key).
Notifications: a failing guard test names the file and the number.
Reuse: extends `project()` in `test/helpers/project.js` (same shape back), `copyTree` (`scripts/lib/artifacts.js`), the
tree listing of `hooks/pinned.js` (`hashDir`) for the unchanged check; no new dependency.
Not included: converting the test files (a later job per file, by the order below); a new fixture shape; running the
tests in one process; changing what any test asserts.
Open questions: none.

## Spec values

1. Where: `projectTemplate(options)` is added to `test/helpers/project.js` and exported with `project`. `options` are
   the ones `project` takes (`config`) and returns the same shape, plus `builds`, `dir`, `check()`, `dispose()`.
   `project(t)` stays and behaves as before (files not converted keep using it).
2. When it is built: lazily, at the first `copy`, once per process (a test file is one process): `builds` is 1 however
   many copies follow. The template holds the main checkout only (init, config, `.gitignore`, config file, one commit
   `start`), never the worktree: a worktree records absolute paths and would point into the template.
3. A private copy: `copy(t)` makes a new folder `trickster é ü <random>` (as `project` does), `copyTree`s the template
   main into it (never `fs.cpSync`, links refused), runs one `git worktree add -b feature/x`, and registers the
   removal with `t.after`. Two git starts a copy instead of about eight; each copy shares nothing with the template or
   another copy (commits, branches, config and files stay in it).
4. The template is never mutated: copies are made from it, not in it. `check()` lists the template tree (names and
   SHA-256 of each file, `.git` included) and compares it with the listing taken when it was built; a difference
   throws `fixture template changed: <names>`. Not read-only on disk: `copyTree` keeps file modes, and a read-only copy
   would break the tests that write into it. A file calls `check()` in a file-level `after`, so one test that wrote
   into the template fails the file, not a later test.
5. Windows rules: the template and copies are in `os.tmpdir()` under a name with spaces and non-ASCII letters (8.3
   temp path safe: paths are compared by `realpathSync.native`); the main checkout stays `my project`, the worktree
   `wt one`; `dispose()` and each copy's removal use `rmSync` with `maxRetries`/`retryDelay` and swallow the error (a
   leftover temp folder is harmless, a throwing cleanup skips later ones); the helper starts no process but `git`
   (argument arrays), and each started git has ended when `copy` returns. Lane locks: a copy sets
   `TRICKSTER_LOCKS_DIR` as `project` does.
6. Order of conversion, by measured saving: git starts per test file in the merge and ship lanes (table below), most
   first, then by seconds. A conversion changes only how the fixture is made: same asserts, same test names. A file
   whose tests change the repository before the first commit keeps `project(t)` for those tests and says why in its
   budget line.
7. The ratchet: `test/helpers/fixture-budget.js` holds `BUILDERS` (`project` and every test helper function that calls
   it, today at least `gating` and `train`, the builders of the heaviest merge lane files; the build step lists the
   rest by scanning `test/helpers/*.js` for functions that call `project(` or another builder), `BUDGET`, a list
   `{ "<test file>": <n> }` of the most builder call sites (code, not comments or strings) each merge and ship lane
   test file may have, `countBuilds(source)`, `violations(sources, budget)` and `laneFiles(root, lanes)`. `test/fixture-budget.test.js` fails when a file is over
   its budget, when a file has no entry and builds one, when an entry is above the real count (it must be lowered: the
   list only shrinks) and when an entry names a file that is gone. A new test file in those lanes starts at 0: it uses
   the template.
8. Temp folders left behind by product code: `scripts/lanes/slowest.js` (`timesSetup`, line 16) makes a
   `trickster-times-` folder per lane attempt, and 1038 of them (772 when the audit counted) sit in the temp folder.
   Measured: a normal end, an abort before start, an abort while running and a command that cannot start all remove
   it (`readTimes` on the worker's `close`). The folder stays when the runner itself is killed while the lane runs
   (`test/journeys/safety.test.js`, "killing the runner also kills the lane tree": 1 left per run), because only the
   runner removes it. After this the lane worker, which already notices the runner's death and ends the lane tree
   (`scripts/lanes/worker.js`, parent watch), removes the times folder once the tree is gone (the folder named by the
   `TRICKSTER_FILE_TIMES` it was given, only when its name starts `trickster-times-`; never throws). The other
   `mkdtempSync` of `scripts/` are measured the same way by the build step: a folder any of them leaves gets the same
   fix and one regression test each.

## Measure

Method: `node --test <file>` for each test file of the lanes `merge` and `ship` (62 files), with a preload that counts
every `git` start (`spawn`, `spawnSync`, `execFile`, `execFileSync`, `exec`, `execSync`, children included through
`NODE_OPTIONS`) and attributes it to the file. Run on Windows, 3 files at once, so seconds are relative. The script is
not kept in `scripts/` (the project keeps no such tool there); it is in the job report, and the budget list of value 7
is the permanent number.

Result of the first pass: 13 of the 62 files (the run was stopped at 40 minutes, the machine shared; 7 files
finished, 6 were cut and their count is a lower bound). The 13 files made at least 8867 git starts, so the whole
two lanes make several times that. The top 10 of those, by git starts:

| # | file | git starts | seconds | tests (`test(`) | builder call sites |
|---|------|-----------|---------|-----------------|--------------------|
| 1 | test/ci-route-merge.test.js | 2140+ (cut) | cut | 16 | 0 `project(`, via `gating`/`train` |
| 2 | test/ci-route-review.test.js | 1869+ (cut) | cut | 15 | 1 `project(`, via helpers |
| 3 | test/dev-pin-merge.test.js | 1826+ (cut) | cut | 14 | 1 `project(`, via helpers |
| 4 | test/cause-records-writers.test.js | 652 | 427 | 9 | 1 |
| 5 | test/version-only-checks.test.js | 617+ (cut) | cut | n/a | 0 `project(`, via helpers |
| 6 | test/ci-job-minutes.test.js | 597 | 397 | 11 | 1 |
| 7 | test/ship-undeclared-touches.test.js | 412 | 213 | n/a | 0 `project(`, via helpers |
| 8 | test/ship-reship.test.js | 355+ (cut) | cut | n/a | 0 `project(`, via helpers |
| 9 | test/trial1-gaps.test.js | 178 | 51 | n/a | 6 |
| 10 | test/base-sync.test.js | 104 | 127 | n/a | 0 `project(`, via helpers |

What the numbers say: (a) the heavy files reach the repository through test helpers (`gating`, `train` and others),
not `project(` itself, so the ratchet counts builders, not only `project(` (value 7); (b) a test of these files makes
55 to 135 git starts, and only about 8 of them are the fixture build: the rest is the product's own git work (the
merge gate, worktrees, the base-sync), so a conversion saves the build share, not the whole: the estimate is about 8
of every 60 to 130 starts per test, more for the many small tests (`trial1-gaps`: 178 starts over 6 `project(`);
(c) the full per-file table for the other 49 files is the build step's first task (the script is in the report: a
preload that wraps `child_process` and counts `git`, and a runner that runs each file with it).
Order of conversion: the table's order, after step (c) is done for all files; the files with the most tests per
builder call site first.

## Touches
**Files and callers**: `test/helpers/project.js` (callers: every test that requires it; only an export is added),
new `test/helpers/fixture-budget.js`, `test/project-template.test.js`, `test/fixture-budget.test.js`,
`test/lane-times-leak.test.js`, `trickster.config.json` (the unit lane's lists), `scripts/lanes/runner.js` and
`scripts/lanes/slowest.js`, `scripts/lanes/worker.js` (value 8); the converted test files `test/ci-route-merge.test.js`,
`test/ci-route-review.test.js`, `test/dev-pin-merge.test.js`, `test/cause-records-writers.test.js`,
`test/ci-job-minutes.test.js` (fixtures only; shared with #705, #837, #846: whoever lands second merges); later
conversions by the order above.
**Old tests**: none changed in this job; later conversions change fixtures only.
**Lanes**: unit (new tests), merge and ship (guard reads their lists).
**Build items**: 4 (helper; ratchet with its budget list; temp-folder fix; conversion in batches by the order).
**In flight**: other stories that edit the same merge or ship test files meet a conversion in a merge conflict; convert
the file with the fewest open branches first.

## Alternatives and non-goals
One fixture per process in a shared helper module: refused, a file that changes the repository's config before its tests
would leak into others; once per file is the unit a test author controls. Reusing a copy between tests and resetting it
with `git reset --hard` / `git clean`: refused, branches, config and worktrees are not reset by those, and the tests
would depend on order. Making the template read-only: refused (value 4).

## Design probe
Uncovered: a test needing no `feature/x` branch or a bare remote (`bareRemote(p)` works on a copy); a different config
per test (own template or `project(t)`); worktrees are added after the copy.
General form: any expensive read-only starting state (a pinned copy from `saveCopy`, a fixture project of files) takes
the same template-and-copy shape; the guard counts only `project(` today and names its patterns in one list.
Wins: about 6 git starts fewer per test, the same number of asserts, a list that cannot grow back.
Cost: a conversion touches each test file once; a file-level `after` per file.
Changeability: the helper is one function; the ratchet's list is one file.

## Rollout
Tests and a helper only, plus one product fix (value 8). Files convert one by one in later jobs; the budget makes each
step visible and permanent.

## Contract

`project(t)` and the shape it returns do not change. A converted test asserts the same things as before. The lane's
file lists, cache keys and results do not change.

## Test plan

Helper (`test/project-template.test.js`), each fails today because `projectTemplate` is missing:
  1. builds its template once however many copies are taken (`builds` is 1; each copy has one commit).
  2. gives every copy its own folders, spaces and non-ASCII letters, main branch and worktree `feature/x`, clean status.
  3. a commit in one copy shows in no other copy and not in the template.
  4. mutating a copy (files, branches, config) never changes the template (`check()` is quiet).
  5. `check()` names the file a test changed in the template.
  6. a template taken with a config gives each copy that config.
  7. `dispose()` removes the template folder and never throws, also twice.
Ratchet (`test/fixture-budget.test.js`), each fails today because `fixture-budget.js` is missing:
  8. counts `project(` call sites in code, not comments or strings.
  9. a file over its budget is named; a file with no entry may build none; a stale (too high) entry and an entry of a
     gone file are named.
  10. every file of the merge and ship lanes is within its budget and no budget is stale.
  11. `countBuilds` counts `gating(` and `train(` as builders too.
Temp folders (`test/lane-times-leak.test.js`, fails today: the folder stays): a lane attempt whose runner is killed
  while the lane runs leaves no `trickster-times-*` folder in the private temp folder (polled with a deadline).
Both new files are in the `unit` lane's `files` and `testGlob`. Load: each test builds its own small template and
stops every git it starts; none waits on time.

## Status
Built (story #711): `projectTemplate` and `templateSet`, the fixture-budget ratchet, the worker's times-folder cleanup, and
five test files converted (git starts before to after): ci-route-merge 3618 to 3604, ci-route-review 4009 to 3260,
dev-pin-merge 3307 to 3223, cause-records-writers 652 to 617, ci-job-minutes 597 to 506. Follow-up: the next files by
budget. The cleanup flake (the folder stayed after a killed runner under load) was the worker crashing on EPIPE when it
reported to the dead runner's stderr pipe before removing the folder; it handles that error now (regression test in
`test/lane-times-leak.test.js`).

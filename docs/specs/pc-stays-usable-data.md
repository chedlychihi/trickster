<!-- template: spec -->
# Your PC stays usable: rules for the builder, and the old tests

Belongs to `pc-stays-usable.md` (#1260).

## Spec values
Rules for the builder. Line numbers are from #1208's branch.

**Reading a run** (value 3)
- The first reading comes after 10 s, so a short run costs nothing; then one every 5 s.
- Windows: one PowerShell a run stays open and asks `[wmisearcher]` (.NET, no cmdlet, #776) for `Win32_Process`, field `PrivatePageCount` (measured on 23-12: 0.1 s a reading, 82 MB). Linux: `RssAnon` plus `VmSwap` of `/proc/<pid>/status`. So memory moved to disk counts too. macOS: no reading, no row.
- A reading that fails is said once, with Windows' own reason; the next one starts a new PowerShell (#1352). The time limit still ends the run.
- A process belongs to the run by its parent, once seen by its id and start time; it stays on the list when its parent is gone.
- The reader is not part of the run; `finish()` and `abandon()` in `worker.js` end it.

**Ending a run** (value 3)
- `killTree`, then each listed id still alive whose start time is unchanged. A reused id is never ended.
- Known limit: when the worker is killed hard, only the tree `tree-kill.js` finds is ended.

**The rows and the shared limit** (value 3)
- Rows are `test-run-<id>.json` in `lockFolder()`: the run's size, its biggest test file, its own limit in bytes, process id and start time. The next writer removes dead ones under the lock.
- A row silent for 60 s or without its process does not count, as for heavy slots.
- The lowest limit among the live agent rows judges the total. A run with 100 writes no row.
- Rows are read and the run is chosen under one lock. The chosen run is marked in its row and its own worker ends it at its next reading; no second run is chosen while a marked row lives.
- The setting comes from the base's config with this clone's settings over it, as `configOf` in `wide-run.js` loads it.

**Whose run** (value 3)
- The runner decides once and hands it to the worker in its start message, since `scrubEnvironment` drops `CLAUDECODE`. Same test as `call-log.js:193`.
- `codex/jobs.js` and `codex/review.js` say it themselves: `TRICKSTER_AGENT` stands only in the job's environment, and a review has none.
- The runner sets `TRICKSTER_RUN_WATCHED=1` in the lane's environment; a runner that finds it writes no row, the outer run counts it.
- The screenshot server is not watched.

**A stopped lane** (value 4)
- Never status `stopped`: `merge-gate.js:217` stops only on `red` and would go on past such a lane.

**`tests run`** (value 5)
- The lane is the one `testLane` picks today, with that lane's `timeoutMinutes`, else 15.
- The approval is asked for the lane's command and the files; each name is one more entry of the argument array, before the files.
- Counted are the `test:pass` and `test:fail` events that are no suite and not named like the file, through a reporter as in `why-reporter.js`, beside the normal output. Never the exit code: `node --test` can end with 0 when no name matches.
- Zero tests and no failure: exit 2, no row. A file that fails to load: exit 1.
- A file not in git: one option `untracked: true` goes through `testLane`, `runLane`, `approve`, `refusal` and `pathProblem`. It skips only the tracked check; the shape, the link on every path part and the is-a-file check stay. Only `tests run` passes it.
- `bin/trickster.js` is at its 260 lines: extend the `tests` lines, add none.

**The refusal** (value 6)
- Files are resolved from the command's folder, absolute paths too, and printed relative to that checkout. The line starts with `cd <checkout> &&` when the command ran elsewhere.
- Measured over four days: 116 of 388 runs with a name used "a or b", so `--name` may repeat.

## Old tests
Read from the code on 23-12, with #1208's branch at fa7b4647.

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/check-github.test.js` | update | nothing set is this PC | A |
| `test/merge/one-proof.test.js` | update | its `new` cases name this PC | A |
| `test/story/old-tests.test.js` | update | names this PC | A |
| `test/helpers/mechanical.js` | update | names this PC | A |
| `test/unit/builder-end-check.test.js` | update | its GitHub cases name this PC | A |
| `test/workflow-gaps/workflow-gaps.test.js` | update | "default" says GitHub | A |
| `test/unit/job-card-builder-check.test.js` | update | `new` on GitHub | A |
| `test/install/wide-run.test.js` | update | plain `check --all` refused; a named file with an approved lane | A, C |
| `test/unit/work-profiles.test.js` | update | the default table | A, B |
| `test/unit/ready-sets-rules.test.js` | update | `maxMemory` is not asked | B |
| `test/unit/builder-check-github-gates.test.js` | keep | names its place | A |
| `test/unit/check-github-wait.test.js` | keep | names its place | A |
| `test/merge/gaps-run-22-12-lint.test.js` | keep | `none` stays | A |
| `test/lib/session-settings.test.js` | keep | no GitHub checks | A |
| `test/lib/session-settings-rules.test.js` | keep | own setting as today | A |
| `test/helpers/session-settings.js` | keep | reads values | A |

## Test plan
In `pc-stays-usable.md`: journey run-limits and the rules.

## Status
- 23-12: after the critic and the builder's read.

<!-- template: spec -->
# Your PC stays usable: how a run is measured, and the old tests

Belongs to `pc-stays-usable.md` (#1260).

## Spec values
How a run is measured (value 3), rules for the builder:
- The first reading comes after 10 s, so a short run costs nothing; then one every 5 s.
- Windows: one PowerShell a run stays open and reads `Win32_Process` (measured on 23-12: 0.1 s a reading, 82 MB). Linux: `/proc`. macOS: no reading, no row. A reading that fails is said once; the time limit still ends the run.
- Private memory counts, also when it was moved to disk.
- A process belongs to the run by its parent, once seen by its id and start time; it stays on the list when its parent is gone. A reused id is never ended.
- The row holds the run's size and its biggest test file. A row silent for 60 s or without its process does not count, as for heavy slots. A run inside a watched run writes none: its parent counts it.
- Reading all rows and choosing the run to end happens under one lock, and that run's row says so, so two runs never end for one overshoot.
- Agent or user is decided once by the process that starts the worker, and handed to it: `scrubEnvironment` drops `CLAUDECODE`.

`tests run --name` (value 5), rules for the builder:
- The approval is asked for the lane's command and the files; the name is one more entry of the argument array, before the files.
- "No match" comes from the number of tests that ran, never from the exit code: `node --test` can end with 0 when no name matches.

## Old tests
Read from the code on 23-12, with #1208's branch at fa7b4647.

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/check-github.test.js` | update | nothing set follows `prGate.ci` | A |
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
- 23-12: after the critic.

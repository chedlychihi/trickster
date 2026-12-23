<!-- template: spec v4 -->
# Your PC stays usable while trickster tests (#1260)

Feature: the builder's end check runs where the setting says; every test run on this PC has a memory and a time limit.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a stopped run taken for green, a process ended that is not ours, a command that runs anything unasked, a setting that does nothing.
Goal: the user works on while agents build; no test run takes their memory.
Who: every user with agents on their PC. Notifications: none, the line in the run. Settings: `localTests` (value 3).
Reuse: `check-github.js`, `builder-check.js`, `worker.js`, `tree-kill.js`, `test-files.js testLane`, `machine.js`, `schedule.js started`, `wide-run.js` (#1208). New: `scripts/lanes/{run-watch,tests-run}.js`.
Not included: why the two dashboard tests grew (another job); the user's own terminal; ship's own `local` part; the worker count of other tools than `node --test`.

**23-12, 21:38**: two agents' `node --test <file>` grew to 10.4 and 10.6 GB of 32, beside a builder's 12-minute check. This clone says "check on GitHub" since 20-12, but `end-check.js` skips that for `builderCheck: new`, the default.

## Use cases
- Set the builders' check to GitHub and wants it there → Spec value 1
- Wants to see where the check runs, and why → Spec value 2
- Works on while a test grows or hangs → Spec value 3
- Has honest tests that need more memory → Spec value 3
- Lets an agent run its one test file, with any test tool → Spec value 4
- Has little free memory, or two sessions at once → Spec value 5

## User journeys
First and daily:
- 1. A builder runs its one test file here 2. its end check runs on GitHub 3. "built" counts. → test: end-check-place
- 1. An agent types `node --test <file>` 2. it is told the line to use 3. the file runs with a limit. → test: tests-run
Failure and recovery:
- 1. A test grows 2. it is stopped and red, with file, memory and time. → test: run-limits
- 1. GitHub is out of reach 2. "run again", no test starts here. → test: end-check-place
Another person or machine:
- 1. Two sessions on one PC with little memory 2. one heavy job at a time. → test: run-limits
Leaving and off:
- 1. `maxMemory` is 100 2. no run is stopped for its size. → test: run-limits

## Spec values
1. **The end check runs where the setting says, whatever its kind.** The place: this clone's setting, else the project's, else GitHub when the base's `prGate.ci` is `github`, else this PC. `--here`: this PC, once.
   - On GitHub `new`, `touched` and `all` do lint and audit here, then push, draft PR and wait. No test runs here, also not the old tests #1208 adds to this check: it names them.
   - `none` and `related` run no test, as today. `codex collect` still runs the job's own test files here (the sandbox's word proves nothing), but no lane.
   - "Built" needs what it needs today: a green row of this story at the branch head. After a GitHub check it is written only when every required check passed at exactly that commit. Out of reach: exit 3, no row, no "built", never a silent run here.
2. **What is shown is what happens.** One function gives place and reason; `trickster settings`, `trickster work`, the builder's card and the check's first line print it: `end check: on GitHub` · `end check: on this PC (the project's checks do not run on GitHub: prGate.ci)` · `end check: no tests (builderCheck none)`.
3. **Every test run on this PC has an end.** The lane worker watches its own process tree.

   | `work.localTests.…` | Default | Meaning |
   |---|---|---|
   | `maxMemory` | 30 | percent of the PC's memory for one run: 9.5 GB of 32, 4.8 of 16; 100: no limit |
   | `keepFree` | 10 | percent that stays free; with less free, one run gets only this much |
   | `minutes` | 10 | for `tests run`; a lane keeps its `timeoutMinutes` |
   | `perWorker` | 512 | MB counted for one test worker (value 5) |

   - `stopped: test/dashboard/board-cards.test.js grew to 9.6 GB in 4 min 40 s (limit 9.5 GB, 30% of this PC). Red: it did not finish.` Or: `… did not end within 10 min (0.3 GB)`, `… used 3.4 GB while this PC had 2.9 GB free`. The file is that of the biggest process, else the command.
   - Reason `memory` or `timeout`: never saved as green, never replayed on main, one row in `trickster runs`. An agent reports it; only the user changes a limit.
   - It ends only descendants of the run it started, by process id and start time; one whose parent is gone stays on its list.
   - Counted is what the processes asked for, also when moved to disk. Read every 5 s after the first 10: Windows with one PowerShell a run (measured: 0.1 s a reading, 82 MB), Linux `/proc`, macOS `ps`. Not readable: said once; time and free memory still end the run.
   - Codex jobs: the same memory limits, their own time. With `CI` set: no limit. Read from the main checkout and this clone's settings, never the branch.
4. **One way for an agent to run a test file**: `trickster tests run <test file>… [--name "<words>"]`.
   - It puts the files into a lane's approved command. A table says how a tool takes files and a name: `node --test`, `vitest`, `jest`, `pytest`, `playwright`; `npm test` through its script. For any other tool: `trickster check --lane <name> --no-post`, same limits.
   - Files and plain words only, never a command or flag: `trickster *` may stand on the user's allow list. New files count; links, folders and over 20 files are refused.
   - `wide-run.js` refuses the plain form, for the main conversation too: `Blocked: a test run without a limit on this PC. Run: trickster tests run test/a.test.js`. A whole run in a project without GitHub checks gets the `--lane` line.
   - Nobody gets stuck: no approved lane, `wideRun: allow`, another repository or an unreadable config refuse nothing.
5. **Fewer workers when memory is short**, without a question.
   - `node --test` gets the smallest of: today's number, the processors shared by the heavy jobs running on this PC, the memory above `keepFree` divided by `perWorker`. At least 1; a number in the lane's command stays.
   - No room for one worker: `machine under load: 3.4 of 31.8 GB free, 1 slot`, so one heavy job at a time, for every tool. Not readable: as today.

## Touches
**Files and callers**: `scripts/lanes/{end-check,check,worker,runner,schedule,tree-kill}.js`, `scripts/story/builder-check.js`, `scripts/lib/{workflow-mode,machine,config-work}.js`, `scripts/{work,settings}/cli.js`, `scripts/codex/collect.js`, `scripts/hooks/wide-run.js`, `bin/trickster.js` (at 260 lines: the `tests` line changes).
**Texts**, replaced, not added: `agents/{builder,test-writer,ci-fixer}.md`, `skills/orchestrate/job-card.md`, `skills/ci-failure/SKILL.md`, `docs/checks.md`, `docs/features/switches.md`, `docs/specs/setup-asks-data.md`.
**Gone or changed**: changed `builderCheckOn` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/check-github.test.js` | update | nothing set follows `prGate.ci` | A |
| `test/merge/one-proof.test.js` | update | its `new` cases name this PC | A |
| `test/helpers/mechanical.js` | update | names this PC | A |
| `test/unit/builder-end-check.test.js` | update | its GitHub cases name this PC | A |
| `test/workflow-gaps/workflow-gaps.test.js` | update | "default" says GitHub | A |
| `test/unit/job-card-builder-check.test.js` | update | `new` on GitHub | A |
| `test/unit/work-profiles.test.js` | update | the default table | A, B |
| `test/unit/ready-sets-rules.test.js` | update | `localTests` is not asked | B |
| `test/install/wide-run.test.js` | update | a named file only behind `tests run` | C |
| `test/helpers/slot-machine.js` | update | sets the free memory | D |
| `test/lib/parallel-lanes.test.js` | update | sets the free memory | D |
| `test/unit/builder-check-github-gates.test.js` | keep | names its place | A |
| `test/unit/check-github-wait.test.js` | keep | names its place | A |
| `test/merge/gaps-run-22-12-lint.test.js` | keep | `none` stays | A |
| `test/lib/session-settings.test.js` | keep | no GitHub checks | A |
| `test/lib/session-settings-rules.test.js` | keep | own setting as today | A |
| `test/helpers/session-settings.js` | keep | reads values | A |

**Lanes**: lib, unit, merge, install, docs. **Build items**: 10. **Route**: risky (the check, a process kill, a hook).
**In flight**: #1208 (PR 635) merges first: `end-check.js`, `wide-run.js`, `config-work.js`, `bin/trickster.js`, `builder.md`, `test-writer.md`, `docs/checks.md`. #1212 (PR 637): `bin/trickster.js`. Later: #1255 (`config-work.js`), #1174 (agent texts).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The end check runs where the setting says: place and its readers; `new` and `collect`; the default | 3 |
| B | The watch: the tree on three systems; stop, line, red; the settings | 3 |
| C | `tests run` with its table; the refusal; the texts | 3 |
| D | Workers and slots follow the free memory | 1 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| End check on GitHub | fewer workers for `new`: still many files here | push without waiting: "built" without proof | no end check: a red shows only after the reviews |
| A watch in the lane worker | Node's heap limit: misses other memory and other tools | the system's limits: Windows needs a compiled program, Linux's `ulimit` counts reserved memory, macOS has none that holds | no test here: Windows is tested nowhere else before the merge |
| `tests run` and a refusal | texts only: forgotten | rewriting the command: broke allow rules on 29-11; guessing which process is an agent's: could end the user's | both 10 GB runs were the plain form |
| Workers by memory | a fixed number: slow on a big PC | fewer processors: slower, not smaller | always one job: slow without need |

## Design probe
Relies on it: Yes: every check and every agent's test; a failed watch leaves the time limit.
Uncovered: A script that starts tests itself is not seen → Not included. macOS is not tried on a Mac → its first real run.
General form: One place function; one watch for lanes, single files and Codex.
Wins: Part A alone takes most tests off the PC.
Loop: a run opens it, its end or the stop line closes it. Worker gone: the runner ends the tree; runner gone: the worker does. Repeats show in `trickster runs`.
Cost: 82 MB for each run over 10 s; 3 to 9 minutes on GitHub for each end check.
Changeability: A limit is a setting, a test tool is a row.

## Rollout
- No format step. An older copy refuses `localTests` in a project's config: the clone's settings first.
- GitHub projects get the new default; undo: `trickster work --checks pc`. A lane that honestly needs more than 30% turns red once; `docs/checks.md` names the setting.
- Real run on Windows before the merge: a test that grows outside the heap, one that never ends, one end check on GitHub.

## Contract
- New: `trickster tests run`, `work.profiles.<name>.localTests`, the lines `end check:` and `stopped:`, the lane reason `memory`.
- Changed: `builderCheckOn` counts for `new`; not set, it follows `prGate.ci`.
- Unchanged: `builderCheck`, the proof of "built", every merge gate and review.

## Test plan
Journey end-check-place (`test/merge/end-check-place.test.js`, a fake `gh`):
  1. `new` on GitHub → one draft PR, no test process here, green row, "built" accepted. Red or exit 3 → no "built", no test here.
  2. Nothing set → GitHub or this PC by `prGate.ci`; the four readers print the same line. `--here` → this PC.
  3. `collect` with `touched` → the job's own files only. A row of #1208's table → named, not run.
Journey run-limits (`test/lib/run-limits.test.js`; a test seam can only lower the limits):
  1. Growth outside the heap, in a grandchild whose parent ended → all ended, red, the line; a process beside it lives on.
  2. A run without end → ended at its time. Runner killed → nothing left. Size not readable → said once, time still ends it.
  3. Little free memory → a big run ends, a small one goes on; no room for a worker → one slot for two sessions.
  4. `maxMemory: 100` → not stopped. `CI` set → no watch. The branch raises its limit → ignored.
Journey tests-run (`test/install/tests-run.test.js`):
  1. `node --test a.test.js` → refused with the line; that line runs the file. The same for a `vitest` lane.
  2. A flag, a link, a folder, 21 files, `--name "a; b"` → refused, nothing starts.
  3. No approved lane, `wideRun: allow`, another repository → the plain form passes. `npm test` without GitHub checks → the `--lane` line.
Rules (`test/unit/run-limits-rules.test.js`): the place for each setting; the number of workers; the tool table; a reused process id is never ended.
Test files: `test/merge/end-check-place.test.js`, `test/lib/run-limits.test.js`, `test/install/tests-run.test.js`, `test/unit/run-limits-rules.test.js`

## Status
- 23-12: draft. Next: critic, question round; tests first after #1208 is merged.
- Open question: GitHub as the place for every project whose checks run there, or only where somebody set it? Recommended: every project, it is what the user expected. The price: each finished build waits 3 to 9 minutes, uses Actions minutes in a private repository and shows its draft branch in a public one.

<!-- template: spec v4 -->
# Your PC stays usable while trickster tests (#1260)

Feature: the builders' end check runs where the setting says; the agents' test runs on this PC share one memory limit.
Targets: none.
Threat model: a sloppy agent. Bug classes: a stopped run taken for green or a wanted red, a process ended that is not ours, a user's run ended, a setting that does nothing.
Goal: the user works on while agents build and test.
Who: every user with agents on their PC. Notifications: none. Settings: `maxMemory`.
Reuse: `check-github.js`, `worker.js`, `tree-kill.js`, `heavy-slot.js`, `testLane`, `wide-run.js` (#1208). New: `scripts/lanes/{run-watch,tests-run}.js`.
Not included, and what the user loses until then:
- Workers and slots by free memory: a big run is ended, not made smaller; beside a big game the user lowers `maxMemory`.
- Vitest, Jest, pytest in `tests run`: only their lanes have the limit. macOS: only the time limit.
- `npm test -- <file>`, a name the shell fills in, a script, `tests why`, a whole run without GitHub checks: no limit, as today.

**23-12, 21:38**: two agents' plain `node --test <file>` grew to 10.4 and 10.6 GB of 31.8. The cause (`test/helpers/fake-dom.js` printed a whole page on a failed assert) is fixed in e6333dd1 and reaches main with the board; this is for the next one. And `end-check.js` ignores "check on GitHub" for `builderCheck: new`, the default.

## Use cases
- Set the builders' check to GitHub and wants it there → Spec value 1
- Wants to see where the check runs, and why → Spec value 2
- Works on while the tests of several agents grow, or runs a big check → Spec value 3
- Needs a failing test, not a stopped one → Spec value 4
- Lets an agent run its one test file, also a new one, or debug from one failing test → Spec value 5
- Has an agent that types the plain form → Spec value 6

## User journeys
First and daily:
- 1. A builder's end check runs on GitHub 2. "built" counts. → test: end-check-place
- 1. An agent types `node --test <file>` 2. it is told the line to use 3. that runs with a limit. → test: tests-run
Failure and recovery:
- 1. A test grows over the limit 2. it is stopped, and is no failing test. → test: run-limits
- 1. GitHub is out of reach 2. "run again, or `--here` once". → test: end-check-place
Another person or machine:
- 1. Two runs, each under the limit, together over it 2. the bigger ends 3. the other finishes. → test: run-limits
- 1. The user's own `trickster check --all` goes over it 2. one line, nothing ends. → test: run-limits
Leaving and off:
- 1. `maxMemory` is 100 2. no run ends for its size. → test: run-limits

## Spec values
1. **The end check runs where the setting says, `new` too**: this clone's setting, else the project's, else GitHub when the base's `prGate.ci` is `github`, else this PC. `--here`: this PC, once.
   - On GitHub `new`, `touched` and `all` lint and audit here, then push, draft PR and wait. No test runs here; #1208's old tests are named, not run.
   - As today: `none`, `related`, the proof of "built", and `codex collect` with its lanes here, since it writes "built" itself.
   - Out of reach: exit 3, "run the same command again, or `--here` once". Its `stopped` row proves nothing.
   - The plain `check --all` always runs here, yet `wide-run.js` lets it pass where the place is GitHub: now refused.
2. **What is shown is what happens.** `trickster settings`, `trickster work`, the builder's card and the check print place and reason from one function: `end check: on GitHub`, `… on this PC (prGate.ci is not github)`, `… no tests (builderCheck none)`.
3. **All agents' test runs on this PC share one limit**: `work.profiles.<name>.maxMemory`, percent of its memory, default 40 (12.7 GB of 31.8), 100: off. Why 40: on 23-12 all other programs held 10.7 GB, so 8 GB would have stayed free.
   - Each lane worker measures its own run every 5 s and writes the size beside the heavy slots (`lockFolder()`: every session and project). Over the total, the biggest run ends, one at a time, and only what it started. The lane's `timeoutMinutes` stays.
   - **The user's own run never ends for its size** and is not counted: `this run uses 12.9 GB, over maxMemory (12.7 GB); it goes on`. An agent's run has `CLAUDECODE` set or is a Codex job.
   - The setting is never read from the branch. How a run is measured: `pc-stays-usable-data.md`.
4. **A stopped run is not green and not a failing test.** Reason `memory` or `timeout`; never saved, never replayed. One line:
   - alone: `stopped: test/a.test.js grew to 12.8 GB (limit 12.7 GB for all test runs); not a failing test: fix the endless test`; by time: `… did not end within 15 min; …`
   - beside other runs: `stopped: this PC was short: 2 test runs used 13.1 GB (limit 12.7 GB), test/a.test.js the most; not a failing test: run it again`
5. **`trickster tests run <test file>… [--name "<words>"]`**, 1 to 20 files, runs them through an approved `node --test --test-timeout=N` lane, with its time limit.
   - No heavy slot and no lane lock: it only counts in the total.
   - `--name`: only the tests whose name holds these words, as typed. Plain words, no regular expression: every special character is escaped, and they go as one `--test-name-pattern` value, never through a shell. No test matches: red, `no test has these words: "<words>"`, never green.
   - No other flag and no command: `trickster *` may stand on the user's allow list. A file is `test/**/*.test.js`, no link in its path; only here it need not be in git yet (a test-writer's).
   - Exit 0 green, 1 tests failed, 2 no test ran (it says why; also when no name matches), 4 stopped. `test-writer.md`: only exit 1 counts as failing.
   - It leaves a row with files, name, commit and system. The end check on GitHub prints the runs of whole files and blocks nothing: `green on this PC (Windows): test/a.test.js at 1a2b3c4d5; not run here: test/b.test.js`.
6. **The plain form is refused**, to agents and the main conversation, when `tests run` takes every file named: `Blocked: a test run without a memory limit on this PC. Run: trickster tests run test/a.test.js (one test: --name "<words>")`.
   - Refused: `node --test <file>…` with any flags; `node <file>.test.js`, which runs the tests too; both also behind `cd … &&`, `env`, `rtk`, `bash -c`, `cmd /c`.
   - Passes: no approved lane, a file outside `test/`, `wideRun: allow`, another repository, an unreadable config.
   - Whole runs stay #1208's; its text names `trickster tests run <test file>`.

## Touches
**Files and callers**: `scripts/lanes/{end-check,check-github,check-github-wait,worker,runner,tree-kill,approval,test-files}.js`, `scripts/story/builder-check.js`, `scripts/lib/{workflow-mode,config-work}.js`, `scripts/{work,settings}/cli.js`, `scripts/codex/{jobs,review}.js`, `scripts/hooks/wide-run.js`, `bin/trickster.js`.
**Texts**: `agents/{builder,test-writer}.md`, `skills/ci-failure/SKILL.md`, `docs/checks.md`, `docs/specs/setup-asks-data.md`, `CLAUDE.md`.
**Gone or changed**: changed `builderCheckOn` (A)
**Old tests**: 16 files, 10 to update: `pc-stays-usable-data.md`.
**Lanes**: lib, unit, merge, install, story, docs. **Build items**: 6. **Route**: risky.
**In flight**: #1208 (PR 635) merges first, it changes most of these files. #1212 (PR 637): `bin/trickster.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The end check's place: one function and its readers; `new` and `check --all` | 2 |
| B | The limit: read and end a tree (Windows, Linux); the shared total, the user's runs | 2 |
| C | `tests run` with `--name`, exit codes and its row; the refusal and the texts | 2 |

## Alternatives and non-goals

| Taken | Tune | Another way | Drop it |
|---|---|---|---|
| End check on GitHub | fewer workers: still many files | push, no wait: no proof | a red shows after the reviews |
| A watch in the worker | Node's heap limit: misses other memory | system limits: a compiled program on Windows | Windows is tested nowhere else |
| `tests run`, a refusal | texts only: forgotten | rewriting broke allow rules | both runs were the plain form |

## Design probe
Relies on it: Yes: every check and every agent's test; a failed watch leaves the time limit.
Uncovered: A fast test passes the limit for up to 5 s → Spec value 3.
General form: One place function; one watch for every run.
Wins: A takes the builders' end checks off the PC; B with C stops the plain runs of 23-12.
Loop: a run opens it, its end or the stop line closes it; if the worker dies, the runner ends the tree, and the reverse.
Cost: 82 MB a run over 10 s; 3 to 9 minutes on GitHub an end check.
Changeability: The limit is a setting; the next test tool goes into `testLane`.

## Rollout
- No format step. An older copy refuses `maxMemory` in a project's config: the clone's settings first.
- The price of GitHub as the default: a break only on Windows may show after the merge; Actions minutes in a private repository, a visible draft branch in a public one. Undo: `trickster work --checks pc`.
- Real run on Windows before the merge: a test that grows on purpose, two at once, one end check on GitHub.

## Contract
- New: `tests run` with `--name`, `maxMemory`, the lines `end check:` and `stopped:`, the reason `memory`, a `tests` row in `trickster runs`.
- Changed: `builderCheckOn` counts for `new`; not set, it follows `prGate.ci`.
- Unchanged: the proof of "built", every merge gate and review.

## Test plan
Journey end-check-place (`test/merge/end-check-place.test.js`, a fake `gh`):
  1. `new` on GitHub → one draft PR, no test process here, "built" accepted, the files run here named. Red or exit 3 → no "built".
  2. Nothing set → by `prGate.ci`; the four readers print the same line. `--here` → this PC.
Journey run-limits (`test/lib/run-limits.test.js`; a test seam only lowers the limit):
  1. Growth outside the heap, in a grandchild whose parent ended → all ended, the line; a process beside it lives on.
  2. Two runs over the limit at the same moment → only the biggest ends, "this PC was short"; the other is green.
  3. Without `CLAUDECODE` → one warning line, green. A Codex job → ended.
  4. 100 → not stopped. The branch raises it, a dead run's row → ignored. Size not readable → time still ends it.
Journey tests-run (`test/install/tests-run.test.js`):
  1. Both plain forms → refused; the line named runs the file, also one not in git.
  2. Green 0, failing 1, stopped 4. A flag, a link, a folder, 21 files, no approved lane → 2, nothing starts.
  3. No approved lane, `wideRun: allow`, another repository → the plain form passes.
  4. `--name "adds (a+b)"` → only that test runs, read as text. No match in any file → 2 and the line. A value that starts with `-` → 2, nothing starts. A named run is not in the end check's "green on this PC".
Rules (`test/unit/run-limits-rules.test.js`): the place for each setting; which run ends; a reused id is never ended.
Test files: `test/merge/end-check-place.test.js`, `test/lib/run-limits.test.js`, `test/install/tests-run.test.js`, `test/unit/run-limits-rules.test.js`

## Critique
Critic: spec-reviewer 23-12 at 0568ab4d, 8 findings
- two runs together fill the PC → Spec value 3
- the limit ends the user's own check → Spec value 3
- too big for the gain → Not included; 6 build items, were 10
- `tests run` refuses a new file; refused forms not listed → Spec value 5, 6
- a stopped run looks like a wanted red → Spec value 4
- exit 3 without a way out; `codex collect` without proof → Spec value 1
- Windows not proven before the merge → Rollout, Spec value 5
- four settings under two names → Spec value 3

## Status
- 23-12: after the critic; GitHub as the default decided unattended. Next: the yes to the values; tests first after #1208.

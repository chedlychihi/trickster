<!-- template: spec v4 -->
# Fix spec: the dashboard starts with every session and updates itself again (story #259)

Use case: the owner opens or resumes a session and expects the dashboard to be there, on the installed version.
Threat model: a sloppy agent, not a hostile one. Classes to test: a ping answer that names a process that does not own the port; the starting
  process itself; another checkout's dashboard; a dashboard started by a test and left alive.
Not included: bringing back a dashboard that dies in the middle of a session; a Windows start-up task.

## Problem
1. Down after a restart. Windows restarted the computer on 12-12 at 08:38 (system event 1074). The dashboard log has no line from then until a
   hand-typed `dashboard --ensure` at 15:03, with a session open and working. Only one line of the `orchestrate` skill runs `--ensure`, no hook does.
2. Never updated. The running dashboard starts the new copy with `--restart` (`self-update.js:startCopy`). The new copy must stop its starter,
   but `port-owner.js:validPid` refuses `process.ppid`, and here the parent is always the dashboard to replace. It goes on, finds the port taken
   and exits 1. All five tries in the night of 12-12 ended so, each within 2 minutes of an install (dev.239 to dev.243, `dashboard.log`). The check
   came with #841. The reason is lost: the child's output is ignored.

## Decision (owner, 12-12)
The dashboard starts with the orchestrator, in a resumed session too. The update fix ships in the same PR. A per-computer switch turns the start off.

## Use cases

- The owner wants the dashboard up when a session opens or resumes after a restart → Spec value 1
- The owner wants the session to open as fast as today when the dashboard is slow to start → Spec value 2
- The owner wants to hear why when the dashboard cannot start → Spec value 3
- The owner wants the installed version on screen when an update lands while the dashboard runs → Spec value 6
- A teammate wants no dashboard on their computer when they do not use it → Spec value 5
- The owner wants a dashboard back when it dies in the middle of a session → Not included

## User journeys

First and daily:
- 1. the computer restarts 2. a session resumes 3. the dashboard starts by itself 4. the page opens → test: session-starts-dashboard
- 1. the dashboard runs 2. an update installs a new copy 3. the new copy takes its place on the same port → test: update-replaces-dashboard
Failure and recovery:
- 1. the port is taken by another program 2. the start fails 3. the next message shows the reason once → test: session-start-fails
Another person or machine:
- 1. two sessions open at once 2. one dashboard runs, no false failure line → test: session-starts-one
Leaving and off:
- 1. the switch is off 2. a session opens 3. nothing starts → test: session-start-off

## Spec values

1. The setup runner that the SessionStart hook already starts (`scripts/hooks/setup-runner.js`, detached, one per clone) also runs the pinned
   `trickster dashboard --ensure`, after its setup check and whatever that check's result. So every source starts it: `startup`, `resume`, `clear`,
   `compact`. In Away the runner starts too, and then runs only `--ensure`. `--ensure` keeps its own rules: a current dashboard is kept, an old one
   is replaced outside Away, Away never replaces one.
2. The hook waits no longer than today (`budgetMs`). The setup lines are written before `--ensure` runs. The runner stays below normal priority,
   the dashboard at normal priority, as today.
3. When `--ensure` exits non-zero, its last line, from stdout or stderr, is added to the lines the next prompt shows once, behind any line not
   shown yet. A start that works says nothing. `--ensure` gets 120 s (its own lock and start waits fit in that), then the line is
   `Dashboard not started: no answer in 120 s`.
4. Nothing runs, and no line shows, without a verified pinned copy, with `CI` set, or with the switch off. A `claude -p` session does start
   it: nothing in the hook's input tells it apart, and the lock keeps it at one per clone.
5. The switch: a row `dashboardStart` in `scripts/lib/switches.js`, `on` | `off`, default `on`, per clone, changed with `trickster switch`.
6. `validPid` no longer refuses `process.ppid`. A process is stopped only when all of today's other proofs hold: its ping answers with its own
   pid and this main checkout, and that pid owns the listening socket. This process itself and pid 1 stay refused.
7. The child of a self-update writes its reason to `dashboard.log`: a restart that finds the port still taken logs
   `not started: <reason>` before its exit code.

## Touches

**Files and callers**: `scripts/hooks/setup-runner.js`, `scripts/hooks/setup-check.js` (`startSetupCheck` in Away; its caller is `scripts/hooks/welcome.js`);
  `scripts/lib/switches.js`; `scripts/dashboard/port-owner.js:validPid` (callers `launch.js` and `ensure.js`, through `provenOurs`);
  `scripts/dashboard/launch.js` (the log line); `docs/specs/switch-part-c.md` (values 2 and 6: the runner in Away); `docs/specs/dashboard-orphan.md`.
**Old tests**: `test/switch-part-c-setup.test.js` (Away starts no runner), `test/dashboard-orphan.test.js` (a parent pid is refused), and every test that spawns
  the welcome hook in a fixture with a verified pin: the fixture turns the switch off, so no test leaves a dashboard behind.
**Lanes**: dashboard, unit and the lane of the switch-part-c tests.
**Build items**: 4.
**In flight**: #904 touches `hooks.json`, not these files.

## Alternatives and non-goals

A second detached process beside the setup runner: one more lock, file and reader for the same thing. Inside `story orchestrate`: the hook kills that
call after 4 to 11 s. A config key: a pull request for a personal choice. Letting the old dashboard close itself before the new one starts: a
failed start then leaves none.

## Design probe

Uncovered: after a restart the dashboard is down until a session opens
General form: the runner's list of jobs; a later per-clone service is one more job
Wins: no dead dashboard after a restart, and no old one after an update.
Cost: one short node process per session start; nothing in the hook's own time.
Changeability: one job in the runner, one switch row.

## Rollout

No config change, no migration. The first update after the merge still meets the old check: that dashboard is replaced at the next session start.

## Contract

New: switch `dashboardStart`; the line of value 3; the log line of value 7. Changed: the setup runner also starts in Away; a parent process may be
stopped when it is proven to be this checkout's dashboard.

## Test plan

Journey session-starts-dashboard
  For each source, none running: the hook ends within its time, the runner runs the pinned `--ensure`, one dashboard answers; the test stops it.
  In Away: `--ensure` runs, the setup check does not.
Journey update-replaces-dashboard
  A real dashboard starts its own replacement through `startCopy`: the new pid answers on the same port and the old one is gone.
  Refused as today: a parent that does not own the port, the process itself, another checkout's dashboard.
Journey session-start-fails
  The port held by another program: the next prompt shows one line with the reason, once; waiting setup lines are kept; the log holds the reason.
Journey session-starts-one
  Two hooks at once, the first start slow: one dashboard, no failure line.
Journey session-start-off
  The switch off, no verified pinned copy, `CI` set: no `--ensure`, no line.

## Critique

Critic: spec-reviewer 12-12 at 7b53c968, 7 findings
- a detached start loses its failure line → Spec value 3
- "a session without a person" cannot be told → Spec value 4
- the test suite would start real dashboards → Spec value 5
- a config key is the wrong kind of setting → owner: a per-computer switch
- five failed restarts in the night, their reason lost → owner: fixed in this story
- an old dashboard replaced at a session start, a false failure with two sessions, a line at every start without a copy → Spec value 1
- priority wording, and why not inside `story orchestrate` → Spec value 2
Owner: agreed 12-12

## Status
agreed 12-12. tests first: 274dd0bf. Next: the builder.

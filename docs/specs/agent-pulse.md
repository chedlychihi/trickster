<!-- template: spec v4 -->
# Live pulse of agents and background tasks (#983)

Goal: a stuck agent is noticed and asked within minutes, not when the owner looks.

## Root cause
`agents-status.js` keeps each agent's last tool (`doing`, `doingAt`) after it ran. It does not keep the call that is
still running or any background command, and nothing wakes the orchestrator when an agent goes quiet.

## Behaviour
1. Each entry of `agents-active.json` shows the last finished action and, while a shell call runs, what it waits on.
2. A background command gets an entry too: its command and start; its task notification ends it.
3. `trickster agents` prints one line each: role or task, story, last action and age, what it waits on.
4. `trickster agents --watch` exits when an entry is quiet for `quietMinutes` (profile knob, default 10, 0 is off)
   and prints those lines. The orchestrator runs it in the background while agents run; its end wakes the session.
5. The orchestrator then asks that agent what it waits on (a message), once per quiet spell. It never stops it.
6. The watch ends on its own when nothing runs.

## Use cases
- The owner asks what the agents are doing → Spec value 1
- A builder hangs on a test for 15 minutes → Spec value 2
- A background check runs long with no output → Spec value 2

## User journeys
First and daily:
- an agent works; the list shows its last action and the running command. → test: agent-pulse
Failure and recovery:
- an agent goes quiet; the watch exits with its line; a new action resets the spell. → test: agent-pulse
Another person or machine:
- each clone watches its own entries; no setup. → test: agent-pulse
Leaving and off:
- `quietMinutes` 0: the watch says it is off; a finished session leaves no watcher. → test: agent-pulse

## Spec values
1. Each running agent and background task shows its last action and what it waits on.
2. After 10 minutes quiet the orchestrator is told and asks it.
3. The quiet time is a profile knob.

## Touches
**Files and callers:** scripts/hooks/agents-status.js, agents-status-lib.js, hooks/hooks.json (the shell
PreToolUse), a new `agents` verb in bin/trickster.js, scripts/lib/config-work.js, skills/orchestrate/notice.md.
**Old tests:** test/hook-timeouts.test.js, test/phase1-hooks.test.js, test/unit/budgets.test.js (hook cost).
**Lanes:** the new test joins lane `story`. **Build items:** 3. **In flight:** #957 and later band work read the same
list; none open found.
**Reuse:** the entry list and `edit` (agents-status-lib.js), the throttle on `doing`, the profile knob table.

## Alternatives and non-goals
A hook on the main conversation's tool uses: rejected, an idle session makes none. The band mod's task list:
rejected, hooks cannot read it. Non-goals: stopping or restarting agents, a dashboard view.

## Design probe
Uncovered: cloud sessions and Codex jobs keep their own status; an agent quiet while thinking is asked too.
General form: one list of running things, each with its last sign of life.
Wins: a hang costs 10 minutes, not an hour.
Cost: one more hook call per shell command of an agent, and one idle process.
Changeability: the quiet rule is one function.

## Rollout
Next trickster version; old entries without the new fields read as today; the knob has a default.

## Contract
`trickster agents [--watch]`; knob `quietMinutes`.

## Test plan
Journey agent-pulse (`test/journeys/agent-pulse.test.js`): fed hook inputs fill the list; a background command enters
and leaves; a short knob and a fake clock make the watch exit once; knob 0; the watcher stops with the test.

## Status
Draft. Build items: (1) record the running call and background tasks, (2) the `agents` list, (3) watch, knob, skill.
Open question: does a long-running but active agent also report (recommended: no, quiet only in this story).
Open question: does a background task with no new output count as quiet from its start (recommended: yes).
Open question: does the status line show the quiet minutes too (recommended: no, a later story).

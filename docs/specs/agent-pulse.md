<!-- template: spec v4 -->
# Live pulse of agents and background tasks (#983)

Goal: a stuck agent is noticed and asked within minutes, not when the owner looks.

This replaces value 7 of `docs/specs/workflow-trust.md` and item 1 of #443, never built. Kept: the background record,
command cut at 80. Changed: 10 minutes, not 15. Dropped: check, merge and lock rows, the dead-pid rule, the dashboard
row, the orchestrate and /checkup lines.

## Root cause
`agents-status.js` keeps each agent's last tool (`doing`, `doingAt`) after it ran. It does not show the call that is
still running or any background command, and nothing wakes the orchestrator when an agent goes quiet.

## Behaviour
1. Each running agent shows its last action and what it waits on: its latest shell call in the call log with no later
   tool event. Success, failure and denial of a later or the same call clear it; this update is never throttled.
2. A background command is kept in `background.json`, never in `agents-active.json`, so it blocks no ship. It ends
   when its task is stopped by tool, or expires after 2 hours.
3. `trickster agents` prints one line each:
   `builder #12 · Edit scripts/a.js 12 min ago · waits on: npm test`; a background row says `long-run 14 min`.
4. Quiet is now minus `doingAt`, or `since` before the first tool use. A background task is judged by age only.
5. `trickster agents --watch` reads this session's local entries. Exit 0 with the lines when one passes
   `quietMinutes` and was not asked yet, 2 when nothing runs, 3 when off. Cloud entries are listed, never quiet. The
   watch never lists itself.
6. The orchestrator starts the watch with its agents, asks a quiet agent what it waits on, stores `askedAt` (a new
   action clears it) and restarts the watch while agents run. An agent in a foreground call reads the question when
   it returns. No answer after one more spell: the owner is told. Nothing is stopped.
7. `quietMinutes`: 0 to 240, default 10, 0 is off, from the current mode's profile. Stored commands are cut at 80
   characters and secrets scrubbed.

## Use cases
- The owner asks what the agents are doing → Spec value 1
- A builder hangs on a test for 15 minutes → Spec value 2
- A background check runs for a long time → Spec value 2

## User journeys
First and daily:
- an agent works; the list shows its last action and the running command. → test: agent-pulse
Failure and recovery:
- an agent goes quiet; the watch exits once; a new action opens a new spell. → test: agent-pulse
Another person or machine:
- another session's and cloud entries are not asked. → test: agent-pulse
Leaving and off:
- `quietMinutes` 0: the watch says it is off; a finished session leaves no watcher. → test: agent-pulse

## Spec values
1. Each running agent and background task shows its last action and what it waits on.
2. After 10 minutes quiet the orchestrator is told and asks it.
3. The quiet time is a profile knob.

## Touches
**Files and callers:** scripts/hooks/agents-status.js, agents-status-lib.js, scripts/story/call-log.js,
hooks/hooks.json (PostToolUseFailure), a new `agents` verb in bin/trickster.js, scripts/lib/config-work.js,
skills/orchestrate/notice.md, docs/specs/workflow-trust.md (value 7 marked superseded). Readers of the entry list,
to check: scripts/ship/auto-ship.js, scripts/story/orchestrate.js, checkpoint.js, cleanup-kinds.js, cloud.js,
scripts/dashboard/running.js, scripts/hooks/statusline.js.
**Old tests:** test/hook-timeouts.test.js, test/phase1-hooks.test.js, test/unit/budgets.test.js,
test/unit/work-profiles.test.js (knobs).
**Lanes:** the new test joins lane `story`. **Build items:** 3. **In flight:** none found.
**Reuse:** the entry list and `edit` (agents-status-lib.js), the call log, the profile knob table.

## Alternatives and non-goals
A hook on the main conversation's tool uses: rejected, an idle session makes none. A new PreToolUse hook: rejected,
the call log already has each shell call. Non-goals: stopping agents, a dashboard view, the status line.

## Design probe
Uncovered: cloud sessions and Codex jobs keep their own status; an agent quiet while thinking is asked too; a
finished background task stays listed until it expires.
General form: one list of running things, each with its last sign of life.
Wins: a hang costs 10 minutes, not an hour.
Cost: one hook on failed calls and one idle process.
Changeability: the quiet rule is one function.

## Rollout
Next trickster version; old entries without the new fields read as today; the knob has a default.

## Contract
`trickster agents [--watch]`, exit codes 0, 2, 3; knob `quietMinutes`; `<state>/background.json`.

## Test plan
Journey agent-pulse (`test/journeys/agent-pulse.test.js`): fed hook inputs fill the list; a failed call clears
"waits on"; a background command enters, expires and blocks no ship; two sessions; a cloud entry; an orphan entry;
the watch exits once, then stays silent when restarted; knob 0; the watcher stops with the test.

## Critique
- 1 taken: #983 replaces workflow-trust value 7 and #443 item 1; each part kept or dropped above.
- 2 taken: background tasks in their own file, ended by the stop tool or a 2 hour expiry.
- 3 taken: `askedAt`, the watch excluded, its restart named.
- 4 taken: "waits on" from the call log with its clear rule; what happens with no answer.
- 5 taken: this session's local entries only; cloud entries never quiet.
- 6 taken: the quiet rule; background by age; long-run for agents and the status line are out.
- 7 taken: line example, exit codes, knob range and profile, command cut and scrubbed.
- 8 taken: readers, old test and five test lines added.
Owner: agreed 17-12, values 4c3c7365, main c1385babd

## Status
Draft, critic folded in. Owner: 10 minutes, a profile knob (17-12).
Tests first: ceabe12c.
Build items: (1) waits-on and background records, (2) the `agents` list, (3) watch, knob and skill text.

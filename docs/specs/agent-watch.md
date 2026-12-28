<!-- template: spec v4 -->
# The watch on long-running agents lists only what still runs (#1199)

Feature: an agent stopped by hand, and a start that never ran, leave the list of running agents.
Targets: none (no screen change).
Goal: the list of running agents names only agents that run.
Concepts: problem stale entry; design remove at the known end; implementation expiry filter on write; code none known
What it is: the list of running agents drops two kinds of entry that it kept for up to 12 hours.
Why: stopping an agent by hand removes only background commands, and a refused start is never claimed.
How it works for you: nothing to do; a stopped agent is gone at once, a refused start after 5 minutes.
What changes: the list, the watch and the board stop naming agents that do not run.
Who: everyone whose session starts agents.
Flow:
  1. The orchestrator stops an agent with `TaskStop` → `trickster agents` no longer lists it.
  2. A start is refused after trickster listed it → 5 minutes later the next list write drops it.
Who can do what: as today; nothing is refused or allowed.
Created / changed: entries of `agents-active.json` are removed; no new file or key.
Ends / cleanup: the 12 hour limit stays for every other entry.
Settings: none.
Notifications: none.
Reuse: `note` (`scripts/story/agent-pulse.js`), the age filter of `edit` (`scripts/hooks/agents-status-lib.js`), `CLAIM_MS` (`scripts/hooks/agent-slots.js`).
Not included: an alarm for a vanished agent; an own scratch folder; a watch that restarts itself; a script that compares the list with Claude Code's own.
Open questions: none.

## Use cases
- The orchestrator stops an agent by hand and wants it off the list → Spec value 2
- A start is refused and the user wants no ghost agent → Spec value 3
- The orchestrator stops a background command and its agent stays listed → Spec value 2

## User journeys
First and daily:
- 1. an agent runs 2. `TaskStop` with its id 3. the list no longer holds it → test: stopped-by-hand
Failure and recovery:
- 1. a start is listed and never runs 2. 5 minutes pass 3. the next list write drops it → test: refused-start
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting or switch exists here

## Spec values
1. The user, 28-12: "cut to two gaps: an agent stopped by hand leaves the list at once, a refused start leaves after 5 minutes; no vanished-agent alarm, no own scratch folder, no self-restart of the watch".
2. A successful `TaskStop` with an agent's id removes that agent's entry, and its background commands leave the list with it. A command's id removes no agent.
3. A start with no `agentId`, not cloud, older than 5 minutes leaves at the next list write, and is hidden until then (one shared test). Claimed, cloud and fresh ones stay.
4. An imported entry has a `pid` and no `agentId` (`scripts/import/shape.js`, `state.js`): it is no start and stays.
5. General rule: an entry leaves the stored list when its end is known, so every reader is right at once.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | an ended entry leaves the list | 2 |

- A: 1 `TaskStop` removes the agent · 2 the unclaimed start expires.

## Touches
**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/agent-pulse.js` | `note`: on `TaskStop` also drop the entry with that `agentId`, under the list's lock | `agents-status.js` `main`, `agents-tool.js` |
| `scripts/hooks/agents-status-lib.js` | `edit`: the age filter also drops the unclaimed start; `CLAIM_MS` moves here | every list write of the hooks |
| `scripts/hooks/agent-slots.js` | imports `CLAIM_MS` | `running` |

**Gone or changed**: none: no name or text is removed

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/agent-pulse.test.js` | update | gets the two journeys | A |
| `test/story/agents-per-profile.test.js` | keep | an unclaimed start holds its place for 5 minutes only | A |
| `test/unit/import.test.js` | keep | the imported entry is listed with its `pid` | A |

**Lanes**: by files.
**Build items**: 2.
**In flight**: no open PR touches these files (`gh pr list`, 28-12).

## Alternatives and non-goals
| Option | Result |
|---|---|
| Remove at the known end (chosen) | two small changes, every reader of the stored list agrees |
| Compare the list with Claude Code's running work | dropped 28-12: a new script for two gaps |
| A shorter 12 hour limit | lost: a long quiet agent is alive |

## Design probe
Uncovered: an agent that dies with no event stays until 12 h → Not included.
General form: one rule, an entry leaves when its end is known; `edit` and `note` are the two places.
Wins: no ghost in the list, the watch or the board.
Cost: a few lines; no new process or file.
Changeability: the next expiry goes into the filter of `edit`.
Loop: a start opens an entry; a stop, `TaskStop` or the age filter closes it; the list shows its age.

## Rollout
None: no new key or file. It arrives with the next update.

## Contract
| Item | Change |
|---|---|
| `agents-active.json` | kept; entries leave earlier |
| Watch exit codes, CLI output, config | kept |

## Test plan
Journey stopped-by-hand (`test/story/agent-pulse.test.js`):
  1. main conversation: `TaskStop` with agent `a1`'s id → `a1` gone, the other agent stays.
  2. an agent stops another agent → gone.
  3. `TaskStop` with a command's id → its row goes, every agent stays.
  4. a failed `TaskStop` → nothing removed.

Journey refused-start (same file):
  1. a start 6 minutes old, never claimed, then another agent's tool use → the entry is gone.
  2. same age but claimed, cloud or with a `pid`, and a fresh unclaimed one → all stay.

Test files: `test/story/agent-pulse.test.js`

## Critique
Critic: spec-reviewer 28-12 at 33791a492, 8 findings
- 1: Ended commands already leave the list (#1346) → owner: yes 28-12
- 2: A waiting agent already stays listed (#1256) → owner: yes 28-12
- 3: Stopped by hand is still a gap → Spec value 2
- 4: A refused start is still a gap → Spec value 3
- 5: Vanished-agent alarm and reconcile script → owner: dropped 28-12
- 6: Self-restart of the watch → owner: dropped 28-12
- 7: Own scratch folder per agent → owner: dropped 28-12
- 8: Old-engine fallback and the real `claude -p` run → owner: dropped 28-12
Owner: agreed 28-12, values ee5c007d, main 1b8c84812

## Status
- Implemented: `TaskStop` removes its agent under the list's lock; reads and writes share the five-minute unclaimed-start test, with imported entries preserved.
- Regression journeys added in `test/story/agent-pulse.test.js`; 49 of 49 ran on Windows (agent-pulse 14, agents-per-profile 19, import 16); the Ubuntu check was green.
- Seen in saved transcripts: `TaskStop` with an agent's id answers "Successfully stopped task". Not tried: whether it also raises `SubagentStop`; either order ends with the entry gone.
- Without that stop no `agent-stopped` fact is written; `scripts/story/watcher.js` clears an absent builder from its story after 10 minutes (read, not tried).
- A start that waits over 5 minutes before it runs is dropped and listed again by `resume` (`agents-status-recover.js`; read, not tried).
- With no other agent running nothing writes the list, so the filter of agent-pulse.js (`listed`) applies the same test: the list, the status line and the board are right at once. Other readers count an expired start until the next write.

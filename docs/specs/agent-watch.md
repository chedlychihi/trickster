<!-- template: spec v4 -->
# Which agents and background commands really run (#1199)

Goal: the user and the orchestrator read one true list, and hear at once of an agent that ended without a report.
Who: everyone whose session starts agents or background commands.
Targets: none (no screen change).
Way: check the list against Claude Code's own list of running work; events only fill in the details.
Not included: the section above the message box (#1197); the story model (#1191); waits on anything but a shell command; agents of cloud sessions.
Reuse: `agent-pulse.js` rows, `agents-status.js` `stopped`, the queued lines (`queueOf`, `deliver`), `trickster agents --watch`, Claude Code's `background_tasks`.

## Seen 23-12, and the root causes

| Seen | Root cause in the code | Fix |
|---|---|---|
| Ended commands stay listed 2 hours | `agent-pulse.note` drops a row on `TaskStop` only; a command that ends by itself sends no tool event, so only `EXPIRE_MS` takes it | Value 1 |
| A dead agent stays listed | Only `SubagentStop` or 12 h (`STALE_MS`) removes an entry. No stop for a crash, a refused start or (to check) a killed agent; `TaskStop` leaves agent entries | Values 3, 4 |
| A paused agent vanishes | `stopped()` removes the entry at every `SubagentStop`, also when the agent only waits for its own command | Value 2 |
| No report looks like done | `stopped()` writes `agent-stopped` for any stop; only reviewers get a note (#876). The watch sees listed entries only, so this one is gone | Values 5, 6 |
| One agent overwrote another's script | Claude Code gives a session one scratch folder; trickster names none per agent | Value 7 |

## Use cases
- A user wants to see only commands that still run → Spec value 1
- A user wants a waiting agent listed as waiting → Spec value 2
- A user wants a hand-stopped agent off the list → Spec value 3
- A user wants a dead agent off the list → Spec value 4
- The orchestrator wants to hear of a missing report without looking → Spec value 6
- Two agents want to write scratch files with the same name → Spec value 7
- A user on an older Claude Code wants nothing to get worse → Spec value 8
- A user wants to see these states above the message box → follow-up #1197

## User journeys
First and daily:
- 1. a background command ends by itself 2. the turn ends 3. the list no longer holds it → test: watch-commands
- 1. an agent pauses for its test run 2. the list says it waits 3. it wakes, reports and leaves → test: watch-waits
Failure and recovery:
- 1. an agent stops with no report 2. the orchestrator gets one line 3. the list names it until it is started again → test: watch-no-report
- 1. an agent dies with no stop event 2. the turn ends 3. it is listed as gone, not as running → test: watch-gone
Another person or machine:
- 1. a teammate's Claude Code sends no `background_tasks` 2. the list behaves as today → test: watch-old-engine
Leaving and off:
- 1. `quietMinutes` is 0 2. no watch runs 3. the line still arrives at the next tool use or message → test: watch-no-report

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A scratch folder per agent | 1 |
| B | Background commands leave when they end | 2 |
| C | Agents: waiting, stopped by hand, gone | 3 |
| D | No report: detect, keep, tell | 4 |

- A: 1 the line at `SubagentStart`.
- B: 1 a row keeps its agent's id · 2 `Stop` and `SubagentStop` drop rows that no longer run.
- C: 1 waiting kept and shown · 2 `TaskStop` removes the agent · 3 gone at the end of the turn.
- D: 1 the report rule and `agents-ended.json` · 2 the line, also at the next message · 3 list and watch · 4 `pulse.md`.
- Each ships alone, in this order. D needs C.

## Spec values

1. **Commands.** At every `Stop` and `SubagentStop` that carries `background_tasks`, a row of this session whose id is not among the running shell tasks is removed. The 2 hour limit stays for engines without the list.
2. **Waiting.** A stop is a pause when the agent delivered no report and a command it started is still running. Its entry stays, marked `waiting`; the list says `waits on: <command>`. It counts as working for slots and ship, and the end of a turn never marks it gone. Its next tool use clears the mark; its next report ends it. If it never wakes, the quiet watch asks, as today.
3. **Stopped by hand.** A successful `TaskStop` with an agent's id removes that entry. No alarm: someone asked for it.
4. **Gone.** At the main conversation's `Stop`, a local entry of this session, not waiting, that matches no running agent task is gone. An unclaimed entry (no id yet) is gone only when no unmatched running task has its role. A gone agent has no report.
5. **Report.** What counts, per role:

| Role | A report is |
|---|---|
| builder, test-writer, ci-fixer, qa-runner | a first line that starts with a status word (rule `agent-reports`), or a fact line |
| a role in the reviewers' list | a recorded verdict, or the status word `BLOCKED` |
| every other role, other plugins too | any hand-back or last message that is not empty |

- An agent that ends without one goes to `<state>/agents-ended.json`: role, job, agent id, time, `no report` or `gone`, session.
- A row leaves after 2 hours, or when the same role starts again on the same job or the same agent resumes.
- That file is apart from `agents-active.json`, so an ended agent blocks no ship and takes no slot.
- Nothing changes what a stop records: the facts, the reviewers' rounds and every gate stay as they are.

6. **Told.** One line per ended agent: `trickster: <role> <job> ended without a report (<why>). Check its branch before you start another.`
   - It waits in the session's queue and reaches the main conversation at its next tool use or next prompt, whichever is first. The agent's completion notice is such a prompt.
   - `trickster agents` lists ended rows after the running ones. `--watch` exits 0 on an ended row it has not printed yet, also when nothing else runs.
7. **Scratch folder.** At `SubagentStart`, an agent gets one line: `Your own scratch folder: <scratchpad_dir>/a/<first 8 of its id>. Write scratch files only there, unless your brief names a path.` No `scratchpad_dir` in the event: no line.
8. **Fail safe.** No `background_tasks`, an unreadable file or an error: nothing is removed, and no hook blocks or refuses because of this feature.

## Touches
**Files and callers**:
- A: `scripts/hooks/agents-status.js` `begin`
- B: `scripts/story/agent-pulse.js` (`note` keeps `agentId`; new prune), `scripts/hooks/agents-status.js` (`main`: a `Stop` branch), `hooks/hooks.json` (`Stop`, `UserPromptSubmit` add `agents-status` to the existing command)
- C: `scripts/hooks/agents-status.js` (`stopped`, `tool`); new `scripts/hooks/agents-reconcile.js` (`agents-status.js` is at the 260-line limit)
- D: new `scripts/hooks/agents-report.js`, `scripts/hooks/agents-status-recover.js` (`deliver` takes the event name), `scripts/story/agents-cli.js`, `skills/orchestrate/pulse.md`
- Docs: `docs/changes/1199-agent-watch.md`

**Old tests**: `test/story/agent-pulse.test.js` (rows, watch exit 2); tests that read `hooks.json` commands (`test/install/hook-timeouts.test.js`); `test/unit/budgets.test.js` (the main conversation's hooks).
**Lanes**: unit, story, hooks, install, docs
**Build items**: 10
**Route**: risky (hooks, the list that ship and slots read): security-reviewer, test-writer first.
**In flight**: #1191 rewrites `scripts/story/*`; its specs name `agents-status-recover.js` and `watcher.js`. Shared: `scripts/hooks/agents-status-recover.js`; also `agent-pulse.js` and `agents-cli.js` if it moves them. #1197 changes `switch-chat.js` and `hooks/band/`: no shared file.

## Alternatives and non-goals
| Angle | Why |
|---|---|
| Tune today's step: shorter expiry and `quietMinutes` | Lost: guesses. A long test run is quiet and alive; a pause still looks like an end |
| Drop the step: no list and no watch, trust Claude Code's notices | Lost: a stuck or silently dead agent sends no notice; ship and slots need the list |
| Another way, chosen: ask Claude Code what runs | Its answer, not a timer; in a hook, on every OS, in terminal and app |
| Same, from the band's module (`$.agent.list`) | Lost: the band writes nothing, and it does not load in every engine |
| Block the main conversation's stop until it reads the line | Lost: a new gate for a notice |

## Design probe
Uncovered: the app is killed (entries stay, shown quiet, until 12 h), or an agent waits on a Monitor or its own sub-agent (leaves the list as today) → Not included.
General form: one rule, "Claude Code says what runs", for every kind of running work.
Wins: true list, no timer guesses, one line instead of a hand-made loop.
Cost: one more script in the `Stop` command; no new process, no program.
Changeability: a role's report rule is one table in one file.

## Rollout
- No config key. `agents-ended.json` is new and optional; an older pin ignores it and the extra `agentId` on a row.
- Undo: `trickster update` back.

## Contract
- Kept: `agents-active.json` entries (one new optional key `waiting: true`), watch exit codes 0, 2, 3.
- New: `agents-ended.json`, the lines of values 6 and 7.
- For #1197: `$.agent.list()` stays its source; `waiting` and `agents-ended.json` are what it may read for `waits` and `no report`.
- Several hooks in one command write one valid output; the builder checks `run.js` for the `UserPromptSubmit` chain.

## Test plan
Before part B, one real run records the hook inputs in a throwaway project, app and terminal. It answers:
- Is a subagent task's `id` in `background_tasks` the `agent_id`? If not, value 4 is dropped and comes back to the user.
- Is a subagent's own command listed at its pause? Is a paused agent listed?
- Does `SubagentStop` fire for a `TaskStop` or an API error? Does a completion notice raise `UserPromptSubmit`?

Journey watch-commands (`test/story/agent-watch.test.js`):
1. a row, then a `Stop` without its id → gone; with its id → stays; another session's row → stays
Journey watch-waits (same file):
1. own command running, no report → listed as waiting; next tool use → running; report → off
Journey watch-no-report (same file):
1. a builder ends with plain prose → one line, one ended row, watch exits 0 once
2. the same role starts again on the job → the row is gone
Journey watch-gone (same file):
1. `Stop` with no matching task → ended as gone; matching task → stays
Journey watch-old-engine (same file):
1. no `background_tasks` → nothing removed

- Rules (`test/unit/agent-report.test.js`): the report table per role; `TaskStop` removes, a failed one does not; the scratch line with and without `scratchpad_dir`; facts and rounds equal to today's for each stop above.
- Test files: `test/story/agent-watch.test.js`, `test/unit/agent-report.test.js`

## Critique

## Status
- 23-12: drafted from the code at e593b228 and Claude Code 2.1.354's types. Nothing built, no real run yet, no critic yet.
- Open for the user: (1) also clear a session's entries at `SessionEnd`? Recommended: no, `/clear` may fire it while agents run. (2) Put a no-report agent under Needs you? Recommended: no, the line and the list are enough.

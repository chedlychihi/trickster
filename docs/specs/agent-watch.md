<!-- template: spec v4 -->
# Which agents and background commands really run (#1199)

Goal: the user and the orchestrator read one true list, hear of an agent that vanished, and need no hand-made watch loop.
Who: everyone whose session starts agents or background commands.
Targets: none (no screen change).
Way: check the list against Claude Code's own list of running work; events only fill in the details.
Not included: the section above the message box (#1197); the story model (#1191); waits on anything but a shell command; agents of cloud sessions; clearing entries at `SessionEnd`; a Needs you entry.
Not included either, as a follow-up only if a missing report is still overlooked: a report rule per role and `agents-ended.json`, for an agent that stops normally but says nothing useful.
Reuse: `agent-pulse.js` rows, `agents-status.js` `stopped`, the queued lines (`queueOf`, `deliver`), `trickster agents --watch`, the watcher's pid lock (`tryMachineLock`), Claude Code's `background_tasks`.

## Seen 23-12, and the root causes

| Seen | Root cause in the code | Fix |
|---|---|---|
| Ended commands stay listed 2 hours | `agent-pulse.note` drops a row on `TaskStop` only; a command that ends by itself sends no tool event, so only `EXPIRE_MS` takes it | Value 1 |
| A dead agent stays listed | Only `SubagentStop` or 12 h (`STALE_MS`) removes an entry. No stop for a crash or a refused start; `TaskStop` leaves agent entries | Values 3, 4 |
| A paused agent vanishes | `stopped()` removes the entry at every `SubagentStop`, also when the agent only waits for its own command | Value 2 |
| The watch is restarted by hand | It exits after each batch of quiet agents, and nothing says it is off | Value 5 |
| No report looks like done | `stopped()` writes `agent-stopped` for any stop; only reviewers get a note (#876) | Value 4 for a vanished agent; the rest is the follow-up |
| One agent overwrote another's script | Claude Code gives a session one scratch folder; trickster names none per agent | Value 6 |

Real run 23-12 (Claude Code 2.1.332, empty throwaway folder, hooks that only save their input): it could not start an agent. The API refused the account (`oauth_org_not_allowed`, "a payment is past due").

| Question | Result |
|---|---|
| Is a `background_tasks` id the `agent_id`? | unproven |
| Is `scratchpad_dir` in `SubagentStart`'s input? | unproven; present in `UserPromptSubmit`, `StopFailure` and `SessionEnd` |
| A paused agent: listed, with what status; is its command listed? | unproven |
| What does `TaskStop` raise for an agent? | unproven |
| Is a nested foreground agent listed? | unproven |
| Does `StopFailure` carry an agent's id? | unproven for agents; the main conversation's has none |
| Is a `Stop` hook's added context handed to the model? | unproven |

## Use cases
- A user wants to see only commands that still run → Spec value 1
- A user wants a waiting agent listed as waiting → Spec value 2
- A user wants a hand-stopped agent off the list → Spec value 3
- The orchestrator wants to hear of a dead agent without looking → Spec value 4
- The orchestrator wants quiet agents watched without remembering to → Spec value 5
- Two agents want to write scratch files with the same name → Spec value 6
- A user on an older Claude Code wants nothing to get worse → Spec value 7
- The orchestrator wants to hear of a stop with an empty or useless report → Not included
- A user wants to see these states above the message box → follow-up #1197

## User journeys
First and daily:
- 1. a background command ends by itself 2. the turn ends 3. the list no longer holds it → test: watch-commands
- 1. an agent pauses for its test run 2. the list says it waits 3. it wakes, gives its verdict and leaves → test: watch-waits
Failure and recovery:
- 1. an agent dies with no stop event 2. it stays quiet 3. at a turn's end it leaves the list and one line says so → test: watch-gone
- 1. the watch exits 2. the turn ends with agents running 3. one line says to start it again → test: watch-restart
Another person or machine:
- 1. a teammate's Claude Code sends no `background_tasks` 2. the list behaves as today → test: watch-old-engine
Leaving and off:
- 1. `quietMinutes` is 0 2. no watch line comes 3. a dead agent still leaves after 10 quiet minutes → test: watch-restart

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Commands leave when they end | 2 |
| B | Waiting, and stopped by hand | 3 |
| C | Gone, with one line | 3 |
| D | The watch restarts; own scratch folder | 4 |

- A: 1 a row keeps its agent's id · 2 `Stop` and `SubagentStop` drop rows that no longer run.
- B: 1 waiting kept and shown · 2 slots count a waiting agent · 3 `TaskStop` removes the agent.
- C: 1 an entry keeps its parent · 2 the reconcile at `Stop` · 3 the queued line and `toldAt`.
- D: 1 the watch's pid file · 2 the line at `Stop` · 3 the scratch line · 4 `pulse.md`.
- Each ships alone, in this order. The real run of the Test plan comes before part B.

## Spec values

1. **Commands.** At every `Stop` and `SubagentStop` that carries `background_tasks`, a row of this session whose id is not among the running shell tasks is removed. The 2 hour limit stays for engines without the list.
2. **Waiting.** A stop is a pause when a command the agent started is still running and it delivered no report.
   - A report is a `SubagentHandback`, a fact line, or a verdict (command or line). A status word alone is not one.
   - A pause writes no `agent-stopped` fact and no run-log row, and no gate judges it. The entry stays, marked `waiting`; the list says `waits on: <command>`.
   - It keeps its slot and blocks ship as a working agent does. Its next tool use clears the mark; its next report ends it as today.
   - Limit: an agent that leaves a server running and uses no hand-back, fact or verdict shows as waiting. The quiet watch asks, as today.
3. **Stopped by hand.** A successful `TaskStop` with an agent's id removes its entry and its undelivered gone line, in either order. No alarm: someone asked for it.
4. **Gone** (unproven until the run). At the main conversation's `Stop`, an entry is gone when all of these hold:
   - it is local, of this session, not waiting, and dated more than 5 s before this hook started;
   - no running subagent task has its id, and it had no tool event for `quietMinutes` (10 when that is 0);
   - its parent agent, if it has one, is not running; no `workflow` or `teammate` task runs at all.
   - A claimed entry then leaves with one line: `trickster: <role> <job> vanished without a report. Check its branch before you start another.` An unclaimed entry (no id) leaves silently, and only when no running task has its role.
   - The line sits in the session's queue with a `toldAt` key. It is told by the first of: this `Stop`, the next tool use or prompt, the watch (which then exits 0, also when nothing runs). That one sets `toldAt`; the others skip it.
   - A later tool use of the agent lists it again (`agent-resumed`, as today) and drops an untold line.
   - If the run shows that `StopFailure` carries the agent's id, it makes that agent gone at once, with no quiet wait.
5. **Watch restarts.** At the main conversation's `Stop`: when a local agent of this session runs, `quietMinutes` is not 0 and no watch of this session is alive, the hook adds one line: `trickster: agents run and no watch does: start "trickster agents --watch --session <id>" in the background.`
   - Never when `stop_hook_active` is set, so at most once per turn. It refuses nothing.
   - The watch holds `<state>/watch-<session>.pid` while it runs.
6. **Scratch folder.** At `SubagentStart`, an agent gets one line: `Your own scratch folder: <scratchpad_dir>/a/<first 8 of its id>. Write scratch files only there, unless your brief names a path.` No `scratchpad_dir` in the event: no line.
7. **Fail safe.** No `background_tasks`, an unreadable file or an error: nothing is removed, and no hook blocks or refuses because of this feature.

## Touches
**Files and callers**:
- A: `scripts/story/agent-pulse.js` (`note` keeps `agentId`; new prune), `scripts/hooks/agents-status.js` (`main`: a `Stop` branch), `hooks/hooks.json` (`Stop` and `UserPromptSubmit` add `agents-status` to the existing command)
- B: `scripts/hooks/agents-status.js` (`stopped`, `tool`), `scripts/hooks/agent-slots.js` (`running` counts a waiting entry past `SIGN_MS`)
- B, readers of the start and stop facts, correct only because a pause writes none: `scripts/hooks/agent-gates.js`, `scripts/story/sync.js`, `scripts/dashboard/data.js`
- C: new `scripts/hooks/agents-reconcile.js` (`agents-status.js` is near the 260-line limit), `scripts/hooks/agents-status.js` (`start` keeps the parent), `scripts/hooks/agents-status-recover.js` (`deliver`: event name, `toldAt`), `scripts/story/agents-cli.js`
- D: `scripts/story/agents-cli.js`, `scripts/hooks/agents-reconcile.js`, `scripts/hooks/agents-status.js` (`begin`), `skills/orchestrate/pulse.md`
- Docs: `docs/changes/1199-agent-watch.md`

**Old tests**: `test/story/agent-pulse.test.js` (rows, watch exit 2); `test/install/hook-timeouts.test.js` (`hooks.json` commands); `test/unit/budgets.test.js` (the main conversation's hooks).
**Lanes**: unit, story, hooks, install, docs
**Build items**: 12
**Route**: risky (hooks, the list that ship and slots read): security-reviewer, test-writer first.
**In flight**:
- #1191 rewrites `scripts/story/*`. Shared: `agents-status-recover.js`; also `sync.js`, `agent-pulse.js` and `agents-cli.js` if it moves them.
- #999 cuts wake notices. This adds at most one wake per turn's end and one line per vanished agent; the second to land keeps both.
- #1197 changes `switch-chat.js` and `hooks/band/`: no shared file.

## Alternatives and non-goals
| Angle | Why |
|---|---|
| Tune today's step: shorter expiry and `quietMinutes` | Lost: guesses. A long test run is quiet and alive; a pause still looks like an end |
| Drop the step: no list and no watch, trust Claude Code's notices | Lost: a stuck or silently dead agent sends no notice; ship and slots need the list |
| Another way, chosen: ask Claude Code what runs | Its answer, not only a timer; in a hook, on every OS, in terminal and app |
| Same, from the band's module (`$.agent.list`) | Lost: the band writes nothing, and it does not load in every engine |
| `--watch` keeps running after it printed | Lost: its exit is what wakes the orchestrator; a running one's lines wake nobody |

## Design probe
Uncovered: the app is killed (entries stay, shown quiet, until 12 h), or an agent waits on a Monitor or its own sub-agent (leaves the list as today) → Not included.
General form: one rule, "Claude Code says what runs", for every kind of running work.
Wins: true list, a dead agent named, no hand-made loop.
Cost: one more script in the `Stop` command; no new process.
Changeability: the gone conditions are one function.

## Rollout
- No config key. New and optional: `waiting`, `parent`, the watch's pid file. An older pin ignores them.
- Undo: `trickster update` back.

## Contract
- Kept: `agents-active.json` entries (new optional keys `waiting`, `parent`), watch exit codes 0, 2, 3.
- New: the lines of values 4, 5 and 6; queue rows may be `{ agentId, text, toldAt }` beside plain strings.
- For #1197: `$.agent.list()` stays its source; `waiting` is what it may read.
- Several hooks in one command write one valid output; the builder checks `run.js` for the `Stop` and `UserPromptSubmit` chains.

## Test plan
Threat model: a false "gone" frees a ship or a slot while the agent works; agent text faking a report or a pause; task descriptions and commands holding secrets (only scrubbed text is shown); a pause used to dodge a reviewer's judgement.

Before part B, the real run: the questions of the table above, in a throwaway project, app and terminal. If ids differ, value 4 is dropped and comes back to the user. If `Stop` context does not reach the model, the lines wait for the next prompt and value 5 comes back to the user.

Journey watch-commands (`test/story/agent-watch.test.js`):
1. a row, then a `Stop` without its id → gone; with its id → stays; another session's row → stays
Journey watch-waits (same file):
1. pause, wake, verdict: own command runs, no report → listed as waiting, no `agent-stopped`, no run-log row; tool use → running; verdict and stop → one `agent-stopped`, judged once, story as today
Journey watch-gone (same file):
1. a quiet entry with no task → off, one line, told once by whichever comes first
2. each alone keeps it: recent tool event, entry newer than the hook, running parent, a `workflow` task, a `teammate` task
3. gone, then a tool use → listed again, the untold line dropped
Journey watch-restart (same file):
1. agents run, no watch → one line; a live watch, `stop_hook_active` or `quietMinutes` 0 → none
Journey watch-old-engine (same file):
1. no `background_tasks` → nothing removed

- Rules (`test/unit/agent-watch-rules.test.js`): what counts as a report; a server left running without a report shows as waiting; `TaskStop` before and after the gone line, a failed one does nothing; a waiting agent holds its slot after 30 minutes; an unclaimed entry leaves silently; the scratch line with and without `scratchpad_dir`.
- Test files: `test/story/agent-watch.test.js`, `test/unit/agent-watch-rules.test.js`

## Critique
Critic: spec-reviewer 23-12 at e0d249de, 8 findings, all taken
- 1: a pause writes no stop fact or run-log row; readers in Touches; test "pause, wake, verdict": value 2
- 2: a working agent is never shown as gone, one test per condition: value 4
- 3: the watch restarts by a `Stop` line, not by running on: value 5, Alternatives
- 4: `TaskStop` cancels the alarm in either order; `StopFailure` only if the run proves its id: values 3, 4
- 5: real run tried, refused by the account; every answer marked unproven: Seen table
- 6: pause rule without a fact line, its limit named: value 2
- 7: `agent-slots.js` added; unclaimed leaves silently; one `toldAt`: values 2, 4
- 8: ship order cut; report table and `agents-ended.json` to Not included; #999 under In flight

## Status
- 23-12: drafted from the code at e593b228, critic's 8 findings in. Nothing built.
- Next: the real run, once the account can start `claude -p`; then the user's yes.

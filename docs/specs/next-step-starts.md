<!-- template: spec v4 -->
# A finished step starts the next one (#1256)

Feature: event-driven hand-off: trickster runs the mechanical step, an agent comes only for judgment.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a branch shipped twice, a merge that skips a gate, a step that dies unseen.
Goal: from a written spec to the next story, no step waits because it was forgotten.
Who: the main conversation. Settings: none new.
Notifications: calls (value 5), overdue lines (value 9).
Reuse: `autoShip`, the ship queue, `agents --watch`, `readChecks`, `assess` (spec ready), `startsOf` (what starts next), `can-start` (refuse early), "Free again", the run log, the workflow map.
Not included: writing a spec; calls on the dashboard; other harnesses.
Data file (table, samples, old tests, build order): `docs/specs/next-step-starts-data.md`.

**Root cause.** The next step is remembered, not given. Automatic shipping was built once and died unseen: it starts at the approval, but with `prGate.ci: github` the pull request is open by then. Last 7 days: 1 started, 84 skipped, said only in a story log.

## Use cases
- A builder is done and wants the branch shipped, a fix round too → Spec value 1
- Codex or Light mode finished the build, or it has concerns → Spec value 2
- The conversation is idle when a ship or a run ends → Spec value 4
- A finished step needs the right agent next → Spec value 5
- A second story needs a pr-shipper; an agent only looks finished → Spec value 6
- An approved pull request merges → Spec value 7
- A story is merged, main is red, a place is free → Spec value 8
- A step stopped, or a run never comes → Spec value 9
- A spec is written and should reach its builder → Spec value 10
- Wants one order for a fix → Spec value 12

## User journeys
First and daily:
- 1. A builder reports built 2. the ship starts, no agent 3. the conversation wakes with the reviewers' call. → test: github-route
- 1. Checks on the PC green, approved 2. the ship starts. → test: local-route
- 1. A spec is committed 2. critic, yes, tests, card, builder: each called when the one before is done. → test: before-build
- 1. Approved and green, `autoMerge` on 2. the merge starts by itself 3. the next stories are called. → test: merge-start
Failure and recovery:
- 1. The run is red and the review says CHANGES 2. the builder gets both in one brief. → test: github-route
- 1. A merge turns main red 2. a ci-fixer call comes before new work. → test: merge-start
- 1. A step does not happen 2. the next session start says so, with the reason. → test: overdue
Another person or machine:
- 1. Two conversations are open 2. only the story's own one gets the call; the other after `quietMinutes`. → test: calls
Leaving and off:
- 1. The conversation closes 2. the next one computes ship and calls anew. → test: calls

## Spec values

Part A, shipping works again:
1. **The ship's start is computed, not hung on one event.** Which story has a last `built` head (local route: an approved, green one) without a finished ship?
   - Asked at every agent end on the story, by the watch and at session start, under the ship queue's lock: no doubles.
   - Finished: a ship row of this story in the run log (the row now keeps its story; an older row counts by its branch), newer than the fact, whose head is or contains the built head. A linked pull request is not enough. A red row becomes a call, never a second start.
   - A start whose process died without a row does not count. After two at one head: a call for pr-shipper with the ship log's last line.
   - Today's checks stay (no other agent on the story, clean worktree, right branch); new: no `Part` step open. A skip is logged only when its reason changes.
   - **Old state is silent on the first day.** `openSteps` first drops each story that is done, merged after its last `built`, resolved, on hold or in the Inbox, and a `built` older than `state.retentionDays` (its ship row is gone).
2. **Every way to `built` counts.** The fact is recorded at the agent's end, by the Codex collect, by the re-read of a report and by the check in Light mode; each asks value 1 right after.
   - No saved hand-off: branch from the fact, worktree from `git worktree list`, text from `<handoffDir>/<id>-pr-body.md`. No text: a call.
   - An open pull request keeps its own text; only a new one takes the file.
   - Light never ships by itself: the call goes to the main conversation.
3. **"Built with concerns" goes to the main conversation first.** The `built` fact now keeps the status word (`concerns: true`); no ship starts. Settled: a new `built` head, or the main conversation ships it.
4. **The watch wakes the conversation.** `trickster agents --watch --session <id>` also ends when a ship or a run of this session's story has a result, and prints the lines of value 5 that are new to the session.
   - Only news ends it (#1375): a line told to the session is not printed again while it stays true; gone and true again, it is news. A held story, or one whose agent is at work, ends no watch. A red run, a new pull request result and a queued line end it at once.
   - One watch a session works: a second one waits silently. `Stop` asks once for each open question.
   - It lives while an agent, a ship or a run is open, and reads GitHub once a minute while a run is. `quietMinutes: 0` turns off only its question to quiet agents.
   - `Stop` asks for it once per open ship or run, only when no watch of this session runs: `A ship of "Title" runs. Start in the background: trickster agents --watch --session <id>`. Never for a subagent.

Parts B and D (values 7 and 8), from `built` to the next story:
5. **One table, one function, one place.** The table names every event, its next step and who does it. `openSteps` computes the open rows from facts, run log and the last GitHub answer. `trickster next` prints them; session start, watch, starter and doctor reuse it.
   - **Who reads GitHub**: only the watch and `trickster doctor`; they save the answer with its time. `trickster next` and session start use it, and say `runs not read` when it is older than `quietMinutes`.
   - A call is shown only when its start would be allowed: `can-start` for builder and test-writer, the place count for other roles. Otherwise its line says what it waits for. It ends when the role starts at that head, or the head moves.
   - **Whose**: the session that started the story's last agent; the `agent-started` fact now keeps the session id. After `quietMinutes` unanswered, or with no agent on the story (Light), every session sees it.
   - **One fix round**: while the run or a started reviewer still works, no fix call. Red run and findings: one brief, by message to the builder when its last entry has this session, else to a fresh builder. Red without findings: ci-fixer, then a delta review.
   - "Shown to session X" is stored; shown again after a compaction and at a session start.
   - **Speed**: facts are read once; `assess` runs only for open stories above the line; session start has a time limit.
   - GitHub's text (test names) is cleaned, cut at 200 characters, never a command.
6. **Places and starts follow the story.** pr-shipper and ci-fixer are counted per story, like the reviewers: two stories can each have one.
   - Every start saves the head. For reviewers, ci-fixer and pr-shipper a second start at the same head is refused while the first works, not after its result. A lens, and a critic's `Pass:`, counts as its own role; an agent that ended without a result may start again.
   - **Looks finished**: an agent that stops without its hand-back while a background command of its own is listed still counts as working, for places too: no call, no ship, no second start into its folder.
   - The command's row keeps the agent's id and ends at the agent's next event after its stop. None for `quietMinutes`: the agent counts as gone, one line says `stopped without a report, its command may still run`. The main conversation's own commands keep the 2 hours.
7. **The merge starts by itself only where `--auto` may.** At the approved, green head, while `autoMerge` is on: `trickster merge <pr> --auto` with `TRICKSTER_AGENT` set, so every gate judges it as asked by an agent. One start per head.
   - Refused as today, and the refusal is the call: risky by day, config or workflow change. Risky at night and Away: a call, only the main conversation may merge there.
   - Features too. No start while something of the user's is open on the story (a due Look OK, a question, an owner-only step): the row names it. `autoMerge` off: a call, for every kind.
8. **After the merge.**
   - The recap line is asked for once; today's "Free again" line names the stories that waited. Only merges after a start mark, set on the first run, count.
   - **Main red**: a red run at the newest merge commit is a ci-fixer call to the session that merged (the merge stores its id; without one, every session). Older commits are never read. A required run comes before new work, an optional one holds nothing.
   - **Next stories**: `startsOf` returns the first n stories for n free places; each pick takes a place and its files before the next. Above the line (no line: the whole list), card saved, files free. Order, kept there alone: most open stories wait for it, smallest estimate, the list.
9. **What is overdue is said, with its reason.** Each row whose next step could start and has not after `quietMinutes` (0: 10) is one line at session start and in `trickster doctor`: `Title: built 40 min ago, not shipped: <reason>`. At most 5 lines, then `+N more`.
   - Silent: a step at work, a parked story, a call that waits for a place, a file or its turn, a step of the owner (under "Needs you" already).

Part C, from the written spec to the builder:
10. **Seven more rows, today's gates.** Spec committed → critic → builder's read → the owner's yes (`--unattended` in a night run) → tests → job card → builder or Codex. `openSteps` takes the first missing step from `assess`, `readRefusal`, the job card and `startsOf`.
    - Builder's read: on the risky route, or over 3 build items.
    - Tests: the test-writer on the risky route or a started full chain. Normal and tiny: straight to the job card, the builder writes them; Codex there still needs written tests first.
    - Only stories above the line with a spec on their branch.
    - A committed spec gets the critic whatever its kind (today every kind outside `testsFirst` passes); tiny: none, as today.

All parts:
11. **A pull request opens at `built`** (A), a feature's too. Reviewers start beside the run, as today.
12. **One order for a fix** (A), one line in the team playbook: "**Fix order**: root cause with what was read (rule `playbook-loop`), then three angles (Local optimum), then its home: a product gap is fixed in this session on its own branch; anything else new is one line on its story."

## Touches
**Files and callers**: `scripts/ship/{auto-ship,auto-next,ship,merge}.js`, `scripts/lib/runs.js`, `scripts/codex/collect.js`, `scripts/story/{refact,spec-ready,agents-cli,agent-pulse,workflow-map,next,next-start,orchestrate}.js`, `scripts/checks/tool-facts.js`, `scripts/lanes/check.js`, `scripts/hooks/{agent-gates,agent-slots,agents-status,agents-status-recover,welcome,checkpoint}.js`, `hooks/hooks.json`. New: `scripts/story/{workflow-map-events,open-steps,watch-results,steps-{ship,plan,start,merge}}.js`, `scripts/hooks/watch-ask.js`. Also `scripts/lib/own-agents.js`, `hooks/{pinned,stub-parts}.js`, `scripts/checks/doctor.js`, `scripts/hooks/agents-entry.js`, `skills/orchestrate/idea.md`.
**Texts**: A: `skills/orchestrate/{notice,pulse}.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `skills/feature-build/SKILL.md`, `rules/feature-spec.md`, `docs/rules/team-playbook.md`. B: `skills/orchestrate/notice.md`, `agents/ci-fixer.md`, `docs/checks.md` (last, after the PC story #1260).
**Gone or changed**: changed `already linked` (A); changed `no shippable hand-off saved` (A); changed `PR only when the user says` (A)
**Old tests** (searched by hand): `next-step-starts-data.md`

**Lanes**: ship, story, codex, install, unit, docs, merge; **Build items**: 12. **Route**: risky (hooks, process starts, merges).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Shipping works again and wakes the conversation | 4 |
| B | From `built` to the approval, nothing overdue unseen | 3 |
| C | From the written spec to the builder | 2 |
| D | The merge and what follows it, main red | 3 |

One pull request; each part works alone, A lays the table and `openSteps`. The items and the build order: the data file.

## Alternatives and non-goals

| Angle | Why it lost, or won |
|---|---|
| Tune: refuse the ship in the main conversation | the step is still remembered |
| Drop: the builder ships its own branch | it would ship before its hand-back proves `built` |
| **Another way: the finished step starts the next** | won; kept alive by the computed start, a test per route and the overdue line |

Non-goal: `asyncRewake` on `Stop`. The hook runner stops a hook after 50 seconds.

## Design probe
Relies on it: Yes: every story. When it fails, commands work by hand.
Uncovered: Writing the spec → Not included
General form: Event, next step, who: one row. Starter, calls and overdue line read the same row.
Wins: Part A takes most of 300 ships a week.
Cost: One GitHub read a minute while a run is open.
Changeability: A new step or route is one row of the table; the route test and the overdue line cover it.
Loop: an event opens it, the next step at that head closes it, the overdue line notices when it stays open.

## Rollout
- No config or state format change; new fact fields are optional.
- The hook entry needs one plugin reload; ships start without it. Undo: revert.

## Contract
- Kept: every command and gate; a step by hand counts the same.
- New: calls, overdue lines; the watch ends on a result.
- Changed: a feature's pull request opens at `built`; pr-shipper and ci-fixer have a place per story.

## Test plan
Row samples, refusals and races: the data file.
Journey github-route (`test/ship/next-step-github.test.js`):
  1. Built, a new head too → one ship, no agent. Old state, first run → no ship, no call.
  2. Red and CHANGES → no call until both ended, then one brief to the builder.
Journey local-route (`test/ship/next-step-local.test.js`):
  1. Built → the reviewers' call, no ship; approved on green → one ship.
Journey watch (`test/story/watch-result.test.js`):
  1. A ship or a run ends → exit 0 with its line.
  2. `Stop` with an open ship and no watch → asks once.
Journey calls (`test/story/open-steps.test.js`):
  1. Two sessions → only the story's own sees the call; after `quietMinutes` both.
Journey merge-start (`test/merge/next-step-merge.test.js`):
  1. Approved, switch on → `merge --auto` once; then recap line, freed stories, a call per free place.
  2. Main red → one ci-fixer call per commit, first in the list.
Journey before-build (`test/story/before-build.test.js`):
  1. Spec → critic → yes → tests → card → builder: one call each time, none twice.
Journey overdue (`test/story/overdue.test.js`):
  1. Each row left alone for `quietMinutes` → one line at session start and in doctor.
Rules (unit tests): per `prGate.ci`, each automatic row's trigger comes before the state that makes it skip; each role and command exists.
Real run: Windows, idle conversation: a run ends, the watch wakes it.
Test files: the seven above and `test/unit/workflow-map-events.test.js`

## Critique
Critic: spec-reviewer 23-12 at 8f7f3ac1, 8 findings
- A start hung on one event is lost when that moment skips → value 1: computed, asked again.
- `built` has three more writers, and the text's place was wrong → value 2.
- "Built with concerns" would ship unread → value 3.
- An `asyncRewake` process dies after 50 seconds → value 4: the watch; `asyncRewake` is a non-goal.
- Texts in a later part: two shippers in one folder → the ship's texts are in part A.
- Two sessions get the same call, a role starts twice → values 5 and 6: own session first, second start refused.
- A weekly count of 5 skips speaks too late → value 9: overdue from the first story.
- A run that never comes had no row → the table, value 9.

Critic: spec-reviewer 23-12 at a5a5d42a, 6 findings
- Builder's read: the rows before the build ignored today's gates → value 10: the test-writer only on the full chain, the row spec-unread.
- Old built branches and merged stories would all speak on the first day → values 1 and 8.
- A background command's end is never seen → value 6: the agent's next event ends it.
- `trickster next` never starts `gh` → value 5: the watch and doctor read, the others use the saved answer.
- Start rules named roles that `can-start` does not know → values 5 and 6.
- Two rows called the same builder → place-free is gone, value 8: `startsOf` returns a list.
Owner: agreed 23-12, values f280c1fa, main 09ea1d061

## Status
- 24-12: first review round, 15 points. Value 6 smaller: a start after a result is no longer refused.
- 23-12: smaller version after the critique, then widened to the whole chain by the owner, then read as its builder.
- Owner 23-12: reviewers start beside the run; a CHANGES waits for the run's end, red run and findings are one fix round. A feature's pull request opens at `built`. In scope: before the build, after the merge, main red, an agent that looks finished.
- Owner 23-12: yes to the whole content; a feature merges at once while `autoMerge` is on.
- Build starts after #1208 (refuse early) merged.

<!-- template: spec v4 -->
# A finished step starts the next one (#1256)

Feature: event-driven hand-off. trickster runs the mechanical next step; an agent comes only for judgment.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a branch shipped twice, a merge that skips a gate, a step that dies unseen.
Goal: from a written spec to the next story, no step waits because it was forgotten.
Who: the main conversation, day and night. Settings: none new.
Notifications: a call (value 5), an overdue line (value 9).
Reuse: `autoShip`, the ship queue, `agents --watch`, `readChecks`, `assess` (spec ready), `startsOf` (what starts next), `can-start` (refuse early), "Free again", the run log, the workflow map.
Not included: writing a spec; a new agent; calls on the dashboard; other harnesses.
Side file, the table and samples: `docs/specs/next-step-starts-table.md`.

**Root cause.** The next step is remembered, not given. Automatic shipping was built once and died unseen: it starts at the approval, but with `prGate.ci: github` the pull request is open by then. Last 7 days: 1 started, 84 skipped, said only in a story log.

## Use cases
- A builder is done and wants the branch shipped, a fix round too → Spec value 1
- Codex or Light mode finished the build, or it has concerns → Spec value 2
- The conversation is idle when a ship or a run ends → Spec value 4
- A finished step needs the right agent next → Spec value 5
- A second story needs a pr-shipper; an agent only looks finished → Spec value 6
- An approved pull request merges within the owner's switch → Spec value 7
- A story is merged, main is red, a place is free → Spec value 8
- An automatic step stopped working, or a run never comes → Spec value 9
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
1. **The ship's start is computed, not hung on one event.** Question: which story has a last `built` head without a finished ship? On the local route: which approved, green head?
   - Asked at every agent end on the story, by the watch and at session start, under the ship queue's lock: no doubles.
   - Finished: a ship row of this story in the run log, newer than the fact, whose head is or contains the built head. A linked pull request is not enough. A red row becomes a call, never a second start.
   - A start whose process is gone and that left no row does not count. Two such starts at one head: no third, a call for pr-shipper with the last line of the ship's log.
   - Today's checks stay (no other agent on the story, clean worktree, right branch); new: no `Part` step open. A skip is logged only when its reason changes.
2. **Every way to `built` counts.** The fact is recorded at the agent's end, by the Codex collect, by the re-read of a report and by the check in Light mode; each asks value 1 right after.
   - No saved hand-off (14 of 77 stories this week): branch from the fact, worktree from `git worktree list`, text from `<handoffDir>/<id>-pr-body.md`. No text: a call.
   - An open pull request keeps its own text; only a new one takes the file.
   - Light never ships by itself: the call goes to the main conversation.
3. **"Built with concerns" goes to the main conversation first.** The `built` fact now keeps the status word (`concerns: true`); no ship starts. Settled: a new `built` head, or the main conversation ships it.
4. **The watch wakes the conversation.** `trickster agents --watch --session <id>` also ends when a ship or a run of this session's story has a result, and prints the lines of value 5.
   - It lives while an agent, a ship or a run is open, and reads GitHub once a minute while a run is. `quietMinutes: 0` turns off only its question to quiet agents.
   - `Stop` asks for it once per open ship or run, only when no watch of this session runs: `A ship of "Title" runs. Start in the background: trickster agents --watch --session <id>`. Never for a subagent.

Part B, from `built` to the next story:
5. **One table, one function, one place.** The table names every event, its next step and who does it. `openSteps` computes the open rows from facts, run log and GitHub's checks; nothing is stored. `trickster next` prints them; session start, watch, starter and doctor reuse it.
   - A call is shown only when `can-start` would allow it. Otherwise its line says what it waits for. It ends when the role starts at that head, or the head moves.
   - **Whose**: the session that started the story's last agent; the `agent-started` fact now keeps the session id. After `quietMinutes` unanswered every session sees it.
   - **One fix round**: while the run or a started reviewer still works, no fix call. Red run and findings: one brief, by message to the builder when its last entry has this session, else to a fresh builder. Red without findings: ci-fixer, then a delta review.
   - Only "shown to session X" is stored; shown again after a compaction and at a session start.
   - GitHub's text (test names) is cleaned, cut at 200 characters, never a command.
6. **Places and starts follow the story.** pr-shipper and ci-fixer are counted per story, like the reviewers: two stories can each have one.
   - A second start of the same role at the same head is refused while the first works or after its result. A lens counts as its own role; an agent that ended without a result may start again.
   - An agent that stops without its hand-back while its own background command runs still counts as working: no call, no ship, no second start into its folder. Its row keeps the agent's id; 2 hours at most, as today.
7. **The merge starts by itself only where `--auto` may.** At the approved, green head, while `autoMerge` is on: `trickster merge <pr> --auto` with `TRICKSTER_AGENT` set, so every gate judges it as asked by an agent. One start per head.
   - Refused as today, and the refusal is the call: risky by day, config or workflow change. Risky at night and Away: a call, only the main conversation may merge there.
   - Features too. No start while something of the user's is open on the story (a due Look OK, a question, an owner-only step): the row names it. `autoMerge` off: a call, for every kind.
8. **After the merge.**
   - The recap line is asked for once; the stories that waited are named by today's "Free again" line.
   - **Main red**: the runs at the merge commit are read once they ended; a red one is a ci-fixer call to the session that merged. Required run: once per commit, before new work. Optional run: at its normal place, once per failing test; it holds nothing.
   - **Next stories**: above the line, card saved, files free, one call per free place. Order, kept in `startsOf` alone: most open stories wait for it, smallest estimate, the list.
9. **What is overdue is said, with its reason.** Each row whose next step could start and has not after `quietMinutes` is one line at session start and in `trickster doctor`: `Title: built 40 min ago, not shipped: <reason>`. At most 5 lines, then `+N more`.
   - Silent: a step at work, a parked story, a call that waits for a place, a file or its turn, a step of the owner (under "Needs you" already).
   - A run "never comes" when GitHub shows none for the pushed head after `quietMinutes`, or it was cancelled. GitHub not reached: `runs not read`, nothing guessed.
   - `quietMinutes: 0`: 10 minutes count here, so the alarm is not turned off by accident.

Part C, from the written spec to the builder:
10. **Six more rows, no new mechanism.** Spec committed → critic → the owner's yes (`--unattended` in a night run) → test-writer → job card → builder or Codex. `openSteps` takes the first missing step from `assess`, the job card and `startsOf`.
    - Only stories above the line with a spec on their branch.
    - Tiny route, or a story that needs no tests: no critic and no test-writer, as today.

All parts:
11. **A pull request opens at `built`** (A), a feature's too. Reviewers start beside the run, as today.
12. **One order for a fix** (A), one line in the team playbook: "**Fix order**: root cause with what was read (rule `playbook-loop`), then three angles (Local optimum), then its home: a product gap is fixed in this session on its own branch; anything else new is one line on its story."

## Touches
**Files and callers**: `scripts/ship/{auto-ship,ship,merge}.js`, `scripts/codex/collect.js`, `scripts/story/{refact,agents-cli,agent-pulse,workflow-map,next,next-start,orchestrate}.js`, `scripts/checks/{tool-facts,doctor}.js`, `scripts/lanes/check.js`, `scripts/hooks/{agent-gates,agent-slots,agents-status,agents-status-recover,welcome,checkpoint}.js`, `hooks/hooks.json`. New: `scripts/story/{workflow-map-events,open-steps}.js`, `scripts/hooks/watch-ask.js`.
**Texts**: A: `skills/orchestrate/{notice,pulse}.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `skills/feature-build/SKILL.md`, `rules/feature-spec.md`, `docs/rules/team-playbook.md`. B: `skills/orchestrate/notice.md`, `agents/ci-fixer.md`, `docs/checks.md`.
**Gone or changed**: changed `already linked` (A); changed `no shippable hand-off saved` (A); changed `PR only when the user says` (A)
**Old tests** (searched by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/ship-gates.test.js` | update | linked is not done; missing file is looked up | A |
| `test/ship/risky-approval.test.js`, `test/helpers/{review-hook,guardrails}.js` | update | the approval ships on the local route only | A |
| `test/story/story-facts-by-check.test.js`, `test/story/fact-refact-author.test.js`, `test/codex/codex-collect-lanes.test.js` | update | `built` asks for the ship; Light: a call | A |
| `test/story/agent-pulse.test.js` | update | ends on a result (A); a row names its agent (B) | A, B |
| `test/docs/{switch-part-f,gaps-23-12-texts}.test.js`, `test/unit/workflow-self-fixes.test.js` | update | pr-shipper is for a stopped ship | A |
| `test/story/agents-per-profile.test.js` | update | pr-shipper and ci-fixer per story | B |
| `test/unit/workflow-map.test.js`, `test/story/workflow-map.test.js`, `test/story/next-start.test.js` | update | the event rows; `next` prints calls; several starts | B |

**Lanes**: ship, story, codex, install, unit, docs, merge. **Build items**: 10. **Route**: risky (hooks, process starts, merges).
**In flight**: #1208 (refuse early) brings `can-start` and changes the agent-end hook, the slots, the ship and the orchestrate notice: the build starts after its merge.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Shipping works again and wakes the conversation | 4: computed start; every way to `built`, concerns; watch and `Stop`; texts |
| B | From `built` to the next story, nothing overdue unseen | 4: rows, calls, overdue lines; places, background work; merge start; after the merge |
| C | From the written spec to the builder | 2: the six rows; one run through the whole chain |

One pull request, in this order. A lays the table and `openSteps` with its own rows; each part works alone.

## Alternatives and non-goals

| Angle | Why it lost, or won |
|---|---|
| Tune: refuse the ship in the main conversation | the step is still remembered |
| Drop: the builder ships its own branch | it would ship before its hand-back proves `built` |
| Keep: pr-shipper ships all | the rule held half the time (151 of 306 ships) |
| **Another way: the finished step starts the next** | won; kept alive by the computed start, a test per route and the overdue line |

Non-goal: `asyncRewake` on `Stop`. The hook runner stops a hook after 50 seconds, so it would die in an idle conversation.

## Design probe
Relies on it: Yes: every story's way. When it fails, the commands work by hand.
Uncovered: Writing the spec → Not included
General form: Event, next step, who: one row. Starter, calls and overdue line read the same row.
Wins: Part A takes over most of 300 ships a week.
Cost: One GitHub read a minute while a run is open.
Changeability: A new step or route is one row of the table; the route test and the overdue line cover it.
Loop: an event opens it, the next step at that head closes it, the overdue line at session start and in doctor notices when it stays open.

## Rollout
- No config or state format change; new fact fields are optional, an old fact reads as today.
- The hook entry needs one plugin reload; ships start without it. Undo: revert.

## Contract
- Kept: every command and gate. A step done by hand counts as the same event.
- New: calls and overdue lines; the watch also ends on a result.
- Changed: a feature's pull request opens at `built`; pr-shipper and ci-fixer have a place per story.

## Test plan
Row samples, refusals and races: the side file.
Journey github-route (`test/ship/next-step-github.test.js`):
  1. Built, a new head too → one ship, no agent.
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
Critic 23-12 at 8f7f3ac1, 8 findings, all taken:
- A start hung on one event is lost when that moment skips → value 1: computed, asked again.
- `built` has three more writers, and the text's place was wrong → value 2.
- "Built with concerns" would ship unread → value 3.
- An `asyncRewake` process dies after 50 seconds → value 4: the watch; `asyncRewake` is a non-goal.
- Texts in a later part: two shippers in one folder → the ship's texts are in part A.
- Two sessions get the same call, a role starts twice → values 5 and 6: own session first, second start refused.
- A weekly count of 5 skips speaks too late → value 9: overdue from the first story.
- A run that never comes had no row → the table, value 9.
Not read by the critic yet: values 6, 8 and 10 (background work, after the merge, before the build), added on the owner's word.

## Status
- 23-12: smaller version after the critique, then widened to the whole chain by the owner. Next: the critic reads the added values, then the owner's yes.
- Owner 23-12: reviewers start beside the run; a CHANGES waits for the run's end, red run and findings are one fix round. A feature's pull request opens at `built`. In scope: before the build, after the merge, main red, an agent that looks finished.
- To confirm at the owner's yes: value 7 merges a feature without the word "done" while `autoMerge` is on (the standing rule). The owner's answer of 23-12 to the pull request question was "Yes, merge still waits".
- Build starts after #1208 (refuse early) merged.

<!-- template: spec v4 -->
# A finished step starts the next one (#1256)

Feature: event-driven hand-off. trickster runs the mechanical next step; an agent comes only for judgment.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a branch shipped twice or half edited, a merge that skips a gate, a wake-up storm.
Goal: no story waits because the main conversation forgot the next step.
Who: the main conversation, day and night. Settings: none new.
Notifications: a waiting call (value 5).
Reuse: `autoShip`, `readChecks`, `lastFinished`, `atStart`, `processWarnings`, `queueOf`, `appendRun`, the workflow map.
Not included: steps before `built`; a new agent; calls on the dashboard; other harnesses than Claude Code.

**Root cause.** The next step is remembered, not given. Automatic shipping was built once and died unseen:
- It starts at the approval. With `prGate.ci: github` the pull request is open before the review, so it only skips.
- Last 7 days: 1 started, 74 "already linked", 10 "no shippable hand-off", said only in a story log.

**Others in the same state:**
- A green check releases a held approval: 0 in 7 days, the merge did 80. The end check's `--no-post` never gets there.
- The end of a background command is not noticed: it counts as running for 2 hours.
- Off by this project's config, so meant: `bringIn` (`merge.behindOk`), `story catch-up` (`merge.syncScope`).

## Use cases
- A builder is done and wants the branch shipped, a fix round too → Spec value 2
- A hand-off file is missing and the branch must still ship → Spec value 3
- An automatic step stopped working → Spec value 4
- A red run, a conflict or a due review needs the right agent → Spec value 5
- Is idle, or was compacted, when a run ends → Spec value 6
- An agent "completed" while its own check still runs → Spec value 7
- An approved pull request merges within the owner's switch → Spec value 8
- The base branch turns red after a merge → Spec value 9
- Uses `prGate.ci: local` or Light mode → Spec value 1
- Wants one order for a fix → Spec value 10

## User journeys
First and daily:
- 1. A builder reports built 2. the ship starts, no agent 3. the run is green 4. the main conversation wakes with the reviewer's call. → test: github-route
- 1. Checks run on the PC 2. green and approved 3. the ship starts. → test: local-route
- 1. Approved, `autoMerge` on 2. the merge starts by itself. → test: merge-start
Failure and recovery:
- 1. The run is red, or the base conflicts 2. the call names ci-fixer and the failing test, or pr-shipper and the files. → test: github-route
- 1. A step skips 5 times and starts nothing 2. the session start says so. → test: silent-step
Another person or machine:
- 1. A second or compacted conversation 2. it sees the open calls; a started one is gone. → test: call-once
Leaving and off:
- 1. The conversation closes 2. the waiting process ends; the next one computes the calls anew. → test: wake

## Spec values
1. **One table names every event, its next step and who does it.** New rows in the workflow map; `trickster next`, the starter, the calls and the alarm read them.

| Event | GitHub route | Local route |
|---|---|---|
| Built, end check proven | trickster ships | reviewers |
| Built, a `Part` step still open | builder: next part, or tick it | same |
| Shipped, run green | reviewers | trickster merges |
| Ship stopped | pr-shipper; lanes to approve: the owner | same |
| Run red | ci-fixer | none: the check is the builder's |
| Shipped, checklist, lows or recap line open | main conversation | same |
| CHANGES | builder; after the round cap the owner | same |
| Approved at the head | trickster merges | trickster ships |
| Merge refused | conflict: pr-shipper; else the main conversation | same |
| Base branch red | ci-fixer | none |

   - **Reviewers' turn**: the pushed head is the branch's head, its check is green, a screen change has its picture check. Which reviewers: as today.
   - **Light** (`builders: 0`): the rows of builder, pr-shipper and ci-fixer, and the ship itself, go to the main conversation.
2. **The ship starts at the right event.** `autoShip` moves from the approval to `built` on the GitHub route; on the local route it stays at the approval.
   - It skips for "done" only when a green ship of exactly this head exists; a linked pull request with a new head, or a draft, is shipped again.
   - One start per head; a red ship becomes a call.
   - Today's checks stay: no agent at work on the story, clean worktree, right branch, ship queue.
   - A test for each value of `prGate.ci`: every automatic step's trigger comes before the event that makes it "done".
3. **A missing hand-off is looked up.** The reader wants the file of `trickster story handoff write`; 14 of 77 stories built this week have none, Codex builds among them. Then: branch from the `built` fact, worktree from `git worktree list`, body from the story's PR body file. Still incomplete: a call.
4. **No automatic step skips silently.** Each start, skip (with a fixed reason) and "done" of a `trickster` row is one row in the run log, kind `auto`.
   - Alarm: 7 days with nothing started and at least 5 skips, or 5 events with no row at all. `Process: automatic shipping: 0 started, 41 skipped (pull request already open) in 7 days: its trigger comes too late. File it: trickster story idea "…" --gap`.
   - Shown at the session start (`processWarnings`), in `trickster doctor` and to the retro. "Done", and a step the config turns off, never count as a skip.
5. **A call is computed, never stored.** `#12 (Title): run red, PR #34. Start trickster:ci-fixer: "Job card on story #12, branch b. PR 34, failing: <test>"`.
   - It comes from facts, run log and GitHub's checks: never lost, never stale. It ends when the role starts at that head or the head moves.
   - Shown only when the start would pass (`can-start`, the reviewer's gate, a free place).
   - Only "shown to session X" is stored. Shown again after a compaction, at a session start, and once after the profile's `quietMinutes`; `trickster next` always prints it.
   - GitHub's text (test names) is cleaned and cut at 200 characters: data, never a command.
6. **The end of a step wakes the main conversation.** A `Stop` hook with `asyncRewake` starts one waiting process per session. It reads the state every 15 s and GitHub once a minute, only while a story is in flight; on a new call it exits with code 2, which wakes an idle conversation.
   - Self-renewing: each turn ends with `Stop`, which starts it again. It ends with the conversation or with nothing in flight.
   - First build item: one real run on Windows, plugin installed. If it does not wake: `trickster agents --watch` also ends on a call; the main conversation starts it, and `Stop` asks for it once when none runs.
   - In part A the ship's result comes with the next tool use, over the queue a queued merge uses today.
7. **An agent is finished when its own background work is.** The hook notes who started a background command and compares with `background_tasks` at the stop. Still running: no next step, and a start in that worktree is refused: `the last builder's "npm test" still runs (4 min)`. 2 hours at most, as today.
8. **The merge starts by itself only where `--auto` may.** It is `trickster merge <pr> --auto`, with every gate of today, marked as asked by an agent.
   - Switch off, risky by day, config or workflow change: refused as today, the refusal is the call. Risky at night and Away: a call, only the main conversation may merge there.
   - What the merge will ask for (checklist, lows) and a missing recap line are said right after the ship, not after the run.
9. **A red base is seen.** While stories are in flight the waiting process reads the newest finished required run of the base; red: a ci-fixer call for a new fix branch, once per commit. Not when a fix for that commit is open.
10. **One order for a fix**, one line in the team playbook instead of three: "**Fix order**: root cause with what was read (rule `playbook-loop`), then three angles (Local optimum), then its home: a product gap is fixed in this session on its own branch; anything else new is one line on its story." A `--gap` idea is the receipt of a gap, not its parking place.

## Touches
**Files and callers**: `scripts/ship/{auto-ship,merge,ship}.js`, `scripts/hooks/{agent-gates,agents-status,agents-status-recover,review-settle,welcome,checkpoint}.js`, `scripts/lanes/check.js`, `scripts/story/{workflow-map,workflow-lines,next,orchestrate,agent-pulse,agents-cli}.js`, `scripts/checks/doctor.js`, `hooks/{hooks.json,pinned.js,stub-parts.js}`. New: `scripts/story/{workflow-map-events,auto-steps,ready-calls}.js`, `scripts/hooks/call-wait.js`.
**Texts**: `skills/orchestrate/{notice,pulse}.md`, `skills/ship-a-branch/SKILL.md`, `agents/{pr-shipper,ci-fixer}.md`, `docs/checks.md`, `docs/rules/team-playbook.md`.
**Gone or changed**: changed `already linked` (A); changed `no shippable hand-off saved` (A); changed `beside the check` for reviewers (C); changed `pr-shipper` ships every branch (D)
**Old tests** (searched by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/ship-gates.test.js` | update | linked at the same head is done, a new head ships; missing file is looked up | A |
| `test/ship/risky-approval.test.js`, `test/helpers/review-hook.js`, `test/helpers/guardrails.js` | update | the approval ships on the local route only | A |
| `test/lib/own-temp-background.test.js`, `test/story/{guardrails-threats,verdict-command}.test.js`, `test/unit/review-once-consumers.test.js` | keep | same refusals | A |
| `test/unit/workflow-map.test.js`, `test/story/workflow-map.test.js` | update | the event rows; `next` prints the call | A, C |
| `test/install/fast-hooks-count.test.js` | update | one more `Stop` hook | C |
| `test/story/agent-pulse.test.js` | update | a background row names its agent | C |
| `test/docs/faster-stories-rules.test.js` | update | reviewers after the green run | C |
| `test/unit/workflow-self-fixes.test.js`, `test/docs/{switch-part-f,gaps-23-12-texts}.test.js` | update | pr-shipper is for judgment | D |

**Lanes**: ship, story, install, unit, docs, merge. **Build items**: 16. **Route**: risky (hooks, process starts, merges).
**In flight**: #1208 (refuse early) changes the ship, the shell gates and the agent hand-back and brings `can-start`: the build starts after its merge. The roles story changes the same texts: part D builds on them.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The ship starts at the right event, on both routes | 4 |
| B | No automatic step skips silently | 3 |
| C | Calls, the wake-up, agents still at work | 6 |
| D | The merge starts, the red base, the texts | 3 |

One pull request each. A alone: nobody runs or remembers a clean ship any more, fix rounds too.

## Alternatives and non-goals

| Angle | Why it lost, or won |
|---|---|
| Tune: refuse the ship in the main conversation | the step is still remembered; one more refusal |
| Drop: the builder ships its own branch | it would ship before its hand-back proves `built`, and its large context would wait for GitHub |
| Keep: pr-shipper ships all | the rule held half the time (151 of 306 ships); 43 minutes and 1.9 M tokens a run, mostly waiting |
| **Another way: the finished step starts the next** | won. Built once, it died at the change of route: hence the table, the test per route and the alarm |

Way back to the main conversation:
- A log file (today): nobody reads it.
- One background command: wakes, but must be started again each time. The fallback.
- `Stop` hook with `asyncRewake`: documented to wake an idle session, renews itself. Taken.

## Design probe
Relies on it: Yes: ship, review and merge of every story. When it fails, the commands work by hand.
Uncovered: Steps before `built` are still remembered → Not included
General form: Event, next step, who: one row. Starter, call, `trickster next` and alarm read the same row.
Wins: Part A alone takes over most of about 300 ships a week.
Cost: No new agent; one waiting process per session, one GitHub read a minute while stories are in flight.
Changeability: A new step or route is one row of the event table; the route test and the alarm cover it.
Loop: an event opens it, the next start at that head closes it, the call shown again and the alarm at session start notice when it stays open.

## Rollout
- No config or state format change. An older copy ignores the `auto` rows.
- The hook entry needs one plugin reload; before it, calls come at session start. Undo: revert the part.

## Contract
- Kept: `trickster ship`, `merge`, `--auto`, every gate and refusal.
- New: `auto` rows in the run log; the call and alarm lines, also in `trickster next` and doctor.
- Changed: reviewers start after the green run. A ship by hand counts as the same event.

## Test plan
Journey github-route (`test/ship/next-step-github.test.js`):
  1. Built is recorded → one ship starts, no agent; a second `built` at a new head ships again; at the same head it is "done".
  2. The run is green → the reviewers' call; red → ci-fixer with PR and test; a conflict → pr-shipper with the files.
  3. Refused: dirty worktree, an agent at work, an open part → no ship, one `auto` row with its reason, one call.
  4. Race: two `built` in the same second → one ship.
  5. No saved hand-off → branch, worktree and body are found; no body → a call.
Journey local-route (`test/ship/next-step-local.test.js`):
  1. Built → the reviewers' call and no ship; approved on green → one ship. Light: the calls name the main conversation.
Journey merge-start (`test/merge/next-step-merge.test.js`):
  1. Approved, switch on → `merge --auto` runs once; an open checklist line is told at the ship.
  2. Refused: switch off, risky, config change, Away → nothing merged, the refusal is the call.
  3. The base is red → one ci-fixer call per commit; none while its fix is open.
Journey silent-step (`test/story/silent-step.test.js`):
  1. 5 skips and no start → the line at session start, in doctor and in the retro; 4 skips, one start, or 5 "done" → silent.
  2. 5 events without any row → the line; a step turned off by the config → silent.
Journey call-once (`test/story/ready-calls.test.js`):
  1. A new call → shown once; again after a compaction and once after `quietMinutes`; gone when the role starts.
  2. No free place → not shown until one frees; a test name with control characters → cleaned.
Journey wake (`test/install/call-wait.test.js`):
  1. A call appears → exit 2 with the call; a second process for the session ends at once.
  2. Cleanup: the parent is gone or nothing is in flight → the process ends.
  3. An agent stops while its own command runs → no next step, a start there is refused; the command ends → the step goes on.
Real run (C): Windows, installed plugin, idle: a run ends, the conversation wakes.
Rules (unit tests): for each `prGate.ci`, each automatic row's trigger comes before its "done" event; each role, command and event of a row exists.
Test files: the six above and `test/unit/workflow-map-events.test.js`

## Critique
Not read yet.

## Status
- 23-12: draft. Next: critic, then the Q&A.
- Not checked: that `asyncRewake` on `Stop` wakes the desktop app's conversation, from which Claude Code version on, and what an older version does with the entry.
- Not checked: whether `background_tasks` lists a command that a subagent started.
- Open for the owner:
  1. Does trickster start the merge itself while `autoMerge` is on? Recommended: yes.
  2. Reviewers after the green run (this repository's playbook) or beside it (the skill today)? Recommended: after.
  3. Is value 10 the wording that stays? Recommended: yes.
  4. Red base: start ci-fixer by itself, or only tell? Recommended: start it.

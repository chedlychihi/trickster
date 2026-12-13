<!-- template: spec -->
# Feature spec: a planner step in orchestrate (story #87)

Feature: the planner, one step of skill `orchestrate`. From every open story on the list it proposes the session's
  goal, an ordered path to it, the work that can run in parallel right now and what is parked off the goal. The user
  confirms it with one question; on OK it becomes the batch and the Next order.
Goal: a session stays on its goal. The owner sees an ordered path with concrete reasons, not a flat list; parallel
  work is used (the owner specs story N+1 while agents build N and a test-writer writes N+2's tests); work that does
  not serve the goal is parked out loud instead of drifting in. Extends `docs/specs/session-goal.md`, which names the
  goal but leaves its plan to the orchestrator's judgment.
Who: the owner and every collaborator running orchestrate on their own checkout; the dashboard's reader; a fresh
  session that resumes the batch.
Flow:
  1. The planner runs on its own at session start (inside the one start question of `skills/orchestrate/SKILL.md`
     step 3, not a second question), when a new idea arrives (an Inbox item the user wants now) and when a blocker
     arrives (a needs-you line of kind `blocker`, or a story put on hold). It also runs by hand: the user says
     "replan", or skill `checkup` offers it. It never runs after a merge on its own; the notice line only says the
     path moved on.
  2. Input: every open story (not Done, Inbox or on hold), its stage, its `after` links (waits-for), its estimate
     (`trickster story estimate <id>`), its needs-you line, the current batch and goal, the user's Next order.
  3. `trickster story plan --path` (new) prints the computed part: the ranked path with each story's estimate and what
     it unblocks, the parallel lanes for now, and the parked stories (computed, see Parked). The orchestrator adds
     the goal and a one-line reason per parked story (the judgment part); the command never writes.
  4. The orchestrator shows the plan in chat, in this order:
     - Goal: one line.
     - Path: the ordered stories, each "#id (short name) · <estimate> min · unblocks #a, #b" (or "every ship" for a
       story that blocks shipping, see Ranking).
     - Parallel now: up to 3 lines, one per role: you (spec Q&A, look, merge), agents (build, ship), test-writer
       (failing tests for an agreed spec). Each names one story of the path.
     - Parked: every story `offPath` returns, "#id (short name): <one-line reason>". Never silent.
     - Postponed: every carried-over story (see Carried over), its own line, wherever it sits.
  5. No question of its own: the plan is the board sweep's Path question (docs/specs/board-sweep.md, #283).
  6. On OK: only `trickster story batch set <name> <ids…> --goal "<goal>"`, the path's ids in order; the order of
     `batch.ids` is the path (to confirm. Recommended: no `story set --next`, which advances the stage
     (`stories.js:186`), no `story move --before`, which refuses cross-group moves (`stories.js:244`), no new
     `--order`). `batch set` takes only `--goal`, as the code does; the `--plan` of `docs/specs/session-goal.md` was
     never built and should be dropped from that spec. Parked stories keep their stage; nothing is resolved or dropped.
  7. A fresh session reads the batch (`story orchestrate` batch line): it resumes the path without planning again,
     unless the hand-off or a blocker says otherwise.
Ranking (pure, in `scripts/story/planner.js`):
  1. Unblocks most first: the count of open stories whose `after` names it (to confirm. Recommended: direct waits
     only, as the dashboard's needs-you `unblocks` in `board.js:27`, no chains). A story that blocks every ship (a
     red base branch, a broken check, a gate's own bug) ranks above all (to confirm. Recommended: tag `ship-blocker`
     through the existing `story set <id> --tag`; no new field).
  2. Foundations first: a story that makes later stories faster, cheaper or live ("leverage": the dev and release
     flow, workflow speed, checks, review quality) ranks above feature work, after only the ship blockers. On 26-11
     such work was postponed across hand-offs while features went first, though each would have sped up every next
     story (a dev channel running main instead of waiting for a release, a light path for small fixes, compare
     first, check diagnostics). Among leverage stories, rules 1, 3, 4 and 5 order them. How leverage is known (to
     confirm. Recommended: a `leverage` tag, set with `story set <id> --tag` when the story is triaged or planned;
     the orchestrator proposes it in the triage question for a story under a workflow or tooling main story, the
     user confirms; no main-story rule in code, since main stories are each project's own).
  3. Then in progress (Spec to Waiting merge) before Todo, as the Priorities rule of the skill already says.
  4. Then the owner's order: the Next order (`order`, then id).
  5. Ties: smallest estimate first.
  A story whose `after` names an open story is never placed before it.
Carried over: a story that was named in a session hand-off's plan or Next and has not started across N hand-offs
  (to confirm. Recommended: N = 2) gets its own line in the plan, under Parked or on the path, never dropped:
  "#id (short name): postponed N times: speeds up <stories>" (the stories that wait on it, or "every next story" for
  a `leverage` story). The owner decides it out loud: on the path, or parked with a reason. Where the count comes
  from (to confirm. Recommended: the session hand-off's history, `<state>/handoffs/session.json`, which already keeps
  the last 20 hand-offs with their `at` (`scripts/story/handoffs.js`): a hand-off counts for a story when its text
  names "#id" and the story has no start fact (`agent-started` or a stage move past Todo) after that hand-off's `at`.
  No new state; a batch history would need a new field and a migration step).
Parallel now (to confirm, the owner named the roles, not the rule. Recommended: as drafted, one story per lane, the
  agents' lane uses `notice.md`'s slots): the user's lane takes the first path story that
  waits on a spec Q&A, a look or a merge; the agents' lane the first path story with agreed spec and tests
  (`tests-written` fact) and no running agent, up to the mode's slots (`notice.md`); the test-writer's lane the first
  path story with an agreed spec and no `tests-written` fact. A story is in one lane only.
Parked (to confirm. Recommended: computed as below; the path holds at most 6, no setting, as `SKILL.md:34` says 3-6):
  a story is parked when it is not on the path and blocks no path story. The code computes it; the orchestrator writes
  only its one-line reason. Parked is shown, not stored: no new stage or field.
Who can do what: only the user confirms or changes the plan; agents never run the planner or `batch set`. Away keeps
  the confirmed plan and never replans (a blocker in Away becomes a needs-you line, as today).
Created / changed: the batch record (`name`, `goal`, `ids` in path order, `at`); no new file and no new state format
  (to confirm. Recommended: no new batch fields, so no step in `scripts/lib/migrations.js`).
Ends / cleanup: a new `batch set` replaces the plan; `batch clear` at Batch done removes it.
Settings: none new (the path size is fixed at 6, see Parked).
Notifications: none; the chat, the dashboard head and the batch line show it.
Shows in:
  - chat: step 4;
  - the dashboard head: the "Next 2 hours" `<details data-plan>` of `scripts/dashboard/board-head.js` becomes
    "Plan": the goal, the next 3 path stories with their estimates, the parallel lanes, the parked count (the list
    behind it). With no batch it reads "No plan yet: say replan" (to confirm. Recommended: this text, and the "The
    next 2 hours" card of `scripts/dashboard/lists.js:37` replaced by the same Plan data);
  - the story list: the batch with its goal (`batch show`, `batch line`), which a fresh session resumes.

## What is new code, what is a rule change

New code:
  - `scripts/story/planner.js`: pure `rankPath(list, ctx)`, `parallelNow(path, list, facts, slots)`,
    `offPath(list, path)` (not `leftOut`: that name exists in `scripts/story/orchestrate.js:28` with another
    meaning); reuses `storyEstimate` and `place` (`estimates.js`) and `after` (`links.js`).
  - `trickster story plan --path` in `scripts/story/cli-more.js` next to `plan <minutes>`, printing the parts above.
  - `scripts/dashboard/board-head.js`: the Plan line from the batch and `planner.js` instead of `plan(…, 120)`.
Rule changes (Markdown only):
  - `skills/orchestrate/SKILL.md` step 3: the start question shows the planner's output (goal, path, parallel,
    parked) instead of "3-6 jobs from the ranked list"; the Priorities section points to the ranking.
  - a new detail file `skills/orchestrate/plan.md` (read at the step that names it, as `notice.md`): when to run,
    the output format, the one question, what OK writes, the parked rule.
  - `skills/orchestrate/list.md` triage: an accepted idea the user wants now → replan; else Inbox, no replan.
  - `skills/orchestrate/notice.md`: a blocker in a report → replan; a merge → no replan, the goal line only.
  - `skills/checkup/SKILL.md`: the answer ends with "Say replan to plan again"; the **Next** section reads the path
    when a batch exists.
  - `skills/session-end`: the hand-off names the plan's goal and the path left.

## Comparable tools

- Linear: cycles hold a fixed set of issues for a time box; priority (urgent to low) and manual order inside it;
  blocking relations shown but not used to rank. The planner takes the time box from the session and adds the ranking.
- Critical-path scheduling (CPM): the longest chain of dependencies sets the order; work off it can slip. "Unblocks
  most first" is a cheap stand-in for this on a small list.
- WSJF (SAFe): cost of delay divided by job size; "smallest estimate on ties" is its size half, without a value score
  (to confirm. Recommended: no value field; WSJF's size half only).

Touches: `scripts/story/planner.js` (new), `scripts/story/cli-more.js`, `scripts/dashboard/board-head.js`,
  `scripts/dashboard/lists.js`; skills `orchestrate` (`SKILL.md`, new `plan.md`, `list.md`, `notice.md`), `checkup`,
  `session-end`; `README.md`; `docs/specs/trickster.md` Status.
Reuse: `trickster story batch set … --goal` and `batchLine` (`cli-cards.js`, `orchestrate.js`); `storyEstimate`,
  `place`, `freshLanes`, `plan` (`estimates.js`); `parseAfter` and the `after` links (`links.js`); the needs-you
  `unblocks` count (`scripts/dashboard/board.js`); the Next order, read only (`order` in
  `scripts/dashboard/filters.js`); `story set --tag` for `ship-blocker`; the question tool; the goal line and the
  new-stories cap of `session-goal.md`; `readSession` and the hand-off history (`scripts/story/handoffs.js`) for the
  postponed count; skill `reuse-first` before `planner.js`.
Not included: a planner agent; a value or priority field; replanning after merges; planning across clones; a Gantt
  view; changing estimates (#87 reads them as they are).
Open questions: the (to confirm) items above.

## Spec values

- Unblocks: open stories only, direct waits only; a cycle in `after` is reported, never looped.
- Ship blocker: tag `ship-blocker`. Leverage: tag `leverage`.
- Postponed: N = 2 hand-offs without a start fact; at most the last 20 hand-offs are read.
- Estimate: `storyEstimate(item).total` in minutes; "few runs" shown as today.
- Path size: at most 6; the next 3 on the dashboard.
- Empty list: "Nothing open: add a story or pick from the Inbox".

## Test plan

Rules (unit, `test/planner.test.js`, pure, fake list and facts):
  - a story that 2 others wait on ranks before one that 1 waits on; a `ship-blocker` tag ranks first;
  - (changed by #855, [track-criteria](track-criteria.md)) a story in progress ranks before one others wait on, and that before a `leverage` story, which counts only for a story without a gain; a leverage story still never precedes a story its `after` names;
  - carried over: a story named in 2 hand-offs of the history with no start fact after them has the line "postponed
    2 times: speeds up #a, #b"; named once, or started after the second, no line; the line names the stories that
    wait on it, "every next story" for a `leverage` one; a hand-off history missing or unreadable → no line, no throw;
  - same unblocks: in progress before Todo; then Next order; then smaller estimate;
  - a story never precedes a story its `after` names; an `after` cycle is reported;
  - parallel: one story per lane, a story in one lane only; the agents' lane respects the slot count;
  - `offPath`: every open story not on the path and blocking no path story appears once; Done, Inbox, on-hold never.
Journey (`test/journeys/planner.test.js`): a temp repo (spaces and non-ASCII letters in its path) with 6 stories
  and 2 waits-for links → `trickster story plan --path` prints path, estimates, unblocks, parallel and parked in
  that order; `batch set` with the path → `batch show` and `batch line` give the goal and the ids in order. With a
  `leverage` tag on a Todo story, it prints below a feature story that unblocks more (since #855); after two `story handoff`
  saves naming an unstarted story, the output has its "postponed 2 times" line.
Dashboard (tests that change: `test/dashboard-part3.test.js`'s head check of `data-plan` / "Next 2 hours", and the
  check of the "The next 2 hours" card of `scripts/dashboard/lists.js:37`): with a batch, the head and the card show
  "Plan", the goal, 3 path stories, parallel and the parked count, all escaped; without a batch, "No plan yet: say
  replan"; no "Next 2 hours" left.
Skills (`test/story-management-skills.test.js` pattern): `orchestrate/SKILL.md` step 3 names `plan.md`; `plan.md`
  holds the four parts and the postponed line, one question, the OK writes; `list.md` triage proposes the
  `leverage` tag; `checkup` names replan; `notice.md` says a merge does not
  replan.
The real run: through Claude Code in this repository, from the tag: session start shows the plan and one question,
  OK writes the batch; "replan" after a new idea; the dashboard head shows the Plan; `/clear`, then orchestrate
  resumes the path.

## Status

Spec agreed 27-11 (297f5c8). Built: `scripts/story/planner.js`, `trickster story plan --path`, the dashboard's Plan
(head and Today), skill `orchestrate` `plan.md` and the rule changes above; the real run is left.
Tests first: the branch's test commit ("Tests first: #87 planner (failing)"), 28 failing: test/planner.test.js (16),
test/journeys/planner.test.js (4), test/planner-dashboard.test.js (3), test/planner-skills.test.js (5).
#283 (28-11): Flow 5's own question is retired into the board sweep's Path question (`docs/specs/board-sweep.md`).
#326 (28-11): the path reads each story's spec and card (Depends on, Clashes, merged, in progress): see
`docs/specs/spec-aware-planner.md`.

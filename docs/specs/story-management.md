<!-- template: spec -->
# Feature spec: story management that never loses work (areas, stories, tasks, a log, resolutions)

Feature: the story list gets one job per thing. An area holds a theme, its stories are deliverables, a story's tasks
  are its to-dos, decisions and reports go to its log, and ideas go to the Inbox. Every story, task and Inbox item ends
  with a reason. Nothing is a step any more.
Goal: managing a project with trickster is calm and nothing gets lost. On 25-11 the list held 223 open steps on 26
  open stories (#22: 43, #31: 40), and 21 finished stories still held 142 open steps. Steps mixed ideas, decisions,
  agent reports and to-dos, so an idea attached to a story was later neither built nor dropped, only forgotten.
Who: the owner and every collaborator, in chat (orchestrate, triage), by command (`trickster story …`) and on the
  dashboard Board.
Flow:
  1. Something new (the user's idea, a review's "later", an agent's finding, a GitHub issue) → always an Inbox item,
     never a step. An Inbox item leaves by one of four exits (Linear's triage):
     a. accept: a new story in an area, or a task on an open story when it fits that story's "Done when";
     b. duplicate of #n: its text joins #n's log, the item closes as `duplicate`;
     c. decline: closes as `wont-do` with the user's reason;
     d. snooze: until a date, or until #n changes; it comes back to the Inbox then.
  2. A story is born with "Done when" (its acceptance criteria, 1-5 lines). A task outside "Done when" is refused and
     offered as an Inbox item (scope creep stops here).
  3. While a story runs: tasks are ticked; decisions ("Decided: …", "Owner 25-11: …") and agent reports go to its log
     with a kind, never into the task list.
  4. A story closes only with a resolution, and only when each open task has one: `done` (with its PR), `moved` to #n,
     `duplicate` of #n, `wont-do` (reason), `parked` (until a date). A task's resolution follows the same set.
  5. Stale: an Inbox item, a parked item or a snoozed item untouched for `stories.staleDays` (14) shows at session start
     and on the Board's Inbox strip: keep, snooze, merge or drop. Nothing closes on its own.
  6. Caps stay (5 areas, 3 open stories per area, one level) and are shown as counts ("3/3 open"). A new story for a
     full area is an Inbox item queued for that area, offered when a slot frees.
  7. Migration (one time, `trickster update`): every existing step is sorted, never deleted (Spec values). What the
     sort can't place goes to the Inbox; triage asks about it in rounds of 4 (question tool).
Who can do what: only the user declines, drops, resolves `wont-do` or picks an exit for their own idea; an agent may
  add Inbox items, tick its own tasks and write log entries; the orchestrator proposes exits and resolutions, the user
  confirms (Away: proposals become "later:" log entries).
Created / changed: `stories.json` items gain `area`, `doneWhen`, `tasks`, `log`, `resolution`; Inbox items gain
  `exit`, `snoozeUntil`; a migration step in `scripts/lib/migrations.js`; facts `resolved`, `triaged`, `snoozed`.
Ends / cleanup: a resolved item stays readable (its trail: where it went, by whom, when); Done stories fold on the
  Board after 7 days; nothing is ever deleted by the system.
Settings: `stories.staleDays` (14), `stories.caps` (`{ areas: 5, openPerArea: 3 }`, today's values),
  `stories.doneWhenMax` (5).
Notifications: none; session start and the Board are the report.
Touches: `scripts/story/stories.js`, `facts.js`, `cli.js` (new verbs below), `print.js`, `orchestrate.js` (the stale
  and Inbox lines), `restore.js`, `scripts/lib/migrations.js`, `scripts/lib/config.js`; skills `triage`,
  `orchestrate` (`list.md`, `notice.md`), `session-end`; agents' report rule (reports go to the log); the dashboard
  Board (`scripts/dashboard/board.js`: swimlanes, the Inbox strip, the resolved trail; built in #74 (Dashboard part 3))
  and the story panel (tasks, log, resolution: #75 (Dashboard part 4)); `README.md`; `docs/specs/trickster.md`.
Reuse: the facts that move stages; `story merge` (becomes the duplicate exit); the caps check that refused #31's fourth
  sub-story; `orchestrate.js` findings for the stale lines; the question tool's rounds for triage.
Not included: more than one level (sub-tasks of tasks); time tracking; story points; per-person assignment beyond the
  agent field; an automatic close of anything; GitHub issue sync beyond today's intake.
Open questions: none (owner Q&A 25-11, 2 rounds).

## Comparable tools

Read 25-11 (`docs/references/jira.md`, `linear.md`, `github-issues.md`):
- Jira: a resolution apart from the status (done, won't do, duplicate) [MEM]; a sub-task is a leaf [DOC]; epic
  progress as done of total children; swimlanes per epic [MEM]. Taken: resolutions, one level, area progress, lanes.
- Linear: a triage inbox with four exits (accept, decline with reason, duplicate merges its notes, snooze) [DOC]; stale
  items auto-closed with notice [DOC]. Taken: the four exits and the merge of notes; the stale rule surfaces instead of
  closing (owner).
- GitHub Issues: closing keywords close an issue only on merge to the default branch [DOC]; group by parent with a
  count; advisory column limits [DOC]; close reasons [MEM]. Taken: `done` only with a merged PR, the WIP hint.

## Spec values

- Item kinds: `area` (a main story), `story` (a sub-story, or a story without area only during migration), `inbox`.
- `doneWhen`: 1 to `stories.doneWhenMax` lines, each at most 160 characters, set at `story add` (`--done-when "a; b"`)
  or in its spec Q&A. A story without "Done when" can't leave Todo.
- `tasks: [{ id, text, done, resolution? }]`; a task is added with `story task <id> "<text>"`; refused with
  `Outside "Done when" of #<id>: add it to the Inbox (trickster story idea "<text>") or edit Done when.` when the
  orchestrator or the user marks it outside (the CLI asks `--in-scope` to confirm it fits).
- `log: [{ at, by, kind: decision | report | note | moved-in, text }]`; `story log <id> --kind decision "<text>"`.
- `resolution: { kind: done | moved | duplicate | wont-do | parked, to?: <id>, pr?: <n>, reason?: <text>,
  until?: YYYY-MM-DD, by, at }`. `done` needs a merged PR (the merge fact) or `--no-pr` with a reason (docs or
  research only). `wont-do` needs a reason of at most 200 characters.
- Close: `story resolve <id> <kind> [--to n] [--reason "…"] [--until date]`; refused while a task is open, naming each
  one: `#<id> has open tasks: 3 (…). Resolve each: trickster story resolve <id>.<task> <kind>`.
- Inbox: `story idea "<text>" [--area <id>]` adds one; `story triage <id> accept --area <a> | accept --story <s> |
  duplicate <n> | decline --reason "…" | snooze --until <date> | --until-change <n>`.
- Stale: untouched for `staleDays` = no fact, task or log entry in that time. Session start prints at most 5, oldest
  first: `Stale: #<id> <title> (<n> days): keep / snooze / merge / drop`.
- Migration sort, per open step, first match wins (case-insensitive): starts with `Decided`, `Owner`, `SPEC`, `Spec
  Q&A` → log `decision`; starts with an agent role name followed by `:` (`builder:`, `test-writer:`, …), `auto:`,
  `Codex` → log `report`; starts with `morning:`, `later:`, `Queued`, `Parked` → Inbox item linked to the story;
  everything else on an open story → task; everything else on a Done story → Inbox item ("from Done #<id>"). Each
  moved step keeps its date and author; the step list is removed only after the sort wrote every entry.
- Board (dashboard): a swimlane per area, its stories as cards across the stage columns, the lane head with "done of
  total" and "3/3 open"; an Inbox strip (count, stale items first, each with the four exits); a resolved trail on each
  closed card ("done in PR #n", "moved to #n", "duplicate of #n", "won't do: <reason>"); an advisory WIP hint per column
  (`dashboard.wip`, off by default, highlighted when exceeded, never blocking).

## Test plan

Journey (`test/story-management.test.js`, temp project): an idea → Inbox; accept as a task on a story whose Done when
  fits; a second idea outside Done when → refused, offered to the Inbox; a duplicate exit puts its text in #n's log;
  close #n with an open task → refused naming it; resolve the task `moved` to #m, then close #n `done` with its PR;
  the resolved trail reads back; a snoozed item returns on its date.
Migration (`test/story-migration.test.js`): a fixture list with each step kind (decision, report, morning:, Queued,
  a to-do, a step on a Done story) → each lands where the sort says, dates and authors kept, nothing dropped; running
  the migration twice changes nothing.
Rules (unit): the four exits; resolution kinds and their required fields; the stale clock (facts, tasks and log count
  as touches); the caps as counts and the queued Inbox item; the config keys and defaults; Away turns a proposal into a
  "later:" log entry.
Dashboard (in #74 and #75's own test plans): the swimlanes, the Inbox strip, the trail, the WIP hint.
Test files: `test/story-management.test.js`, `test/story-migration.test.js`
The real run: `trickster update` on this repo (the 223 + 142 steps), then one triage session through Claude Code;
  then a day's work with the new verbs; check nothing from the old list is missing.

## Status

Specced 25-11 with the owner (2 Q&A rounds, references Jira, Linear, GitHub Issues). Not built: spec review, then
tests first. The Board and panel parts are built in #74 (Dashboard part 3) and #75 (Dashboard part 4). Part of area
#22 (Orchestrate & stories); the config keys of the references wait for the v0.1.4 pin.

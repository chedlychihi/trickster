<!-- template: spec -->
# Feature spec: story management that never loses work (areas, milestones, stories, tasks, a log, resolutions)

Feature: the story list gives each thing one job. A project's own areas (themes) hold its stories; a milestone groups
  stories for a release; a story has "Done when", tasks and a log; ideas live in the Inbox; every story, task and
  Inbox item ends with a reason. Steps go away.
Goal: managing a project with trickster is calm and nothing gets lost. On 25-11 this repo's list held 369 open steps
  (223 on open stories, #22 alone 43) and 21 finished stories still held 142 open steps. Steps mixed ideas, decisions,
  agent reports and to-dos, so an idea attached to a story was later neither built nor dropped, only forgotten.
Who: the owner and every collaborator, in chat (orchestrate, triage), by command (`trickster story â€¦`, `trickster
  area â€¦`) and on the dashboard.
Flow:
  1. Areas are the project's own: the product ships none. At setup, and at the migration, trickster proposes 3-7 areas
     from the repo's folders and the existing main stories; the user confirms or renames them in one question. Any
     time later the user adds, renames, merges or retires an area (by chat or `trickster area â€¦`); after an add or a
     rename the orchestrator offers a re-triage: it proposes which stories move into the new area, 4 per question,
     the user confirms each.
  2. Something new (the user's idea, a review's "later", an agent's finding, a GitHub issue) â†’ always an Inbox item,
     never a task. It leaves by one of four exits (Linear's triage):
     a. accept: a new story in an area, or a task on an open story whose "Done when" it fits;
     b. duplicate of #n: its text joins #n's log (kind `moved-in`), the item resolves `duplicate`;
     c. decline: resolves `wont-do` with the user's reason;
     d. snooze: until a date, or until #n has a new fact; then it is back in the Inbox.
  3. A story is born with "Done when" (1-5 lines). The orchestrator checks a new task against it; a task outside is
     offered as an Inbox item instead (scope creep stops here). A story without "Done when" can't leave Todo.
  4. While a story runs: tasks are ticked; decisions and agent reports go to its log, never into its tasks.
  5. A story closes only with a resolution, and only when each open task has one: `done` (its merged PR), `moved` to
     #n, `duplicate` of #n, `wont-do` (reason), `parked` (open, on hold until a date, then back in the Inbox).
  6. Stale: an Inbox, parked or snoozed item untouched for `stories.staleDays` shows at session start and in the
     Board's Inbox strip: keep, snooze, merge or drop. Nothing closes on its own.
  7. Caps are settings, shown as counts ("3/3 open"); a story for a full area is an Inbox item queued for it.
  8. Migration (one time, `trickster update`): every step is sorted and nothing is deleted (Spec values).
Who can do what: the user confirms areas, re-triage moves, declines, drops and `wont-do`. An agent may add Inbox
  items, tick tasks of its own story and write log entries; its decline, drop or `wont-do` is recorded as a proposal
  (a `later` log entry), through the same gate that keeps agents from deciding gated facts (`typedSet`,
  `TRICKSTER_AGENT`). In Away every proposal is a `later` entry.
Created / changed: `stories.json` FORMAT 2 (fields below); config `stories.*`, `dashboard.wip`; facts `resolved`,
  `triaged`, `area-*`; a migration step.
Ends / cleanup: a resolved item stays readable with its trail; Done stories fold on the Board after 7 days; the
  system never deletes an item.
Settings: `stories.staleDays` (14), `stories.caps.areas` (7), `stories.caps.openPerArea` (5, owner 25-11; today's
  `MAX_OPEN_SUBS` in `links.js` is 3), `stories.doneWhenMax` (5), `dashboard.wip` (a map stage â†’ number; absent = off).
Notifications: none; session start and the Board are the report.
Touches: see "PR split"; README and `docs/specs/trickster.md` in each PR.
Reuse: the facts that move stages; `story task` / `tick` / `untick` (cli.js:109, kept); `story merge` and its
  `merged-into` fact and carry list (extras.js:101) as the duplicate exit; the caps check; the `typedSet` gate;
  `orchestrate.js` findings; `needsYou` and `awayPlan` minutes; the question tool's rounds.
Not included: tasks under tasks; time tracking; story points; assignment beyond the agent field; any automatic close;
  GitHub issue sync beyond today's intake; the Board and panel (built in #74 (Dashboard part 3) and #75 (Dashboard
  part 4) from this spec's Board values).
Open questions: none (owner Q&A 25-11, 4 rounds; spec review 25-11 applied).

## Comparable tools

Read 25-11 (`docs/references/jira.md`, `linear.md`, `github-issues.md`):
- Jira: a resolution apart from the status [MEM]; a sub-task is a leaf [DOC]; fix version as a release dimension,
  epic progress, swimlanes per epic [MEM]. Taken: resolutions, one level, milestones, area progress and lanes.
- Linear: a triage inbox with four exits, a duplicate merges its notes, snooze [DOC]; stale items auto-closed [DOC].
  Taken: the four exits; stale items surface instead of closing (owner).
- GitHub Issues: an issue closes only on merge to the default branch [DOC]; group by parent with a count, advisory
  column limits [DOC]. Taken: `done` from the merge fact, the WIP hint.

## Spec values

- Fields (FORMAT 2): `level: "area" | "story"` (new; `kind` stays Feature/Fix/Docs); `area: <id>` on a story;
  `milestone: "<name>" | null`; `doneWhen: [<text>]`; `tasks: [{ id, text, details?, done, doneBy, doneAt, addedAt,
  resolution? }]`; `log: [{ at, by, kind: decision | report | note | later | moved-in, text }]`; `resolution: { kind,
  to?, pr?, reason?, until?, by, at }`; `touchedAt` (set by every fact, task or log change); Inbox items keep stage
  `inbox` and gain `exit`, `snoozeUntil`, `snoozeOn`. The `steps` key is gone after the migration.
- Areas: `trickster area add "<name>" | rename <id> "<name>" | merge <from> <into> | retire <id>` (a retired area
  needs its open stories moved first); facts `area-added`, `area-renamed`, `area-merged`, `area-retired`. The proposal
  reads top-level folders and today's main stories; the question lists each with its stories' count.
- Milestones: `story set <id> --milestone "<name>"`; `trickster milestone list` prints done of total; a milestone is
  done when its last story is done. Migration: a `v0NN` tag becomes milestone `v0.N.N`.
- Inbox: `story idea "<text>" [--area <id>]`; `story triage <id> accept --area <a> | accept --story <s> | duplicate
  <n> | decline --reason "â€¦" | snooze --until <YYYY-MM-DD> | snooze --on <n>`.
- Tasks: `story task <id> "<text>"` (as today; text up to 200 characters); `story log <id> --kind <kind> "<text>"`
  (up to 2000 characters).
- Resolve: `story resolve <id>[.<task>] <kind> [--to n] [--pr n] [--reason "â€¦"] [--until date]`; a story with open
  tasks is refused: `#<id> has <n> open tasks (<ids>): resolve each with trickster story resolve <id>.<task> <kind>`.
  `done` needs the story's merge fact (on a story with parts: the last part's) or `--no-pr --reason` (docs or research
  only). `story done`, `closedBy` and the watcher's merge close write `resolution { kind: done, pr }`; `story undo`
  clears it. `wont-do` needs a reason of at most 200 characters. `parked` sets stage `hold` with `until`.
- Old verbs: `story step <id> "<text>"` becomes `story idea "<text>" --area <the story's area>` and prints so;
  `step-done` / `step-undo` and `--step` print the new verb and exit 2.
- Facts: `resolved` (`kind` required; `to`, `pr`, `reason`, `until` as above) and `triaged` (`exit` required) in
  facts.js `KINDS`/`REQUIRED`, applied in sync.js `applyFact`, rebuilt by restore.js. sync.js writes its `auto:` notes
  as log entries (kind `report`).
- Migration (`scripts/story/migrate-steps.js`, `MIGRATIONS` entry `to: 2`, FORMAT 2 in config.js:8 and stories.js:11
  so an older trickster refuses to write the new list): under `withLock(stories.json)`, one `writeJson`; idempotent
  (a list without `steps` is skipped); the update's backup covers a crash; new Inbox items get `added` facts. Per step,
  first match wins, `by: "migration"`, the step's date kept:
  - a done step â†’ log `note`;
  - starts with `Decided`, `Owner`, `SPEC`, `Spec Q&A`, `Playbook:` â†’ log `decision`;
  - starts with the name of a file in `agents/` or `general-purpose`, then `:`; or `auto:`, `Codex`, `Your note`,
    `cause `, `Session `, `Reference ` â†’ log `report`;
  - starts with `morning:`, `later:`, `Queued`, `Parked` â†’ an Inbox item linked to the story;
  - any other open step on an open story â†’ a task (text over 200 characters: the first 200 in `text`, the whole in
    `details`; the 30-task cap does not apply to migrated tasks);
  - any other open step on a Done story â†’ an Inbox item "from Done #<id>".
  The migration ends with the area proposal (Flow 1) and prints how many steps went where.
- Readers moved off `steps` (PR2), each to its new source: needs-you.js:31 (`later` log entries and Inbox items);
  orchestrate.js:30 `lastNews` and :67 `overrode` (log); extras.js `stillOpen`, `notePartial`, `answerNote` and
  `PART_STEP` (a `part` flag on the story, `parts: [{ pr, mergedAt }]`); retro.js:112 `playbookFixes` (log
  `decision`); dashboard `board.js:30`, `lifecycle.js` `stepGroups` (tasks and log); print.js:13, :46 (tasks);
  import/shape.js:71-100, import/state.js:20 (accept `steps` in FORMAT 1 imports, convert through the migration).
- Away: `needsYou` and `awayPlan` count Inbox items (3 min) and stale items (1 min); `story triage` in Away writes the
  proposal as a `later` log entry (on the Inbox item when no story is in play) and exits 0.
- Board values (for #74 and #75): a swimlane per area with its progress (done of total) and "3/3 open"; a milestone
  filter with its progress; an Inbox strip (count, stale first, the four exits); a resolved trail on closed cards
  ("done in PR #n", "moved to #n", "duplicate of #n", "won't do: <reason>", "parked until <date>"); the WIP hint.

## PR split

1. Model and verbs: FORMAT 2 fields, `area` and `milestone` verbs, Inbox exits, resolve, log, facts, sync, restore;
   new files `scripts/story/areas.js`, `inbox.js`, `resolve.js`, `cli-inbox.js` (stories.js is 255 lines). Steps
   stay readable.
2. Migration and readers: `migrate-steps.js`, the `MIGRATIONS` step, every reader above; then `steps` removed.
3. Skills and rules: `triage`, `orchestrate` (`list.md`, `notice.md`), `session-end`, the agent-report rule (reports
   go to the log), the stale line, the re-triage after an area change, the Away rule.

## Test plan

Journey (`test/story-management.test.js`, temp project): an idea â†’ Inbox; accept as a task; a second idea outside
  "Done when" â†’ offered back to the Inbox; duplicate exit â†’ text in #n's log; close #n with an open task â†’ refused
  naming it; resolve the task `moved` to #m, close #n `done` with its PR; the trail reads back; a snooze by date and by
  `--on <n>` returns; an agent's decline becomes a `later` proposal; add an area â†’ the re-triage proposal lists stories.
Migration (`test/story-migration.test.js`): a fixture with each step kind (done, decision, each agent prefix, auto:,
  morning:, Queued, a 1900-character to-do, 31 to-dos on one story, a step on a Done story) â†’ each lands as the sort
  says, nothing dropped, counts printed; a second run changes nothing; a crash halfway leaves the backup and a FORMAT 1
  list; another session writing during the update waits for the lock; a FORMAT 1 import converts.
Rules (unit): the four exits; resolution kinds and required fields; `done` only with a merge fact or `--no-pr`; a
  duplicate exit into a Done story; `touchedAt` and the stale clock; caps from config and the queued Inbox item; area
  merge and retire; milestone progress and done; the config keys and defaults; Away proposals; old verbs' messages.
Test files: `test/story-management.test.js`, `test/story-migration.test.js`
The real run: `trickster update` on this repo (369 open steps), the area proposal, one triage session through Claude
  Code, then a day's work with the new verbs; check nothing from the old list is missing.

## Status

Specced 25-11 with the owner (4 Q&A rounds; references Jira, Linear, GitHub Issues); spec review 25-11 (7 HIGH, 6 MED,
2 LOW) applied. Not built: tests first, PR 1. The Board and panel follow in #74 (Dashboard part 3) and #75 (Dashboard
part 4). Part of area #22 (Orchestrate & stories); the references' config keys wait for the v0.1.4 pin.

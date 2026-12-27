<!-- template: spec -->
# Feature spec: story management that never loses work (main stories, milestones, steps, a log, resolutions)
Replaced in part by `docs/specs/story-three-things.md` (#1192): no main stories, parts, triage or sweep.

Feature: the story list gives each thing one job. A project's own main stories (themes) hold its stories; a milestone
  groups stories for a release; a story has "Done when", its steps (the to-dos to build it) and a log; ideas live in
  the Inbox; every story, step and Inbox item ends with a reason.
Goal: managing a project with trickster is calm and nothing gets lost. On 25-11 this repo's list held 369 open steps
  (223 on open stories, #22 alone 43) and 21 finished stories still held 142 open steps. Steps mixed ideas, decisions,
  agent reports and to-dos, so an idea attached to a story was later neither built nor dropped, only forgotten.
Who: the owner and every collaborator, in chat (orchestrate, triage), by command (`trickster story …`) and on the
  dashboard.
Flow:
  1. Main stories are the project's own: the product ships none. At setup, and at the migration, trickster proposes
     3-7 main stories from the repo's folders and the existing main stories; the user confirms or renames them in one
     question. Any time later the user adds, renames, merges or retires a main story (by chat or `trickster story
     main …`); after an add or a rename the orchestrator offers a re-triage: it proposes which stories move under it,
     4 per question, the user confirms each.
  2. Something new (the user's idea, a review's "later", an agent's finding, a GitHub issue) → always an Inbox item,
     never a step. It leaves by one of four exits (Linear's triage):
     a. accept: a new story under a main story, or a step on an open story whose "Done when" it fits;
     b. duplicate of #n: its text joins #n's log (kind `moved-in`), the item resolves `duplicate`;
     c. decline: resolves `wont-do` with the user's reason;
     d. snooze: until a date, or until #n has a new fact; then it is back in the Inbox.
     Work needs no exit: a builder, test-writer or Codex start, a built, a PR or a merge takes the item out (#805).
  3. A story is born with "Done when" (1-5 lines). The orchestrator checks a new step against it; a step outside is
     offered as an Inbox item instead (scope creep stops here). A story without "Done when" can't leave Todo (adding
     one in Todo is allowed; `story add|set --done-when` gives it). Inbox, Done and on-hold stories are exempt from
     this gate and from its needs-you line.
  4. While a story runs: its steps are ticked; decisions and agent reports go to its log, never into its steps.
  5. A story closes only with a resolution, and only when each open step has one: `done` (its merged PR), `moved` to
     #n, `duplicate` of #n, `wont-do` (reason), `parked` (open, on hold until a date, then back in the Inbox).
  6. Stale: an Inbox, parked or snoozed item untouched for `stories.staleDays` shows at session start and in the
     Board's Inbox strip; the board sweep (docs/specs/board-sweep.md) proposes its exit. Nothing closes on its own.
  7. Caps are settings, shown as counts ("3/5 open"); a story for a full main story is an Inbox item queued for it.
  8. Migration (one time, `trickster update`): every step that isn't a to-do moves out (Spec values); nothing is
     deleted.
Who can do what: the user confirms main stories, re-triage moves, declines, drops and `wont-do`. An agent may add
  Inbox items, tick steps of its own story and write log entries; its decline, drop or `wont-do` is recorded as a
  proposal (a `later` log entry), through the same gate that keeps agents from deciding gated facts (`typedSet`,
  `TRICKSTER_AGENT`). In Away every proposal is a `later` entry.
Created / changed: `stories.json` FORMAT 2 (fields below); config `stories.*`, `dashboard.wip`; facts `resolved`,
  `triaged`, `main-*`; a migration step.
Ends / cleanup: a resolved item stays readable with its trail; Done stories fold on the Board after 7 days; the
  system never deletes an item.
Settings: `stories.staleDays` (14), `stories.caps.mains` (7), `stories.caps.openPerMain` (5, owner 25-11; today's
  `MAX_OPEN_SUBS` in `links.js` is 3), `stories.doneWhenMax` (5), `dashboard.wip` (a map stage → number; absent = off).
Notifications: none; session start and the Board are the report.
Touches: see "PR split"; README and `docs/specs/trickster.md` in each PR.
Reuse: the facts that move stages; `story step`, `step-done`, `step-undo` (kept, now to-dos only); `story merge`, its
  `merged-into` fact and carry list (extras.js:101) as the duplicate exit; the caps check; the `typedSet` gate;
  `orchestrate.js` findings; `needsYou` and `awayPlan` minutes; the question tool's rounds.
Not included: steps under steps; time tracking; story points; assignment beyond the agent field; any automatic close;
  GitHub issue sync beyond today's intake; the Board and panel (built in #74 (Dashboard part 3) and #75 (Dashboard
  part 4) from this spec's Board values).
Open questions: none (owner Q&A 25-11, 5 rounds; spec review 25-11 applied).

## Comparable tools

Read 25-11 (`docs/references/jira.md`, `linear.md`, `github-issues.md`):
- Jira: a resolution apart from the status [MEM]; a sub-task is a leaf [DOC]; fix version as a release dimension,
  epic progress, swimlanes per epic [MEM]. Taken: resolutions, one level, milestones, progress and lanes.
- Linear: a triage inbox with four exits, a duplicate merges its notes, snooze [DOC]; stale items auto-closed [DOC].
  Taken: the four exits; stale items surface instead of closing (owner).
- GitHub Issues: an issue closes only on merge to the default branch [DOC]; group by parent with a count, advisory
  column limits [DOC]. Taken: `done` from the merge fact, the WIP hint.

## Spec values

- Fields (FORMAT 2): `level: "main" | "story"` (new; `kind` stays Feature/Fix/Docs); `parent: <id>` as today;
  `milestone: "<name>" | null`; `doneWhen: [<text>]`; `steps: [{ id, text, details?, done, doneBy, doneAt, addedAt,
  resolution? }]` (to-dos only; today's separate `tasks` list merges in); `log: [{ at, by, kind: decision | report |
  note | later | moved-in, text }]`; `resolution: { kind, to?, pr?, reason?, until?, by, at }`; `touchedAt` (set by
  every fact, step or log change); Inbox items keep stage `inbox` and gain `exit`, `snoozeUntil`, `snoozeOn`.
- Main stories: `trickster story main add "<name>" | rename <id> "<name>" | merge <from> <into> | retire <id>` (a
  retired main story needs its open stories moved first); facts `main-added`, `main-renamed`, `main-merged`,
  `main-retired`. The proposal reads top-level folders and today's main stories; the question lists each with its
  stories' count.
- Milestones: `story set <id> --milestone "<name>"`; `trickster story milestones` prints done of total; a milestone is
  done when its last story is done. Migration: a `v0NN` tag becomes milestone `v0.N.N`.
- Inbox: `story idea "<text>" [--main <id>]`; `story triage <id> accept --main <m> | accept --story <s> | duplicate
  <n> | decline --reason "…" | snooze --until <YYYY-MM-DD> | snooze --on <n>`.
- Steps: `story step <id> "<text>"` adds a to-do (text up to 120 characters; longer goes to `details`);
  `step-done` / `step-undo` as today; `story task` / `tick` / `untick` become aliases. `story log <id> --kind <kind>
  "<text>"` (up to 2000 characters). A step whose text is an agent report (a core agent's name and a colon, with or
  without `trickster:`, or `auto:`; owner 28-11) is refused naming `story log <id> --kind report` (#276); other words
  (`Session …`, `Codex …`) stay to-dos. The SubagentStop hook writes its `<role>: <report>` line to the log.
- A merge whose story's only open steps are such reports closes it: each report step stays, resolved `moved`, and its
  text joins the log (kind `report`); a real to-do among them keeps the refusal below (#276).
- Resolve: `story resolve <id>[.<step>] <kind> [--to n] [--pr n] [--reason "…"] [--until date]`; a story with open
  steps is refused: `#<id> has <n> open steps (<ids>): resolve each with trickster story resolve <id>.<step> <kind>`.
  `done` needs the story's merge fact (on a story with parts: the last part's) or `--no-pr --reason` (docs or research
  only). `story done`, `closedBy` and the watcher's merge close write `resolution { kind: done, pr }`; `story undo`
  clears it. `wont-do` needs a reason of at most 200 characters. `parked` sets stage `hold` with `until`.
- Facts: `resolved` (`kind` required; `to`, `pr`, `reason`, `until` as above) and `triaged` (`exit` required) in
  facts.js `KINDS`/`REQUIRED`, applied in sync.js `applyFact`, rebuilt by restore.js. sync.js writes its `auto:` notes
  as log entries (kind `report`).
- Migration (`scripts/story/migrate-steps.js`, `MIGRATIONS` entry `to: 2`, FORMAT 2 in config.js:8 and stories.js:11
  so an older trickster refuses to write the new list): under `withLock(stories.json)`, one `writeJson`; idempotent
  (a list with `level` on every item is skipped); the update's backup covers a crash; new Inbox items get `added`
  facts. Per step, first match wins, `by: "migration"`, the step's date kept:
  - a done step that is a note (`auto:`, `Your note`, an agent report) → log `report` or `note`; another done step
    stays a done step;
  - starts with `Decided`, `Owner`, `SPEC`, `Spec Q&A`, `Playbook:` → log `decision`;
  - starts with the name of a file in `agents/` or `general-purpose`, then `:`; or `auto:`, `Codex`, `Your note`,
    `cause `, `Session `, `Reference ` → log `report`;
  - starts with `morning:`, `later:`, `Queued`, `Parked` → an Inbox item linked to the story;
  - any other open step on an open story → stays a step (text over 120 characters: a short `text`, the whole
    in `details`; the 30-step cap does not apply to migrated steps);
  - any other open step on a Done story → an Inbox item "from Done #<id>".
  Today's `tasks` entries join the steps. The migration ends with the main-story proposal (Flow 1), then the "Done
  when" round (owner 25-11: every story, old ones included): the orchestrator proposes each open story's "Done when"
  from its title, spec and steps, 4 per question, the owner confirms or edits; a story past Todo without one gets a
  needs-you line (never stopped mid-build). It prints how many steps went where.
- Readers that change (PR2): needs-you.js:31 (`later` log entries and Inbox items, not `morning:` steps);
  orchestrate.js:30 `lastNews` and :67 `overrode` (log); extras.js `notePartial`, `answerNote`, `PART_STEP` (the part
  merge note goes to the log; `parts: [{ pr, mergedAt }]` on the story); retro.js:112 `playbookFixes` (log
  `decision`); dashboard `board.js:30`, `lifecycle.js` `stepGroups` (steps and log); import/shape.js:71-100 and
  import/state.js:20 (accept FORMAT 1, converted through the migration). Readers that only count to-dos keep
  reading `steps`.
- Writing (owner 25-11): every text a story holds and the dashboard shows is brief, plain and human. A new core rule
  `rules/story-writing.md`, read by the orchestrator and every role that writes to the list: one idea per line, the
  user's words kept, no jargon or filler, a step starts with a verb. Limits: title 80 characters, a step 120, a "Done
  when" line 120, a story's description 3 sentences; longer text goes to `details`, never cut silently. When a
  humanizer skill is installed (a suggested tool at setup), the writer runs it over its text before saving; without
  it the rule's checklist applies. The user's own text is never rewritten silently: a rewrite is proposed in triage.
  The dashboard's own labels, empty states and messages follow the same rule; the migration keeps old texts as they
  are (long ones split into `text` and `details`).
- Away: `needsYou` and `awayPlan` count Inbox items (3 min) and stale items (1 min); `story triage` in Away writes the
  proposal as a `later` log entry (on the Inbox item when no story is in play) and exits 0.
- Board values (for #74 and #75): a swimlane per main story with its progress (done of total) and "3/5 open"; a
  milestone filter with its progress; an Inbox strip (count, stale first, the four exits); a resolved trail on closed
  cards ("done in PR #n", "moved to #n", "duplicate of #n", "won't do: <reason>", "parked until <date>"); the WIP hint.

## PR split

1. Model and verbs: FORMAT 2 fields, `story main` and milestone verbs, Inbox exits, resolve, log, facts, sync,
   restore; new files `scripts/story/mains.js`, `inbox.js`, `resolve.js`, `cli-inbox.js` (stories.js is 255 lines).
2. Migration and readers: `migrate-steps.js`, the `MIGRATIONS` step, the readers above. Also in PR 2 (owner 25-11):
   a. Issue intake: a step holding "(#N)" or "issue #N" links issue N too (`issue-intake.js` reads steps).
   b. "merged, not moved": `orchestrate.js` uses the watcher's still-open rule (`extras.js`: parts count, an open
      "Part N" step); a merged PR with parts open is noted as a part (step, `mergedPrs`) and never flagged.
   c. Orchestrate starts the dashboard silently at session start: none running → started detached from the main
      checkout (it outlives the session); one running an older version or from another folder → replaced; one chat
      line with the address, or why none started; in Away only a missing one starts, a running one is kept (#701).
3. Skills and rules: new rule `rules/story-writing.md`, `triage`, `orchestrate` (`list.md`, `notice.md`), `session-end`, the agent-report rule (reports
   go to the log), the stale line, the re-triage after a main-story change, the Away rule.

## Migration fixes (#217)

Owner 26-11, after the 0.1.3 update moved 128 progress steps into the Inbox:
- a. No old step becomes an Inbox item: the FORMAT 1 to 2 migration puts every step that is not a to-do in its story's
  log (a Done story's left-over step too); the printed counts say 0 moved to the Inbox. Nothing is lost: the
  orchestration reads a story's whole log when it works on it (`story show --full`).
- b. A story that another story names as `parent` becomes `level: "main"`: a `REPAIRS` step with `state(dir)` run by
  every update, so lists already migrated (like this repo's) get it on their next update; a second run changes nothing.
- c. An area story (one with sub-stories or parts): after its merged fact, while it still has an open sub-story or an
  open step, it goes back to Next (stage `todo`) with the log line `part merged (PR #n); next: …`; it goes to Done
  only when nothing is left, as before.

## Parent loops and unknown flags (#407)

Owner 01-12, after a story was set its own parent and `--untag` was taken silently:
- a. `story set --parent` and `story add --parent` refuse a self-parent and any parent loop: exit 1, nothing changed,
  the message names the loop (the stories in it).
- b. `trickster doctor` finds a self-parent or loop already in the store, clears the bad parent link and names each.
- c. `story set` refuses a flag it doesn't know: exit 1, nothing changed, the message names the close match
  ("unknown flag --untag (did you mean --tag none?)").
Tests: `test/journeys/story-set-parent.test.js`.

## Test plan

Journey (`test/story-management.test.js`, temp project): an idea → Inbox; accept as a step; a second idea outside
  "Done when" → offered back to the Inbox; duplicate exit → text in #n's log; close #n with an open step → refused
  naming it; resolve the step `moved` to #m, close #n `done` with its PR; the trail reads back; a snooze by date and by
  `--on <n>` returns; an agent's decline becomes a `later` proposal; add a main story → the re-triage proposal lists
  stories; a 130-character step goes to `details` with a 120-character `text`.
Migration (`test/story-migration.test.js`): a fixture with each step kind (a done note, a done to-do, decision, each
  agent prefix, auto:, morning:, Queued, a 1900-character to-do, 31 to-dos on one story, a step on a Done story, a
  `tasks` entry) → each lands as the sort says, nothing dropped, counts printed; a second run changes nothing; a crash
  halfway leaves the backup and a FORMAT 1 list; another session writing during the update waits for the lock; a
  FORMAT 1 import converts.
Rules (unit): the four exits; resolution kinds and required fields; `done` only with a merge fact or `--no-pr`; a
  duplicate exit into a Done story; `touchedAt` and the stale clock; caps from config and the queued Inbox item; main
  story merge and retire; milestone progress and done; the config keys and defaults; Away proposals; the aliases.
PR 2 extras (unit): an issue named only in a step is linked; a multi-part story's merged PR with a "Part 2" step open
  is not flagged and lands in `mergedPrs`, the last part's merge is flagged until moved; the dashboard start: none
  running → a detached start from the main checkout, a stale pid or another folder → replaced, a live current one →
  kept, Away → nothing started (a fake launcher, no real server).
Migration fixes (#217): real 26-11 progress steps → all in their story's log, none in the Inbox, 0 counted; a FORMAT 2
  list with a parent at level "story" → the REPAIRS step makes it "main", twice without a change; an area story with an
  open sub-story gets a merged fact → `todo` with the log line; nothing left → Done.
Test files: `test/story-management.test.js`, `test/story-migration.test.js`, `test/story-readers.test.js`
The real run: `trickster update` on this repo (369 open steps), the main-story proposal, one triage session through
  Claude Code, then a day's work with the new verbs; check nothing from the old list is missing.

## Status

Specced 25-11 with the owner (5 Q&A rounds; references Jira, Linear, GitHub Issues); spec review 25-11 (7 HIGH, 6 MED,
2 LOW) applied. PR 1 built: model and verbs, Inbox exits, main stories, milestones, resolutions, log, Done when,
facts and restore (tests-first commits `1cfda05`, `d232267`). PR 2 built: migration (`migrate-steps.js`, `to: 2`; run on a copy of this repo's list 26-11: 716 steps and tasks became
215 to-dos, 396 log entries, 106 Inbox items), readers, issue links in steps, part merges, `trickster dashboard --ensure`.
The migration skips a list on `version` 2, not on `level` (PR 1 already wrote `level` on format 1 lists). PR 3 built:
rule `story-writing`; triage, orchestrate, session-end and report rules use the Inbox, log and resolutions, with stale
choices, main-story re-triage and the migration's Done when round (4 per question). Away proposals and questions use
`later` log entries, covered choices use `decision`. Migrated steps keep their details in the log or Inbox; Process
warnings match only kind `report` text starting `auto: merged: overrode` or `auto: closed: overrode` (owner 26-11).
The Board and panel follow in #74 (Dashboard part 3) and #75 (Dashboard
part 4). Part of #22 (Orchestrate & stories); the references' config keys wait for the v0.1.4 pin.
Migration fixes (#217): specced 27-11 from the owner's 26-11 Q&A; tests first `9679ece`, built: no migrated step goes to
the Inbox (`migrate-steps.js`), a `REPAIRS` `state(dir)` step makes parent stories main on every update, a part
merge with an open part or sub-story sends the story back to Next (`sync.js`).
Parent loops (#407): `links.js` refuses a self-parent and any loop naming its ids, `story set|add` refuse an unknown flag
(`cli.js`), `trickster doctor` clears a stored loop's first link (`parent-repair.js`).

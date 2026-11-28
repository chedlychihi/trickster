<!-- template: spec -->
# Feature spec: the board sweep (story #283; owner Q&A 28-11, 3 rounds)

Feature: one pass over the whole story list that proposes, in one question round, every triage exit, every home for
  buried work, the quick wins and the path. It wraps the planner (`docs/specs/planner.md`, #87) and takes over the
  separate triage and stale-items questions of `skills/orchestrate/list.md`, so each decision is asked in one place.
  Absorbs #231 (re-home sweep) and #224's triage counts.
Goal: the board stays clean and ordered without the owner hunting through it: nothing is buried in a finished story,
  nothing waits unseen in the Inbox, and the work that makes the next stories easier is offered first.
Who: the owner and every collaborator running orchestrate on their own clone; the dashboard's reader.

## Flow

1. When (owner): a full sweep at session start (inside the start question of `skills/orchestrate/SKILL.md`, replacing
   its separate triage and plan questions) and when the user says "sweep" or "replan" (skill `checkup` may offer
   it). When an agent slot frees, only its Quick wins and the Path's first line pick the next job, with no question
   unless no story with an agreed spec is ready. Never after a merge on its own.
2. Compute: `trickster story sweep` prints the 4 sections below; `--json` gives the same for the dashboard and the
   orchestrator. It never writes. The orchestrator adds only judgment: a one-line reason per proposal and a home
   where the code proposes none.
3. Auto (owner: only non-decisions, no question): before asking, the sweep's apply step moves agent report lines
   saved as steps into the story's log (`--kind report`), and records `merged` for a story whose PR merged but whose
   stage did not move. Each is one log entry. Nothing else happens without the owner.
4. Ask: one round, one multi-select question per section (Triage, Re-home, Quick wins, Path), proposals pre-ticked.
   A section with more than `sweep.perSection` items (default 8) shows the first 8 by rank; the rest come next sweep.
   An item the owner unticks gets one short follow-up question (its other options), in a second round only if needed.
5. Apply: `trickster story sweep apply <file.json>` writes every accepted answer in one locked write: triage exits,
   homes (resolve `moved` with its target, or a step on the target), drops (`wont-do` with the owner's reason), the
   batch (`batch set` with the path and the goal). One log entry per item; each is undone like the fact it wrote.
6. Away (owner): a freed slot takes the next path story or quick win with an agreed spec, without asking; triage and
   re-home proposals become `later` log entries for the next attended block.

## The four sections (computed in `scripts/story/sweep.js`, pure)

- Triage: every Inbox item, stale or not, with a proposed exit (`accept` under a main story or as a step on an open
  story, `duplicate`, `decline`, `snooze`) and, for accept, the proposed main story. Snoozed items count here when
  their date or fact has come (#224). Unlinked open GitHub issues join as Inbox items first (as today).
- Re-home (owner: all four kinds): (a) open steps on a Done or merged story; (b) review lows and "Later" lines left as
  steps; (c) agent report lines saved as steps (applied in Auto, listed as done); (d) Inbox items that name an open
  story (`#id` in the title or details). Each gets a proposed home: the open story it names, else the open story whose
  files or main story match, else a new Inbox item.
- Quick wins (owner: stories that make the next stories easier): at most `sweep.quickWins` (default 3), from Next, the
  Inbox and the Re-home items, size S or M only. Rank: open stories it unblocks (its `after` waiters), then the
  `leverage` tag, then the smallest estimate. A quick win that is an Inbox item or a buried step is proposed as a story
  with its triage exit in the same answer.
- Path: `planner.js`'s ranked path (at most 6), Parallel now, Parked and Postponed, as `docs/specs/planner.md`; the
  planner's own OK/change question is retired into this section.

## Retired (owner: all three)

- The separate triage question at session start (`skills/orchestrate/list.md` "Triage" step 2 asks inside the sweep).
- The stale-items question ("keep, snooze, merge or drop", `list.md` "Keep the list clean").
- The planner's OK/change question (`docs/specs/planner.md` Flow 5); `story plan --path` stays for scripts.

## Shows in

- Chat: the 4 sections, then the one round.
- Dashboard: Needs you gets one line `Sweep: n triage, n re-home, n quick wins`, linking to `/sweep` (a plain list
  from `story sweep --json`, read only; no actions on the page). Hidden when all three are 0.

## Settings

`sweep.quickWins` (default 3) and `sweep.perSection` (default 8) in `trickster.config.json`, both optional positive
integers; the path size stays fixed at 6. To confirm by the spec review: whether optional keys need a config format
step in `scripts/lib/migrations.js` (CLAUDE.md "Releases").

## Who can do what

Only the user answers the round; agents never run `sweep apply` or `batch set`. Agents may run `story sweep` read only.

## Not included

Auto-joining duplicates; a sweep after every merge; actions on the dashboard's sweep list; any project word in the
rules (homes are found from ids, files and main stories only).

## Test plan

Tests in `test/story-sweep.test.js` (pure rules) and `test/journeys/sweep.test.js` (CLI), each failing today:
1. Triage: every Inbox item appears once with an exit; a snoozed item whose date passed counts; one not yet, not.
2. Re-home: a step on a Done story, a "Later" step, an Inbox item naming `#id` each get a home; a report-line step is
   listed under Auto, not asked.
3. Quick wins: ranked by unblocks, then `leverage`, then estimate; L-size stories never appear; at most
   `sweep.quickWins`; an Inbox item can be a quick win.
4. Path: equals `story plan --path`'s path for the same store.
5. `story sweep` never writes (the store's bytes unchanged); `--json` has the 4 sections and counts.
6. `sweep apply`: a file with an accept, a home, a decline and a batch writes all in one lock, one log entry each; a
   story changed since the sweep (its `updatedAt`) is refused with the item named, the rest applied.
7. Auto: report-line steps move to the log; a merged-not-moved story becomes Done; nothing else changes.
8. A section over `sweep.perSection` shows the first n by rank; config refuses a non-positive value.
9. Dashboard: Needs you shows the Sweep line with the counts, hidden at all 0; `/sweep` lists the sections, escaped.
Rules: `skills/orchestrate/SKILL.md` and `list.md` name the sweep and no longer ask triage, stale items or the plan
separately (a docs test reads them).

## Status

Spec agreed 28-11 (owner Q&A, 3 rounds); spec review next, then the tests.

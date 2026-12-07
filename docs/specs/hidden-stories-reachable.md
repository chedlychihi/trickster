<!-- template: spec -->
# Fix spec: hidden stories stay reachable (story #732)

## Problem
`story idea` during an open batch sets `hidden: true` (`scripts/story/inbox.js:15`; the dashboard's Idea button too,
`scripts/dashboard/server.js:145`). The stage then reads `hidden` (`stages.js:120`). Hidden means on no board, no list,
no plan, no triage. Today the batch "Workflow leverage" (open since 03-12) hides 96 open stories (106 carry the flag).
The owner did not know. Where a hidden story drops out today:
- `stages.js:87` `groupOf`: no group, so `story list` (`print.js:30-31`) prints it nowhere.
- `planner.js:19` `isOpen`; `mains.js:5` `openFor`; `dashboard/board.js:30`: not planned, not counted (they skip the plain
  Inbox stage too, so dropping the entry changes nothing there).
- `dashboard/inbox.js:8` (`stage === "inbox"`): not in the Inbox count or drawer. `sweep.js:26`: not swept.
- `inbox.js:32` `triage`: "#N is not in the Inbox". `status-state.js:34` words it "filed" like an idea.
- `cli-cards.js:142-145` Batch done clears the flag and sets `expiresAt` = now + `findings.inboxDays` (14).
  `findings.js:12` never expires a hidden one.

## Value
A running batch's board stays calm (scope lock) without making a story unfindable, unplannable or untriageable, and
without expiring work silently.

## Decisions (owner, 06-12)
1. Design B: no `hidden` flag. A story filed during a batch goes to the Inbox like any other; only the batch's own
   board filters, by `batch.ids`. Every reader that skipped `hidden` stops skipping it.
2. An idea filed while a batch is open has no expiry until the batch ends; its `findings.inboxDays` (14) start at
   Batch done. Probes (`--probe`) keep having none.
3. The stories hidden today: the migration drops the flag and gives them NO expiry; they stay until triaged.

## Spec values
1. `story idea` and the dashboard Idea add to the Inbox, batch open or not; the dashboard box no longer says "kept for
   after the batch". Triage, `story list`, the sweep and the Inbox count see the idea at once.
2. `story add` stays refused while a batch is open (the scope lock for real stories), same text.
3. During the batch the idea has no `expiresAt` and the expiry sweep never declines it. The batch remembers which ideas
   were filed during it (the builder names the field); Batch done starts 14 days only for those (probes none), prints
   their count and never the words "kept for after the batch". Batch done never touches any other idea.
4. The batch's own views (`story status` goal steps, `batch show`) list `batch.ids` only.
5. Migration: a `REPAIRS` step with `state(dir)` in `scripts/lib/migrations.js` (like the #217 and #347 repairs; code in
   a new `scripts/story/migrate-hidden.js`; no format bump, it runs on every update and a second run changes nothing).
   Every item loses `hidden`; an open idea that had it gets no expiry, and the expiry sweep never declines it by age
   (not "untouched for 14 days" either), also after Batch done. Every other field and item is kept. The notice prints
   the count of open ideas freed.
6. This repository's own state (`.trickster/`) is git-ignored, not committed: no state migration in the PR.
## Reuse
`stageOf`, `inboxOf`, `triage`, the Inbox expiry (`inbox.js:16`, `findings.js`), the REPAIRS runner and its tests
(`test/story-migration.test.js`). No new module but `migrate-hidden.js`.
## Touches
`inbox.js`, `server.js:145`, `lists.js:17`, `cli-cards.js`, `stages.js`, `planner.js`, `mains.js`, `board.js`,
`status-state.js`, `findings.js`, `migrations.js`, new `migrate-hidden.js`, `skills/orchestrate/{SKILL,batch}.md` (the
"kept hidden" lines). Old tests rewritten: `test/journeys/scope-lock.test.js` (hidden writer, Batch done line, box
text), `test/design-probe-followup.test.js` (probe hidden in a batch). Lane: `story`.
## Test plan
1. `test/journeys/scope-lock.test.js` (rewrites + new): an idea during a batch is derived `inbox`, in `story list`'s
   Inbox, in the sweep, triageable; Batch done prints no "kept for after the batch" and starts 14 days; the box text is
   gone; `story add` still refused (guard).
2. Same file, guards: an old batch idea is not declined by the sweep while the batch is open; the plan path and
   `story status` count it as before (not in the path, in the open number); `story status --json` goal steps and
   `batch show` stay `batch.ids`.
3. `test/design-probe-followup.test.js`: a probe filed in a batch is a plain Inbox idea (no `hidden`), no expiry.
4. `test/board-redesign-routes.test.js`: the dashboard Idea POST during a batch lands in the Inbox drawer.
5. `test/story-migration-hidden.test.js` (new; needs a lane line, not edited here): flag gone everywhere (done story
   too), no expiry, every other field kept, sweep leaves them, also after Batch done, rerun is a no-op, notice counts.
## Status
Decided 06-12 by the owner (see Decisions). Tests first: this branch's `Tests first: #732` commit. Route: normal (state repair: a migration step).

## Out of scope
Starting by id works today (not verified in code). Tracks (#698) themselves; sweeping ideas into tracks (#713);
changing the 14-day default.

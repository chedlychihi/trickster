<!-- template: spec -->
# Fix spec: hidden stories stay reachable (story #732)

## Status
Draft 06-12, one Q&A round open (see the end). No tests, no code yet. Route: normal (state format changes: a migration).

## Problem
`story idea` during an open batch sets `hidden: true` (`scripts/story/inbox.js:15`; the dashboard's Idea button too,
`scripts/dashboard/server.js:145`). The stage then reads `hidden` (`stages.js:120`). Hidden means on no board, no list,
no plan, no triage. Today the batch "Workflow leverage" (open since 03-12) hides 96 open stories (106 carry the flag;
read from the main checkout's `stories.json`). The owner did not know. The orchestrator worked on them by id.
Where a hidden story drops out today:
- `stages.js:87` `groupOf`: no group, so `story list` (`print.js:30-31`) prints it nowhere.
- `planner.js:19` `isOpen`; `mains.js:5` `openFor`; `dashboard/board.js:30`: not planned, not counted, not in Needs you.
- `dashboard/inbox.js:8` (`stage === "inbox"`): not in the Inbox count or drawer. `sweep.js:26`: not swept.
- `inbox.js:32` `triage`: "#N is not in the Inbox". `cli.js:126` `story add`: refused while a batch is open.
- `status.js:25` counts it in one number (`noTrack.open`), `status-state.js:34` words it "filed": no row, no track.
- `cli-cards.js:142-145` Batch done: clears the flag and sets `expiresAt` = now + `findings.inboxDays` (14). So the
  hidden ideas expire 14 days after Batch done, unseen if the owner never reads the count. `findings.js:12-17` expires them.

## Value
Hiding is for one thing: a running batch's board stays calm (scope lock). It must never make a story unfindable,
unplannable or untriageable, and never expire work silently. A batch open for weeks breaks all three today.

## Shape when done
- One concept: a story is in the Inbox (idea), open, on hold or done. No `hidden`. The batch's calm comes from its own
  board filtering by `batch.ids` (the batch already holds them, `cli-cards.js:172`), not from a flag on every story.
- One definition: `stageOf` (`stages.js`) has no `hidden` branch; every reader above loses its `"hidden"` entry.
- Views: Inbox, `story list`, status and dashboard show a story filed during the batch like any idea. Tracks (#698)
  group stories by id, so they see all of them with no extra rule. Next features reuse the plain stage, never a flag.
- Expiry: the Inbox's 14 days from filing (`inbox.js:16`), as for every idea. Never silent: the sweep and status print
  what is about to expire.

## Designs weighed
- A: keep `hidden`; add a list command; planner, status, triage, start accept it; Batch done never expires. Cost: the
  flag stays in about 10 readers, a second kind of idea, each new view must remember it. Highest drift.
- B: drop `hidden`. New ideas go to the Inbox; only the batch board filters. Cost: 3 writers lose a line, about 8 readers
  lose an entry, one migration. The Inbox count grows during a long batch; that is true, so it is shown.
- C: a batch older than N days stops hiding. Cost: a magic N, and the first N days still hide. Fixes the symptom only.
Pick B: the smallest change in the finished state, and A's rules become unnecessary.

## Contract
1. `story idea` and the dashboard Idea add to the Inbox with its normal expiry, batch open or not.
2. `story add` stays refused while a batch is open (the scope lock for real stories), with the same text.
3. `triage`, `list`, planner, status and the Inbox count see every idea.
4. `batch done` no longer touches ideas; its line stops saying "kept for after the batch".
5. Today's hidden stories: a story-list migration (as `migrate-task-steps.js`, format +1, `FORMAT` in `stories.js`) drops
   `hidden` and gives each open idea a fresh `expiresAt` (migration time + 14 days; probes none). Nothing is lost or
   expired by the migration; the update prints the count. A done story's stale flag is dropped.
## Reuse
`stageOf`, `inboxOf`, `triage`, the Inbox expiry (`inbox.js:16`, `findings.js`), the migration runner and its tests
(`migrate-task-steps.js`). No new module.
## Touches
`inbox.js`, `server.js:145`, `cli-cards.js`, `stages.js`, `planner.js`, `mains.js`, `board.js`, `status-state.js`,
`findings.js`, a new `migrate-hidden.js`, `skills/orchestrate/{SKILL,batch}.md` (the "kept hidden" lines). Lane: `story`.
## Test plan
1. `test/journeys/scope-lock.test.js`: an idea during a batch is in the Inbox, triageable, in `story list`, counted by
   the planner path; today it is `hidden` (red first).
2. Same file: `story add` still refused; Batch done leaves ideas as they are and prints no expiry line.
3. `test/migrate-hidden.test.js` (new): a list with hidden ideas, a probe and a done story: flag gone, `expiresAt` set,
   nothing removed, run twice is a no-op.
4. `test/status-view.test.js`, `test/planner.test.js`: a filed-in-batch idea appears in the Inbox count, not in the path.
5. `test/dashboard-linked-client.test.js` / `test/board-redesign-routes.test.js`: the Idea button during a batch lands in
   the Inbox part (to confirm the file names).
## Out of scope
Starting by id works today (not verified in code). Tracks (#698) themselves; sweeping ideas into tracks (#713); changing the 14-day default.
## Owner questions
1. Design: B (drop the flag; pick), A (keep it, add views), or C (hide only young batches)?
2. Expiry of ideas filed in a long batch: normal 14 days from filing (pick), paused while a batch is open, or none?
3. Today's 96: a fresh 14 days from the update (pick), or no expiry until you triage each?

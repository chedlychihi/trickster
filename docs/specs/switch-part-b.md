# Feature spec: switch must part B, story list safety (story #376)

The story-list rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"): copies of the list, a
full move log with undo, the move rules, old Done stories leaving the views, the idle-slot alarm, and the old stage
history at import. Owner picks 30-11; the spec review's five changes are taken as decisions (Away, logged on #376).

## Reuse

- scripts/story/store.js (lock, atomic write, facts first then reconcile through sync.js): copies are taken inside the
  lock before the write; facts.jsonl stays the append-only source of truth and is never replaced.
- The `forced` fact (facts.js) for undo; the `agent-stopped` fact for a stale agent; rules.js (`ruleFor`) and the
  refused-move path (needs line).
- story/planner.js (`parallelNow`) for ready stories; the import adapter's story shape (import/state.js keeps
  `stageLog`).
- Comparable: Jira hides completed issues older than 14 days by default; Linear auto-archives after a set period.

## Spec values

1. Copies. Inside the store's lock, before a write that changes `stories.json`'s content, the current file is copied
   to `<state>/backups/list/` with a manifest line (time, story count, facts count, sha256); the last 50 kept, plus
   one daily copy (the last 14 kept). An unchanged reconcile takes no copy. `trickster story restore` lists the
   copies; `story restore <copy>` checks it (parses, format version, sha256 matches the manifest) and refuses a broken
   one, keeps a copy of the current list, puts the copy's `stories.json` back and reconciles it with the current
   facts. `facts.jsonl` is never replaced, so ids are never handed out again. `backups/list` is not part of the update
   backup and its prune (install/backup.js).
2. Move log. `stageLog` entries gain `from` and `before` (stage, needs, link): {stage, from, at, by, why, before}.
   `story log <id>` shows moves as "from → to". A refused fact is kept in the log as refused (rule, reason) and its
   needs line stays until a later move of that story; `story log --refused` lists the open refused moves.
3. Undo. `story undo <id>` undoes the story's last stageLog move with a `forced` fact {stage, pr} back to `before`,
   `why` "undo"; it never restores an agent. It refuses when the story's `updatedAt` is later than that move (naming
   the change) and refuses a subagent (fact-guard). Today's `story undo` of a Done story (reopen) becomes this same
   path; the dashboard's Undo calls it.
4. Move rules:
   - Done needs a merge (`merged` fact or `closedBy`) or a resolution with a reason; a main story that follows its
     sub-stories to Done is exempt. Only refused facts are logged.
   - A stale agent: at the watcher's pass (not on read), a builder or test-writer named on a story but absent from the
     running agents for over 10 minutes gets an `agent-stopped` fact (`via` watcher). A missing agents file clears
     nothing; Codex jobs and other roles are never cleared.
   - Building keeps today's rule (a branch); a move to Build with neither a saved card nor a branch is refused.
5. Old Done. A Done story whose Done time (`doneAt`, else `resolution.at`) is over `stories.doneDays` days old (config
   key, default 14, optional, no migration) leaves `story list`, the board and the dashboard's Done list; it stays in
   the store and facts; `story list --all` and `story show <id>` show it.
6. Idle-slot alarm. A builder-slot table per mode (Light 0, Normal 2, Turbo 3, Away 1) replaces planner.js's fixed 2.
   When a slot is free and a story is ready (in `parallelNow`, or on the tiny route with a saved card), `story
   orchestrate` prints "Idle slot: #<id> is ready" and the dashboard's in-flight line shows it.
7. Old history at import. An importer adapter may hand each story a `stageLog` ([{stage, from, at, by, why}]); the
   first import keeps it as the move log. It comes only with the first import (a second import is refused today);
   the core names no project.

## Who can do what

The owner and the main conversation: restore, undo, all moves. Subagents: no undo, no restore (fact-guard refuses).
The watcher writes `agent-stopped` only.

## Created / changed

`<state>/backups/list/` (copies and manifest), `stageLog` entries' `from` and `before`, `forced` and `agent-stopped`
facts, the `stories.doneDays` config key.

## Ends / cleanup

Copies past 50 (and daily past 14) are deleted at the next copy; a refused move leaves `--refused` at its story's
next move.

## Settings

`stories.doneDays` (default 14). The copy counts (50, 14) and the 10-minute agent grace are fixed values.

## Touches

`story undo` (new meaning), the dashboard Undo, the update backup (excludes `backups/list`), planner slots, the
Done list and `story list`.

## Not included

`doctor --restore` (from facts and merged PRs) does not rebuild the move log; the agent field of an undone move.

## Test plan

- Copies: 51 changing writes keep 50; no copy for an unchanged reconcile; daily copy once a day, 14 kept; restore
  refuses a broken or mismatched copy, keeps the current list first, never touches facts.jsonl, reconciles; two
  writers in the same second each take one whole copy; backups/list left out of the update backup and prune.
- Move log: from and before recorded; refused fact logged and listed by `--refused`; its needs line cleared by a later
  move.
- Undo: back to `before` by a forced fact; agent not restored; refused after a later change (named); refused for a
  subagent; reopen of a Done story through the same path.
- Rules: Done without merge or reasoned resolution refused; mains exempt; stale builder cleared after 10 min by the
  watcher only; missing agents file clears nothing; Codex job untouched; Build without card or branch refused.
- Old Done: 15-day-old Done hidden from list, board, Done list; shown by `--all` and `show`; `resolution.at` fallback;
  config days.
- Idle alarm: per-mode slots; free slot + ready story → the line; none → no line.
- Import: an adapter's stageLog kept on the first import.

## Test files

New test files, if any, are named in a lane in trickster.config.json (trap `new test file`); stories.js is at 257 of
260 lines, so new move/undo code goes in its own file.

## Status

Spec agreed with the owner 30-11 (story #376), spec review folded in. Tests first: the "Tests first: #376" commits (18
failing, then the Build-with-a-card and automatic-Done tests after the rulings of 30-11: the Done rule binds a fact's
move only, a typed move to Done is its own resolution, `closedBy` means `closedBy.by === "merge"`; a card-only Build is
allowed). Built: Spec values 1-7 (copies.js, moves.js, cli-moves.js, rules.js, watcher.js, planner.js idleLines,
import/shape.js). Fix round 1 (card and security reviews): the dashboard's Undo last move posts `/api/stories/<id>/undo`
(cli-moves.js `undoStory`: the forced fact with why "undo"); undo and restore refused when the call log names an agent;
a restore keeps the stories the copy lacks unless a removed or merged-into fact names them; daily copies get manifest
lines and are restorable as `daily/<day>.json`; a link under `backups/` is never followed; a failed copy warns and the
write goes on; a typed command checks the move rules only for the stories its own facts name; the stale agent's 10
minutes run from the last watcher pass that saw it running (sync.json `agentsSeen`). Fix round 2: an undo's forced fact
leaves the stage open to typed moves (no `factsDecided.stage`); the dashboard's `/undo` takes the Look route's bar
(Sec-Fetch-Site same-origin and an Origin, else 403); fact-guard refuses a subagent's command naming `dashboard.json` or
`x-trickster-token`; a file link at `manifest.jsonl` or today's daily copy is never written through.

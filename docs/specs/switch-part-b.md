# Feature spec: switch must part B, story list safety (story #376)

The story-list rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"): copies of the list, a
full move log with undo, the move rules, old Done stories leaving the views, the idle-slot alarm, and the one-time
import of the first project's old stage history. Owner picks 30-11; details the picks do not cover take the
recommended option, logged as decisions on #376.

## Reuse

- scripts/story/store.js (lock, atomic write, facts first then reconcile through sync.js): every copy, log entry and
  undo goes through it; facts.jsonl stays the source of truth.
- scripts/story/rules.js (`ruleFor`) and the refused-move path (store.js: `Move refused:` on the story's needs line).
- install/backup.js (copies at update) and story/restore.js (`doctor --restore` from facts and merged PRs).
- story/planner.js (Parallel now) for idle stories; import/state.js for the old history import.

## Spec values

1. Copies. Before every write of `stories.json` the store keeps a copy of the current file in `<state>/backups/list/`
   (the last 50 kept) and, once per day, a daily copy (the last 14 kept); `facts.jsonl` is copied with it, so a copy
   is a list and its facts. `trickster story restore` lists the copies (time, stories, facts); `story restore <copy>`
   checks the copy first (parses, format version, no fewer facts than the copy's own count) and refuses a broken one,
   then puts it back under the lock after keeping a copy of the current state.
2. Move log. Each stage move keeps `from`, `to`, `by`, `why`, `at`, and the story's state before the move (stage,
   agent, needs, link). `story log <id>` shows moves as "from → to". A refused move is kept in the log as refused
   (rule and reason) and its needs line stays until a later move of that story resolves it; `story log --refused`
   lists every open refused move.
3. Undo. `story undo <id>` puts the story back to the state before its last move (as a fact, `by` the caller, `why`
   "undo"), only if no later fact changed the story since; else it refuses and names the later change. The dashboard's
   Undo uses the same path. Undo of an undo is a plain move again.
4. Move rules, checked on every move (a broken one is refused as today):
   - Done needs a merged PR (a `merged` fact for the story's PR) or a resolution with a reason;
   - an agent on a story needs that agent running: the agent field is cleared when the agent is not in the running
     agents list (on read and at the watcher's pass), logged as a note;
   - Build needs a saved job card or a branch.
5. Old Done. A Done story whose Done time is over 14 days old leaves list views, the board and the dashboard's Done
   list; it stays in the store and in facts. `story list --all` and `story show <id>` still show it. The days come
   from the config (`stories.doneDays`, default 14).
6. Idle-slot alarm. When a builder slot of the mode is free and a story is ready to build (spec agreed, tests written
   or a tiny route, not waiting on another story), `story orchestrate` prints one line "Idle slot: #<id> is ready" and
   the dashboard's in-flight line shows the same.
7. Old history import. `trickster import` brings in, once, the first project's old stage history as move log entries
   (from, to, at, by) on the matching stories; running it again changes nothing.

## Test plan

- Copies: 51 writes keep 50; the daily copy once per day, 14 kept; restore refuses a broken or truncated copy; restore
  keeps the current state first; list and facts restored together.
- Move log: from/to recorded; state before recorded; refused move kept and listed by `--refused`; its needs line
  resolved by a later move.
- Undo: restores the state before; refused after a later fact, naming it; dashboard Undo goes the same path.
- Rules: Done without merged PR or resolution refused; with either accepted; a stale agent cleared with a note; Build
  without card or branch refused.
- Old Done: a 15-day-old Done story hidden from list, board and Done list, shown by `--all` and `show`; the config days.
- Idle alarm: free slot + ready story → the line; no free slot or no ready story → no line.
- Import: history entries added once; a second run is a no-op.

## Status

Spec agreed with the owner 30-11 (story #376); not built.

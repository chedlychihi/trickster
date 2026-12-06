<!-- template: spec -->
# Story status and tracks: parts 2 and 3 (story #698)

The second file of `docs/specs/status-and-tracks.md` (values 1-17, the form, the questions). Part 2 makes
every reader print the one view; part 3 adds the stored goal steps. Value numbers continue. Also here, for
all three parts: the alternatives, who owns what, the test plan, the failure modes and the known limits.

## Spec values

Part 2: the readers switch over.

18. One call for every reader: `statusText(statusModel(…), { max })`. A reader adds no line of its own
    about the plan, the batch, the stories in flight or what needs the owner. Each reader also refreshes
    `status.md` (value 5), so the file is fresh at the moments the owner looks.
19. Session start (`scripts/story/orchestrate.js` `main`, run by `scripts/hooks/welcome.js`). It prints,
    in this order: the repairs and left-out rows as today; the view (`max` 4000, with the PRs it already
    read, so mergeable PRs are listed); the hand-off notes if open question 1 is answered "keep"; `What
    changed since the last hand-off` as today. Deleted from `main`: the print of `session.checkpoint.text`
    (lines 120-121), the print of `batchLine` (129-130) and the print of `needs.line` (142; the Away plan
    line stays: it is an offer, not state). `story orchestrate` keeps its exit codes and flags.
20. The compact hook (`scripts/hooks/checkpoint.js`, `scripts/story/checkpoint.js`). The hook stores no
    text: it saves `checkpoint: { at, trigger }` only, clears the context mark as today and writes
    `status.md`. After the compact the session start of value 19 builds the view fresh, so the text is
    never as old as the compact. Deleted: `checkpointText`, its `MAX`, `PAST`, `inProgress`, `openStep`
    (about 25 lines); `LIVE_STAGES`, `runningAgents` and `isLive` stay (the context warning reads them). A
    stored `checkpoint.text` of an older version is ignored and dropped by the next save.
    `handoff.checkpoint: false` still turns the save off; the view prints either way.
21. The night report. Today it is a file written by hand at the end of a night; no code writes one. The
    rule in `skills/orchestrate/modes.md` ("stop at the length … with the list updated and a session
    hand-off saved") becomes: run `trickster story status --since away`; that output and `status.md` are
    the night report; no other report file is written. The hand-off text of the night holds only what the
    view cannot say (open question 1).
22. The Away return (`scripts/hooks/guided-collab.js` `BACK_CONTEXT`, `skills/orchestrate/SKILL.md`
    "Leaving: the Away block", `modes.md` last line, `welcome.js` `endedLine`). On "back" the context says:
    run `trickster story status --since away` and show it. It shows what merged, what went red and the
    proposals and questions logged since Away began (value 17), and the PRs that wait for the owner. It
    asks nothing about triage and prints no count of the backlog and no time estimate; the attended block
    is offered at session start and when the owner leaves, never at the return (#692). `endedLine` names
    `trickster story status` in place of `trickster story handoff`.
23. Text files this replaces: a plan file and a night report written by hand (the skills stop asking for
    them; a project's old ones are its own files, never deleted by the tool); the checkpoint text inside
    `session.json`; orchestrate's batch and Needs-you lines at session start. Kept: `session.json` (the
    owner's notes and their history of 20), `handoffs/<id>.json` (a builder's hand-off of a story).
24. Skills and rules edited in the same PR: `skills/orchestrate/SKILL.md`, `modes.md`, `notice.md` (a
    notice may end with `trickster story status`), `skills/session-end/SKILL.md`, `rules/workflow-block.md`
    if it names the checkpoint text. `docs/specs/session-checkpoint.md` gets one line: superseded by this
    value for the text; its hook, switch and warning stay.

Part 3: goal steps.

14. (in full) The current goal's steps. Stored in `plan.json` `goal: { batch, steps }`; `batch` is the open
    batch's name at the write. Commands, main conversation only, set when the Path is accepted and on a
    notice that moves a step:
    - `story status step add "<text>" [--story <id> | --pr <n>] [--before <n>]`;
    - `story status step state <n> "<a few words>"`; `step done <n>`; `step drop <n>`; `step clear`.
    A step's state, first match: `done` typed -> `done`; tied to a story -> that story's state of value 8,
    done when `merged`; tied to a PR -> from the view: `PR #n open`, `ready to merge` when `mergeable`
    holds on a passed PR read, `merged` (done); else the typed state, `not started` when none. A typed
    state on a tied step is refused (`step <n> follows #<id>`). With stored steps for the open batch the
    table shows them and not the derived ones (value 13); the heading counts the steps not done.
25. Steps of another batch: when `goal.batch` is not the open batch's name (a new `batch set`, `batch
    clear`), the stored steps are not printed and the next plan write drops them. Nothing else ends a step.

## Touches

**Files and callers** (part 2): `scripts/story/orchestrate.js` `main` (caller: `cli-cards.js`; run by
`welcome.js`); `scripts/hooks/checkpoint.js`; `scripts/story/checkpoint.js` (`LIVE_STAGES` read by
`orchestrate.js`, `context-size.js`); `scripts/story/handoffs.js` `saveCheckpoint` (the hook only);
`scripts/hooks/guided-collab.js` `BACK_CONTEXT`; `scripts/hooks/welcome.js` `endedLine`;
`scripts/lib/workflow-mode.js` (a read of Away's start for `--since away`, no write); the skill files of
value 24. Part 3: `tracks.js` or a new `scripts/story/goal-steps.js`, `cli-more.js`, `status.js`.
**Old tests** (part 2): `test/session-checkpoint.test.js`, `test/session-checkpoint-lib.test.js`,
`test/helpers/checkpoint.js` (they read the checkpoint text: rewritten to read the view);
`test/session-checkpoint-skills.test.js`, `test/orchestrate-skill.test.js`, `test/one-away-mode.test.js`
(`BACK_CONTEXT`), `test/attended-away.test.js`, `test/phase4-orchestration.test.js` (the batch and
Needs-you lines of orchestrate's output). Each keeps what it checks, read from the new text.
**Lanes**: story, lib, docs, unit.
**Build items**: part 2: 7; part 3: 4.
**In flight**: #689 (story truth) part 4 moves the repairs into the session-start hook and part 5 changes
`story list`; both touch `orchestrate.js`. Part 2 lands after #689 part 0a and before or after part 4:
the view is printed after the repair lines either way.

## Alternatives

- A stored status file updated by each writer: refused by the owner (it goes stale; decision 1).
- Tracks as a field on each story (`track`, `trackOrder`): two fields to keep in step on every reorder and
  a list format change that collides with #689's formats 4 and 5. One small file keeps the order in one place.
- Tracks as main stories: a main story says what belongs together and closes through its parts; a track
  crosses main stories and never closes (owner decision 2).
- `plan.json` inside `stories.json`: same lock, but a format bump; rejected for the same collision.

## Ownership

Who owns what, where this meets other stories:
- #689 (story truth) owns the computed stage, end, why and source, `view.json`, the groups of `story list`
  and `--where` (its value 14), the checkpoints (16), the repairs at session start (12) and the ask verbs
  (1). This story never computes a stage: `stateWordOf(item, facts, extras)` reads what `store.read()`
  gives. When #689 part 6 lands, rows 8-15 of value 8 read its first open checkpoint; the printed words
  stay. `story list --where` and the track tables use the same `stateWordOf`; whoever lands second imports it.
  When #689 part 0b is on the base, the write verbs of value 6 join its ask list and `plan.json` its guarded
  files (one line each, in the PR that lands second).
- #692 (Away return counts the backlog): part 2 of this story delivers it (open question 3).
- #713 (sweep gap) owns "a filed story that fits a track's direction": it reads `direction`, calls `track move`.
- #339 (status lines in chat) may print the state words of value 8; #540 (`saveSession` without the lock)
  stays its own fix.

## Test plan

Part 1. Journey status (`test/journeys/status.test.js`), a temp project whose folder has a space and a
non-ASCII letter:
  1. A list with a batch, two tracks and stories in each stage -> the five parts print in the order of
     value 4; `status.md` holds the same text under its first line; the last line names the file.
  2. The same inputs twice -> the same text (the clock passed in).
  3. Each row of value 8 -> one story built from the facts of that row prints that word; a story matching
     two rows prints the first.
  4. A story with `needs`, one with an open `after`, one with a silent agent -> the one suffix, in order.
  5. `--json` -> the keys of value 16; nothing cut with 30 stories in a track; no file written.
  6. `--no-file` -> no file; an unwritable folder -> the text, a warning, exit 0.
  7. Run from a linked worktree whose state folder is ignored -> the file is in that worktree; not ignored
     -> in the main checkout only.
  8. No batch, no tracks, no needs -> the four empty lines of value 4.
  9. A title and a direction holding a control character, a bidi override, a `|` and a backtick -> none
     reaches the text or the file.
Journey tracks (`test/status-tracks.test.js`):
  10. `track add` with ids -> `plan.json` holds it; `track list` prints it; each story has a note.
  11. Refused, nothing written: an unknown id; a closed story; a story in another track (the message names
      `track move`); a part whose main story is in another track; a tenth track; a 61-character name; a
      slug that exists; `order` with another set of ids; `--tracks` missing a track.
  12. `move` between tracks, `--first`, `--before`; `remove`; `set --name` keeps the id; `retire` empties
      the track and keeps it; the 21st retired track drops the oldest.
  13. Race: two `track move` of the same story at the same moment -> one track holds it, the other call
      is refused or lands second; the file parses.
  14. A lock held past the timeout -> `locked`, exit 1, the file unchanged.
  15. A subagent's `story track add` -> refused by the gate, nothing written.
  16. A story merged into another, a removed story, a dropped story in a track -> gone from the rows at
      read; the file is cleaned by the next write.
  17. `plan.json` that does not parse -> the view prints with no tracks, Not verified names it, the file
      is not moved or rewritten by the read; `version: 2` -> every write refused.
Rules (unit tests, `test/status-view.test.js`): `stateWordOf` per row and suffix; the cuts of value 15 (9
steps, 7 tracks, 9 rows, `max` 4000 in its order, the never-cut parts intact); the 24-hour merged fold; a
main story's row; the No track table and line; Needs you order and the `+n more` line; each cause of Not
verified; the phase line's four forms; `shortTitle` after its move (the dashboard's tests still pass).

Part 2. Journey readers (`test/status-readers.test.js`):
  1. Session start: `story orchestrate` on a project with a batch and a track -> the view's five parts are
     in the output once; no `Checkpoint (` line, no `◆` line, no `Needs you: <n> merges` line.
  2. A compact: the hook runs -> `session.json` holds `checkpoint: { at, trigger }` and no `text`; the next
     `story orchestrate` prints the view with a story's state as of now, not as of the compact (a fact
     recorded between the two is in it).
  3. An old `session.json` with `checkpoint.text` -> the text is not printed; the next save drops it.
  4. `handoff.checkpoint: false` -> nothing saved; the view still prints at session start.
  5. Away return: with Away started two hours ago, one story merged since, one red since, one proposal
     logged since and 40 Inbox ideas -> `story status --since away` shows the merged row, the red line and
     the proposal line; the word `triage` and any `about <n> min` are absent.
  6. `BACK_CONTEXT` names `trickster story status --since away` and no "block"; `endedLine` names `story
     status`.
  7. `--since away` with no start recorded -> the hand-off's time; with neither -> 24 hours.
  8. The hook's limit: 1000 stories, 9 tracks of 60 -> the text is at most 4000 characters, the never-cut
     parts intact; the model returns within the budget of value 9 with every git read stubbed slow.
  9. Skills: `modes.md`, `SKILL.md` and the session-end skill name `story status`; none asks for a report
     file or says "show the block again".
Part 3. Journey goal steps (`test/status-goal.test.js`):
  10. No stored steps -> the derived steps of value 13; `step add` three steps -> those three, in order.
  11. A step tied to a story follows its state and counts done at `merged`; tied to a PR: open, merged.
  12. Refused, nothing written: a 13th step; a 101-character text; a typed state on a tied step; an
      unknown step number; a subagent's call; `step add` with no open batch (`No goal set`).
  13. A new `batch set` -> the old steps are not printed; the next write drops them from the file.
  14. Race: `step done 2` and `step drop 2` at the same moment -> one result, the file parses.
Rules (unit tests): the step state order of value 14; `since` resolving; `checkpoint.js` exports after the
deletion (`LIVE_STAGES`, `runningAgents`, `isLive`).
Test files: `test/status-readers.test.js`, `test/status-goal.test.js`.

## Failure modes

- `plan.json` unreadable: tracks, steps and notes are missing from the view and Not verified says so; a
  write command refuses and names `trickster doctor`. No reader repairs it.
- The view is old or unreadable: states print from the facts alone or `state unknown`; Not verified says so.
- A reader's time limit (session start: 11 s for orchestrate; the compact hook): the model reads files
  only; the one slow read (specs) has its budget (value 9).
- A track holds only closed stories: its table is `Merged: <n>`; the owner retires it.
- Two sessions write at once: the list's lock orders them; the second sees the first's change.

## Known limits

- `plan.json` is not in the write log of #689 part 0a: a change outside the tool is not detected.
- The owner's confirmation of a track change is a rule for the main conversation and a refusal for
  subagents, as with main stories today; the Allow prompt comes with #689 part 0b.
- "Shipped, waiting on CI" cannot tell a red CI run without a PR read; orchestrate passes one, a plain
  `story status` does not, and says `mergeable PRs not listed`.
- An agent that works on no story has no row; the running agents are not a part of the form.
- One suffix a state: a parked story that also needs the owner shows `parked` only; Needs you lists it.

## Design probe

- Not covered: a story that belongs to two directions (one track at most); a plan with two goals at once
  (one batch); a track order that depends on another track.
- General form: view = f(list, facts, plan); every reader is the same call with another `since` and `max`.
- Quick win: part 1 alone replaces the hand-written plan file.

## Status

06-12: written with the main file. Not built. Part 2 waits for part 1; part 3 for part 2.

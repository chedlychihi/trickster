<!-- template: spec -->
# Story status and tracks: parts 2 and 3 (story #698)

The second file of `docs/specs/status-and-tracks.md` (parts 1a and 1b, values 1-17). Part 2 makes every
reader print the one view; part 3 adds the stored goal steps. Value numbers continue. Also here, for every
part: the owner's example of the form, the alternatives, who owns what, the failure modes, the known limits.
The test rows: `docs/specs/status-and-tracks-tests.md`.

## Spec values

Part 2: the readers switch over (needs part 1a only).

18. One call for every reader: `statusText(statusModel(…), { max: 4000 })`. A reader adds no line of its
    own about the plan, the batch, the stories in flight or what needs the owner. A hook passes a
    `deadline` of 3000 ms for the whole model: a read not done by then is skipped and named in Not verified
    (value 11), and the text has its hard clip (value 12), so a hook always returns in time and in size.
    A skipped read is named `facts not read`, `PR and branch states not read`, `check files not read` or
    `session hand-off not read`; the list itself is always read. `status.md` is whole, never cut at 4000.
19. What a fresh session needs, kept from the checkpoint text. (a) A fourth suffix, `, <role> working` (the
    story's `agent`, with news in the last 2 hours); the order is `needs you`, `waits for #n`, `silent <n>
    h`, `<role> working`, still one at most, so a compacted orchestrator sees an agent is on the story and
    starts no second one. (b) For rows 9-15 of value 5 with an open step: the tail `; next: <the step, 30
    characters>` after the state (where a stopped job stopped). The tail is outside the 40 characters and
    is cut first to keep the line under 118.
20. Notes, a sixth part, printed last and only when a session hand-off text exists: `## Notes (saved
    <time>)` and the text of `story handoff session "<text>"` (`readSession`) up to its stored limit (4000
    characters), each line through `oneLine`. It is in `status.md` too and is not counted in `max`. The
    session-end skill writes there only what the view cannot say and keeps its lines `Milestones this
    session: …` and `Next: …` (the planner still reads the hand-off's story ids).
21. Session start. `scripts/hooks/welcome.js` builds the view itself, in process (file reads only, specs
    budget 1000 ms, value 18's deadline), for every source, a compact included, and runs its probe as
    `story orchestrate --no-status`: a probe that times out loses the left-out rows, never the view.
    `story orchestrate` run by hand prints, in order: the left-out rows as today, the view, `What changed
    since the last hand-off` as today. Deleted from `orchestrate.js` `main`: the print of the hand-off
    text (119; it is the Notes part now), of `session.checkpoint.text` (120-121), of `batchLine` (129-130)
    and of `needs.line` (142; the Away plan line stays: an offer, not state). With `needs.line` go its spec and
    triage counts, minutes and "Done when" line (owner 08-12). Flags and exit codes stay.
22. The compact hook (`scripts/hooks/checkpoint.js`) clears the context mark as today and writes
    `status.md` (specs budget 0); it saves nothing else. `handoff.checkpoint: false` turns the file write
    off; the view prints at session start either way. Deleted: `checkpointText`, `MAX`, `PAST`,
    `inProgress`, `openStep` in `scripts/story/checkpoint.js` (about 25 lines; `LIVE_STAGES`,
    `runningAgents`, `isLive` stay: the context warning reads them) and `saveCheckpoint` with the
    `checkpoint` field of `session.json` (about 12 lines). An old stored `checkpoint` is ignored and gone
    with the next hand-off save. A failure is a `hook-failed` fact as today; the hook never blocks.
23. `--since <ISO>` widens the 24 hours of values 8 and 16 to that time and adds to Needs you one line per
    story with a `red` fact since then (`#id (title): check red since <HH:MM>`). It adds no part. While
    Away is on, a `story status` with no `--since` uses Away's start (the key exists while the mode is on).
24. The night report. Today it is a file written by hand; no code writes one. The rule in
    `skills/orchestrate/modes.md` ("stop at the length … with the list updated and a session hand-off
    saved") becomes: run `trickster story status` (Away is still on: value 23); that output and
    `status.md` are the night report; no other report file is written.
25. The Away return. `scripts/hooks/guided-collab.js` reads Away's start BEFORE it ends Away (ending
    unsets the key) and puts the time in the context text: `run trickster story status --since <ISO> and
    show it`. The time-up path keeps the start beside the ended marker when the marker is written (one
    more key, removed with it); `welcome.js` `endedLine` and the hook's "summary waited" line then name
    `trickster story status --since <ISO>` in place of `trickster story handoff`. No start readable: the
    text names plain `trickster story status` and says `the last 24 hours`. The return shows what merged,
    what went red, the proposals and questions logged since. It asks nothing about triage and prints no
    backlog count and no time estimate; the attended block is offered at session start and when the owner
    leaves, never at the return (#692). There is no `--since away` keyword.
    The return's `awayLines` (waiting PRs, new questions, red runs) stay in the hook's context, beside the
    view (owner 08-12).
26. Replaced and edited. Replaced: a plan file and a night report written by hand (a project's old ones
    are its own files, never deleted by the tool); the checkpoint text; orchestrate's batch, hand-off and
    Needs-you lines. Kept: `session.json` (the notes and their history of 20), `handoffs/<id>.json`.
    Edited in the same PR: `skills/orchestrate/SKILL.md` ("Leaving: the Away block"), `modes.md`,
    `notice.md`, `skills/session-end/SKILL.md` (step 5), `rules/workflow-block.md` if it names the
    checkpoint; `docs/specs/session-checkpoint.md` gets one line (its text superseded by value 22).

Part 3: goal steps (needs part 1b).

27. The current goal's steps, stored in `plan.json` `goal: { batch, steps: [{ n, text, story, pr, state,
    done }] }`; `batch` is the open batch's name at the write; 12 steps, `text` 1-100, `state` 0-40.
    Commands, main conversation only (value 17 refuses a subagent), written as value 14 says:
    - `story status step add "<text>" [--story <id> | --pr <n>] [--before <n>]`;
    - `story status step state <n> "<a few words>"`; `step done <n>`; `step drop <n>`; `step clear`.
    A step's state, first match: `done` typed -> `done`; tied to a story -> that story's state of value 5,
    done when `merged` or `ended`; tied to a PR -> from the view alone: `PR #n open`, `merged` (done), `PR
    #n not in the view`; else the typed state, `not started` when none. A typed state on a tied step is
    refused (`step <n> follows #<id>`). A step's number is stable (never reused: not after drop, clear or a new
    batch). A tied PR closed without merge shows the word `closed` (not done). With stored steps for the open batch the table shows them and not
    the derived ones (value 9); the heading counts the steps not done. `--json` steps gain `pr`.
28. Steps of another batch: when `goal.batch` is not the open batch's name (a new `batch set`, `batch
    clear`), the stored steps are not printed and the next plan write drops them. `step add` with no open
    batch is refused (`No goal set`). Nothing else ends a step.

## The form (the owner's example, 05-12)

The owner picked this hand-written file as the form. Rows over 120 characters are shortened here (a few
stories left out); "first project" stands where the file named a project that uses trickster. The values
print the same parts in the same order; the phase line is the batch's name and goal (no stored phases).

```
**Big plan: phase 1 (prep).** Dashboard, first-project gate, first-project first use, #661 follow.

## CI on GitHub: 4 steps left
| Step | State |
|---|---|
| #673 Part A (required CI run) built | done, `8f529d28` + test fix |
| Light check | running |
| Card + security review, ship, train | waiting on check |
| Dev tag, pin update PR | not started |
| PR #246 (CI on GitHub route): sync, re-check, delta reviews, merge | waiting; approved at `bc0fabec` |
## Track 1: one cheap, truthful gate
| Story | State |
|---|---|
| #673 A (required CI run) | check running |
| #703 (every red leaves evidence) | Codex built, review approved, collect running |
| #677 (gates read the profile) + #612 (test only what a change touches) | next spec Q&A |
| #714 (heavy slots follow the machine) | filed, owner decision logged, needs spec |
| #715 (reviews beside the check) | filed, needs spec |
| #706 (parallel lanes here), #708 (split long test files) | filed |
| #705 (lanes as parallel CI jobs), #700 (rerun only failed files), #712 (router gap) | later in track |
## Track 2: stories
| Story | State |
|---|---|
| #696 (copies log) | check running on `fff0b487` |
| #689 parts 0b-7 (story truth) | specced, not started |
| #698 (one status file: plan, hand-off, night report) | needs spec Q&A |
| #713 (sweep gap), #707 (hook misses tests-written fact) | filed |
## Track 3: shared code and rules
| Story | State |
|---|---|
| #675 (design probe) | check green, review approved, security CHANGES, fix round running |
| #630 (shared primitives), #694 (trust model) | not started |
## Needs you
- #430 (one story, one PR): retire the parts model or keep "story with parts".
- #698 (one status file): spec Q&A.
- `/trickster:update` in the main checkout after merges.

Not verified: the time estimate assumes green checks; load flakes hit twice today.
```

## Touches

**Part 2. Files and callers**: `scripts/story/orchestrate.js` `main` (caller `cli-cards.js`; run by
`welcome.js`); `scripts/hooks/welcome.js` (the view in process, `endedLine`); `scripts/hooks/checkpoint.js`;
`scripts/story/checkpoint.js` (`LIVE_STAGES` read by `orchestrate.js`; `isLive`, `runningAgents` by
`context-size.js`); `scripts/story/handoffs.js` (`saveCheckpoint` goes; its one caller is the hook);
`scripts/hooks/guided-collab.js` (logic, not only text: the start read before Away ends; `BACK_CONTEXT`
takes the time); `scripts/lib/workflow-mode.js` (the start kept beside the ended marker);
`status.js`, `status-print.js` (value 19, Notes, `--since`); the skill and rule files of value 26.
**Old tests**: `test/session-checkpoint.test.js`, `test/session-checkpoint-lib.test.js`,
`test/helpers/checkpoint.js` (read the checkpoint text: rewritten to read the view and `status.md`);
`test/session-checkpoint-warn.test.js` (reads `isLive`: must still pass unchanged);
`test/session-checkpoint-skills.test.js`, `test/orchestrate-skill.test.js` (skill words);
`test/one-away-mode.test.js` (`BACK_CONTEXT`); `test/switch-part-d-away.test.js` (lines 52-57 read `Away
ended at … the summary waited for you`); `test/attended-away.test.js`, `test/phase4-orchestration.test.js`
(orchestrate's batch and Needs-you lines); `test/story-outside-clean.test.js`,
`test/story-outside-change.test.js`, `test/helpers/outside.js` (the line `Needs you: state changed outside
the tool` stays as it is: test row 18 must not forbid it). Each keeps what it checks, read from the new text.
**Lanes**: story, lib, docs, unit; `test/status-readers.test.js` joins the story lane's `files` and
`command` in the commit that adds it. **Build items**: 8 (orchestrate; welcome; the hook and its
deletions; suffix and tail; Notes; `--since`; the Away start in both paths; skills and rules).
**Part 3. Files and callers**: `tracks.js` or a new `scripts/story/goal-steps.js`; `cli-status.js`;
`status.js`. **Old tests**: none. **Lanes**: story (`test/status-goal.test.js` added to it).
**Build items**: 4 (the step rules; the verbs; the table; the batch change).
**In flight**: #689 (story truth) part 4 moves the repairs into the session-start hook and part 5 changes
`story list`; both touch `orchestrate.js` and `welcome.js`. Part 2 lands before or after part 4: the view
is printed after the repair lines either way.

## Alternatives

- A stored status file updated by each writer: refused by the owner (it goes stale; decision 1).
- Tracks as a field on each story (`track`, `trackOrder`): two fields to keep in step on every reorder and
  a list format change that collides with #689's formats 4 and 5. One small file keeps the order in one place.
- Tracks as main stories: a main story says what belongs together and closes through its parts; a track
  crosses main stories and never closes (owner decision 2).
- `plan.json` inside `stories.json`: same lock, but a format bump; rejected for the same collision.
- Stored phases and a stored "not verified" sentence: two more hand-written lines that go stale; the batch
  gives the phase line and the model derives what it could not read (review 1, finding 6).
- GitHub check data passed in by one reader: the same view would differ by reader and `status.md` would
  flip between them (review 1, finding 3).

## Ownership

- #689 (story truth) owns the computed stage, end, why and source, `view.json`, the groups of `story list`
  and `--where` (its value 14), the checkpoints (16), the repairs at session start (12) and the ask verbs
  (1). This story never computes a stage: `stateWordOf(item, facts, extras)` reads what `store.read()`
  gives. Part 1a lands on today's stage words; #689 part 2 rewrites rows 9-19 of value 5 for its new stage
  inputs in its own PR, and its part 6 makes them read the first open checkpoint; the printed words stay.
  `story list --where` uses `stateWordOf`, and the Needs-you group of `story list` uses `needsLines`
  (value 10): this story owns both functions, #689 imports them. When #689 part 0b is on the base, the
  write verbs of values 15-17 and 27 join its ask list and `plan.json` its guarded files (one line each,
  in the PR that lands second).
- #692 (Away return counts the backlog): part 2 of this story delivers it (open question 2).
- #713 (sweep gap) owns "a filed story that fits a track's direction": it reads `direction`, calls `track move`.
- #339 (status lines in chat) may print the state words of value 5; #540 (`saveSession` without the lock)
  stays its own fix (part 2 removes the hook's write of that file, the one racing writer).

## Failure modes

- `plan.json` does not parse: tracks, steps and notes are missing from the view and Not verified says so;
  a write refuses and names the file (value 14). No reader repairs, moves or rewrites it.
- The view is old or unreadable: states print from the facts alone or `state unknown`; Not verified says so.
- A reader's time limit (the compact hook: 15 s; the welcome: its own budget): the deadline of value 18
  and the spec budget of value 7; what was not read is named, the rest prints.
- A crash between the plan write and the list write: the track holds the story, its note is missing.
- A track holds only closed stories: its table is `Merged: <n>`; the owner retires it.
- Two sessions write at once: the list's lock orders them; the second sees the first's change.

## Known limits

- `plan.json` is not in the write log of #689 part 0a: a change outside the tool is not detected.
- The subagent gate is a text match (value 17); the Allow prompt comes with #689 part 0b.
- The view knows no CI result: `shipped, PR #n open` says nothing about a red or green run, and `waiting
  merge` means an `approved` fact, not GitHub's review state.
- `status.md` is in the main checkout: a session whose project is a linked worktree gets the path printed
  and may not open it in its file pane.
- An agent that works on no story has no row. One suffix a state: a parked story that also needs the owner
  shows `parked` only; Needs you lists it.
- The time-up Away path with no start kept (an Away begun on an older version) shows the last 24 hours.

## Design probe

- Not covered: a story that belongs to two directions (one track at most); a plan with two goals at once
  (one batch); a track order that depends on another track.
- General form: view = f(list, facts, view file, plan); every reader is the same call, another `since`.
- Quick win: part 1a alone replaces the hand-written plan file and is all part 2 needs.

## Test plan

The numbered rows for every part: `docs/specs/status-and-tracks-tests.md`.
Test files: `test/status-readers.test.js`, `test/status-goal.test.js`.

## Status

06-12: written with the main file; spec review 1 applied. Part 2 tests first: c7f91bec; built (#787). Part 3 waits for
part 1b.
Part 3 (#799) tests first: e012be4a; built.

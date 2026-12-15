<!-- template: spec -->
# The new dashboard: story window (#940)

Part of `docs/specs/new-dashboard.md` (that file is at its size limit; this one holds the story window and its tests).

## Spec values

Owner 14-12: the three parts that had no picture are drawn, not cut; "Build this". The states are in the drawing (`#story-todo`, `#story-collect`, `#story`).

- Start prompt: a To do story shows the prompt with Copy in place of the old button. With a job card it is the card's brief line, else "Start story #N (title) with trickster: spec first, then failing tests, then the build."
- Codex: the job's changes are a list (file, lines added and removed, new or deleted), a file opens its diff. Collecting is the command to copy with its no-sandbox warning, never a button; the Board's row under "Needs you" shows the same command.
- Agent runs: one row per agent with role, time, duration, outcome, "Read" (input plus cache write) and "Written" (output) tokens; cache reads are not shown; unrecorded tokens show "–". The critic's lines below fix the rest.

Critic's lines, taken (owner 14-12 picked "Read"):

- Data: `/api/state/story/<id>` gets `prompt` (text), `runs` [{role, at, seconds, outcome, read, written}] (all of the story's rows) and `codex` {state, reason, startedAt, finishedAt, files [{path, added, removed, kind: new|deleted|changed|binary}]}. A file's diff comes from `GET /api/codex/<id>/diff?file=<n>`, n the place in that list, never a path; at most 2,000 lines; the diff is read once per finished job and kept.
- Runs: one row per agent id (its latest tokens and seconds: a resumed agent's row is cumulative). DONE, DONE_WITH_CONCERNS, APPROVED and ended read "done"; CHANGES "changes"; BLOCKED "blocked"; there is no "stopped". A running row comes from the running agents; the Codex row from the job, tokens "–". No rows recorded (or older than `state.retentionDays`): no section.
- Command: `trickster codex collect <id>`, without `--yes` (the command asks in the terminal). The warning, in the window and on the Board's row: "Collect runs the job's code on this PC with no sandbox. Read the changes first."
- Prompt: shown on a To do story, and on a Building story with a card and no agent or job, not on hold. With a card: "Start story #N (title) with trickster: its job card is saved (trickster story card brief N)."; a `codex` card: `trickster codex run N`; without a card the sentence above, without "spec first, " on the tiny route.
- Codex states: running (a line with the time), done (list and command), done with no change (one line), red (the job's reason and `trickster codex run N`), collected (one line with the time), unreadable (the reason and Try again).
- Test plan, added to new-story-window: markup in a file name and in a diff line stays text; a file number outside the list is refused; a job whose git settings changed shows the refusal; each Codex state; runs with a resumed agent; a browser that refuses the copy.

## Test plan

Journey new-story-window (`test/journeys/new-story-window.test.js`): each stage's form, every change, the address.
Its files: `new-story-window-codex` in `test/journeys/` (prompt, Codex, runs), `new-story-data` in `test/dashboard/`.

## Status

Tests first: d3938a8bb.

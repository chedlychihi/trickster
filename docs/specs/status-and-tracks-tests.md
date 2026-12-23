<!-- template: spec -->
# Story status and tracks: the test plan (story #698)

The third file of `docs/specs/status-and-tracks.md` (parts 1a, 1b) and `status-and-tracks-parts.md` (parts
2, 3). Rows are numbered across the parts; a value number names the value a row guards.

## Spec values

None of its own: values 1-17 are in the main file, 18-28 in the parts file.

## Test plan

Every journey runs in a temp project whose folder has a space and a non-ASCII letter. The clock is passed
in (`now`, to the model and to `statusText`); `specSources` gets a stubbed `git` (`{ git }`); a check file's
pid comes from a helper: one no process can hold (dead) and the test's own (alive). A `gh` stub fails the
test when anything runs it.

Part 1a. Journey status (`test/journeys/status.test.js`):
  1. A list with a batch and stories in each stage -> the parts print in the order of value 3;
     `status.md` holds the same text under its first line; the last line names the file.
  2. The same inputs twice, the same `now` -> the same text, the `silent <n> h` suffix included.
  3. Each row of value 5 -> a story built from that row's facts prints that word; a story matching two
     rows prints the first. Row 9: a check file with the dead pid does not print `check running`, one with
     the live pid and a pending lane does.
  4. Total list: for every stage (`STAGE_IDS`, `doing`, `hidden`, one extension stage) crossed with every
     latest-fact kind and with none -> the id is one of the 19; `not-started` only for todo or spec with
     no latest; the extension stage prints its own label, never `not started`.
  5. A story with `needs`, one with an open `after`, one with a silent agent, one with all three -> one
     suffix, in the order of value 6.
  6. `--json` -> the keys of value 12; nothing cut with 60 stories in flight; no file written.
  7. `--no-file` -> no file; an unwritable state folder -> the text, a warning on stderr, exit 0.
  8. Run from a linked worktree -> the file is in the main checkout's state folder, none in the worktree;
     the last line is that absolute path.
  9. No batch, no needs, nothing in flight -> the empty lines of value 3.
  10. The title, hold reason, `needs`, branch, batch name and goal each holding ESC, U+202E, a line
      separator, `|`, a backtick, `<` and `[` -> none reaches the terminal text, `--json` or the file.
  11. `--since nonsense` -> the message, exit 1, nothing printed or written. `--since` three days ago -> a
      story merged two days ago is on the Merged line; without it, not.
  12. Needs you: a story with `needs`; a story at `stage` merge with a latest `approved` (a merge line); an
      open PR without it (no line); a story at look; two proposals on one story (one line); nine lines ->
      eight and `+1 more`.
  13. A view 12 minutes old -> its Not verified cause; an unreadable view -> `state unknown` for a story
      with a branch; a spec budget of 0 -> `not started` and its cause; all read -> the "nothing" line.
  14. A batch holding a dropped story and an id no longer in the list -> the first counts done (`ended`),
      the second is skipped; `<n> steps left` matches.
Rules (`test/status-view.test.js`): `stateWordOf` per row and suffix; the cuts of value 12 (9 steps, 9 rows,
`max` 4000 in its order; 8 needs of 160 characters with 8 steps -> the hard clip, at most 4000, on a line
boundary, the `+<n> lines` line); the 24-hour Merged line; `needsLines` order; the two phase lines;
`oneLine` (each character class, the clip); `shortTitle` after its move (a 48-character head clipped to
40; the dashboard requires the same function); `readChecks` and `isRunning` from `scripts/lib` (the
dashboard files re-export them); `specSources` with `budgetMs` and a slow `git` stub stops at the deadline.

Part 1b. Journey tracks (`test/status-tracks.test.js`):
  15. `track add` with ids -> `plan.json` holds it; each story has one note; the view shows `## Track 1`,
      the direction, the table; those stories leave `## In flight`; `track list` prints the same lines.
  16. Refused, nothing written (the file's bytes the same): an unknown id; a closed story; a story in
      another track (the message names `track move`); a part whose main story is in another track; a tenth
      track; a 61-character name; a 121-character direction; a 61st story; the slug of an active track;
      `order` with another set of ids; `--tracks` missing a track; `move` into a retired track; `remove`
      of a story in no track.
  17. `move` between tracks, `--first`, `--before`; `remove`; `set --name` keeps the id; `retire` empties
      the track, its id becomes `<id>-r1` and the same name can be added again; the 21st retired track
      drops the oldest. `set`, `order` and `retire` add no note and write no list (no new list copy).
  18. Race: two `track move` of one story into two tracks at the same moment -> afterwards the story is in
      exactly one active track and `plan.json` parses, whichever process won.
  19. A lock held past the timeout -> `locked`, exit 1, the file unchanged.
  20. The gate: a subagent's `story track add|set|order|move|remove|retire`, `story status need add|done`
      and `story status step add` -> each refused with value 17's text, nothing written; its `story
      status`, `story status --json` and `story track list` pass.
  21. A story merged into another, a removed story and a dropped story in a track -> gone from the rows at
      read (the merged-into target shown when it is in no track); `order` passes with the cleaned set; the
      file is cleaned by the next write.
  22. `plan.json` that does not parse -> the view prints with no tracks and names it in Not verified; the
      file's bytes are the same and no set-aside copy exists; a write is refused with value 14's text;
      `version: 2` -> every write refused, the view still prints.
  23. A main story in a track -> one row `parts <k>/<n> merged`, its state its first open part's; a part
      placed in a second track -> refused; a part listed in the same track keeps its own row.
  24. A story merged over 24 hours ago in a track -> `Merged: 1` under the table; `--since` before the
      merge -> its row is back. A track of 60 -> all 60 in `--json`. Nine rows -> eight and a `Later:`
      line; seven tracks -> the seventh is one line.
  25. Notes: `need add`, `need add --story <id>`, `need done <n>` -> printed last in Needs you, the story
      named; a 13th note and a 161-character note refused; a note with a `|` and a bidi override prints clean.
  26. Write order: the list write made to fail after the plan write -> the track holds the story, no note;
      never a note without the track.

Part 2. Journey readers (`test/status-readers.test.js`):
  27. `story orchestrate` on a project with a batch -> the view is in the output once; no `Checkpoint (`
      line, one `◆` status line at the top (#1191), no `Needs you: <n> merge` count line, no `Hand-off (saved` line (the line `Needs
      you: state changed outside the tool` of another producer is allowed).
  28. Session start with the orchestrate probe made to time out -> the hook's context still holds the
      view; the probe was run with `--no-status`; the view is in the context once.
  29. A compact: the hook runs -> the context mark is gone, `status.md` is written, `session.json` has the
      same bytes; a fact recorded after it shows in the next session start's view.
  30. An old `session.json` with `checkpoint.text` -> never printed; gone after the next `handoff session`.
  31. `handoff.checkpoint: false` -> the hook writes no file; session start still prints the view. An
      unwritable state folder -> a `hook-failed` fact, exit 0.
  32. A story with an agent and fresh news -> `, builder working`; after 2 hours without news -> `, silent
      2 h`; an in-flight story with an open step -> `; next: <step>`, the line under 118 characters.
  33. A 4000-character hand-off of several lines -> whole under `## Notes (saved …)`, each line cleaned,
      in `status.md` too; no hand-off -> no Notes part; the parts before Notes are at most 4000.
  34. Away return: Away on since two hours, then "back" -> the context text names `--since` with that
      start (read before Away ended). Running it with one story merged since, one red since, one proposal
      since and 40 Inbox ideas -> the merged row, the red line, the proposal line; no `triage`, no `about
      <n> min`, no "block".
  35. The time-up path: the ended marker written with the start -> `endedLine` and the hook's line name
      `story status --since <ISO>`; no start kept -> plain `story status` and `the last 24 hours`;
      removing the marker removes the start.
  36. Away on, `story status` with no `--since` -> the window starts at Away's start.
  37. The hook's limits: 1000 stories, 9 tracks of 60, 12 needs of 160 characters -> at most 4000
      characters; with every read made slow -> it returns within the deadline and Not verified names what
      was skipped.
  38. Skills: `modes.md`, `SKILL.md` and the session-end skill name `story status`; none asks for a report
      file or says "show the block again"; the session-end skill keeps its Milestones line.

Part 3. Journey goal steps (`test/status-goal.test.js`):
  39. No stored steps -> the derived steps of value 9; `step add` three steps -> those three, in order.
  40. A step tied to a story follows its state and counts done at `merged`; tied to a PR: `PR #n open`,
      `merged`, `PR #n not in the view`; a typed state prints as typed, cleaned.
  41. Refused, nothing written: a 13th step; a 101-character text; a typed state on a tied step; an
      unknown step number; `step add` with no open batch (`No goal set`).
  42. A new `batch set` -> the old steps are not printed; the next write drops them from the file.
  43. Race: `step done 2` and `step drop 2` at the same moment -> afterwards step 2 is done or gone, never
      both, and the file parses.
Rules: the step state order of value 27; `checkpoint.js` still exports `LIVE_STAGES`, `runningAgents`,
`isLive` after the deletion.

Test files: `test/journeys/status.test.js`, `test/status-view.test.js`, `test/status-tracks.test.js`,
`test/status-readers.test.js`, `test/status-goal.test.js`. Each joins its lane's `files` and `command` in
`trickster.config.json` in the commit that adds it.

## Status

06-12: written after spec review 1 (its missing and ambiguous rows added). No test written yet.

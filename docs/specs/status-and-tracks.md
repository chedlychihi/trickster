<!-- template: spec -->
# Feature spec: story status and tracks, one view for every reader (story #698)

Feature: `trickster story status` builds one view of the plan from the story list and the facts each time it
  runs, and tracks (named, ordered groups of stories) give it its tables. Session start, the compact hook,
  the night report and the Away return print this view instead of a text of their own.
Targets: none (terminal text and a Markdown file; no screen).
Goal: owner 05-12: "the night report, handoff, milestones etc. should be one, the same shown to the user in
  file and used by the next session or autocompact/compact hook". Today five writers tell the plan: the
  session hand-off text, the checkpoint text, a night report and a plan file written by hand, orchestrate's
  lines. They drift, and tracks live only in the conversation.
Who: the owner (reads `status.md`, several times a day, also on a phone); the next session, the compact hook,
  the orchestrator in Away (read the same text); the main conversation (writes tracks, steps and notes).
Flow:
  1. Anyone runs `trickster story status` -> the view of value 3 is printed and written to `status.md`.
  2. The owner agrees on a track in chat -> the main conversation runs `story track add|set|order|move`.
  3. Session start, a compact, the end of a night, the owner's "back" -> the same view (parts file).
Who can do what: reading (`story status`, `--json`, `story track list`): everyone, agents too. Writing
  (`story track add|set|order|move|remove|retire`, `story status need|step …`): the main conversation, after
  the owner's answer; a subagent's call is refused by a new line in `scripts/hooks/fact-guard.js` (value 17).
Created / changed: `status.md` (part 1a, generated, value 4); `<state>/plan.json` (part 1b, value 13). The
  story list, the facts log, the config and their formats do not change.
Ends / cleanup: `status.md` is overwritten on each run. A retired track stays in `plan.json` (the last 20).
  Steps of a batch that is no longer open are dropped at the next write (parts file). Nothing else is created.
Settings: none new (`handoff.checkpoint` keeps its meaning for the hook's file write, parts file).
Notifications: none of its own; the readers print it where they printed their own text.
Reuse: `store.read()` (the computed stage, `scripts/story/store.js`), `displayOf` (`history.js`), `needsSpec`
  (`needs-you.js`), `leftOut` (`orchestrate.js`: its agent-silent rule), `specSources` (`specs.js`),
  `readView`, `ageMin` (`view.js`), `withLock`, `writeJson`, `writeText` (`scripts/lib/artifacts.js`),
  `clip`, `extrasOf` (`text.js`), `shortTitle` (`scripts/dashboard/html.js`: moved to `text.js`), `slug`
  (`stages.js`), the batch (`cli-cards.js`), `readChecks` (`scripts/dashboard/data.js`) and `isRunning`
  (`scripts/dashboard/run-rows.js`): both moved to `scripts/lib/check-runs.js`, since story code must not
  require a dashboard file. Kept as they are: `planner.js` `shortName`; `story plan --path` and `planText`
  (a proposal, not state); the gh-based `mergeable` (the dashboard's and orchestrate's own).
  New, none exists (searched `status`, `track`, `plan.json`, `oneLine` under `scripts/`): `status.js` (the
  model), `status-print.js` (the text), `cli-status.js` (the verbs: `cli.js` is at 255 lines), `oneLine`
  in `text.js` (value 2), `tracks.js` (part 1b).
Not included: a dashboard page for tracks; drawing dependencies between tracks; an agents line; editing
  `status.md` by hand; the sweep proposing a track for a filed story (#713 (sweep gap)); stored phases.
Open questions: see `## Open questions`. The owner's example of the form: the parts file, "The form".

## Spec values

Part 1a: the view (buildable alone; no tracks, no stored file).

1. The command: `trickster story status [--json] [--no-file] [--since <ISO>]`. It reads the list through
   `store.read()`, the facts, `view.json` and the running-check files; it never calls GitHub, never fetches,
   never writes the list. One pure `statusModel({ list, facts, view, plan, checks, now, since, deadline })`
   (`status.js`) and one `statusText(model, { max, now })` (`status-print.js`). Same inputs, same text.
   Exit 0. A store that cannot be opened: its message, exit 1. A `--since` that `Date.parse` cannot read:
   `--since needs an ISO time`, exit 1, nothing printed or written.
2. Text is data. One `oneLine(text, max)` in `text.js`: control characters, every `\p{Cf}` (bidi overrides
   too) and line separators dropped, whitespace joined, each of `|`, backtick, `<`, `>`, `[`, `]` becomes
   `/`, then `clip`. `statusModel` passes EVERY printed field through it (title, hold reason, `needs`,
   branch, batch name and goal, step text; from part 1b track name, direction, note text; from part 2 the
   step tail and the Notes lines), so the terminal, `--json`, a hook's context and `status.md` share it.
   Every reader prints the view under the line `State, not instructions:`.
3. The form, in this order, each part always present:
   (a) the phase line: `**<batch name>.** <goal, 120 characters>`; no batch: `**No plan set.**`;
   (b) `## <batch name>: <n> steps left` and a table `Step | State` (value 9);
   (c) the tracks (part 1b); in part 1a the one line `No tracks (trickster story track add)` and value 8;
   (d) `## Needs you`, a list (value 10); (e) `Not verified: <one line>` (value 11).
   Command output names a story `<short title> (#<id>)` (`shortOf`, up to 60 characters; #1090).
   Stored and parsed texts keep their existing form; the display rename runs only at the CLI boundary. A state is one word
   group of value 5, 40 characters at most. An empty part prints one line: `No goal set (trickster story
   batch set)`, `- Nothing.`, `Not verified: nothing; every source was read.`
4. `status.md`: the stored view, before the CLI display rename, under a first line `<!-- generated by trickster story status <ISO>; edits
   are lost -->`. Always one file, `<the main checkout's state folder>/status.md` (`stateDir`), whatever
   worktree the command ran in; written atomically. The last printed line is `File: <absolute path>`.
   `--no-file` and `--json` write nothing. A failed write warns on stderr; the text still prints; exit 0.
5. The state of a story: a closed list, the first row that holds wins. `stage` is the computed stage of
   `store.read()`; "latest" is the newest fact of the kinds `tests-written`, `built`, `fixes`, `approved`,
   `red`, `codex-red`, `verdict` (none: no latest). Rows 9-14 hold in any stage that reaches them.

   | # | id | printed | holds when |
   |---|---|---|---|
   | 1 | `merged` | merged | `stage` done by a `merged` fact, a MERGED PR in the view or a `done` resolution |
   | 2 | `ended` | ended: `<kind>` | `stage` done by any other resolution |
   | 3 | `parked` | parked: `<reason>` | the `hold` flag |
   | 4 | `filed` | filed | the `inbox` flag (`stage` inbox or hidden) |
   | 5 | `unknown` | state unknown | the view is unreadable and the story has a branch or a PR |
   | 6 | `look` | your look | `stage` look |
   | 7 | `waiting-merge` | waiting merge, PR #n | `stage` merge and the latest is `approved` |
   | 8 | `shipped` | shipped, PR #n open | `stage` merge otherwise |
   | 9 | `check-running` | check running | a check file of its id or branch for which `isRunning` holds |
   | 10 | `check-red` | check red | the latest is `red` or `codex-red` |
   | 11 | `approved` | approved, not shipped | the latest is `approved` |
   | 12 | `review` | review | the latest is `built`, or a `verdict` that is not CHANGES |
   | 13 | `building` | building / fix round | `stage` building; `fix round`: latest `fixes` or a CHANGES `verdict` |
   | 14 | `tests-written` | tests written | `stage` tests, or the latest is `tests-written` |
   | 15 | `in-progress` | in progress | `stage` doing or checks |
   | 16 | `specced` | specced, not started | `stage` todo or spec and a spec names the story (`specSources`) |
   | 17 | `no-spec` | no spec | `stage` todo or spec, `needsSpec` holds, no spec names it |
   | 18 | `not-started` | not started | `stage` todo or spec, no latest |
   | 19 | `stage` | at `<stage label>` | any stage no row above names (an extension stage) |

   Row 18 is never a default: a pair of stage and latest fact that reaches the end prints row 19 with the
   stage's own label. No other word is ever printed as a state. Row 8 says nothing about CI: the view holds
   no GitHub check data, and no reader passes any in.
6. One suffix at most, in this order, inside the 40 characters: `, needs you` (the story's `needs`),
   `, waits for #n` (an open `after`), `, silent <n> h` (an agent on it, no news for 2 hours: `leftOut`'s
   rule, read from the story alone). Part 2 adds a fourth (parts file).
7. Spec presence (rows 16-17) is read only for To do stories that print a row, through `specSources`, which
   gains `budgetMs`: one deadline across its git calls. The CLI and `story orchestrate` pass 2000; past it
   the rest read `not started` and value 11 says so.
8. Stories outside a track (in part 1a: every story). Open stories in flight (rows 5-15) print as one table
   `## In flight`, 8 rows, the list's order; the others as one line `Not started or filed: <n> open stories
   (trickster story list)`. A story merged in the last 24 hours (or since `--since`) prints one line
   `Merged: title (#a), title (#b) +<n>`. From part 1b only stories in no track print here.
9. The current goal is the open batch (`list.batch`: name, goal, ids; set by the accepted Path,
   `skills/orchestrate/plan.md`). The steps table is derived: one step per batch story in the batch's
   order, `title (#id)` and its state; done = `merged` or `ended`; `<n> steps left` counts the rest. A
   batch id no longer in the list is skipped. Part 3 adds stored steps (parts file).
10. Needs you, one function `needsLines(list, facts, view)` (the Needs-you group of #689's `story list`
    imports it), 8 lines shown, in this order: each open story with `needs` (`title (#id): <needs, 100>`);
    each story at row 7 (`title (#id): merge title (PR n)`); each story at `look` (`title (#id): your look`);
    proposals, one line a story (`title (#id): <n> proposals`); from part 1b the stored notes. More than 8:
    `- +<n> more (trickster story status --json)`. All of it is local: the view's PR state and facts.
11. Not verified: one line, derived only, its causes joined by `; `: the view is over 10 minutes old (`PR
    and branch states are <n> min old`) or unreadable; the check files are unreadable; the spec budget or
    the deadline ran out (`spec presence not read for <n> stories`, `<part> not read`); from part 1b
    `plan.json` unreadable. A caveat the main conversation wants kept is a Needs-you note (value 16).
12. Cuts for a phone, and `--json`. Before the CLI display rename, a table line is under 100 characters (title 40, state 40). Shown: 8
    steps (done steps fold first into `Done: <n>`), 8 rows a table, 8 needs. `statusText(model, { max:
    4000 })` for a hook: when over, in this order, the Merged line loses its titles, track tables from the
    last become one line each, the In flight table becomes a count; still over (a `max` below what the
    8 cut needs of 100 characters and 8 steps need; 8 needs never pass 4000): a hard clip of the whole uncut text
    at `max` on a line boundary, last line `+<n> lines (trickster story status)`. `--json` prints the whole
    model, nothing cut: `{ version: 1, at, since, phase: { name, goal }, goal: { title, left, steps: [{ n,
    text, state: { id, text }, done, story }] }, tracks: [], noTrack: { rows: [{ id, title, state }],
    open, merged }, needs: [{ text, story, source }], unverified: [text], file }`. Texts are cleaned.

Part 1b: tracks and Needs-you notes (the stored file).

13. The stored shape, `<state>/plan.json` (only what cannot be derived; a missing file is an empty plan):
    `{ version: 1, tracks: [{ id, name, direction, stories: [ids], retiredAt }], goal: { batch, steps }
    (part 3), needs: [{ n, text, story, by, at }] }`. Limits: 9 active tracks; `id` is `slug(name)`, 1-30
    characters, unique among ACTIVE tracks (a retired track's id becomes `<id>-r<n>`, so its name is free
    again); `name` 1-60; `direction` 1-120, one line; 60 stories a track; 20 retired tracks kept (the
    oldest goes); 12 needs, `text` 1-160. A value over its limit is refused, never cut. Unknown keys are
    kept (`extrasOf`).
14. Reads and writes. Read: a plain `fs.readFileSync` and `JSON.parse` (as `view.js`), never a helper that
    moves a corrupt file aside; a file that does not parse reads as `{ unreadable: true }`. Write: one
    `store.change(apply)` call, so the list's lock is taken once and never nested (`withLock` is not
    re-entrant). Inside it: the checks against the list, then `plan.json` written atomically FIRST, then
    the list (only when a note is added); a crash leaves a plan without its note, never the reverse. A
    write that adds no note returns no list, so no list write and no copy. Refused, nothing written: a
    `version` above 1 (`plan.json was written by a newer trickster`, 409, the check `store.change` makes
    for the list); a file that does not parse (`plan.json does not parse: fix or delete <path>`); a lock
    timeout (`locked`, exit 1). No hook, reader or agent writes the file.
15. A track is a name, one line of direction and an ordered list of story ids (owner decision 2). A listed
    id is a main story or a plain story. A story is in one ACTIVE track at most; a part of a main story may
    be listed only in the track its main story is in (any track when its main story is in none). Main
    stories stay what belongs together; a track says in which order and why. `<track>` is an active
    track's id or its number as printed:
    - `story track add "<name>" --direction "<line>" [<id>…]`;
    - `story track set <track> [--name "<name>"] [--direction "<line>"]` (a rename keeps the id);
    - `story track order <track> <id>…` (the track's set of ids as cleaned at read, value 16; another set
      is refused); `story track order --tracks <track>…` (every active track named once);
    - `story track move <id> <track> [--first | --before <other id>]` (default: last); `track remove <id>`;
    - `story track retire <track>` (its stories leave it; `retiredAt` set; never deleted);
    - `story track list` (read only: `statusText` of the track part alone; `--json`: that slice).
    Refused, naming the fix: an unknown story; a closed story on `add` or `move`; a story already in a
    track (`title (#n) is in track <x>: trickster story track move n <this>`); a retired or unknown track; `remove`
    of a story in no track; a limit of value 13; a name whose slug an active track has. Each write prints
    one line (`Track 2 (stories): status and tracks (#698) moved in, 4 stories`). `add`, `move` and `remove` leave one `note`
    log entry on each story they place; `set`, `order` and `retire` leave none.
16. The tracks in the view: per active track, in stored order, `## Track <k>: <name>`, its direction as one
    line, a table `Story | State`, 8 rows in stored order with rows 5-15 kept first; the rest fold into
    `Later: title (#a), title (#b), title (#c), title (#d) +<n>`. 6 tracks shown, the rest one line each
    (`Track <k>: <name>, <n> open`). A story merged in the last 24 hours (or since `--since`) keeps its
    row; older ones fold into `Merged: <n>`. An ended or removed story leaves the track at read; a story
    merged into another is replaced by that story when it is in no track; the file is cleaned at the next
    write. A main story is one row, `<title> (#<id>) parts <k>/<n> merged`, its state that of its first
    open part in list order; its parts listed in the same track keep their own rows. `--json` gains
    `tracks: [{ id, n, name, direction, rows, later, merged }]`. Needs-you notes: `story status need add
    "<text>" [--story <id>]`, `story status need done <n>`; printed last in Needs you, the story named.
17. The subagent gate: one more line in `scripts/hooks/fact-guard.js`, matching `story track
    (add|set|order|move|remove|retire)` and `story status (need|step)` (so a plain `story status` and
    `story track list` pass): `Tracks and plan notes are the owner's: report it in your hand-off`. It has
    the text-layer limits of the guard's other lines (a variable, a script file).

## Touches

**Part 1a. Files and callers**: new `scripts/story/status.js`, `status-print.js`, `cli-status.js`
(`cli.js` routes `status`); `text.js` (`oneLine`; `shortTitle` in, re-exported by
`scripts/dashboard/html.js`, so its callers `band.js`, `board-card.js`, `goal.js`, `topbar.js` do not
change); new `scripts/lib/check-runs.js` (`readChecks`, `isRunning`; re-exported by
`scripts/dashboard/data.js` and `run-rows.js`; callers `band.js`, `panel-handoff.js`, `run-rows.js`);
`specs.js` `specSources` (`budgetMs`; callers `planner` reads through `cli-more.js`, `scan` in `overlap.js`).
**Old tests**: none changes (the re-exports keep the dashboard's tests as they are).
**Lanes**: story, dashboard, unit. Each new test file goes into its lane's `files` and `command` in
`trickster.config.json` in the commit that adds it (`test/journeys/status.test.js`,
`test/status-view.test.js`: story lane).
**Build items**: 6 (model and state words; print and cuts; `status.md` and the command; `oneLine`; the
check-runs move; the spec budget).
**Part 1b. Files and callers**: new `scripts/story/tracks.js`; `cli-status.js` (`track`, `status need`);
`status.js`, `status-print.js` (the track tables, the notes); `scripts/hooks/fact-guard.js` (value 17).
`store.js` is not changed (`change` is called as it is).
**Old tests**: none changes; the guard's rows are new, in `test/status-tracks.test.js`.
**Lanes**: story, unit (the hook test with the story lane's file). **Build items**: 5 (the file's read and
write; the track rules and verbs; the tables; the notes; the guard line).
**In flight**: #689 (story truth): its part 0a is on a branch (`copies-log.js`, `store.js`); it lands
first. Part 1a lands on today's stage words; #689 part 2 carries the rewrite of rows 9-19 of value 5 in
its own PR, guarded by test row 3. PR #249 (design probe) changes `rules/feature-spec.md` only. No open PR
changes `orchestrate.js`, `checkpoint.js` or `handoffs.js`. Parts 2-3 and who owns what: the parts file.

## Alternatives and non-goals

The options weighed and why each lost: the parts file, "Alternatives". Non-goals: "Not included".

## Rollout

Four PRs, each shippable alone:
- 1a. The view (values 1-12): about 300 changed lines with tests. Replaces the hand-written plan file.
- 1b. Tracks and notes (values 13-17): about 250. Needs 1a.
- 2. The readers switch over (parts file): about 350, more deleted than added. Needs 1a only.
- 3. Goal steps (parts file): about 200. Needs 1b.
No format changes: `plan.json` is a new optional file (missing = empty), `stories.json` stays format 3, the
config stays format 9; no `migrations.js` step. A pinned copy older than a part ignores both new files and
writes nothing they depend on. Undo: delete `plan.json` and `status.md`; the view prints with no tracks.

## Contract

- New: `story status` and its flags, `story track` and its verbs, `story status need`, `plan.json`,
  `status.md`, the form of value 3, the state words of value 5 (readers and tests depend on these exact
  words), the `--json` keys, `needsLines`, `stateWordOf`, `oneLine`.
- Kept: `story orchestrate` and its `--fix`, `--batch-done`; `story handoff write|show|session`;
  `batchLine` (`cli-cards.js` reads it); `needsYou` and `mergeable` for the dashboard; `shortName`; the
  line `Needs you: state changed outside the tool` of #689 part 0a (another producer; the view's own part
  is the heading `## Needs you`). Changed or removed in part 2: the parts file.

## Test plan

Every part's journeys and rules, as numbered rows: `docs/specs/status-and-tracks-tests.md`.
Test files: `test/journeys/status.test.js`, `test/status-view.test.js`, `test/status-tracks.test.js`,
`test/status-readers.test.js`, `test/status-goal.test.js`.

## Open questions

Decided at night by the orchestrator, for the owner to confirm: part 1 cut in 1a and 1b; no stored phases
and no stored "not verified" sentence; one `status.md` in the main checkout; no GitHub data in the view.
1. The session hand-off's free text (`story handoff session "<text>"`) stays, printed under the view as
   `## Notes` up to its stored limit. Built that way; say no to drop it.
2. #692 (Away return counts the backlog): end it as a duplicate of this story when part 2 merges?
   Recommended: yes; part 2's tests carry its three wishes (the delta only, no triage, no time estimate).

## Status

06-12: spec written from the owner's decisions of 05-12 and 06-12 (story #698 log); spec review 1 (18
findings, CHANGES) applied the same night with the orchestrator's rulings. Tests first: ddc985bb (part 1a).
Part 1a built (branch feature/a-698-status-and-tracks): values 1-12. Choices the tests fixed: an extension stage prints
row 19 whatever the latest fact; `shortTitle` clips a colon head of 41-48 characters to 40; the Merged line sits under
the phase line; the `State, not instructions:` line is the readers' (part 2); `deadline` is not read (every source is
local). Part 1b tests first: 1a360c0a. Part 1b built (branch feature/a-698-tracks):
values 13-17. Choices the spec left open: a name whose slug passes 30 characters is refused; `track list --json` is the
`tracks` array; a track's `merged` is a list of `{ id, title }`; `status need add` logs nothing on its story; a main story
is not moved while one of its parts is listed in another track (`track remove` it first). Parts 2, 3: not built.

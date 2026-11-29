<!-- template: spec -->
# Dashboard part 3, routes: Answer, Inbox triage, Stop, the running record (story #74)

Part of `docs/specs/dashboard-part3.md` (its head lines hold for this file: feature, flow, touches, reuse, after):
who acts on the Board, the three POST routes, the running record a check writes, Running now and the sidebar.
Changed by #342 (`docs/specs/board-redesign.md`, part 1): the Running now strip, the pipeline line and the Needs you
strip give way to the In flight band (running checks, ships and trains: graph and live console), the rail (agents and
last runs, Waiting first use), the stage bar with its legend and the header's needs-you popover; Flat is the default.
The running record also carries each lane's live `tail` (its last 6 lines, at most once a second) and a ship's `steps`.
Pictures: `docs/specs/pictures/dashboard-part3-1.png` (Running now), `-5.png` (Inbox forms).
Targets: `docs/specs/pictures/dashboard-part3-1.png@1448485`, `-5.png@2383979` (owner confirmed)

## Spec values

### Who acts

- The three routes are POSTs with part 2's checks: the start token (`x-trickster-token`), JSON only, the body cap
  (16 KiB, 413), Host and Origin (403 with today's texts).
- Whoever posts acts as `you`: every write passes `by: "you"` (log entries, facts, the triage rule, a stop request).
  The server never reads `TRICKSTER_AGENT` or a git or GitHub login for this. #22's gate (`typedSet`) sees `you`, so a
  decline, a `wont-do` or a stop from the Board is the user's own, never a `later` proposal.
- Away: a POST neither needs nor ends Away (only a typed message ends it, `attended-away.md` step 6); Away's agents do
  not use these routes (Away never stops a process the user started).
- The start token is only in the served page; anything that holds it acts as `you`, as today's add and stage routes.

### Answer

- `POST /api/stories/<id>/answer` body `{ text, expect }`: `text` a string, 1-2000 characters after trim; `expect` the
  card's `data-updated` (part 2's rule); a missing `expect` is 400 `expect is required`, here and in Inbox triage.
- Under the store lock: `expect` checked, then a log entry `{ at, by: "you", kind: "decision", text: "<needs text,
  first 200 characters> · You: <text>" }` and the needs text cleared; `touchedAt` set. 200 `{ status, id, updatedAt }`.
- Refusals (JSON `{ error, code? }`): 400 `An answer is 1 to 2000 characters`; 404 `No story #<id>`; 409 `#<id> has no
  question for you` (needs text empty); 409 `{ code: "changed" }` on a stale `expect`.
- Toasts: `Answered #<id>`; `changed`: `Not sent: #<id> changed since` (the typed text stays in the box); any other
  refusal: its `error` text. The row leaves at the next redraw.

### Inbox triage

- Forms (one open at a time, under its row):
  - Accept: `Under main story` (a menu of the main stories with `o/cap open`; a full one disabled, `full`) or `or as a
    step on #` (a number, placeholder `story id`; picture 5) → `Accept`, `Cancel`.
  - Duplicate: `Duplicate of #` → `Merge`. Decline: `Reason` (1-200 characters, required) → `Decline`.
  - Snooze: `Until` (a date input, from tomorrow) or `Until #` (a story with news) → `Snooze`.
- `POST /api/inbox/<id>/triage` body `{ exit, expect, ... }`, exactly the fields of its exit, named as #22's rule
  names them (`scripts/story/inbox.js` `triage(list, id, exit, fields, options)`, #22 branch af08a5f):
  `accept` + one of `main` (a main story's id) or `story` (another open story, not a main one); `duplicate` + `to`;
  `decline` + `reason` (1-200 characters); `snooze` + one of `until` (`YYYY-MM-DD`) or `on` (another story's id).
- It calls that rule (never a child process) with `{ by: "you", agent: false, away: false, config }`, under the store
  lock; the rule records the `triaged` fact. 200 `{ status, id, exit, to }` (`to`: the main, story or target id).
- Refusals: 400 `Triage: <exit> needs <fields>` (a field missing, extra or of the wrong type, before the rule); 409
  `{ code: "changed" }` on a stale `expect`; else the rule's own refusal with its status and text verbatim: 400 `#<id>
  is not in the Inbox`, 400 `An Inbox exit is accept, duplicate, decline or snooze`, 409 `#<m>: <c>/<c> open` (a full
  main story), 400 `Decline needs a reason, at most 200 characters`, 400 `Snooze date must be YYYY-MM-DD`, an unknown
  target's `find` refusal.
- Toasts: `#<id> accepted under #<m>` / `#<id> added as a step on #<s>`, `#<id> merged into #<n>`, `#<id> declined`,
  `#<id> snoozed until <date>` / `#<id> snoozed until #<n> changes`; `changed`: `Not done: #<id> changed since`; any
  other refusal: its text. The form stays open on a refusal.

### The running record (`<state>/checks/<run id>.json`, written by `scripts/lanes/check.js`)

- Written once at start and again at each lane's start and end (one atomic `writeJson` each):
  `{ at, pid, branch, sha, pr, story, lanes: [{ name, status, startedAt?, seconds? }], stopped? }`.
  - `pid`: the check process's own pid; `branch`: the current branch (detached: the short sha); `sha`: HEAD;
  - `pr`, `story`: the story whose `link.branch` is the branch, and its `link.pr`; else `null`;
  - `lanes`: every planned lane from the start, `waiting` until it runs; then `running`, `green`, `red`, `skipped`
    (cached), `unrun` (a plan refused for an unapproved lane) or `stopped`; `stopped: { at, by }` once stopped.
- The run id is the file's base name (part 1's `RUN_ID`). Fields are additive: an older record (no `pid`, no waiting
  lanes) draws its name as `check <time>`, has no `usual` time and no Stop; no record is rewritten, so no migration.
- `usual n min`: the median total of the last 5 finished runs of the same branch's lane set, green ones only; under 2
  such runs: not shown.
- Running: a record counts as running only when a lane is `running` or `waiting` AND its `pid` is alive (a
  record without a `pid`: `at` is under 12 h old, #341); otherwise it is a finished run, shown in Last runs as `stopped`. `data.js`'s `readChecks` passes
  `pid`, `branch`, `pr`, `story` and `stopped` through to the page.

### Stop

- The row asks once, inline: `Stop the check of <name>? Its result is lost.` `Stop it` / `Keep running`.
- `POST /api/checks/<run id>/stop` body `{}`: 404 `No such run` (an id outside `RUN_ID`, no record); 409 `Finished:
  nothing to stop` (no running or waiting lane); 409 `Already stopping` (a stop request exists). Else it creates
  `<run id>.stop` (`{ at, by: "you" }`, exclusive create, so two clicks make one request) and answers 202. Toast
  `Stopping <name>`; until the record changes, the row reads `Stopping…` with `Log` and `Stop` disabled.
- The dashboard never signals a pid. The check process watches its stop request (every 500 ms while a lane runs or
  waits, and before each lane): it aborts a `signal` (AbortSignal) that `check.js` passes through `runCachedLane`
  (`check.js:43`, `cache.js:41`) into `runLane`. The abort ends the `acquireLane` wait (`runner.js:53`) or disconnects
  the lane's worker, whose existing `killTree` ends the whole tree (`taskkill /T /F` on Windows, the process group
  elsewhere). The lane and the waiting ones are recorded `stopped`, never `red`; `stopped` is set, the request file is
  removed, and the check exits 1 with `Stopped from the dashboard`.
- Stop reaches the planned lanes only: the `prGate.localCheck` custom command and the screenshot lane are not
  abortable (they run to their end; the request is honoured before the next planned lane).
- A check process that is gone (`process.kill(pid, 0)` says no such process): the route marks the running and waiting
  lanes `stopped` itself, removes the request, and answers 200 `{ gone: true }`; toast `Stopped <name>: its process was
  already gone`. A recycled pid makes a gone check look alive: its request then waits until the 12-h stale rule hides
  the record, and the state clean-up (`scripts/lib/retention.js` `cleanState`) removes `.stop` files older than 12 h.
- Race: the run ends between the route's read and the check's next look: the check's final record (its real result)
  stands, it removes the request on exit, and the live layer redraws the finished row.

### Running now (the reference's look, trickster's tool line)

- `section.running-strip[data-running-now]`: bg `--panel`, border `--line2`. Title `Running now` in `--amber`, plus
  ` · n` while n checks run.
- Check rows `article.run-row[data-check-running=<run id>][data-state]`, newest start first, 4 at most, then `+N more`
  (to `/checks`): the name (`PR #n`, else the branch) bold, the story pill, the story's title (muted, one line), `n min`,
  `usual n min` faint, `Log` (to `/runs/<id>#<lane>`), `Stop`. Under it a cell per lane: name, mark and time (`1:45`):
  passed `✓` `--green`, failed `✕` `--red`, running `●` `--amber` (pulsing), waiting `○` `--faint`, stopped `■`
  `--faint`. Border: running `--amber` at 45%, failed `--red` on `--red-soft` (for 10 min after it ends).
- Agent rows `article.agent-row[data-agent=<role>]`: 3px left edge in the role colour, the role bold, the story pill,
  trickster's tool line (`doing`, mono, muted, one line), `since n min` faint. Codex jobs: `data-codex-job=<id>`, role
  `codex`, `Codex job running`.
- Role colours, from the agent file's `color:`: blue `--blue`, cyan `--stage-merge`, purple `--violet`, green
  `--green`, yellow `--amber`, orange `--you`, red `--red`, pink `--red-ink`, gray `--faint`; codex `--text`; else `--muted`.
- No check running: `Nothing running · last check <name> passed 12 min ago` (or `failed`, `stopped`); never: `No checks
  yet`.
- `Last runs` (right: `All runs →` to `/runs`): the 5 newest finished runs: story pill, title (one line), lane dots
  (16px filled, as the card's), the status pill `✓ passed` / `✕ failed` / `stopped` (`.run-status`, #85 B8),
  `n min`, age, `Log`. None: `No runs yet`.

### Sidebar

The Running now entry goes and `/running` answers 404 (its content is on the Board). Kept: trickster's icons, the Board
badge (Needs-you rows), the Codex count. Checks dot: red (`--red`, the last check red) wins, else amber (`--amber`,
pulsing: a check runs), else none.

## Test plan

Journey Running now (`test/dashboard-part3.test.js`, its fixture): the check row with its lane cells (a waiting and a
running lane), its name from the record's `pr`, the story's title, `usual n min` from 5 fixture runs and none under 2;
an older record without `pid` drawn without Stop; the agent rows' edges and tool lines, the Codex row, the idle line,
5 last runs, the empty texts.
Journey Actions (`test/dashboard-part3-actions.test.js`, a server the test starts and stops on port 0):
1. Answer writes the log entry `by: "you"` and clears the needs text, with `TRICKSTER_AGENT=builder` set on the server.
2. Each Inbox exit calls the triage rule and gives its toast text; a decline by the Board is `wont-do`, not `later`.
3. Stop route on a fake check (a node child the test starts and stops in every case): 202 and the request file; 409
   finished; the gone case below. The fake child serves only these route cases.
Journey Stop (`test/dashboard-part3-stop.test.js`, the real `trickster check` in a temp project, its node lane spawning
  a grandchild; the test stops every process it started): the test writes `<id>.stop` → the lane's tree (grandchild
  included) is gone, the lanes are `stopped` (never `red`), the request file is removed, the check exits 1. A second
  run whose lane waits on a held lane lock: the stop ends the wait, the lanes are `stopped`, exit 1.
Refused: Answer 400 on empty and 2001 characters, 404, 409 without a question, 409 `changed`; triage 400 per exit's
  missing or extra field, 400 for a story not in the Inbox, 409 for a full main story and 400 for a missing reason,
  each with #22's text;
  Stop 404 for `..%2F` and an unknown id, 409 on a finished run; every POST without the token, with a foreign Host or
  Origin is 403, a non-JSON body 415, a 17 KiB body 413; nothing written in each case.
Abuse: a needs text, reason and title with `<script>` come back escaped in the row, the toast and the log.
Race: two Answers with the same `expect`: one 200, one 409 `changed`; two Stops at once: one 202, one 409 `Already
  stopping`; the fake check finishes between Stop's read and its poll: its real result stands, the request is gone;
  a Board triage and a CLI triage of one item: one wins, the other is refused under the lock.
Cleanup: a gone check (a pid the test made sure is dead): 200 `{ gone: true }` and the lanes `stopped`; a `.stop` file
  older than 12 h removed by the next check.
Rules (unit, `test/dashboard-part3-rules.test.js`): the record's fields per lane state; `usual` (median, green only,
  under 2 runs); running vs finished (a running lane with a dead pid, at any age, shows in Last runs as `stopped`);
  the triage body check per exit; the toast text per result.
Test files: `test/dashboard-part3-actions.test.js`, `test/dashboard-part3-stop.test.js`, `test/dashboard-part3.test.js`,
  `test/dashboard-part3-rules.test.js`

## Fix round (#85): visual parity with the reference

Bug fix of part 3 (PR #91). The owner's re-review of 26-11 measured live against the reference element by
element; the Board takes the reference's values. Owner Q&A 26-11: column heads are the reference's unboxed line; work
tags get a stable colour per tag.

- B1 Column heads: no box, no top edge, no background; one line about 24px: glyph, label 13px/600 (`#b4bac4`), the
  count faint right after the label (not pushed right). Folded empty columns keep their strip; the open heads no
  longer stretch to the strips' height.
- B2 Check dots (card line 6, Last runs, Running now): 16px filled circles, the mark 10px in `--bg`.
- B3 Kind: capitalised on cards, Done cards and rows (`Feature`, `Fix`, `Chore`, `Docs`, `Other`); stored lowercase.
- B4 Last runs story pill: round (radius 999px) in the story's stage colours (`--stage-<s>-soft` bg, `--stage-<s>-ink`
  text, a tinted border), with the stage glyph; 12.5px/600.
- B5 Inbox strip id pill: the Inbox glyph before `#id`.
- B6 Done heading: the Done glyph, `Done · last 7 days` 13px/600 `--text`, the count in a round pill (bg `--card`,
  border `--line2`, 12px `--muted`).
- B7 Done days: stacked in the Done lane, not stretched side-by-side columns.
- B8 Last runs row: a grid (pill, title, dots, status, minutes, age, `Log`), minutes 64px and age 80px wide; the status
  pill `✓ passed` / `✕ failed` / `stopped` 12px/600 on its tinted bg, no border; `Log` 24px tall.
- B9 Needs you and Inbox rows: links and buttons one height.
- B10 Work tag chip: radius 4px, 11px, text in the tag's colour, border that colour at 40%; the colour from a stable hash
  of the tag name over `--blue`, `--green`, `--violet`, `--amber`, `--stage-merge`, `--red-ink`.
- N1 Card title 13px (the card's other text stays 11px).
- N2 Card PR line: a 7px status dot, the PR's GitHub CI state (#237: green passed, red failed, amber running, `--faint`
  none or unknown), `PR #n` 12px `--muted`.
- N3 Id pill radius 4px, padding 0 5px, 13px tall; `you` badge radius 4px, padding 0 5px.
- V1 Lane cells (owner's side-by-side, 26-11): no panel behind a column: no background, no radius; the cards sit on
  the page background, lanes apart by their head line only.
- V2 Empty column (owner Q&A 26-11): still narrow, no panel and no stage-coloured top edge; a dashed `--line2` border.
  Its head reads horizontally, never vertical text: the glyph and the count on one line (`◕ 0`), the label only in
  `title` (with the stage hint) and `aria-label`. The strip is the open heads' height (24px), so the head row stays
  24px and the cards start right under it (owner 26-11).

Tests (`test/dashboard-part3-parity.test.js`): each line pinned on the rendered HTML and `look.css` (the new rule or
markup present, the old one gone); the kind label per kind; a tag's colour stable for one name and from the palette.
Done when the owner compares the Board with the reference again and accepts it.

## Status

Split from `dashboard-part3.md` by the spec review of 26-11 (owner's yes to every fix); re-review 26-11 settled (Stop
through `runCachedLane`, the running rule, triage fields as #22's rule). Tests first: 7f44c43 (52 failing: 46 new,
6 old rewritten). Implementation added 26-11; acceptance remains open as listed in dashboard-part3.md Status.
Fix round #85: tests first in "Tests first: #85 dashboard part 3 visual parity" (13 items failing in
`test/dashboard-part3-parity.test.js`; 2 old tests rewritten: the card's kind label, the Last runs status pill).
Implemented 26-11 in the fix commit of #85 (the tag colour hash: `roles.js` `tagColour`);
acceptance open: the owner's comparison with the reference.

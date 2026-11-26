<!-- template: spec -->
# Dashboard part 3, routes: Answer, Inbox triage, Stop, the running record (story #74)

Part of `docs/specs/dashboard-part3.md` (its head lines hold for this file: feature, flow, touches, reuse, after):
who acts on the Board, the three POST routes, the running record a check writes, Running now and the sidebar.
Pictures: `docs/specs/pictures/dashboard-part3-1.png` (Running now), `-5.png` (Inbox forms).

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
  card's `data-updated` (part 2's rule).
- Under the store lock: `expect` checked, then a log entry `{ at, by: "you", kind: "decision", text: "<needs text,
  first 200 characters> · You: <text>" }` and the needs text cleared; `touchedAt` set. 200 `{ status, id, updatedAt }`.
- Refusals (JSON `{ error, code? }`): 400 `An answer is 1 to 2000 characters`; 404 `No story #<id>`; 409 `#<id> has no
  question for you` (needs text empty); 409 `{ code: "changed" }` on a stale `expect`.
- Toasts: `Answered #<id>`; `changed`: `Not sent: #<id> changed since` (the typed text stays in the box); any other
  refusal: its `error` text. The row leaves at the next redraw.

### Inbox triage

- Forms (one open at a time, under its row):
  - Accept: `Under main story` (a menu of the main stories with `o/cap open`; a full one disabled, `full`) or `As a step
    on #` (a number, placeholder `story id`) → `Accept`, `Cancel`.
  - Duplicate: `Duplicate of #` → `Merge`. Decline: `Reason` (1-200 characters, required) → `Decline`.
  - Snooze: `Until` (a date input, from tomorrow) or `Until #` (a story with news) → `Snooze`.
- `POST /api/inbox/<id>/triage` body `{ exit, expect, ... }`, exactly the fields of its exit:
  `accept` + one of `main` (a main story's id) or `story` (an open story's id); `duplicate` + `of`; `decline` +
  `reason` (1-200 characters); `snooze` + one of `until` (`YYYY-MM-DD`, after today) or `on` (a story's id).
- It calls #22's triage rule (the function behind `trickster story triage`, never a child process) with `by: "you"`,
  under its lock. 200 `{ status, id, exit, to }`.
- Refusals: 400 `Triage: <exit> needs <fields>` (a field missing, extra or of the wrong type, an unknown exit); 404
  `#<id> is not in the Inbox` (no such item, or not stage `inbox`); 409 `{ code: "changed" }` on a stale `expect`; the
  rule's own refusal (a full main story, a missing reason, an unknown target) with its status and its text verbatim.
- Toasts: `#<id> accepted under #<m>` / `#<id> added as a step on #<s>`, `#<id> merged into #<n>`, `#<id> declined`,
  `#<id> snoozed until <date>` / `#<id> snoozed until #<n> changes`; `changed`: `Not done: #<id> changed since`; any
  other refusal: its text. The form stays open on a refusal.

### The running record (`<state>/checks/<run id>.json`, written by `scripts/lanes/check.js`)

- Written once at start and again at each lane's start and end (one atomic `writeJson` each):
  `{ at, pid, branch, sha, pr, story, lanes: [{ name, status, startedAt?, seconds? }], stopped? }`.
  - `pid`: the check process's own pid; `branch`: the current branch (detached: the short sha); `sha`: HEAD;
  - `pr`, `story`: the story whose `link.branch` is the branch, and its `link.pr`; else `null`;
  - `lanes`: every planned lane from the start, `waiting` until it runs; then `running`, `green`, `red`, `skipped`
    (cached) or `stopped`; `stopped: { at, by }` once stopped.
- The run id is the file's base name (part 1's `RUN_ID`). Fields are additive: an older record (no `pid`, no waiting
  lanes) draws its name as `check <time>`, has no `usual` time and no Stop; no record is rewritten, so no migration.
- `usual n min`: the median total of the last 5 finished runs of the same branch's lane set, green ones only; under 2
  such runs: not shown.

### Stop

- The row asks once, inline: `Stop the check of <name>? Its result is lost.` `Stop it` / `Keep running`.
- `POST /api/checks/<run id>/stop` body `{}`: 404 `No such run` (an id outside `RUN_ID`, no record); 409 `Finished:
  nothing to stop` (no running or waiting lane); 409 `Already stopping` (a stop request exists). Else it creates
  `<run id>.stop` (`{ at, by: "you" }`, exclusive create, so two clicks make one request) and answers 202. Toast
  `Stopping <name>`.
- The dashboard never signals a pid. The check process watches its stop request (every 500 ms while a lane runs, and
  before each lane): it aborts `runLane` (a new `signal` option); the runner disconnects the lane's worker, whose
  existing `killTree` ends the whole tree (`taskkill /T /F` on Windows, the process group elsewhere). The lane and the
  waiting ones are recorded `stopped`, `stopped` is set, the request file is removed, and the check exits 1 with
  `Stopped from the dashboard`.
- A check process that is gone (`process.kill(pid, 0)` says no such process): the route marks the running and waiting
  lanes `stopped` itself, removes the request, and answers 200 `{ gone: true }`; toast `Stopped <name>: its process was
  already gone`. A recycled pid makes a gone check look alive: its request then waits until the 12-h stale rule hides
  the record, and `check.js`'s state clean-up removes `.stop` files older than 12 h.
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
  (14px, `✓` on `--green`, `✕` on `--red`), `passed` (`.pill.green`) / `failed` (`.pill.red`) / `stopped` (`.pill`),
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
3. Stop on a fake check (a node child the test starts, with its own child; both stopped by the test in every case):
   202, the request file, the check's tree ends, every unfinished lane `stopped`, the request removed.
Refused: Answer 400 on empty and 2001 characters, 404, 409 without a question, 409 `changed`; triage 400 per exit's
  missing or extra field, 404 for a story not in the Inbox, a full main story and a missing reason with #22's text;
  Stop 404 for `..%2F` and an unknown id, 409 on a finished run; every POST without the token, with a foreign Host or
  Origin is 403, a non-JSON body 415, a 17 KiB body 413; nothing written in each case.
Abuse: a needs text, reason and title with `<script>` come back escaped in the row, the toast and the log.
Race: two Answers with the same `expect`: one 200, one 409 `changed`; two Stops at once: one 202, one 409 `Already
  stopping`; the fake check finishes between Stop's read and its poll: its real result stands, the request is gone;
  a Board triage and a CLI triage of one item: one wins, the other is refused under the lock.
Cleanup: a gone check (a pid the test made sure is dead): 200 `{ gone: true }` and the lanes `stopped`; a `.stop` file
  older than 12 h removed by the next check.
Rules (unit, `test/dashboard-part3-rules.test.js`): the record's fields per lane state; `usual` (median, green only,
  under 2 runs); the triage body check per exit; the toast text per result.
Test files: `test/dashboard-part3-actions.test.js`, `test/dashboard-part3.test.js`, `test/dashboard-part3-rules.test.js`

## Status

Split from `dashboard-part3.md` by the spec review of 26-11 (owner's yes to every fix). Not built; tests first after
#22 PR 1.

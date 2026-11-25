<!-- template: spec -->
# Dashboard part 3: Board head, cards and filters, grouped by main story (story #74, owner side by side 25-11)

Part 3 of five in `docs/specs/dashboard.md` (story #31). Target pictures: `docs/specs/pictures/dashboard-part3-1.png`
to `-5.png`, confirmed by the owner before any test. "(to confirm)": a value the owner has not decided yet.

Feature: the Board as the reference draws it (head, Needs you, Running now, card, column head, filters, Done apart),
  grouped by main story with the story system's Board values (swimlanes, milestone, Inbox strip, resolved trail, WIP hint).
Goal: one screen answers "what waits on me, what runs, where each main story stands"; trickster keeps its calmer spacing.
Who: the owner and collaborators, all day, from the Board.
Flow:
  1. The owner opens the Board: the head (title row, pipeline line, filter row), Needs you, Running now, the Inbox
     strip, the column heads, a swimlane per main story, After merge (Done apart), On hold.
  2. A filter, a pipeline pill or a count is a link: the URL changes, the server draws the filtered Board, the link can
     be shared; the live layer (part 2) redraws with the same query.
  3. From the Board: answer a question inline, triage an Inbox item (four exits), stop a running check (one confirm).
Approach: port `board-page.js` (card, columns, bands, After merge, hold line), `board-rules.js` (needs order, keys,
  sort), `running-strip.js`, `linked-rules.js` (bar, bands), and their CSS from `look.css`, `linked-look.css`,
  `lifecycle.css`; drawn on the server, escaped in one place, no build, no dependency; the reference's project words out.
Who can do what: reading: anyone who can open the dashboard. Answer, triage and Stop are POSTs with the start token,
  Host and Origin checks. The dashboard acts for the person at the browser (never `TRICKSTER_AGENT`): a decline there
  is the user's own. Filters never write.
Created / changed: three tokens; config `dashboard.wip`, `dashboard.stageHints`; `pid` in the running record; three
  POST routes; a log entry per answer. Ends / cleanup: none; two browser keys (`trickster:opened`, `trickster:lanes`).
Settings: `dashboard.wip`, `dashboard.stageHints`; read from #22: `stories.staleDays`, `stories.caps.openPerMain`.
Notifications: part 2's toasts.
Touches: `scripts/dashboard/board.js` (split: new `cards.js`, `lanes.js`, `filters.js`, `inbox.js`, `after-merge.js`),
  `running.js`, `shell.js`, `parts.js`, `server.js`, `tokens.js`, `assets/look.css`, `assets/live.js`, `assets/client.js`,
  `scripts/lanes/check.js` (`pid`), `scripts/lib/config.js`, `README.md`, the spec's `## Status`.
Reuse: `esc`, `icon`, `part`, `plural`, `stageMark`, `stageGlyph`; #5's `needsYou` (kinds, unblocks, order), running record
  and Codex rows; #22's `story triage`, caps check and resolution fields; part 2's parts, toasts and `expect` rule.
After: #70 (part 2, merged); #22 PR 1 (FORMAT 2: `level`, `milestone`, `resolution`, `touchedAt`, Inbox exits); the #5
  branch (96b14f9) as input.
Not included: the story panel's actions, Edit, pictures, the pictures badge, Before/After cover and "changed by you"
  (part 4); Re-run and Start a check, the GitHub read banner (part 5); drag to rank; the soft sound; narrow columns (to
  confirm); the reference's release and live lanes (an extension stage after Merge takes their place).
Comparable tools: Jira (swimlanes per epic, a column limit as "n/max" turning amber), Linear (the triage inbox and
  its exits, filters in the URL), GitHub Projects (group by a field with a count, advisory column limits). All taken.
Open questions: the "(to confirm)" values, answered with the pictures.

## Spec values

### Layout, top to bottom

Head (part `head`) · Needs you (`needs-you`) · Running now (`running`) · Inbox strip (`inbox`) · column heads
(`colheads`, sticky under the title row) · swimlanes (`lane-<id>`, `lane-none`; group Off: `col-<stage>`) · After merge
(`after-merge`) · On hold (`col-hold`). Spacing is trickster's (`--s3` between blocks, 20px side padding); dark only.

### Head

- Title row (shell `.top`, kept): `Board`, the project, the owner line, `changed: refresh`, the live dot, `+ Idea N`.
  Tab title `(<n>) Board · trickster`, n = the Needs-you rows, no `(0)`.
- Pipeline line (`.head-line`), left to right:
  1. `<button data-agents>`: "N agents working · M checks running" (`plural`; M = running records, #5). It opens
     `<dialog data-agents-dialog>` "Agents working": a row per agent and Codex job (role, `#id title`, doing); none: "No
     agent at work."
  2. The pipeline: a pill per Board column, Inbox first, registry order, no Done, no On hold:
     `<a data-pipe="<id>" href="?col=<id>">Label <b>n</b></a>`, left edge `--stage-<id>`, bg `--panel`; the filtered
     one `aria-current="true"`, bg `--card-h`, text `--text`. The Inbox pill adds ` · s stale` in `--amber` when s > 0.
  3. `<a data-needs-count href="?needs=1">N need you</a>` (`1 needs you`) in `--you`; hidden at 0.
  4. The red lanes pill, kept: `<a class="pill red" href="/checks">N lanes red</a>`.
- Filter row (`[data-filters]`):
  - `.seg` `All | Mine | Codex`: links (none, `?who=mine`, `?who=codex`), pressed `aria-pressed="true"`, bg `--card-h`.
    Mine (to confirm): the stories in Needs you, or added by the dashboard user's git login. Codex: a Codex card or job
    on the story, or its agent `codex`.
  - Main story menu `<details class="menu" data-main-filter>`: summary `Main story · all` / `Main story · <name>`;
    items `All`, each main story `#<id> <name>` with `<o> open` faint (main-story order), `No main story` with its
    count; links `?main=<id>` / `?main=none`. The open menu: bg `--card`, border `--line2`, radius `--radius`.
  - Milestone menu `<details class="menu" data-milestone-filter>`: summary `Milestone · all` / `<name> · d of t done`;
    items `All`, open milestones by name then done ones (`--faint`, `✓`), each with `d of t done` and a 4px bar
    (`--green` on `--line2`); links `?milestone=<name>`. Hidden when no story has a milestone.
  - `Group by main story` (faint) `.seg` `Off | On`: `?group=off` / none. Default On (to confirm).
  - `Clear filters` (`href="/"`) when a filter key is set.
  - Right end: #5's folded lines `<details data-session>` `Hand-off` and `<details data-plan>` `Next 2 hours`.

### URL query keys

`who` (`mine`, `codex`) · `main` (an id, `none`) · `milestone` (a name, up to 40 characters) · `group` (`off`) · `col`
(a Board column id, `inbox`, `hold`) · `needs` (`1`) · `sort` (`num`, `num-desc`, `newest`) · `older` (`1`). Filters
combine with AND. An unknown key or value is no filter (never an error); values are matched against known lists by own
key, and written back to the page only escaped. `GET /api/part/<id>?<query>` draws with the same filters; `live.js`
sends the page's `location.search` with every part fetch.

### Needs you (the reference's block and wording)

- `section.needs-strip[data-needs-you]`: border `--you-line`, bg `--you-soft`, radius 8px, scrolls inside past 32vh.
  Title `Needs you · <a data-needs-filter href="?needs=1">N</a>` in `--you`.
- Row `div.need[data-need=<id>][data-kind][data-unblocks]`: `#id` (mono 11px, `--you` on `--you-pill`), the text on one
  line (ellipsis, whole text in `title`), `unblocks n` faint when n > 0, then `Open` (question, blocker, merge) or `Look`
  (look), both opening the panel, and `Answer` (question, blocker).
- Answer opens a box under the row: a textarea (placeholder: the needs text), `Send` (primary, `Ctrl Enter`), `Cancel`.
  `POST /api/stories/<id>/answer {text, expect}` (1-2000 characters): under the lock with `expect`, a log entry
  `{kind: "decision", by: <git login>, text: "You: <text>"}` and the needs text cleared (to confirm). Toast `Answered
  #<id>`; 409 `changed`: toast `Not sent: #<id> changed since`, the typed text stays in the box.
- Order: unblocks high to low, then id (#5). `Blocker:` stays in the text. Empty: `Nothing waits on you`.

### Running now (the reference's look, trickster's tool line)

- `section.running-strip[data-running-now]`: bg `--panel`, border `--line2`. Title `Running now` in `--amber`, plus
  ` · n` while n checks run.
- Check rows `article.run-row[data-check-running=<run id>][data-state]`, newest start first, 4 at most, then `+N more`
  (to `/checks`): the name (`PR #n`, else the branch) bold, the story pill, `n min`, `usual n min` faint, `Log` (to
  `/runs/<id>#<lane>`), `Stop`. Under it a cell per lane: name, mark and time (`1:45`): passed `✓` `--green`, failed `✕`
  `--red`, running `●` `--amber` (pulsing), waiting `○` `--faint`. Border: running `--amber` at 45%, failed `--red`
  on `--red-soft` (for 10 min after it ends).
- Stop asks once, inline: `Stop the check of <name>? Its result is lost.` `Stop it` / `Keep running`. `POST
  /api/checks/<run id>/stop` kills the process tree of the record's `pid` (new field) and marks its running lanes
  `stopped`; toast `Stopping <name>`; a finished or unknown run: 409 / 404.
- Agent rows `article.agent-row[data-agent=<role>]`: 3px left edge in the role colour, the role bold, the story pill,
  trickster's tool line (`doing`, mono, muted, one line), `since n min` faint. Codex jobs: `data-codex-job=<id>`, role
  `codex`, `Codex job running`.
- Role colours, from the agent file's `color:`: blue `--blue`, cyan `--stage-merge`, purple `--violet`, green
  `--green`, yellow `--amber`, orange `--you`, red `--red`, pink `--red-ink`, gray `--faint`; codex `--text`; else `--muted`.
- No check running: `Nothing running · last check <name> passed 12 min ago` (or `failed`); never: `No checks yet`.
- `Last runs` (right: `All runs →` to `/runs`): the 5 newest finished runs: story pill, title (one line), lane dots
  (14px, `✓` on `--green`, `✕` on `--red`), `passed` (`.pill.green`) / `failed` (`.pill.red`), `n min`, age, `Log`.
  None: `No runs yet`.

### Sidebar

The Running now entry goes and `/running` answers 404 (its content is on the Board). Kept: trickster's icons, the Board
badge (Needs-you rows), the Codex count. Checks dot: red (`--red`, the last check red) wins, else amber (`--amber`,
pulsing: a check runs), else none.

### Inbox strip (replaces the Inbox column)

- `section.inbox-strip[data-inbox]`: bg `--panel`, border `--line2`. Title: the Inbox glyph, `Inbox · N`
  (`--stage-inbox-ink`), ` · s stale` (`--amber`); right: `n snoozed` faint. Snoozed items are not rows.
- Rows `div.inbox-row[data-inbox-item=<id>]`, oldest `touchedAt` first (so the stale ones lead), 5 shown, then `Show all
  N` (`?col=inbox`): the id pill, the title (one line), `from #n` (n's pill) when linked to a story, the age (`19 d`)
  faint, a `stale` badge (`--yellow-ink` on `--yellow-soft`, border `--yellow-line`) when untouched for
  `stories.staleDays`, then `Accept`, `Duplicate`, `Decline`, `Snooze`.
- Each button opens one inline form under its row (one at a time):
  - Accept: `Under main story` (a menu: main stories with `o/cap open`; a full one disabled, `full`) or `As a step on
    #` (a number) → `Accept`, `Cancel`.
  - Duplicate: `Duplicate of #` → `Merge`. Decline: `Reason` (1-200 characters, required) → `Decline`.
  - Snooze: `Until` (a date) or `Until #` (a story with news) → `Snooze`.
- `POST /api/inbox/<id>/triage {exit, main | story | of | reason | until | on, expect}` runs #22's `story triage`; its
  refusal text is the toast. Toasts: `#<id> accepted under #<m>`, `#<id> merged into #<n>`, `#<id> declined`, `#<id>
  snoozed until <date>`. Empty: `Inbox empty`.

### Columns

- The Board's columns: the registry's stages without Inbox (the strip), Tests (shown in Spec), Done, On hold and the
  extension stages after Merge (After merge); an extension stage before Merge keeps its column.
- Column heads (`div.colheads`, drawn once): per column `div.ch[data-column=<id>]`: 3px top edge `--stage-<id>`, the
  glyph, the label (`Next`, `Spec`, `Build`, `Checks`, `Your look`, `Merge`), the count as a link
  (`<a data-column-filter href="?col=<id>">n</a>`, pressed when filtered), the stage hint as `title`.
- WIP hint: with `dashboard.wip.<stage>` set, the count reads `n/w`: `--amber` when n > w, with title `Limit <w>: finish
  one before starting another`; muted when n ≤ w. Unset: `n`.
- Stage hints (core defaults; `dashboard.stageHints.<stage>` overrides): Next "Waiting for its spec, in your order.";
  Spec "Spec agreed; its failing tests are being written."; Build "Code being written against the tests."; Checks
  "Built; under review and its checks."; Your look "Waiting for you to look at what changed."; Merge "Approved; waiting
  for its merge."; an extension stage: its label.
- A column with no card in any lane (after filters) folds to a 34px vertical strip: glyph, label, `0`, dashed
  `--line2` border.

### Swimlanes (group On)

- `section.lane[data-lane=<id> | none]` (`<details open>`), one per main story with a story on the Board after the
  filters, in main-story order (`order`, then id); `No main story` last. Folding is per browser (`trickster:lanes`).
- Lane head: the chevron, `#id` faint, the name bold, a bar (a 6px cell per story of the main story, its stage colour;
  `title` `#id title · stage`), `d of t done` muted, `o/c open` (c = `stories.caps.openPerMain`; at c: `--amber`, title
  `Full: new stories for it wait in the Inbox`). t = its stories except Inbox items and those resolved `moved`,
  `duplicate` or `wont-do`; d = those resolved `done`; o = the count the caps check uses.
- Lane body: a cell per column on the column heads' grid. Without a filter, a lane whose stories are all closed shows
  its head only, folded. With a filter, a lane without a match is not drawn.
- Group Off: one board, part 2's `col-<stage>` columns, every card titled with its main story.

### Card (the reference's, `a.story-card[data-story][data-updated]`)

bg `--card`, border `--line`, radius 8px, padding 8px 9px, gap 6px; hover `--card-h`; selected (keys) border
`--accent` and a 1px ring. Top to bottom, each line only when it has content:
1. Id pill (stage glyph 11px and `#id`, mono 600 11px, bg `--stage-<s>-soft`, text `--stage-<s>-ink`); the kind
   (`--muted` 11px), ` · <size>`, ` · Codex` (`--violet`) with a Codex card or job; right: `you` (`--you`, border
   `--you-line`) when it needs you; the changed dot (6px `--accent`, title `Changed since you last looked`, per
   browser: `trickster:opened`).
2. Title, cut at 2 lines (`…`), the whole title in `title`; form `[<main story>] <title>` where no lane names it (group
   Off, Inbox, After merge, On hold) (to confirm).
3. Chips: the milestone (`--accent-ink`, border `--accent-line`), the work tag (`--muted`, border `--line2`).
4. Steps `☑ d/t` (11px, muted; `--green` when all done).
5. The agent: avatar (16px circle in the role colour, the role's first letter in `--bg`) and the role; under it
   `doing · n min` (muted, one line).
6. The last check: a dot per lane (14px; `✓` `--green`, `✕` `--red`, `●` `--amber` running) and `n min`.
7. `● PR #n`, linked to the PR on the git remote (no GitHub remote: text); dot green passed, red failed, amber
   running, `--faint` none.
Edges: needs you: 3px left `--you`. Stalled (to confirm: past Todo and untouched 24 h, or past 1.5× its estimate): inset
3px left `--amber`, title `No change for 24 h`; both: the `--you` edge and a 2px `--amber` bottom line.

### After merge (Done kept apart)

- `section.after-merge`: title `After merge`; right: `.seg` `# ↑ | # ↓ | Newest` (`?sort=num | num-desc | newest`,
  default `num`). Lanes side by side: each extension stage after Merge, then `Done · last 7 days` with its count.
- Done cards are grouped by day (`25 Nov`), a column per day, in the sort's direction. A Done card
  (`article.done-card[data-done-story]`): the ✔ id pill, the kind, the day (faint, right); the title (2 lines); the
  resolved trail:
  - `done`: `Done in` and the PR pill (`--green-ink` on `--green-soft`, border `--green-line`, linked), then the last
    check `✓ n min` (`--green`);
  - `moved`: `Moved to` and #n's pill (linked); `duplicate`: `Duplicate of` and #n's pill;
  - `wont-do`: `Won't do: <reason>` (`--muted`, one line, whole reason in `title`);
  - no resolution (older stories): `Done <day>`.
- `Show older` (`?older=1`: every Done story) when there are more. Empty: `Nothing finished in 7 days`.

### On hold

`details.hold-line`: `On hold · n` (n links `?col=hold`), folded; inside, the cards; a parked story's trail `Parked
until <date>` (`--amber`). Hidden at 0.

### Keys (`assets/client.js`; never while typing or with a dialog open)

`j` / `k` next / previous card, `h` / `l` previous / next column, `Enter` opens, `a` opens Answer for the selected card's
Needs-you row, `?` opens the shortcuts sheet (`<dialog data-shortcuts>`, one line per key), `1` Board, `2` To-do list,
`3` Checks, `4` Runs. Kept: `Ctrl K`, `/`, `N`, `Esc`. The order is the lanes' column cells, top to bottom.

### Tokens and config

- New tokens (`tokens.js` and `look.css`, the reference's Needs-you values): `you-soft #1e1712`, `you-line #4a3522`,
  `you-pill #3a2a1a`.
- `dashboard.wip`: a map of a Board column's stage id to a whole number 1-99; an unknown stage or another value is
  refused, naming `dashboard.wip.<stage>`. `dashboard.stageHints`: a map of stage id to text up to 120 characters,
  refused the same way. Both absent by default.

## Test plan

Journey (`test/dashboard-part3.test.js`, a server the test starts and stops on port 0, a temp project with a fixture
list: 3 main stories, a milestone, 5 Inbox items (one stale, one snoozed), a card in each column, a Codex story, a
needs-you story, Done stories with each resolution, a parked story, a running check record, two agents):
1. The Board shows, in order, the head, Needs you, Running now, the Inbox strip, the column heads, 3 lanes and `No main
   story`, After merge and On hold; the tab title is `(N) Board · trickster`; `/running` is 404.
2. Head: the agents line; a pipeline pill per column linking `?col=<id>`; `Inbox n · 1 stale`; `N need you`; the red
   pill; the filter row's links; `Clear filters` only with a filter set.
3. Each query key filters (`who`, `main`, `milestone`, `group=off`, `col`, `needs`, `sort`, `older`); two keys combine;
   an unknown key or value draws the whole Board; a hostile value (`"><script>`) is escaped; `/api/part/lane-<id>`
   with the page's query equals that lane on the filtered page.
4. Lanes: order, `d of t done` and `o/c open` (amber at the cap) from the fixture; a closed lane folded.
5. Card: id pill colours, `· Codex`, `you` and its edge, the 2-line title with `[main story]` in group Off, the
   milestone chip, `☑ d/t`, the avatar in the role colour, the check dots, the PR link from the remote.
6. Column heads: hint titles, the WIP hint over and at the limit, an empty column folded.
7. After merge: each resolution's trail text, the day groups, the three sorts, `Show older`, the empty line; On hold
   with `Parked until`.
8. Running now: the check row with its lane cells, the agent rows' edges and tool lines, the Codex row, the idle line,
   5 last runs, the empty texts.
Actions (`test/dashboard-part3-actions.test.js`): Answer writes the log entry and clears the needs text; 409 on a stale
`expect`; 400 on empty or 2001 characters. Each Inbox exit calls the triage rule; a full main story and a missing
reason are refused with #22's text. Stop kills a fake check's process tree (a child the test starts and stops) and
marks it `stopped`; a finished run is 409. Every POST without the start token, or with a foreign Host or Origin, is 403.
Rules (unit, same files): the query parser; Mine and Codex; lane counts; the stalled rule; role colours; Inbox order;
the trail per resolution; the config check of `dashboard.wip` and `dashboard.stageHints`.
Client (`assets/client.js` and `live.js` in a `vm` context): j/k/h/l move the selection across lanes; `a` opens the
Answer box; `?` opens the sheet; no key acts while typing; the changed dot from `trickster:opened`; part fetches carry
`location.search`.
Kept green: parts 1-2, #5's Board head, dashboard, story-panel and neutrality tests (rewritten only where `/running`
and the Inbox column go). Not testable here: the look (the real run, side by side with the pictures and the reference).

## Status

Specced 25-11 from the owner's side-by-side rounds 1-3 (story #74 steps 6-7, story #75 step 4 item 9); target pictures
`docs/specs/pictures/dashboard-part3-1.png` to `-5.png` wait for the owner's OK. Not built; tests first after the OK and
after #22 PR 1 merges.

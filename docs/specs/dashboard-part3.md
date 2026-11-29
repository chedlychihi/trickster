<!-- template: spec -->
# Dashboard part 3: Board head, cards and filters, grouped by main story (story #74, owner side by side 25-11)

Targets: `docs/specs/pictures/dashboard-part3-1.png@1448485`, `-2.png@327ff14`, `-3.png@35dd898`, `-4.png@f98878a`,
  `-5.png@2383979`, `-6.png@7b6cb0e` (owner confirmed); part 3 of five in `docs/specs/dashboard.md` (story #31).
The POST routes (Answer, Inbox triage, Stop), who acts, the running record: `docs/specs/dashboard-part3-routes.md`.

Feature: the Board as the reference draws it (head, Needs you, Running now, card, column head, filters, Done apart),
  grouped by main story with the story system's Board values (swimlanes, milestone, Inbox strip, resolved trail, WIP hint).
Changed by #342 (`docs/specs/board-redesign.md`, part 1): the Running now strip, the pipeline line and the Needs you
strip give way to the In flight band (running checks, ships and trains: graph and live console), the rail (agents and
last runs, Waiting first use), the stage bar with its legend and the header's needs-you popover; Flat is the default.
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
Who can do what: reading: anyone who can open the dashboard. Answer, triage and Stop act as `you` (routes file, "Who
  acts"). Filters never write.
Created / changed: three tokens; config `dashboard.wip` and `dashboard.stageHints` (both owned here; #22 drops
  `dashboard.wip`); the running record's new fields and a stop request file; three POST routes; a log entry per answer.
Ends / cleanup: a stop request file goes with its run (routes file); two browser keys (`trickster:opened`,
  `trickster:lanes`).
Settings: `dashboard.wip`, `dashboard.stageHints`; read from #22: `stories.staleDays`, `stories.caps.openPerMain`.
Notifications: part 2's toasts.
Touches: `scripts/dashboard/board.js` (split: new `board-card.js` (not `cards.js`: `scripts/story/cards.js` exists),
  `lanes.js`, `filters.js`, `inbox.js`, `after-merge.js`); `running.js` (split: new `run-rows.js`); new `actions.js`
  (the three POST handlers; `server.js` only routes to them); `shell.js`, `parts.js`, `tokens.js`; new assets
  `board.css` (the Board's rules; `look.css` keeps the shell) and `board-keys.js` (`client.js` keeps the palette and
  panel), both added to `server.js`'s `ASSETS` allowlist; `assets/live.js`; `data.js` (`readChecks` passes `pid`, `branch`,
  `pr`, `story`, `stopped`); `scripts/lanes/check.js`, `cache.js` and `runner.js` (record fields, the stop signal);
  `scripts/lib/retention.js` (`.stop` clean-up); `scripts/lib/config.js`; `README.md`, the spec's `## Status`. Every file under 260 lines.
Reuse: `esc`, `icon`, `part`, `plural`, `stageMark`, `stageGlyph`; #5's `needsYou` (kinds, unblocks, order), running
  record and Codex rows; #22's triage rule, caps check and resolution fields; part 2's parts, toasts and `expect` rule;
  `originRepo` / `repoOf` (`scripts/ship/context.js:14-23`) for the PR link; `storyEstimate`
  (`scripts/story/estimates.js`, once per story per render, kept in a map); `worker.js`'s `killTree` for Stop.
After: #70 (part 2, merged); #22 PR 1 (FORMAT 2: `level`, `milestone`, `resolution`, `touchedAt`, Inbox exits); the #5
  branch (96b14f9) as input.
Not included: the story panel's actions, Edit, pictures, the pictures badge, Before/After cover and "changed by you"
  (part 4); Re-run and Start a check, the GitHub read banner (part 5); drag to rank; the soft sound; narrow columns (to
  confirm); the reference's release and live lanes (an extension stage after Merge takes their place).
Comparable tools: Jira (swimlanes per epic, a column limit as "n/max" turning amber), Linear (the triage inbox and
  its exits, filters in the URL), GitHub Projects (group by a field with a count, advisory column limits). All taken.
Open questions: none (owner confirmed 25-11; spec review applied 26-11).

## Spec values

### Layout, top to bottom

Head (part `head`) · Needs you (`needs-you`) · Running now (`running`) · Inbox strip (`inbox`) · column heads
(`colheads`, sticky under the title row) · the lanes (one part `lanes` holding every `lane-<id>` and `lane-none`, so a
new lane appears on a swap; Flat: part 2's `col-<stage>` columns) · After merge (`after-merge`) · On hold (`col-hold`).
Every view, Flat included, draws all of them. Spacing is trickster's (`--s3` between blocks, 20px side padding); dark only.

### Head

- Title row (shell `.top`, kept): `Board`, the project, the owner line, `changed: refresh`, the live dot, `+ Idea N`.
  Tab title `(<n>) Board · trickster`, n = the Needs-you rows (unfiltered), no `(0)`; the `head` part carries n as
  `data-needs-n` and `live.js` sets `document.title` from it after each swap.
- Pipeline line (`.head-line`), left to right:
  1. `<button data-agents>`: "N agents working · M checks running" (`plural`; M = running records). It opens
     `<dialog data-agents-dialog>` "Agents working": a row per agent and Codex job (role, `#id title`, doing); none: "No
     agent at work."
  2. The pipeline: a pill per Board column, Inbox first, registry order, no Done, no On hold:
     `<a data-pipe="<id>" href="?col=<id>">Label <b>n</b></a>`, left edge `--stage-<id>`, bg `--panel`; the filtered
     one `aria-current="true"`, bg `--card-h`, text `--text`. The Inbox pill's n leaves out snoozed items and adds
     ` · s stale` in `--amber` when s > 0.
  3. `<a data-needs-count href="?needs=1">N need you</a>` (`1 needs you`) in `--you`; hidden at 0.
  4. The red lanes pill, kept: `<a class="pill red" href="/checks">N lanes red</a>`.
- Filter row (`[data-filters]`):
  - `.seg` `All | Mine | Codex`: links (none, `?who=mine`, `?who=codex`), pressed `aria-pressed="true"`, bg `--card-h`.
    Mine: the stories in Needs you, or added by you (`by: "you"`, as the dashboard and `--by you` mark them); no git
    login is read. Codex: a Codex card or job on the story, or its agent `codex`.
  - Main story menu `<details class="menu" data-main-filter>`: summary `Main story · all` / `Main story · <name>`;
    items `All`, each main story `#<id> <name>` with `<o> open` faint (main-story order), `No main story` with its
    count; links `?main=<id>` / `?main=none`. The open menu: bg `--card`, border `--line2`, radius `--radius`.
  - Milestone menu `<details class="menu" data-milestone-filter>`: summary `Milestone · all` / `<name> · d of t done`;
    items `All`, open milestones by name then done ones (`--faint`, `✓`), each with `d of t done` and a 4px bar
    (`--green` on `--line2`); links `?milestone=<name>`. Hidden when no story has a milestone.
  - View toggle `.seg` `By main story | Flat` (`data-group`): none (the default) / `?group=off`; pressed as above.
  - Every filter link keeps the other keys; `Clear filters` (`href="/"`) when a filter key is set.
  - Right end: #5's folded lines `<details data-session>` `Hand-off` and `<details data-plan>` `Plan` (the batch's
    goal, next 3 path stories, lanes and parked count; [planner](planner.md), #87).

### URL query keys

`who` (`mine`, `codex`) · `main` (a main story's id, `none`) · `milestone` (an existing milestone's name, matched
exactly) · `group` (`off`) · `col` (a Board column's stage id, `inbox`, `hold`) · `needs` (`1`) · `sort` (`num`,
`num-desc`, `newest`) · `older` (`1`). Filters combine with AND. An unknown key or value is no filter (never an error);
values are matched against known lists by own key, and written back to the page only escaped. `GET
/api/part/<id>?<query>` draws with the same filters; `live.js` sends the page's `location.search` with every part fetch.
What each key touches (everything else stays whole):
- `who`, `main`, `milestone`, `needs`: the lanes' cards, the column heads' counts, Needs you's rows, After merge and
  On hold; a lane without a match is not drawn.
- `col`: the lanes show that column only (the others fold as empty ones); `col=inbox` shows every Inbox row;
  `col=hold` opens the hold line. `group=off`: the lanes become Flat. `sort`, `older`: After merge only.
- Never filtered: the title row, the pipeline counts, `N need you`, the red pill, Running now and the Inbox strip
  (an Inbox item has no main story or milestone yet).

### Needs you (the reference's block and wording)

- `section.needs-strip[data-needs-you]`: border `--you-line`, bg `--you-soft`, radius 8px, scrolls inside past 32vh.
  Title `Needs you · <a data-needs-filter href="?needs=1">N</a>` in `--you`.
- Row `div.need[data-need=<id>][data-kind][data-unblocks]`: `#id` (mono 11px, `--you` on `--you-pill`), the text on one
  line (ellipsis, whole text in `title`), `unblocks n` faint when n > 0, then `Open` (question, blocker, merge) or `Look`
  (look), both opening the panel, and `Answer` (question, blocker).
- Texts: question, blocker: the story's needs text (`Blocker:` stays in it); look: `Your look: <title> (PR #n)`;
  merge: `Waiting merge: <title>, PR #n green`.
- Answer opens a box under the row: a textarea (placeholder `Your answer`), `Send` (primary, `Ctrl Enter`), `Cancel`.
  Route, refusals, toasts: routes file.
- Order: unblocks high to low, then id (#5). Empty: `Nothing waits on you`.

### Inbox strip (replaces the Inbox column)

- `section.inbox-strip[data-inbox]`: bg `--panel`, border `--line2`. Title: the Inbox glyph, `Inbox · N`
  (`--stage-inbox-ink`; N leaves out snoozed items), ` · s stale` (`--amber`); right: `n snoozed` faint. Snoozed items
  are not rows.
- Rows `div.inbox-row[data-inbox-item=<id>]`, oldest `touchedAt` first (so the stale ones lead), 5 shown, then `Show all
  N` (`?col=inbox`): the id pill, the title (one line), `from #n` (n's pill) when linked to a story, the age (`19 d`)
  faint, a `stale` badge (`--yellow-ink` on `--yellow-soft`, border `--yellow-line`) when untouched for
  `stories.staleDays`, then `Accept`, `Duplicate`, `Decline`, `Snooze`. Each opens its inline form (routes file).
- Empty: `Inbox empty`.

### Columns

- The Board's columns: the registry's stages without Inbox (the strip), Tests (shown in Spec), Done, On hold and the
  extension stages after Merge (After merge); an extension stage before Merge keeps its column. A column's id is its
  registry stage id (`todo`, `spec`, `building`, `checks`, `look`, `merge`, an extension's id), used by `?col=`,
  `data-column` and `dashboard.wip`; the label is display only.
- Column heads (`div.colheads`, drawn once): per column `div.ch[data-column=<id>]`, unboxed (fix round #85): the
  glyph, the label (`Next`, `Spec`, `Build`, `Checks`, `Your look`, `Merge`), right after it the count as a link
  (`<a data-column-filter href="?col=<id>">n</a>`, pressed when filtered), the stage hint as `title`.
- WIP hint: with `dashboard.wip.<stage>` set, the count reads `n/w`: `--amber` when n > w, with title `Limit <w>: finish
  one before starting another`; faint when n ≤ w. Unset: `n`.
- Stage hints (core defaults; `dashboard.stageHints.<stage>` overrides): Next "Waiting for its spec, in your order.";
  Spec "Spec agreed; its failing tests are being written."; Build "Code being written against the tests."; Checks
  "Built; under review and its checks."; Your look "Waiting for you to look at what changed."; Merge "Approved; waiting
  for its merge."; an extension stage: its label.
- A column with no card in any lane (after filters) folds to a 34px box at the heads' 24px, dashed `--line2`, no
  panel: the glyph and `0` on one line (never vertical text), the label in `title` (with the hint) and `aria-label`.

### Swimlanes (By main story, the default)

- `section.lane[data-lane=<id> | none]` (`<details open>`), one per main story with a story on the Board after the
  filters, in main-story order (`order`, then id); `No main story` last. Folding is per browser (`trickster:lanes`),
  re-applied by `board-keys.js` after every swap of the `lanes` part.
- A `level: "main"` item is never a card (it is its lane). A story's lane is its nearest main-story ancestor through
  `parent`; a part (a story whose parent is a story) is its own card there (#222: no `part of #<p>` line).
- Lane head: the chevron, `#id` faint, the name bold, a bar (a ~20x6px rounded segment per story of the main story, its stage colour, #237;
  `title` `#id title · stage`; #222: dashboard-linked.md decision 1), `d of t done` muted, `o/c in flight` (c =
  `stories.caps.inFlightPerMain`; at c: `--amber`, title `Full: a new start waits in To do`; #313 part 5). t = its stories
  except Inbox items and those resolved `moved`, `duplicate` or `wont-do`; d = those at Done or resolved `done` (#222);
  o = mains.js `inFlight` (Tests, Build, Checks; called, never recomputed). A main story at Done has no lane unless `?main` names it.
- Lane body: a cell per column on the column heads' grid. Without a filter, a lane whose stories are all closed shows
  its head only, folded.
- Flat (`?group=off`): no lanes; part 2's `col-<stage>` columns under the same column heads, each card with
  the parent chip `↑ #p <main title>` and each active main story as its own card (#222, dashboard-linked.md).

### Card (the reference's, `a.story-card[data-story][data-updated]`)

bg `--card`, border `--line`, radius 8px, padding 8px 9px, gap 6px; hover `--card-h`; selected (keys) border
`--accent` and a 1px ring. Top to bottom, each line only when it has content:
1. Id pill (stage glyph 11px and `#id`, mono 600 11px, bg `--stage-<s>-soft`, text `--stage-<s>-ink`); the kind chip
   (#237: `--kind-<k>`), ` · <size>`, ` · Codex` (`--violet`) with a Codex card or job; right: `you` (`--you`, border
   `--you-line`) when it needs you; the changed dot (6px `--accent`, title `Changed since you last looked`, per
   browser: `trickster:opened`; a browser without the key stores every card as seen and shows no dot).
2. Title, cut at 2 lines (`…`), the whole title in `title`; under it the parent chip where no lane names the main story
   (Flat, After merge, On hold; #222).
3. Chips: the milestone (`--accent-ink`, border `--accent-line`), the work tag (`--muted`, border `--line2`).
4. Steps `☑ d/t` (11px, muted; `--green` when all done).
5. The agent: avatar (16px circle in the role colour, the role's first letter in `--bg`) and the role; under it
   `doing · n min` (muted, one line).
6. The last check: a filled dot per lane (16px, mark in `--bg`: `✓` on `--green`, `✕` on `--red`, `●` on `--amber`), `n min`.
7. A 7px status dot and `PR #n` (12px `--muted`), linked to `https://github.com/<owner/repo>/pull/<n>` when origin's
   URL names github.com (`originRepo`, read once per render), else text; the dot is the PR's GitHub CI state (#237):
   green passed, red failed, amber running, `--faint` none or unknown.
Edges: needs you: 3px left `--you`. Stalled, a story past Todo (not Inbox, Done, On hold) whose `touchedAt` is over 24 h
old (title `No change for 24 h`) or whose time since leaving Todo (`stageLog`) passes 1.5 × its `storyEstimate` total
(title `Over its estimate`): inset 3px left `--amber`; both edges: the `--you` edge and a 2px `--amber` bottom line.

### After merge (Done kept apart)

- `section.after-merge`: title `After merge`; right: `.seg` `# ↑ | # ↓ | Newest` (`?sort=num | num-desc | newest`,
  default `num`). Lanes side by side: each extension stage after Merge, then `Done · last 7 days` with its count.
- Done cards are grouped by day (`25 Nov`), the days side by side as wrapping columns (#237): oldest day first (`num`, `num-desc`),
  newest day first (`newest`); inside a day the cards follow the sort (`newest`: done time). A Done card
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
until <date>` (`--amber`). Always drawn, `On hold · 0` included (#238).

### Keys (`assets/board-keys.js`; never while typing or with a dialog open)

`j` / `k` next / previous card, `h` / `l` previous / next column, `Enter` opens, `a` opens Answer for the selected card's
Needs-you row, `?` opens the shortcuts sheet (`<dialog data-shortcuts>`, one line per key), `1`-`5` the sidebar's pages
in order (Board, To-do list, Codex inbox, Checks, Runs). Kept: `Ctrl K`, `/`, `N`, `Esc`. The order is the lanes'
column cells, top to bottom.

### Tokens and config

- New tokens (`tokens.js` and `look.css`, the reference's Needs-you values): `you-soft #1e1712`, `you-line #4a3522`,
  `you-pill #3a2a1a`.
- `dashboard.wip` (owned here; #22's spec drops it): a map of a Board column's stage id to a whole number 1-99; `tests`,
  `inbox`, `done`, `hold`, an unknown stage or another value is refused, naming `dashboard.wip.<stage>`.
  `dashboard.stageHints`: a map of a Board column's stage id to text up to 120 characters, refused the same way. Both
  absent by default.

## Test plan

Journey (`test/dashboard-part3.test.js`, a server the test starts and stops on port 0, a temp project with a fixture
list: 3 main stories, a part, a milestone, 5 Inbox items (one stale, one snoozed), a card in each column, a Codex story,
a needs-you story, a story added by you, Done stories with each resolution, a parked story, a running check record,
two agents):
1. The Board shows, in order, the head, Needs you, Running now, the Inbox strip, the column heads, 3 lanes and `No main
   story`, After merge and On hold; the tab title is `(N) Board · trickster`; `/running` is 404.
2. Head: the agents line; a pipeline pill per column linking `?col=<id>`; `Inbox 4 · 1 stale` (snoozed left out);
   `N need you`; the red pill; the filter row's links keep the other keys; `Clear filters` only with a filter set.
3. Each query key filters what its list says and leaves the never-filtered blocks whole (`who`, `main`, `milestone`,
   `group=off`, `col`, `needs`, `sort`, `older`); two keys combine; an unknown key or value draws the whole Board; a
   hostile value (`"><script>`) is escaped; `/api/part/lanes` with the page's query equals the filtered page's lanes.
4. Lanes: order, the part in its main story's lane, no card for a main story, `d of t done` and `o/c open` (amber at the
   cap); a closed lane folded. `?group=off`: Flat pressed, no lane, the `col-<stage>` columns, every other block drawn.
5. Card: id pill colours, `· Codex`, `you` and its edge, the 2-line title with the parent chip in Flat (#222), the
   milestone chip, `☑ d/t`, the avatar in the role colour, the check dots, the PR link (github.com origin) and text
   (another host).
6. Column heads: hint titles, the WIP hint over and at the limit, an empty column folded.
7. After merge: each resolution's trail text, the day groups in each sort, `Show older`, the empty line; On hold
   with `Parked until`.
Refused: `dashboard.wip.tests`, `dashboard.wip.todo: 0`, a 121-character hint, each named in the config error.
Rules (unit, `test/dashboard-part3-rules.test.js`): the query parser and what each key touches; Mine (`by: "you"`, Needs
you) and Codex; the lane of a part; lane counts; the stalled rule (24 h, 1.5 × estimate, `storyEstimate` called once per
story); role colours; Inbox order and count; the trail per resolution; the Done day order per sort; the config check.
Client (`test/dashboard-part3-client.test.js`: `assets/board-keys.js` and `live.js` in a `vm` context): j/k/h/l move
the selection across lanes; `a` opens the Answer box; `?` opens the sheet; `1`-`5` go to the sidebar's pages; no key
acts while typing; the changed dot from `trickster:opened` (none on a first visit); folding kept after a `lanes` swap;
the tab title after a `head` swap; part fetches carry `location.search`.
Routes, Running now and Stop: their own plan (routes file).
Kept green: parts 1-2, #5's Board head, dashboard, story-panel and neutrality tests (rewritten only where `/running`
and the Inbox column go). Not testable here: the look (the real run, side by side with the pictures and the reference).
Test files: `test/dashboard-part3.test.js`, `test/dashboard-part3-rules.test.js`, `test/dashboard-part3-client.test.js`

## Status

Specced 25-11 from the owner's side-by-side rounds 1-3 (story #74 steps 6-7, story #75 step 4 item 9). Owner confirmed
25-11: the values above and pictures `dashboard-part3-1.png` to `-6.png`. Spec review 26-11 (5 high, 6 medium, 9 low)
applied with the owner's yes; routes split into `dashboard-part3-routes.md`. Tests first: 7f44c43 (52 failing: 46 new,
6 old rewritten). Implementation added 26-11; acceptance open: supplied-test conflicts, Windows process-tree Stop,
browser comparison, full suite and short-path verification. Tests unchanged. Pure rules: `filters.js` (`queryOf`, `matches`, `mainOf`, `codexOf`),
`board-card.js` (`stalled`; #222 moved the title rule to `linked.js` `parentChip`), `roles.js` (`roleColour`), `inbox.js` (`inboxOf`), `run-rows.js` (`isRunning`, `resultOf`, `usual`),
`actions.js` (`triageFields`); lane caps call `story/mains.js` `openFor`.

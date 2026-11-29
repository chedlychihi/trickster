# Board redesign (#342)

The Board page keeps every part's job but stops reading as a data dump: one screen, clear hierarchy, one alarm cue
per fact. Folds in #298 (Board Done), #240 (foldable panels), #236 (Waiting first use lane), #305 (design references),
and the merged stories #232, #241, #285, #301 and #330 (their decisions are under "Spec values"). The same look then
reaches the other dashboard pages (Checks, Runs, What changed, story panel, To-do, Codex inbox).

Targets: the owner accepted the final targets on 29-11. They are story pictures on #342 (`trickster story show 342`),
named here by label; the target pictures stay out of git. Earlier rounds are history only.
References: `docs/references/board-patterns.md`.

## Final targets

| Label | Screen | Picture on #342 |
|---|---|---|
| Board 1440 final | Board, first screen 1440x900 | `20261129133512-503dd283.png` |
| Board 1920 final | Board 1920x1080 | `20261129133512-f0d6d838.png` |
| Board 390 final | Board, narrow 390x844 | `20261129133512-56a9b313.png` |
| Board needs-open final | Board, needs-you popover open | `20261129133512-a1511edd.png` |
| Board inbox-open final | Board, triage drawer open | `20261129133512-d25fde89.png` |
| Board done-open final | Board, Done open | `20261129133512-d4586da2.png` |
| Board peek final | Board, a Your look card's peek | `20261129133512-aed1dc6e.png` |
| Board full final | Board, full page, folded | `20261129133512-608dda0a.png` |
| What changed final | What changed (`/changes`, #293) | `20261129133512-d7a7ebbc.png` |
| Checks final | Checks (#239) | `20261129133512-9664f5db.png` |
| Runs final | Runs (#239) | `20261129133512-e299d7ec.png` |
| Story panel final | Story panel (`/story/<id>`) | `20261129133512-8078f172.png` |
| To-do final | To-do + sidebar | `20261129133512-40c3307d.png` |
| Empty Board final | Empty Board (fresh repo) | `20261129133512-cc7a96c2.png` |
| Codex inbox final | Codex inbox | `20261129133512-ff8ab497.png` |
| Error box final | Error box with Retry (#232) | `20261129133512-eb8be079.png` |

## Specs this changes

Each is updated in the same PR as the part that changes it.
- `docs/specs/dashboard-linked.md:18`: Flat becomes the default; By main story becomes a Display option.
- `dashboard.md`, `dashboard-part3.md`, `dashboard-part3-routes.md`, `dashboard-colour-pass.md`: the Running now
  strip is replaced by the In flight band and the rail.
- `merge-train.md`: the train's Running now row becomes the band's train row, with steps.
- `dashboard-story-panel.md` "Card pictures": its Recommended values are taken as written.

## Rules (every part)

- One alarm cue per fact; red only for a failure, never for a Fix kind or "reconnecting".
- No raw paths on the page: a file name only.
- Each fact once per row (no repeated milestone, day or kind chip; no "Other" kind chip).
- Text that carries information never uses `--faint` (fails AA); section titles are larger than body text.
- Counts agree everywhere (the counter, the column head, the filter).
- Every text is escaped; no new colour tokens (look.css only); no new dependency; files under 260 lines.

## Behaviour

### Board
- Header, one line, three zones:
  - left: `Board` with project · branch;
  - middle: a quiet "Inbox N · Triage (i)" button, the live facts "N agents · N checks running", the one line
    "Last run: #329 Watch and learn · unit failed · 16 min ago →" (the newest finished run, its story's short title,
    the result as the one red or green pill, a link to Runs; none without a finished run), and a red "N lane red" pill
    only when a lane is red;
  - right: the stale-version pill (amber, only when the dashboard or the plugin is older than main's pin), then the
    needs-you pill "● N need you ⌄" (the only filled warm control), the live state and `+ Idea`.
  - "reconnecting" is muted text, never red.
- Stage bar under the header: one proportional bar (width = stories per stage), then a legend "Inbox 5 · Next 57 ·
  Spec 1 …" in tabular numbers; zero stages muted. A legend item filters the board (`?stage=`). Inbox opens the drawer.
- Needs-you popover: one row per need (id, title, why) with one filled verb (Answer, Resolve, Start). The count
  equals the rows.
- In flight band: foldable, above the board, full width. Hidden when nothing runs and no agent works; folded, it is
  one line: "N checks · N agents" chips and the run and agent summaries. Version A of the owner's pick (29-11, `inflight-A`).
  - Running agents sit in the band, under the run graphs, in a small "Agents N" table: one line each with the role,
    #story, the story's short title (full title on hover), the last tool line cut to its tool and last file name, else the
    command's verb ("Bash a.test.js", "Bash git"; never a raw command or a path; the card's agent line uses the same cut,
    html.js `briefOf`), and the time.
    There is no Stop on an agent row: no agent stop action exists (a new route is out of scope).
  - A run is named by its story and branch ("#249 feature/a-249-…"; a train by its branch label); its PR only while that
    PR is open (state.prs, the GitHub read): never a merged PR, never a PR when the read failed.
  - One row per running check, ship or train: elapsed against usual (run-rows.js `usual()`) and Stop (today's stop
    action).
  - Left, the pipeline graph from the record's `steps`: ship is sync → lanes (one node per touched lane) → push/PR;
    train is sync → merge gate → merge → tag. Nodes are done (✓ + time), running (fill = elapsed / lane usual from
    checks.js `laneStats`, soft pulse), waiting (dashed) or failed (red + time).
  - Right, the live console of the running (or first failed) lane: its last 6 lines, newest at the bottom, a caret
    on the last line. ANSI colours map to tokens; text is escaped; file names only. "Full log →" opens
    `/runs/<id>#<lane>`.
  - Data source: while a lane runs, the lane worker (scripts/lanes/worker.js) writes a throttled tail (last 6 lines,
    at most once a second) into the check record next to the lane (check-record.js). Ship and train records gain
    `steps` (`{ name, status, startedAt, seconds }` for sync, PR, merge gate, merge and tag). The band is a server
    part refreshed by the existing SSE `changed` tick (events.js); there is no new event and no polling.
  - A run whose pid is dead (run-rows.js `isRunning`) is never drawn as in flight, including one that ends between
    the tick and the draw.
  - Motion is CSS only, off under prefers-reduced-motion.
- Filters: All / Mine / Codex, "+ Filter" chips (only set filters show), and one Display menu (grouping, empty
  columns, card fields). Flat by default (#298). In part 1 the Display menu stores per viewer (board-keys.js
  `read`/`save`, beside the "trickster:lanes" folds); part 6 moves it to the config (#241).
- The board is one grid over the full width, sized to the first screen at load (same top and bottom edge). There is no
  rail (owner 29-11): Agents and last runs left the Board. Done is a full-width panel under the grid. There is no empty
  band at 1440×900 or 1920×1080.
- Columns: all of equal width (Next included), each a panel stretched to the grid's bottom; whole cards past its height are hidden and a dashed
  "+N more in <column>" box counts them (every column, the client recounts).
  - Next: the server draws up to 30 rows. The client hides the rows that do not fit and writes "+N more in Next",
    with N = column count − shown, so counts still agree.
  - The amber "over limit" pill uses the existing `dashboard.wip.todo` (default 20; lanes.js:17 draws the same
    limit). There is no new key.
  - Empty stages fold into one end rail with their counts; a story arriving unfolds its column.
- Cards (rich, Spec to Merge):
  - a stage-coloured left edge (never red);
  - chips, in this order, wrapping, never cut, on every card of every column (Next rows too): the agent chip while an
    agent runs on the story (a running Codex job on its branch shows "codex"); the kind (Feature accent, Docs its token,
    Fix, Chore and an extension kind neutral; kind `other` shows as Docs); the main story (its short title, owner 29-11: no
    letter prefix, cut at a colon or a parenthesis, "C. Workflow parity (v0.1.5: …)" → "Workflow parity"; full name in `title`); the route
    (tiny, normal, risky) when the story has one; a card's PR chip shows only while its PR is in the open-PR read (an
    unknown read hides nothing);
  - the short title: the text before the first colon (at most 48 characters), else the first ~40 characters cut on a word
    boundary with "…"; the full title in the `title` tooltip (the story panel keeps it whole); up to 3 lines;
  - a segmented steps bar;
  - the agent avatar, `▣ n` and the id in the meta line;
  - a failed check is one red pill only.
- Card pictures (`dashboard-story-panel.md` "Card pictures", Recommended values): a cover on a card with pictures;
  a Before/After split cover on Your look cards; the last picture as an 84×48 thumbnail on Done rows; lazy-loaded.
  `docs/parity.md` rows 89, 99 and 138 move to #342.
- Next rows (compact, 40 px): the kind as the left edge (neutral for Fix), the short title taking the row's width, the
  chips at the right, then `▣ n` and a 26 px steps bar. A row with no steps shows no bar and no text.
- Card peek: Space on a focused card, or click-and-hold, expands it in place; its column widens and the cards below
  move down. It shows open steps or checks, pictures and one or two verbs (e.g. Look OK / Needs changes). Esc closes
  it; one card is open at a time.
- Last runs are the Runs page's and the header's "Last run" line; Agents are the In flight band's.
- Waiting first use (a full-width panel under the grid; not drawn while it holds 0 stories):
  - stories with a `first-use` fact of value `waiting` that are not Done. A story gets it from
    `trickster story fact <id> first-use waiting` (the merge flow writes it when the spec asks for a real run). Each
    row is id + title, the fact's "Try: …" text and "Mark used". Mark used is the one new route this spec allows:
    `POST /api/story/<id>/first-use` writes `first-use done`.
- Done panel (owner pick `done-closed`): folded by default to one line, "Done 99 · latest #325 … · 2 h ago · 15 closed
  without PR". Open, its head holds the All / With PR / Closed without PR segments with their counts (All = the other
  two); the rows come newest first (✓, id, title, main story, PR pill, thumbnail, age), the list scrolls, and the
  closed ones sit under the shipped rows after a "Closed without PR" sub-header, the same seven columns, a neutral reason
  pill ("moved to #336") in place of the PR pill. A segment shows only its rows.
- Inbox drawer: opens from the header button, the legend, the sidebar or `i`. One item at a time (n of N, J/K);
  Accept (1 or Enter) is the only filled button. Each other key opens one inline field for today's triage action
  (actions.js:30, the fields inbox.js:27-28 uses), and Enter sends it:
  - 2 Duplicate: field `to`, a story id;
  - 3 Decline: field `reason`, text;
  - H Snooze: field `until`, a date, or `on`, activity.
- Folding: every panel head is a button (chevron, title, count, a one-line summary when folded). The state is kept
  per viewer through board-keys.js (try/catch; the page renders open without it).
- Under 1100 px:
  - the sidebar becomes a top bar;
  - the header keeps the title, the needs-you pill and Idea;
  - panels stack folded with their summaries;
  - the board shows one stage at a time as tabs (stage + count);
  - the page never scrolls sideways.
- Empty state (no stories, no runs): every column shows its stage hint as its empty text, with one "+ Idea" in
  Next. The band is not drawn and the header has no Last run line. The pill reads "Nothing needs you".

### Other pages (same shell: workspace sidebar, header pill, chips + Display, capped lists)
- What changed (`/changes`, page function `whatChangedPage`; `changesPage` is Codex's): groups by main story with
  plain-language feature lines (PR, story). Fixes and chores with nothing on screen fold into one line per group.
  - A side rail holds the since choice `?since=handoff|24h|7d` (default `handoff`, the last session hand-off), a
    proportional bar of merges per main story and the versions.
  - The stale warning is the header pill. It names both versions and the fix (`trickster dashboard --restart`, or
    `/reload-plugins` for the plugin).
- Checks: the In flight graph + console (as on the Board), then one row per lane: last result, usual time
  (`laneStats`), failed n of m, last failure (branch, time), Log.
- Runs: a table, newest first. A check and its ship on one sha are one run; repeats collapse to ×N (expandable).
  It has kind and result segments plus Branch and Story chips. An expanded row shows the graph with the console on
  its right, opened at the first `not ok` for a red run.
- Story panel (440-480 px over the Board), top to bottom:
  - the id with kind and main-story labels, plus Move;
  - the title;
  - a stage stepper with time per stage and round counts (from `stageLog`);
  - a property grid (main story, milestone, PR, branch, pictures);
  - Done when;
  - steps, capped, with + Add;
  - History: a spine, newest first, where log notes, PRs, check results and pictures hang on their stage, marked
    "went back" where it moved back;
  - a note/answer box.
- To-do + sidebar: the sidebar holds views (Board, To-do, Inbox, Codex), pages, and main stories with progress
  bars. The To-do is a ranked list grouped by main story, with drag handles, a cap per group and folds.
- Codex inbox: Ready to collect (primary Collect), Failed (Log, Run again), Collected (folded); a usage line.
- Error box: in the panel it affects. It says what failed and how old the data shown is, and has one Retry. While
  retrying it is quiet, with a busy button and a polite live region.

## Spec values (decisions from the merged stories)

- #232: open the browser at first start (not with `--ensure`); runs per agent plus earlier runs.
- #241: the Display menu writes `trickster.config.json` `ui.board`, so the team shares it. When `ui` is null
  (config.js:208) it creates `{ board }`. Per-viewer folds stay in the browser.
- #301: with about 340 stories, the Board's server time stays under 300 ms. A live update redraws without the full
  sweep and planner. Responses are gzipped; static assets are cached; pictures load lazily.
- #285: the dashboard tracks its gh children and stops them on close; a regression test checks that no gh child
  outlives the close.
- #330: the train shows live in the band (PR, lane, step, elapsed), and chat gets one line per train step change.
- Ensure bug: `trickster dashboard --ensure` replaces a running dashboard older than main's pinned version.

## Build parts (in order)

1. Board + What changed (`/changes`; #293's failing tests on feature/a-293-what-changed come along; its spec is
   this file).
   Test plan:
   - Rules (unit):
     - header zones; the needs-you count equals its rows; the stale pill shows only when older;
     - the bar's widths match the counts; counts agree across bar, legend, column heads and filters;
     - a legend item filters the board;
     - the band shows only with a live pid and is hidden otherwise; folded, it shows its summary;
     - steps per kind (ship, train); the tail is written while a lane runs; a dead pid or a run ended before the draw
       is not in flight; Stop calls the stop action;
     - console lines are escaped and carry no raw path;
     - Next: the server draws up to 30 rows, "+N more" agrees, the over-limit pill reads `dashboard.wip.todo`;
     - empty columns go to the end rail;
     - no Other chip; Fix and Chore are not red; main-story labels are short with the full name in `title`;
       ▣ n and covers follow "Card pictures";
     - peek: Space or hold opens one card in place and Esc closes it;
     - Done is folded by default; open, its segments (All / With PR / Closed without PR) and the shipped rows newest first,
      then the closed rows with a neutral reason pill in place of the PR (fix round, owner 29-11);
     - first-use rows come from the fact and exclude Done, the panel is hidden at 0; Mark used writes `first-use done`;
     - fix round (owner 29-11): no rail; the band holds the running agents (role, #story, short title, file, time) and the
      "N checks · N agents" counts; the header's Last run line; every card carries agent, kind, main-story and route
      chips; short titles with the full title in the tooltip; a run's PR only while open;
     - drawer keys 1/2/3/H send the fields actions.js:30 needs;
     - folds and the Display choice survive a reload (board-keys.js);
     - "reconnecting" is muted; reduced motion stops the pulse and the caret;
     - under 1100 px, stage tabs and no sideways scroll.
   - #293 (all of its tests on the branch):
     - the digest groups and folds;
     - `trickster changes --since`, and a bad `--since` refused;
     - `/changes`, linked and escaped, with `?since=`;
     - the orchestrate digest at session start and the hand-off digest;
     - the stale dashboard pill (`--restart`) and the stale plugin line (`/reload-plugins`).
   - Screen: `trickster shot` of `/` against Board 1440 final, Board 1920 final, Board 390 final, Board needs-open final,
     Board inbox-open final, Board done-open final and Board peek final, measured side by side (header y, band height, grid top and bottom,
     Next rows, column count); `/changes` against What changed final. One owner look (Look OK).
2. Checks + Runs (#239).
   Test plan:
   - Rules: lane rows from the check files, usual time from `laneStats`; a check and its ship on one sha are one
     run; ×N collapse; an expanded red row opens at the first `not ok`; the console is escaped.
   - Screen: `/checks` against Checks final, `/runs` against Runs final.
3. Story panel.
   Test plan:
   - Rules: stepper stages and times from `stageLog` (rounds counted); the spine orders log, PR and pictures by
     stage, newest first; "went back" when a stage repeats; steps capped with a fold.
   - Screen: `/story/75` against Story panel final.
4. To-do + sidebar.
   Test plan:
   - Rules: rank order kept; groups by main story with caps; sidebar main stories show their progress.
   - Screen: the To-do page against To-do final; an empty clone's `/` against Empty Board final.
5. Codex inbox + error box (#232).
   Test plan:
   - Rules: job sections by state (done, red, collected); Retry calls the failed read again; one red cue only.
   - Screen: the Codex inbox against Codex inbox final; a forced gh timeout against Error box final.
6. The merged stories' decisions (see "Spec values").
   Test plan:
   - Rules:
     - the browser opens at first start, not with `--ensure`;
     - the Display menu writes `ui.board`, null-safe when `ui` is null;
     - Board server time under 300 ms on a 340-story fixture; a live update runs no full sweep or planner;
       responses are gzipped; static assets carry cache headers; pictures are lazy;
     - no gh child outlives the dashboard's close (regression);
     - one chat line per train step change, and the train live in the band;
     - `--ensure` replaces an older running dashboard.
   - Screen: only where a page changes, against its final shot.

## Out of scope

A separate History page; new routes other than Mark used (`POST /api/story/<id>/first-use`) and the drawer's reads.

## Status

- Spec agreed 29-11 (owner picks); final targets accepted 29-11 with three fixes (Fix chip neutral, main-story
  labels short and uncut, full-width Next titles), the story pictures on #342 listed under "Final targets".
- Spec review 29-11: CHANGES, all 5 findings taken (In flight data source, merged decisions, part 1 details, reuse,
  named specs and tests); the Board shots were re-shot without the Other chip and with one red cue per failure.
- Part 1 tests first: the branch's commit "Tests first: #342 part 1 the Board redesign and /changes (failing)"
  (after #293's cherry-picked tests-first commit). Files: `test/board-redesign.test.js`, `-band`, `-client`, the
  `?since=` test in `test/what-changed.test.js`, the tail journey in `test/dashboard-part3-stop.test.js`, the train's
  steps in `test/journeys/merge-train.test.js` "green"; rewrites in `dashboard-colour-pass`, `-part1`, `-part3`,
  `-linked`. By main story is `?group=main`.
- Part 1 built on the branch (wip commits): header, stage bar, Flat columns + end rail, In flight band (lane tail,
  ship and train steps), rail, Done fold, Inbox drawer, peek, folds and Display per viewer, `/changes` (#293).
  Open: dashboard-linked Flow 2 (Flat main cards, `↑ #p` chip), the Inbox strip's 5 rows, the old filter menus
  (owner decision, proposed: no main cards in Flat); the screenshot check against the final shots.
- Part 1 shipped (PR #156). Fix round after the owner's first look (29-11, story #342 card "part 1 fix round"): no rail,
  agents in the In flight band (version A), the header's Last run line, chips and short titles on every card, a run's PR
  only while open, Waiting first use hidden at 0, Done as one panel with segments and the closed rows. Tests first:
  "Tests first: #342 fixes …" (board-redesign, -band, -routes, -client). Old tests changed with it: the band's summary
  and hidden cases (an agent keeps the band drawn; a run is named `#6`, not `PR #31`), the extension-kind chip
  (dashboard-colour-pass), the card's chip order (dashboard-part3-cards), the cut hostile title (dashboard-linked), the
  part ids without `rail-agents` (dashboard-part2). Open: Stop on an agent row (no agent stop action), the
  screenshot difference list in the hand-off.
- Fix round 1 (review 29-11): the agent line cut by `briefOf`, the card's PR chip open-only, whole cards with a "+N more" box in every column, Closed-without-PR pills never ellipsed, run titles cut on words; `test/board-redesign.test.js` split (cards: `board-redesign-cards.test.js`).
- Owner fixes on PR #160 (29-11): equal column widths; the main-story chip reads the main's short title; no Stop on agent rows (already so). Tests first: "Tests first: #342 owner fixes".
- Part 2 "Board tells the truth" (story #355): `docs/specs/board-redesign-part2.md` (goal rail, cards by part, Group by main).
- Next: the fix round's review and ship.

# Parity with the first project

Every feature of the first project's original workflow, as core / project-only / dropped on purpose, each with its test; story #25
owns this file except the Dashboard section (story #404, `docs/specs/dashboard-plan.md`). It is the one checklist for switching the first project to
the trickster plugin: a missing feature is looked up here first.

**Core rows done: 201 of 279** (01-12; Dashboard 55 of 107, Workflow 146 of 172). Counted from the rows: one per table
line, the status the first word of Trickster today, core when its Story cell does not start with project-only or dropped.

**Switch triage (owner 30-11).** Every core row not done is a must before the first project switches. The release
flow rows are the first project's extension (project-only), and CI on pull requests and the nightly smoke are dropped
(checks are local). A Dashboard row is built only after its spec Q&A round on how it fits this dashboard.

## Dashboard

The first project's dashboard: `tools/dashboard/` (119 files, ~15,800 lines; read-only, live on
127.0.0.1:4777). Trickster's: `scripts/dashboard/` (33 files, ~2,130 lines, parts 1-3 built), measured against main at
9c8de94 on 27-11 (story #225). Line refs are the first project's unless a cell names a trickster file. Status: **done**,
**partial** or **missing**, with the trickster file:line. The section's owner is #404 (01-12; #31 is done; its plan:
`docs/specs/dashboard-plan.md`). Story: the open owner: #75 (part 4, the story panel), #405 (Checks and
Runs: the other pages of #404's plan), #222 (linked stories), #232 (gaps without a part); or **project-only**, or **dropped
(owner decision)** naming the spec that left it out; n/a when done. Counts (27-11, #222 built): 55 done, 31 partial, 45 missing
(13 of them project-only, 10 dropped), 1 different (path routes, project-only); 2 partial rows are dropped too.

**How each draws.** The original dashboard serves one static `page.html` (page.html:1-10); browser modules (`window.X`, UMD so the server
and tests `require` them) fetch JSON (`/api/tasks?board=1`, `/api/checks`, `/api/nav`), build escaped HTML and redraw on
SSE. Trickster draws every page and part on the server (parts.js:18-72, escaped through html.js:5); `/api/events` names
the parts that changed (events.js:10-25) and live.js swaps them without a reload (live.js:61-102). The owner chose server
render over a JSON state API (`docs/specs/dashboard.md`, Approach): a port lifts the original dashboard's pure rule
modules (board-rules, linked-rules, dashboard-colours, pipeline-render, kept, checks) and moves their render strings
server-side.

### Shell, data layer, live updates

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Static page + module script tags | page.html:1-10 | done shell.js:65-73 (server-drawn page, 4 scripts) | n/a: server render (dashboard.md Approach) | Screens/release/guide/map and `/api/role-colours.js` stay out. |
| Client kit: esc, local, request, act, render, refresh | dashboard-app.js:2-53 | done html.js:5 (server esc), board-keys.js:6-7, client.js:6-11, live.js:9-32,61-107 | n/a | `trickster:` storage prefix; the x-trickster-token header kept. |
| JSON state read, `fresh=1` re-read | dashboard-app.js:74-78 | missing (parts by id instead: server.js:90-94) | dropped (owner decision): dashboard.md Approach, server render | |
| Redraw keeps open panel, palette, typed text | dashboard-app.js:83-94 | done live.js:42-53,61-102 (busy guard, panel scroll) | n/a | `changed: refresh` while busy (shell.js:68). |
| Live updates over SSE, 30 s fallback | dashboard-app.js:151-155; server.js:402-427 | done events.js:4-43, live.js:116-163 | n/a | Signature = data.js versionOf (data.js:36-46). |
| Live dot with connection state | dashboard-app.js:58-65 | done live.js:117-121,140-150; shell.js:68 | n/a | Reconnect banner after 5 s (live.js:121). |
| Page cache, dimmed switch, skeleton | dashboard-app.js:101-111 | missing | dropped (owner decision): dashboard.md part 2, with the JSON state API | |
| Error box with Retry per page | dashboard-app.js:76,116 | missing (a failing part keeps its old HTML: parts.js:78-85) | #232 | Part 2 left it out. |
| Stale-while-revalidate cache | kept.js:9-55; server.js:115-132 | missing (readState per request: server.js:87, data.js:49-73) | #405 | Copy kept.js for the gh reads part 5 brings. |
| gh/git answers kept 60 s, errors cleaned of tokens | tasks.js:29,125-148,263-279,352-408 | partial lib/gh.js:25-28 (ghAsync; no cache, no `cleanError`) | #405 | Copy `cleanError`, `answers`; drop todo-sync, codex-changes, screens. |
| GitHub banner: what failed, last good read, Retry | board-page.js:142-148; look.css:19 | missing | #405 | dashboard-part3.md sent it to part 5. |
| Sidebar groups (main + More) | layout.js:7-14; shell.js:38 | done shell.js:11-18,33-38,51 | n/a | Extension pages under More; no Today. |
| Sidebar live counts + `/api/nav` | layout.js:121-139; server.js:101-110,251 | done shell.js:40-52 (part `nav-counts`, over SSE) | n/a | Needs-you badge, Checks dot, Codex jobs. |
| Checks dot: amber running, red failed | shell.js:9-14; shell-look.css:5-7 | done shell.js:42-48; board.css:46 | n/a | |
| Tab title "(n) …" | board-rules.js:108; dashboard-app.js:89-90 | done shell.js:63-64; live.js:84-87 | n/a | |
| Head "N agents working · M checks running" + agents dialog | shell.js:7,18-30; dashboard-app.js:125-128 | done board-head.js:33; board-actions.js:12 | n/a | |
| Head controls: filters, group switch, + Idea | shell.js:39 | done board-head.js:9-24; shell.js:68 | n/a | Owner line kept (shell.js:20-25; dashboard-part3.md Head). |
| Phone: sidebar becomes a top bar | shell-look.css:11-20 | done look.css:82-93 | n/a | |
| Hash routes and old-link aliases | layout.js:17-29 | different: path routes server.js | project-only: the original dashboard is a hash SPA | Keep paths; only the alias idea is worth copying. |
| Page status pills (tone, icon, hint) | layout.js:170-201 | partial look.css:63 `.pill` green/red; checks.js:8 | #405 | Copy `pill` shape and tones; QA/coverage/screens pills are project-only. |
| Host check, Origin + JSON on POST | server.js:195-205 | done server.js:72-79,103-104,123-124 (adds a start token) | n/a | Keep trickster's, stricter. |
| Single-instance start, opens the browser | start.js:64-99; launch.js:20-41 | partial launch.js:52-80, ensure.js:38-49 (no browser open) | #232 | Copy `browserCommand`/`openInBrowser` only. |
| Crash log | crash-log.js:11-25 | done crash-log.js:10-26 | n/a | Same code. |
| Another process starts/asks the dashboard | client.js:10-57 | missing | project-only: chat application CI buttons | Skip. |

### Board head (part 3, #74)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Needs-you strip: look, merge, blocker, question | board-rules.js:42-53; board-page.js:62; look.css:4 | done board.js:24-34 | n/a | `Blocker:` prefix kept; the update command and release-day blockers dropped. |
| Needs-you order: most-unblocking first | board-rules.js:47,52 | done board.js:27,29 | n/a | |
| Needs-you row buttons: Open, Answer inline | board-page.js:62,177,202-222 | done board.js:34; board-actions.js:14-17,51-71; actions.js:11-25 | n/a | |
| Needs count toggles "only needs" | board-page.js:62,178; dashboard-app.js:51 | done board-head.js:33; filters.js:27 (`?needs=1`) | n/a | |
| Soft sound when Needs you grows | dashboard-app.js:66-73 | missing | dropped (owner decision): dashboard-part3.md Not included | |
| Head line (needs, failed checks, release days) | board-rules.js:27-41; look.css:66 | done board-head.js:26-33 | n/a | Release days and the project-specific update command are project-only. |
| Running now: a row per check, story chip, stage graph, total vs usual | running-strip.js:14-39,64-75 | done run-rows.js:21-43,52-63 | n/a | Lane cells stand in for the stage graph. |
| Agents with the runs each started, role colour | running-strip.js:48-62; running-agents.js:15-26 | partial run-rows.js:44-51 (role colour, Codex jobs; no runs per agent) | #232 | A check record names its story (data.js:29). |
| Stop with one inline confirm; Re-run | running-strip.js:24-37,86-106; runner.js:19-25 | partial run-rows.js:41-42, board-actions.js:24-40, actions.js:47-64 (Stop; no Re-run) | #405 | dashboard-part3.md sent Re-run to part 5. |
| Last 5 runs, Log per row, All runs | running-strip.js:78-83; lifecycle-pieces.js:47-65 | done run-rows.js:57-62 | n/a | |
| Idle line; ship queue line | pipeline-render.js:122-130; running-strip.js:72 | partial run-rows.js:62 (idle line; no queue line) | #405 | Ship keeps a queue now (scripts/ship/queue.js:6-13). |
| Check results kept by mtime, usual times, a story's last check | check-results.js:34-107 | partial data.js:18-33 (reads all each time); usual run-rows.js:21-31; a story's check board-card.js:44 | #405 | Copy `createResults`' mtime cache. |
| Today page folded into the head (hand-off, plan) | today-page.js:1 (retired) | done board-head.js:21-24; `/today` is 404 (parts.js:11-12) | n/a | lists.js:32-44 `todayPage` is left unused. |

### Board cards and columns (part 3, #74; linked stories #222)

Since #483 the Board's card is `dashboard-plan.md` "One card per story": the chips, bars, badges, covers and lines below that it drops are in the story panel or In flight.

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Stage-coloured id pill with stage glyph | board-page.js:31-32; dashboard-colours.js:5-14; look.css:5 | done board-card.js:49; stages.js:2-15 | n/a | |
| Stage glyph SVGs (pie fill per stage) | dashboard-colours.js:15-22 | done stages.js:17-31 | n/a | An extension stage gets the base ring. |
| Column head: glyph + label + count button | board-page.js:41-46; look.css:5 (.ch) | done lanes.js:8-18 | n/a | Count links `?col=<id>`. |
| Empty column collapses to a strip | board-page.js:45; look.css:68 | done lanes.js:12-16; board.css:51 | n/a | |
| Narrow columns (inbox, merge) | board-page.js:46; look.css:86 | missing | #232 | dashboard-part3.md: "to confirm"; Inbox is a strip now (inbox.js:28-31). |
| Kind chip (+ size) | board-page.js:32; board-rules.js:64 | done board-card.js:36,49 | n/a | |
| Coloured area/tag chips | board-page.js:26; linked-look.css:3-4 | done board-card.js:50; roles.js:17-19 | n/a | A colour per tag; the milestone chip too. |
| Parent chip "↑ #id main title" | board-page.js:11-16; linked-look.css:2 | done linked.js:23-28 (`parentChip`, outside lanes: Flat, On hold, After merge) | n/a | Replaces the `[main]` prefix and `part of #p`. |
| Sub-stories bar (cell per child, N of M) | board-page.js:17-24; linked-rules.js:12-17; linked-look.css:5-7 | done linked.js:16-21,42-58 (lane head bar; Flat main card with 2 lines and `+ n more`) | n/a | No Hide/Show (dashboard-linked.md decision 2). |
| Segmented step/task bar | story-card.js:62-73; linked-look.css:16 | partial board-card.js:51 (`☑ d/t` text) | dropped (owner decision): dashboard-linked.md decision 4 | Cards keep `☑ d/t`. |
| Steps / pictures badges | board-rules.js:67-68; look.css:70 | partial board-card.js:51 (steps, green when all done; no pictures badge) | #75 | Part 4's spec draws it (dashboard-story-panel.md, Card pictures). |
| "You" badge + orange left edge | board-rules.js:72; look.css:5 | done board-card.js:48-49; board.css:61 | n/a | |
| Late/stalled amber edge | board-rules.js:74; look.css:13 | done board-card.js:17-25; board.css:61 | n/a | 24 h, or 1.5x its estimate. |
| "changed by you" mark | board-page.js:32; board-rules.js:76; look.css:21 | missing (the store sets `changedByYou`: story/extras.js:54) | #75 | Part 4's spec draws it in the panel title only. |
| Changed-since-you-looked dot | board-page.js:71-74; story-panel.js:163-164 | done board-card.js:49; board-keys.js:11-22,44-52 | n/a | |
| Agent avatar (role letter, role colour) | board-rules.js:62; dashboard-colours.js:23-26 | done board-card.js:52; roles.js:5-16 | n/a | Colour from the agent file's `color:`. |
| Current step line ("doing · 12 min") | board-rules.js:70 | done board-card.js:52 | n/a | |
| Check dots per stage + total minutes | pipeline-render.js:96-103; look.css:102-103 | done board-card.js:53; run-rows.js:16-20 | n/a | |
| PR dot by state + link | board-rules.js:71; look.css:3 | done board-card.js:26-33 | n/a | URL from the origin remote (prs.js githubRepo); the dot is the PR's GitHub CI state (prs.js, #237). |
| Codex / work-submitted tag | board-page.js:32; story-card.js:16-23 | partial board-card.js:49; filters.js:14-15 (`· Codex`; no "work submitted") | #232 | Part 4 shows `Submitted` in the panel's hand-off only. |
| Before/After cover on Your-look cards | board-rules.js:69; look.css:69 | missing | #75 | Part 4's spec draws it (dashboard-story-panel.md, Card pictures). |
| Number pill coloured by state, every page | todo-label.js:18-27; todo-pill.css:4-15 | partial board-card.js:49, run-rows.js:39-48 (cards, Last runs, Running now and agent rows, #237); plain on Inbox rows (inbox.js:30) | #232 | Copy `pill`; drop `#/todo`, drop the forced dark tokens (todo-pill.css:4). |
| Column sort (rank, else number) | board-rules.js:126-128 | done filters.js:2; board.js:46 | n/a | |
| Head filters: All/Mine/Codex, Area, Batch | dashboard-app.js:50-52; shell.js:39 | done board-head.js:9-24; filters.js:16-28 | n/a | Area and Batch became Main story and Milestone (dashboard-part3.md). |
| Column filter (click a count) | board-page.js:203 | done lanes.js:16; board.js:47 | n/a | `?col=<stage>`. |
| Group by main story bands | board-page.js:50-56,65; linked-rules.js:20-30; linked-look.css:8-9 | done lanes.js:19-30; board.js:79 | n/a | `?group=off` is Flat. |
| Keys j/k/h/l, Enter, 1-5, ?, a, p | board-rules.js:109-124; dashboard-app.js:130-148 | done board-keys.js:45-56,66-86; client.js:103-110 | n/a | `p` opens the panel's Edit on Main story. |
| Selected card outline; shortcuts sheet | look.css:5; palette.js:158-161 | done board.css:60; shell.js:72 | n/a | |
| Drag rank in Next with Undo | board-page.js:157-176 | missing | dropped (owner decision): dashboard-part3.md Not included | |
| After-merge band (lanes, sort, Show older) | board-page.js:66-133; board-rules.js:130-138 | done after-merge.js:23-35 | n/a | Extension stages after Merge take the release/live lanes. |
| Done grouped by release / live day | board-page.js:89-104; release-landing.js:9-20 | done after-merge.js:26-33 (by day) | n/a (release grouping project-only) | Plain day grouping built. |
| On hold folded line | board-page.js:134-137 | done board.js:62-64 | n/a | `Parked until` trail (board-card.js:54). |
| Stage hints as column tooltips | board-rules.js:11-24 | done lanes.js:6-7,11-14 | n/a | `dashboard.stageHints` overrides. |

### Story panel (#4; part 4, #75)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Panel over the Board, 420px, deep link, Esc/Close | story-panel.js:154-176 | done client.js:71-101; look.css:78; parts.js:28-32 | n/a | The original dashboard's `#/story` hash vs trickster path. |
| Panel head: coloured id chip, kind, Copy link | story-panel.js:120-122,177 | partial board.js:91,103 (`#id title`, Close) | #75 | Copy link = origin + `/story/<id>`. |
| Stepper with time per stage; On hold mark | lifecycle-pieces.js:24-44; lifecycle.css:5-13 | done lifecycle.js:20-34 | n/a (#75 takes the original's look) | Take `.st small` colours (lifecycle.css:10,12). |
| Next line (who has it, what next) | story-panel.js:89-97 | missing | #75 | Drop the project-specific update command. |
| Answer box (Ctrl Enter) | story-panel.js:99-103,179-187; lifecycle.css:59 | partial board.js:92 (needs text); the box and route on the Board's Needs-you row (board.js:34, actions.js:11-25) | #75 | |
| Tasks tick/untick, done by | story-panel.js:105-113,194 | partial board.js:90,94 (read-only) | #75 | Store: setTask (story/extras.js:24), changeStep (story/steps.js:11). |
| Property chips: branch, PR+check, size, agent, estimate, stalled | lifecycle-pieces.js:69-84; lifecycle.css:60-64 | partial lifecycle.js:45-54 (no estimate, stalled, PR dot) | #75 | Copy `chips()`/.pchip; repo URL from the remote. |
| Your words with clickable links; About / Next up | story-panel.js:13-14,119,124 | partial board.js:93 (`<pre>`, no links) | #75 | Copy `linked()` (escapes first). |
| Move log (from → to, by, when, why, refused) | story-panel.js:134-142; lifecycle.css:81 | partial board.js:89,97 (day, stage, by, why; no from) | #75 | Derive `from` from the previous entry; no `refusedMoves` in core. |
| Undo last move | story-panel.js:140,178 | partial client.js:61-67 (Undo toast right after a Move) | #75 | |
| Move to stage | story-panel.js:225 | done board.js:98; client.js:51-69 | n/a | typedSet gate (server.js:111-114). |
| Steps grouped by stage, first line bold, fold | story-panel.js:17-23; lifecycle-pieces.js:95-118; lifecycle.css:65-70 | partial lifecycle.js:57-69 (by stage, folded; first line not bold) | #75 | Copy groupSteps + .step-group CSS. |
| Step text chips (URL, PR, #story, branch) | lifecycle-pieces.js:121-135; lifecycle.css:71 | missing | #75 | Copy `decorate()`; branch prefixes from config. |
| Step menu: make it a sub-story | linked-ui.js:60-61,111-120 | missing | dropped (owner decision): part 4 spec (#75), a step's ⋯ menu | |
| PR line + last check graph, Log, Re-run | story-panel.js:29-44; lifecycle-pieces.js:87-92; lifecycle.css:76-77 | missing | #75; Re-run #405 | |
| Earlier runs rows | lifecycle-pieces.js:47-65; lifecycle.css:14-27 | missing | #232 | Part 4 shows the last check only. |
| Your note: save, clear with 8 s Undo | story-panel.js:46-52,188-200 | missing | #75 | Store has saveNote (story/extras.js:49). |
| Codex cards: state, results, Show/Copy prompt, Start | story-panel.js:54-74,201-205 | partial board.js:95 (hand-off line) | #75 | cards.readCard + codex/jobs readJob. |
| Codex "Needs refresh" (files changed since prompt) | codex-changes.js:1-39; story-panel.js:60 | missing | dropped (owner decision): part 4 spec (#75) | |
| Codex inbox list (states, Copy, Start) | codex-inbox-page.js:1-62 | partial codex.js:8-21 | #232 | Copy job()/section() and the STATES order. |
| Owner-PC wording | story-owner.js:1-18 | missing | project-only: owner-login gate | codex.js `enabled()` decides. |
| Pictures: thumbs, Before/After, dialog, add | story-panel.js:76-87,144-152,207-208; tasks.js:508-521 | missing | #75 | Store: savePicture (story/pictures.js:31). |
| Edit design menu on pictures | story-panel.js:78,209-211 | missing | project-only: Satori pipeline | Drop. |
| Edit dialog: title, words, stage, needs, kind, PR, branch | story-panel.js:216-236,263-268; linked-ui.js:124-136 | missing | #75 | `<dialog>`, POST set via typedSet with expect=updatedAt. |
| Edit: steps add/done/delete with Undo | story-panel.js:221,232,245-255 | missing | #75 (add, tick); delete dropped (owner decision, #22) | |
| Delete story, delayed Undo, confirm with sub-stories | story-panel.js:256-262; linked-ui.js:137-146 | missing | dropped (owner decision): part 4 spec (#75), an item ends with a resolution (#22) | |
| Sub-stories section, Add, Link existing, Open next | linked-ui.js:27-58,94-110 | done linked.js:72-83; panel-edit.js:84-131 | n/a | Add posts `/api/stories/<main>/subs`; Link existing uses the Edit POST. |
| Rolled-up PRs and checks of sub-stories | linked-ui.js:31-39 | done linked.js:62-66 (one compact row per child with a PR) | n/a | No full check graph (dashboard-linked.md decision 8). |
| Parent line, Set parent (P), one level | linked-ui.js:45-46,63-92 | done panel-head.js (`Sub-story of #p` chip); board-keys.js:45-56 (`p`) | n/a | No separate parent line (decision 7); links.parentFrom enforces one level. |
| Branch facts (not pushed, dirty, last commit) | linked-ui.js:15-25,55-56; tasks.js:170-230 | missing | dropped (owner decision): part 4 spec (#75), the branch log fold | |
| Technical details JSON fold; h3 section rules | story-panel.js:130; lifecycle.css:72-80 | missing (`.card` boxes, board.js:91-98) | #75 | |
| Writes send expect=updatedAt | story-panel.js:178,182,191,267 | done client.js:59; board-actions.js:59; actions.js:9-10 | n/a | Part 4 sets `data-updated` after each 200. |

### Interaction (parts 2 and 4)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Toast with one button (Open / Undo) | dashboard-app.js:20-27 | done live.js:9-32 | n/a | |
| Undo toast, 8 s | dashboard-app.js:29-31 | partial live.js:31; client.js:61-67 (a stage move only) | #75 | An undo route per action. |
| Delete held for Undo, flushed on tab close | dashboard-app.js:33-41,150 | missing | dropped (owner decision): part 4 spec (#75), no delete | |
| Copy to clipboard with toast | dashboard-app.js:45 | missing | #75 | Copy link, Copy card, Start. |
| Idea dialog: title, details, Stage/Area/Size chips, Create more | palette.js:15-62 | partial shell.js:71; client.js:28-49 (one box) | dropped (owner decision): part 4 spec (#75), the Idea dialog stays one box | |
| Idea pictures: paste, drop, attach | palette.js:7-13,64-84 | missing | dropped (owner decision): part 4 spec (#75), the Idea dialog stays one box | |
| Palette groups: Recent/Stories/Done/Actions/Pages/PRs | palette.js:87,90-127; dashboard-app.js:44 | partial shell.js:28-31; client.js:14-26 (flat: pages, open stories) | #405 | Copy `open` + `recent`; "Copy qa:local" becomes `trickster check`. |
| Palette: the selected story's actions | palette.js:130-147 | missing | #405 | Part 4's spec: "with part 5". |

### Checks and Runs pages (part 5)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Stage graph: column per stage, job cards, slower-than-usual | pipeline-render.js:35-93 | missing (checks.js:28-39: a line per lane) | #405 | Config lane groups for gates/unit/database/sims; drop `qaColumn`. |
| Checks hero: what runs now, Start a check | checks-page.js:32-50,123-130; checks-page.css:5-14 | partial run-rows.js:52-63 (Running now on the Board; no Start) | #405 | Lanes from config; drop qa:local. |
| Checks sub-tabs (branches, history, …) | checks-page.js:103-117 | partial checks.js:28-39 (one page) | #405 | Keep Branches, History, insights; problems/coverage/code health project-only. |
| Branch rows: failed first, first failure, copy | checks-page.js:14,80-102 | missing | #405 | gh pr list + results by branch. |
| History: newest as hero, compact rows | checks-insights.js:16-40; checks-page.css:51-59 | missing | #405 | Drop screen thumbnails, release runs. |
| Log viewer with numbered lines | checks-page.js:108-111 | partial checks.js:54 (last 8000 chars, no numbers) | #405 | Copy. |
| PR timeline, fail reason, Copy for Claude | checks.js:59-133; checks-data.js:114-153 | missing | #405 | Copy `prTimeline`/`checkReason`/claudeText; drop #ci words. |
| Runs by day calendar, a lane per kind | runs-page.js:47-68; runs-page.css:5-15,43-53 | partial checks.js:42-45 (one table) | #405 | Copy `byDay`; lanes are check lanes. |
| Runs list by day, Show older, filter counts | runs-page.js:72-116; runs-page.css:18-27 | partial checks.js:42-45 | #405 | Copy `runList`; meta = lanes and time. |
| Run page hero, pipeline, failing lines box | runs-page.js:124-193,223-244; runs-page.css:31 | partial checks.js:48-55 | #405 | Copy `hero`/`checkLine`/`.fail-box`; drop games, certificate. |
| Start/Stop runner, one job at a time | runner.js:32-122; runs.js:6-39 | partial actions.js:47-64 (Stop; no Start) | #405 | Start a check from the page; POST behind an ask rule. |
| Games, suites, replay | runs-page.js:195-220 | missing | project-only: the first project's QA games/sims | Skip. |
| Ship queue panel | checks-page.js:54-70; checks-data.js:87-93 | missing | #405 | dashboard.md lists the ship queue in merge order; ship keeps one (scripts/ship/queue.js:6-13). |
| main certified, release timeline, How work flows | checks.js:17-56; checks-insights.js:49-59; checks-page.js:72-78 | missing | project-only: release QA certificate | Skip. |
| Branches tab, code health parts | checks-extra.js:1-62 | missing | project-only: the first project's health baselines | Branches part goes with branch rows. |

### Pages only in the first project

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Screens catalogue, ratings, review by change | catalogue*.js/css, screens-page.js, screens-filter.js, reviews.js, review-page.js/css | missing | #404 part 5: a core Screens page (owner 01-12); ratings and review by change stay project-only | The current screens only, from the latest run. |
| Edit design v1/v2 (Satori editor) | design-edit*.js/css, review-page/* (34 files, ~5,900 lines) | missing | project-only: application pictures | Skip. |
| Coverage, Problems, Health | coverage-page.*, problems-page.*, health.js | missing | project-only: QA games and suites | Skip. |
| Release readiness page | release-data.js, release-gaps.js, release-page.* | missing | project-only: the first project's release day | Skip. |
| Owners' Guide | guide-data.js, guide-page.*, guide-steps.js, guide-screen-data.js | missing | project-only: application docs | new later: a docs page as an extension. |
| Map (modules, command trees) | map-page.*, architecture.js | missing | project-only: application modules | Skip. |
| More pages adapter + scoped tokens | more-pages.js, more-look.css:1-369 | missing | project-only: wraps the pages above | Its tokens are ported (Visual system). |

### Visual system

- **Tokens.** The original dashboard's look.css:1 and more-look.css:4-17 tokens are all in trickster's look.css:3-25 and
  tokens.js:4-17: the dark palette (`--bg #0f1011`, `--panel`, `--card`, `--card-h`, `--line`, `--line2`, `--text`,
  `--muted`, `--faint`, `--accent #7b8cff`, `--you #f2994a`, `--green`, `--red`, `--amber`, `--blue`, `--violet`), the
  soft/line/ink triples per status, `--mono`, the spacing scale `--s1..--s6`, `--radius 10px`, a colour, soft and ink
  per stage, and `--you-soft/-line/-pill`. The light theme (more-look.css:20) is dropped (owner, 24-11:
  `docs/specs/dashboard.md`). A project theme overrides any token (`dashboard.theme`, tokens.js:24-28).
- **Fonts.** Both Inter / Segoe UI 13px; line-height 1.4 in the original dashboard, 1.45 in trickster (look.css:26); the
  same mono stack (`--mono`, look.css:13).
- **Stage colours.** The original dashboard's dashboard-colours.js:5-12 (colour, glyph, soft background and text per
  stage) is trickster's stages.js:2-15, read by html.js `colourOf`; extension stages fall back to `#38bdf8` (the
  original dashboard's `release`).
- **Kind / status / signal colours.** The original dashboard's SIGNALS (dashboard-colours.js:27): you, failed, stalled,
  pr-green/red/running/none; role avatars (23-26: codex white, claude `#d4a27f`, roles from the original dashboard's
  ROLE_COLOURS); area chips (linked-look.css:3-4); number pill states (todo-pill.css:4-15, forced dark tokens).
  Trickster: the you badge and edge and the stalled edge (board.css:61), role avatars from the agent file's colour
  (roles.js:4-16), a colour per tag (roles.js:17-19), PR and lane dots (board-card.js:30-34, run-rows.js:16-20); no
  number pill states.
- **Icons.** The original dashboard's icons.js: ~58 line icons (24 px, stroke 2). Trickster html.js:8-53: 44 (its 16 and
  28 ported, incl. undo, copy, repeat, stop, merge, eye, pencil, terminal, moon); the project-only ones stay out.
- **Components.** The original dashboard's lifecycle.css (stepper, run rows, After-merge band, chips, steps),
  linked-look.css (parent chip, bars, bands), shell-look.css (dot, phone bar), look.css:2-105 (cards, strips, columns,
  toasts, dialogs). Trickster's look.css (shell, toasts, dialogs, stepper, panel, phone bar) and board.css (strips, run
  rows, lanes, cards, After merge, linked-look.css's parent chip and bars: #222); left: lifecycle.css's panel parts
  (#75).

### Port order

Steps 1-4 of the first plan are built: tokens and colours, the pure rules and the Board (parts 1 and 3: #59, #74, #85),
the data and live layer (part 2: #70); server render won over a JSON state API. Left, by owner:

- **#75** (part 4): the Story panel rows above: lifecycle-pieces.js chips/groupSteps/decorate, lifecycle.css,
  story-panel.js (minus DesignEdit, MorePages), Copy and Undo toasts, and the pictures badge and Before/After cover
  part 3 sent it.
- **#405** (was #31 part 5): checks-page.js, checks-insights.js, checks.js, runs-page.js + css, pipeline-render.js graph, Start a
  check and Re-run, the GitHub banner, kept.js and the gh answers cache, the ship queue, the palette's groups and story
  actions.
- **#222** (built in linked.js; `taskBar` dropped, decision 4): linked-rules.js, linked-look.css, linked-ui.js
  (Sub-stories, Add, Link existing, Open next, rolled-up PRs, Set parent and `p`), board-page.js `parentChip`.
- **#232**: the error box, runs per agent, the work-submitted tag, number pills on every page, narrow
  columns, opening the browser at start, earlier runs in the panel, the Codex inbox page.

Strip everywhere: the original storage prefix (dashboard-app.js:4,19), the first project's QA title (board-rules.js:108, shell.js:39), the repo URL
(board-page.js:9,32), the project-specific update command, chat service and release/live words (board-rules.js:6-38, linked-rules.js:4), kinds
`qa`/`screens` (story-card.js:3), Application/Tooling areas (linked-look.css:4), `#/todo` and to-do wording (todo-label.js).

## Workflow

Everything of the first project's own workflow beside its dashboard, measured on 27-11 (story #258): its hooks and
settings, skills, agents, rules, story store, scripts, commands, checks and release flow, at its commit ad18d225 against
trickster's main at 6df8a50. Line refs in the second column are the first project's; the third column's are
trickster's. Status, Story and the counts as in the Dashboard section. Its
product code (the application, its pictures, its website, its game tools) is out of scope. Counts (27-11): 197 rows: 125
done, 29 partial, 43 missing (13 of them project-only, 1 dropped).

### Hooks and settings

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| Hook stub: a session behind main runs the current hooks | .claude/hooks/run-main.js:1-49 | done hooks/pinned.js:1-177 (the pinned copy, not the main checkout's) | n/a | A hook change reaches a project through `trickster update`. |
| Refuse python | .claude/hooks/no-python.js:1-43 | done scripts/hooks/no-python.js | n/a | Allows modules and script files (#761). |
| Shell traps: inline scripts, foreground sleep | .claude/hooks/shell-traps.js:1-136 | done scripts/hooks/shell-traps.js:1-191 | n/a | |
| PR body checked on `gh pr create` / `gh pr edit` | .claude/hooks/pr-format.js:1-157; scripts/check-pr-body.js:1-93 | done scripts/hooks/pr-format.js:1-70 (the project's template, `prGate.prTemplate`, lib/config.js:212) | n/a | The `## Patch notes` section belongs to the release notes (#66). |
| A PR only with a green local check of its commit | .claude/hooks/pr-format.js:1-157 (CLAUDE.md:43-44) | done scripts/ship/ship.js:1-111 (ship runs the check, then pushes and opens the PR) | n/a | A raw `gh pr create` is not gated; skill ship-a-branch sends PRs through `trickster ship`. |
| `gh pr merge` refused without the merge gate | .claude/hooks/pr-format.js:1-157; scripts/qa/merge-gate.js:1-35 | partial scripts/ship/merge.js:1-64, merge-gate.js:1-104 (`trickster merge`); no hook refuses a raw `gh pr merge` | #20 | |
| Agents keep the status line's list and their facts | .claude/hooks/agents-status.js:1-233 | done scripts/hooks/agents-status.js:1-185 | n/a | #246 step 1: an agent lands on the first story id of its prompt. |
| Guided collaboration: a brief goes to the spec Q&A; `sync`, `tour` | .claude/hooks/guided-collab.js:1-65 | done scripts/hooks/guided-collab.js:1-102 | n/a | |
| Welcome for someone who is not the owner | .claude/hooks/welcome.js:1-76; .claude/collaboration.json | done scripts/hooks/welcome.js:1-70 (`project.owner`) | n/a | |
| Fast setup check at every session start | scripts/setup-check.js:1-3 (run by welcome.js) | partial scripts/checks/setup.js:1-56 (`doctor --setup`, at the end of /trickster:setup only) | #19 | The hook stub already refuses a missing pinned copy. |
| Known errors explained after a failed command | .claude/hooks/known-errors.js:1-56; known-errors.json:1-14 (6 entries) | done scripts/hooks/known-errors.js; known-errors.json (12 core entries: Windows, git, node); config key `knownErrors` (scripts/lib/known-errors-config.js) | n/a (built #378) | A red light check or ship queue and a refused story move stay unlisted. The 2 database entries are project-only: a project adds them under `knownErrors`. |
| A state change reminds to record its fact | .claude/hooks/story-state.js:1-34 | done scripts/hooks/story-state.js:1-39 | n/a | |
| Deny rules: push to main/next/dev, `--no-verify`, `core.hooksPath` | .claude/settings.json:5-33 | done scripts/lib/settings-deny.js:1-32; scripts/hooks/git-flags.js:1-168 | n/a | Branch names from the config (lib/branches.js:1-21). |
| Git hooks: no commit, local merge or push on main/next; secret scan | .githooks/pre-commit:1-11, pre-merge-commit:1-9, pre-push:1-16 | done scripts/git-guard.js:1-61; lib/git-hooks.js:1-94 (`doctor --git-hooks`); checks/secrets.js:1-141 | n/a | |
| Git hooks turned on by `npm install` | scripts/install-hooks.js:1-22 | done scripts/install-hooks.js:1-29 | n/a | A project gets them from setup (`doctor --git-hooks`). |
| Model and effort set for the sessions | .claude/settings.json:2-3 | partial agents/builder.md:5-6 (each role file sets `effort:` and `model:`) | #247 | Only the main session's model and effort are not set. |
| Worktrees share node_modules | .claude/settings.json:4; .worktreeinclude | done `devEnv.linkDirs` (lanes/base-worktree.js:3; skill worktree) | n/a | |
| The project's plugins, rtk, graphify: installed or the install command | .claude/settings.json:40-54; scripts/claude-tools.js:1-64 | partial scripts/claude-tools.js:1-57 (only `npm run tools` in this repo); install/analyse.js:48-64 (setup lists missing tools) | #19 | Part 4: the suggested tools list. |
| rtk command rewrite hook | .claude/settings.json:57-66 | missing | project-only: a personal tool's own hook | rtk is a suggested tool (lib/config.js:220). |

### Skills

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| checkup | .claude/skills/checkup/SKILL.md:1-28 | done skills/checkup/SKILL.md:1-26 | n/a | |
| ci-failure | .claude/skills/ci-failure/SKILL.md:1-67 | done skills/ci-failure/SKILL.md:1-45 | n/a | |
| codex (jobs, prompt rules) | .claude/skills/codex/SKILL.md:1-14; orchestrate/codex.md:1-50 | done skills/codex/SKILL.md:1-18, codex-prompt-rules.md:1-16 | n/a | |
| docs-check | .claude/skills/docs-check/SKILL.md:1-40 | done skills/docs-check/SKILL.md:1-28 | n/a | |
| feature-build | .claude/skills/feature-build/SKILL.md:1-84 | done skills/feature-build/SKILL.md:1-44 | n/a | |
| hotfix | .claude/skills/hotfix/SKILL.md:1-14 | done skills/hotfix/SKILL.md:1-16 | n/a | Step 4 still says "by hand until phase 5's ship script". |
| orchestrate (batch, job card, list, modes, notice) | .claude/skills/orchestrate/SKILL.md:1-82 + 6 files | done skills/orchestrate/SKILL.md:1-71 + batch, job-card, list, modes, notice, plan | n/a | |
| pr-format | .claude/skills/pr-format/SKILL.md:1-65 | done skills/pr-format/SKILL.md:1-28 | n/a | |
| project-cleanup | .claude/skills/project-cleanup/SKILL.md:1-54 | done skills/project-cleanup/SKILL.md:1-19 | n/a | Test databases and QA nights are project-only. |
| retro (with its lenses) | .claude/skills/retro/SKILL.md:1-70, lenses.md:1-19 | done skills/retro/SKILL.md:1-41; story/retro-lenses.js:1-117 | n/a | |
| Retro intake: problems recorded as they happen, gathered and closed by the retro | .claude/skills/session-end/SKILL.md:18; orchestrate/batch.md:33 | done scripts/story/retro-log.js:1-178 (the writer, close); story/retro-record.js:1-46 (tools and hooks); story/retro.js:119-205 (gather, report, log, close); hooks/agents-status-lib.js:1-43, known-errors.js, guided-collab.js, fact-guard.js; skills/session-end/SKILL.md:21-22 | #395 | Spec docs/specs/retro-intake.md. |
| reuse-first | .claude/skills/reuse-first/SKILL.md:1-21 | done skills/reuse-first/SKILL.md:1-33 | n/a | |
| session-end | .claude/skills/session-end/SKILL.md:1-25 | done skills/session-end/SKILL.md:1-29 | n/a | |
| ship-a-branch | .claude/skills/ship-a-branch/SKILL.md:1-32 | done skills/ship-a-branch/SKILL.md:1-36 | n/a | |
| skills | .claude/skills/skills/SKILL.md:1-32 | done skills/skills/SKILL.md:1-28 | n/a | |
| sync | .claude/skills/sync/SKILL.md:1-24 | done skills/sync/SKILL.md:1-27 | n/a | |
| triage | .claude/skills/triage/SKILL.md:1-13 | done skills/triage/SKILL.md:1-34 | n/a | |
| where | .claude/skills/where/SKILL.md:1-10 | done skills/where/SKILL.md:1-51 | n/a | |
| windows-shell | .claude/skills/windows-shell/SKILL.md:1-18 | done skills/windows-shell/SKILL.md:1-19 | n/a | |
| worktree | .claude/skills/worktree/SKILL.md:1-24 | done skills/worktree/SKILL.md:1-23 | n/a | |
| release (cut, QA, notes, merge, merge back) | .claude/skills/release/SKILL.md:1-16 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| module-review (map, prove, rank) | .claude/skills/module-review/SKILL.md:1-59 + 2 files | done skills/module-review/SKILL.md:1-18 | #380 | Made generic: review an area of the code. |
| ux-research (UX library per screen kind) | .claude/skills/ux-research/SKILL.md:1-26 | done skills/ux-research/SKILL.md:1-21 (with skills/references/SKILL.md:1-49) | #380 | |
| module-qa (simulations, overnight runs) | .claude/skills/module-qa/SKILL.md:1-48 | missing | project-only: QA games and simulations | |
| embed-style, module-channels, picture-reorder | .claude/skills/embed-style/SKILL.md:1-82; module-channels/SKILL.md:1-52; picture-reorder/SKILL.md:1-36 | missing | project-only: the application's screens and channels | |

### Agents

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| builder | .claude/agents/builder.md:1-41 | done agents/builder.md:1-41 | n/a | |
| card-reviewer | .claude/agents/card-reviewer.md:1-27 | done agents/card-reviewer.md:1-39 | n/a | |
| ci-fixer | .claude/agents/ci-fixer.md:1-27 | done agents/ci-fixer.md:1-25 | n/a | |
| docs-checker | .claude/agents/docs-checker.md:1-20 | done agents/docs-checker.md:1-20 | n/a | |
| explore-cheap | .claude/agents/explore-cheap.md:1-13 | done agents/explore-cheap.md:1-11 | n/a | |
| pr-shipper | .claude/agents/pr-shipper.md:1-28 | done agents/pr-shipper.md:1-31 | n/a | |
| retro | .claude/agents/retro.md:1-22 | done agents/retro.md:1-21 | n/a | |
| spec-reviewer | .claude/agents/spec-reviewer.md:1-27 | done agents/spec-reviewer.md:1-27 | n/a | |
| test-writer | .claude/agents/test-writer.md:1-26 | done agents/test-writer.md:1-36 | n/a | |
| tracker | .claude/agents/tracker.md:1-25 | done agents/tracker.md:1-25 | n/a | |
| ux-reviewer | .claude/agents/ux-reviewer.md:1-29 | done agents/ux-reviewer.md:1-30 | n/a | |
| isolation-reviewer (data, permissions, keys, abuse cases) | .claude/agents/isolation-reviewer.md:1-28 | done agents/isolation-reviewer.md:1-31 | #380 | |
| release-captain | .claude/agents/release-captain.md:1-24 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| module-reviewer (one area in the background) | .claude/agents/module-reviewer.md:1-23 | done agents/module-reviewer.md:1-17 | #380 | |
| screens-checker (before / after pictures of a change) | .claude/agents/screens-checker.md:1-29 | done agents/screens-checker.md:1-19 | #380 | Step 1: screen pictures the first project's way. |
| qa-runner (long checks in the background, logs kept out) | .claude/agents/qa-runner.md:1-21 | done agents/qa-runner.md:1-19 | #380 | Its note: the queued QA runner sub-story. |
| addon-dev | .claude/agents/addon-dev.md:1-39 | missing | project-only: the game add-on | |

### Rules and CLAUDE.md

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| Never: commit/merge/push on main, `--no-verify`, others' branches and PRs | CLAUDE.md:7-11 | done rules/collaborating.md:19-25 | n/a | The live-system lines (CLAUDE.md:12-16) are project-only. |
| Checks: the affected tests while editing, the local check once before a PR | CLAUDE.md:36-49 | done rules/workflow.md:5-8; skills/orchestrate/job-card.md:40 | n/a | Nightly and release QA: see Checks and CI. |
| Spec first, tests first; a bug fix with its regression test | CLAUDE.md:51-56; docs/rules/feature-spec.md:1-137 | done rules/feature-spec.md:1-148 | n/a | |
| A correction lands in its rule's home the same turn | CLAUDE.md:57; .claude/skills/orchestrate/SKILL.md:1-82 | done rules/playbook-loop.md:8-11 | n/a | |
| Custom agents run from the main conversation | CLAUDE.md:59-62 | done rules/workflow-block.md:1-6; rules/workflow.md:12 | n/a | |
| Git workflow: a branch from the base per change, ship, other people's PRs, pointers for moved files | CLAUDE.md:64-77 | done rules/collaborating.md:27-36 | n/a | The MVP run with the dev application and migrations (CLAUDE.md:73-79) are project-only. |
| Writing docs: one rule per line, one home, size caps (CLAUDE.md 8 KB, a new doc 15 KB) | AGENTS.md:35-42 | done rules/doc-templates.md:17-22; audit/doc-sizes.js:1-61 | n/a | |
| Clean code ratchets: short files, shared helpers, silent catches | AGENTS.md:22-33 | partial audit/doc-lines.js:1-26 (docs only), audit/near-copies.js:1-215, audit/smells.js:1-110 (silent catches) | #27 | Code files over 800 lines are #27's list. |
| Agent reports | docs/rules/agent-reports.md:1-7 | done rules/agent-reports.md:1-14 | n/a | |
| Agent traps | docs/dev/agent-traps.md:1-17 | done rules/agent-traps.md:1-28 | n/a | |
| Collaborating: what to type, branches | docs/dev/collaborating.md:1-60 | done rules/collaborating.md:1-41 | n/a | Its release steps: #66. |
| Doc templates | docs/rules/doc-templates.md:1-29 | done rules/doc-templates.md:1-24; audit/doc-templates.js:7-11 | n/a | Module note and staff guide templates stay the project's. |
| No shortcuts | docs/rules/no-shortcuts.md:1-32 | done rules/no-shortcuts.md:1-34 | n/a | |
| Owner and team playbooks | docs/rules/owner-playbook.md:1-61; team-playbook.md:1-75 | done rules/owner-playbook.md:1-17, team-playbook.md:1-18 | n/a | The project's own lines go in its overrides (lib/overrides.js:1-77). |
| Onboarding | docs/dev/onboarding.md:1-50 | done docs/onboarding.md:1-112 | n/a | |
| Taste (the owner's design picks, read before a spec question) | docs/rules/taste.md:1-56 | done rules/taste.md (template), docs/rules/taste.md (this repo's lines) | #24 | The store imports it as decisions (scripts/qa/story-store.js:50). |
| UX references per screen kind | docs/rules/ux-references.md:1-74 | done rules/ux-references.md, skills/references/SKILL.md:1-49 | #24 | |
| Web design (pages, screenshots) | docs/rules/web-design.md:1-141 | done rules/web-design.md | #24 | For UI projects. |
| Toolbox: every script with its header | docs/dev/toolbox.md:1-208; scripts/qa/toolbox.js:1-82 | done audit/docs-hygiene.js:1-77 (`no-header`) | n/a | `doctor --audit` fails on a script under `runtime.scanRoots` without a header; no generated toolbox doc (#379). |
| Checks concept: PR checks, nightly, release | docs/dev/qa.md:1-396 | done docs/checks.md | n/a | The QA games and suites are project-only; the nightly run is dropped (#379). |
| Application rules: application code, screens, cards, modules, visual templates, game references | .claude/rules/ (2 files); docs/rules/ (9 files and cards/, templates/) | partial rules/screens.md, rules/visual-templates.md | project-only: the application's own rules | The screens and visual-templates rules are ported (#364); the application's own rules stay project-only. |

### Story store

The first project keeps its stories in a local SQLite database, `stories.db` (scripts/qa/story-store.js:28-56: tables
document, moves, refusals, decisions, rounds), with `todos.json` as its export, under one file lock. Trickster keeps
`<state>/stories.json` with `facts.jsonl` beside it (story/store.js:1-5). The behaviours, row by row; #256 owns the
gaps.

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| One writer at a time: file lock, a dead or stale holder taken over | scripts/qa/todo-safe.js:47; story-store.js:21-27 | done lib/artifacts.js:57-94 (10 s, dead pid) | n/a | |
| Transactions: BEGIN IMMEDIATE, busy_timeout 10 s, rollback on error | scripts/qa/story-store.js:32,84-91 | done lib/artifacts.js:10-30 (atomic rename), story/store.js:36-79 (under the lock) | n/a | |
| Reads without the lock | scripts/qa/story-store.js:66-75 | done story/store.js:34 (an atomic file) | n/a | |
| A newer format never written over | scripts/qa/todo-safe.js:24-31 | done story/store.js:41 | n/a | |
| An unreadable file never overwritten | scripts/qa/todo-safe.js:24-27 | done lib/artifacts.js:34-38 (moved aside as `.corrupt-<time>`) | n/a | |
| Unknown fields kept on a save | scripts/qa/todo-safe.js:33 | done story/management.js:4; story/stories.js:24-34 | n/a | |
| A hand edit of the export read back | scripts/qa/story-store.js:58-65,78-80 | done (stories.json is the store: a hand edit is read as is) | n/a | |
| Every writer obeys the story rules; a typed change refused, a fact's left unapplied | scripts/qa/story-rules.js:1-74 | done story/rules.js:1-25; story/store.js:56-60,86-99 | n/a | |
| Rules: Done needs a merged PR; an agent field needs a running agent; Build needs a card or a branch | scripts/qa/story-rules.js:56-69 | partial story/rules.js:19-23 (Building needs a branch only) | #256 | |
| Stage, agent, PR a fact decided: refused unless `--force` | scripts/qa/todos.js:15 | done story/typed-set.js:1-40 | n/a | |
| Facts log | scripts/qa/story-facts.js:1-3 | done story/facts.js:1-100 | n/a | |
| Optimistic concurrency (`expect=updatedAt`) | scripts/qa/todos.js:382; story-store.js:187 | done story/stories.js:180 | n/a | |
| Move log: from, to, by, why, when, the state before, the link | scripts/qa/story-store.js:145-153 | partial story/stories.js:48 (stage, at, by, why) | #256 | No `from`, no state before. |
| Undo of the last move: the state before comes back | scripts/qa/story-store.js:183-196 | partial assets/client.js:61-67 (the dashboard's Undo moves back); story/stories.js:216-225 (`story undo` reopens a Done story) | #256 | |
| Refused moves kept: automatic ones on Needs you until a later move resolves them | scripts/qa/story-store.js:107-117,143-145,167-182 | partial story/store.js:95 (`Move refused:` on needs; no history) | #256 | #246 step 4: the needs line stays after a later move. |
| Queries: log, refused, decisions by path, previous round | scripts/qa/todos.js:30-32 | partial story/cli.js:7 (`log`), cli-more.js:5-6 (decisions, rounds); no `refused` | #256 | |
| A copy before each write (50 kept) and a daily copy (14 kept); restore one | scripts/qa/todo-safe.js:81-104; story-store.js:11,100,207-226 | partial install/backup.js:51-60 (at update only); story/restore.js:1-4 (`doctor --restore` from the facts and merged PRs) | #256 | A restore checks the copy's integrity first (story-store.js:214). |
| Old stage history imported once | scripts/qa/story-store.js:42-48 | partial import/state.js:1-43 | #244 | |
| Done stories leave the list after 14 days | scripts/qa/todos.js:60,220 | missing (story/print.js:31-32 prints every Done) | #256 | |
| Decisions with who asked and their paths | scripts/qa/story-decisions.js:1-90 | done story/memory.js:1-5 | n/a | |
| Review rounds, the last one of an area back | scripts/qa/story-rounds.js:1-55 | done story/memory.js:1-5 | n/a | |
| Two stories merged, nothing lost | scripts/qa/todo-merge.js:1-67 | done story/extras.js:102-108 | n/a | |
| Parts: a merged PR closes its story only as its last part | scripts/qa/todo-parts.js:1-57 | done story/extras.js:67-93 | n/a | |
| Sub-tasks | scripts/qa/todo-tasks.js:1-57 | done story/extras.js:14-24 | n/a | |
| Brief (`about`, `nextUp`) and the user's note | scripts/qa/todo-brief.js:1-60 | done story/extras.js:49-59 | n/a | |
| Pictures on a story | scripts/qa/todo-pictures.js:1-100 | done story/pictures.js:31 | n/a | |
| Linked stories: one level, a cap of open sub-stories | scripts/qa/todo-links.js:1-148 | done story/links.js:1-3 (cap 5, configurable) | n/a | |
| Waits (`--after`), ready on top of Next | scripts/qa/todo-waits.js:1-122 | done story/links.js:55-57 | n/a | |
| The batch's idle stories and the idle-slot alarm | scripts/qa/todo-waits.js:101 | partial story/planner.js:1-117 (Parallel now) | #87 | |
| Kind and area guessed from the words | scripts/qa/todo-kinds.js:1-46 | done story/stories.js:29 (`kindOf`) | n/a | |
| Groups: Needs you, Agents working, Next, Waiting, On hold | scripts/qa/todo-states.js:1-202 | done story/stages.js:1-109 | n/a | |
| Stage log for the stepper | scripts/qa/todo-stage-log.js:1-39 | done story/stories.js:46-52 | n/a | |
| Texts: title from the words, limits, stored whole | scripts/qa/todo-text.js:1-78 | done story/text.js:1-32 | n/a | |
| Codex prompts on a story | scripts/qa/todo-codex.js:1-158 | done story/cards.js:1-258 | n/a | |
| Batch with goal and hand-off; Batch done | scripts/qa/todos.js:16-18 | done story/cli-cards.js:4; cli-more.js:7-8 | n/a | |
| Stages synced from facts | scripts/qa/todo-sync.js:1-430 | done story/sync.js:1-174 | n/a | |
| The status line's list belongs to the agents hook | scripts/qa/todo-persistence.js:1-2 | done scripts/hooks/agents-status.js:1-3 | n/a | |
| Release gaps as stories; Waiting live, `--live` | scripts/qa/release-story-store.js:1-54; todos.js:24 | partial story/extras.js:139-144 (`story release-import`; no Waiting live) | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |

### Scripts and tools

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| Ship by script: base merged in, cheap gates, check, PR | scripts/qa/ship.js:1-320 | done scripts/ship/ship.js:1-122 | n/a | |
| Ship self-heals: doc-size baselines, PR body | scripts/qa/ship-fixes.js:1-71 | done hooks/pr-format.js:19-32 (PR body; doc sizes are report only, owner 28-11) | #228 | |
| Ship queue in merge order, `run` ships them one by one | scripts/qa/ship-queue.js:1-275 | partial scripts/ship/queue.js:17-31 (one branch waits its turn, two branches at once; no order kept) | #228 | |
| Auto-ship of an APPROVED branch | scripts/qa/ship-ready.js:1-104 | done scripts/ship/auto-ship.js:1-40 | #228 | |
| Cheap gates before the long lanes | scripts/qa/cheap-gates.js:1-57 | done scripts/checks/cheap-gates.js:1-34 | n/a | |
| Local check, posted as the PR's "local checks" status | scripts/qa/local-checks.js:1-482; lib/pr-checks.js:1-219 | done scripts/lanes/check.js:1-129; ship/status.js:1-37 | n/a | |
| The check's source certificate | scripts/qa/local-checks-source.js:1-26 | done lib/source.js:1-30 | n/a | |
| A deadline per part, the whole tree killed | scripts/qa/local-checks-part.js:1-71 | done lanes/runner.js:1-74 | n/a | |
| Light check for a story's PR | scripts/qa/light-check.js:1-36 | done `check --light` (bin/trickster.js:19) | n/a | |
| What a change needs: lanes from the changed files | scripts/qa/changed.js:1-463 | done lanes/plan.js:1-68 | n/a | Its JavaScript import graph and smoke shards are project-only. |
| Docs-only branch: the tests that read docs | scripts/qa/docs-only-plan.js:1-37 | done lanes/check.js:84 (`docsOnly`) | n/a | |
| Per-file result cache of green tests | scripts/qa/test-cache.js:1-74 | partial lanes/cache.js:1-52 (per lane) | #229 | |
| Two local checks at once per PC | scripts/qa/check-slots.js:1-144 | partial lib/heavy-slot.js:6 (two heavy jobs per machine, one in Light or Night) | #228 | Only ship and the Codex run and collect take a slot; a bare `trickster check` takes none. |
| Behind main: re-check only when main touched its files | scripts/qa/behind-main.js:1-41 | missing | #20 | |
| Missing packages stop the check at once | scripts/qa/packages-installed.js:1-59 | done scripts/checks/packages.js:1-34 | n/a | |
| The story of a running check | scripts/qa/check-story.js:1-75 | done story/check-story.js:1-16 | n/a | |
| Codex jobs by `codex exec` | scripts/qa/codex-run.js:1-263 | done scripts/codex/jobs.js:1-116, collect.js:1-149 | n/a | |
| Job cards | scripts/qa/job-card.js:1-289 | done story/cards.js:1-258 | n/a | |
| Hand-off as a file | scripts/qa/handoff.js:1-87 | done story/handoffs.js:1-75 | n/a | |
| Estimates and plans that fit a time | scripts/qa/story-estimate.js:1-233 | done story/estimates.js:1-118; cli-more.js:2-3 | n/a | |
| Retro: numbers, report, page, picks | scripts/qa/retro.js:1-422, retro-lenses.js:1-202, retro-page.js:1-53 | done story/retro.js:1-178, retro-lenses.js:1-117 | n/a | |
| Agent run log from transcripts | scripts/qa/run-log.js:1-453 | done scripts/lib/agent-runs.js (SubagentStop row in `<state>/runs.jsonl`); scripts/dashboard/checks.js `agentRunsSection` | n/a (built #378) | Tokens, time and outcome per agent; no money cost. |
| Trap updates as their own PR | scripts/qa/traps-pr.js:1-165 | done scripts/lib/traps.js (`trickster traps add|flush`, branch docs/traps) | n/a (built #378) | The flush pushes the branch; `trickster ship` opens the PR and the merge gate merges it. |
| Orchestrator's check: stories the list no longer tells the truth about | scripts/qa/orchestrate-check.js:1-179 | done story/orchestrate.js:1-133 | n/a | |
| Batch line for the status line | scripts/qa/batch-line.js:1-50 | done story/orchestrate.js:77 | n/a | |
| Watcher of merged and closed PRs | scripts/qa/story-watcher.js:1-123 | done story/watcher.js:1-7 | n/a | |
| Watcher started at session start, one per PC | scripts/dev-up.js:1-157; orchestrate-check.js:1-3 | missing (`story watch` is started by hand; dashboard/ensure.js starts only the dashboard) | #259 | Merged PRs wait for `watch --once` or the orchestrator's check. |
| Night guard: an unattended night stopped and told at its end | scripts/qa/night-guard.js:1-110 | done lib/workflow-mode.js (`awayEndedAt`), hooks agents-status (no new build after the end time), guided-collab, welcome | n/a (built #378) | A running agent finishes its step; the summary waits for the owner. |
| Usage limit: when the agents can continue | scripts/qa/usage-limit.js:1-33 | done lib/usage-limit.js:1-34 | n/a | |
| Workflow mode of the clone | scripts/qa/workflow-mode.js:1-54 | done lib/workflow-mode.js:1-63 | n/a | |
| One coordinator per clone | scripts/qa/coordinator.js:1-22 | done lib/coordinator.js:1-31 | n/a | |
| Main checkout pulled after every merge | scripts/qa/main-sync.js:1-57 | done install/latest.js:66 (the merge's update of the main checkout) | n/a | |
| Protected-files review: another author's merge into the rules or shared code becomes a Needs-you story | scripts/qa/protected-review.js:1-113 | missing | dropped (owner decision 27-11: not picked from #258's proposals) | |
| Code graph of origin/<base>, refreshed after merges | scripts/qa/graph-refresh.js:1-66 | missing | #19 | Step 13: worktree sessions don't see the graph. |
| Dashboard restarted when a merge changed its code | scripts/lib/dashboard-restart.js:1-64 | partial `dashboard --restart` (dashboard/launch.js:1-4), by hand | #232 | |
| Session start: the dashboard and the watcher | scripts/dev-up.js:1-157 | partial dashboard/ensure.js:5 (`dashboard --ensure`) | #259 | Same story as the watcher row. The dev application is project-only. |
| Docs: dead paths in the docs | scripts/docs-check.js:1-72 | done audit/docs-hygiene.js:1-77 (`dead-path`) | n/a | #379. |
| Docs a change should have touched | scripts/docs-impact.js:1-55 | done scripts/checks/docs-impact.js:1-11 (`doctor --docs-impact`) | n/a | |
| A built spec moves to done/ | scripts/specs-done.js:1-77 | done scripts/checks/specs-done.js:1-41 | n/a | |
| A feature's PR comes with its spec and tests | scripts/check-feature-tests.js:1-72 | done scripts/checks/feature-tests.js:1-82 | n/a | |
| Secret scan | scripts/check-secrets.js:1-56 | done scripts/checks/secrets.js:1-141 | n/a | |
| Setup check for someone new | scripts/setup-check.js:1-91 | done scripts/checks/setup.js:1-56 | n/a | |
| Main checkout from any worktree; story ids; branch names | scripts/lib/main-checkout.js:1-18, story-id.js:1-9, branches.js:1-35 | done lib/main-checkout.js:1-42, story-id.js:1-10, branches.js:1-20 | n/a | |
| Run files cleaned after 30 / 90 days | scripts/qa/retention.js:1-72 | done lib/retention.js:1-42 (`state.retentionDays`) | n/a | |
| Slow-test hints | scripts/qa/test-trim.js:1-181 | partial audit/test-quality.js:1-121 | #64 | |
| Before / after pictures of a changed screen | scripts/qa/before-after.js:1-215 | partial lanes/screenshots.js:1-123 (the screenshot lane) | #24 | |
| Screen kinds against the UX library | scripts/qa/ux-kinds.js:1-61 | missing | #24 | |
| Audit: doc sizes, doc templates, near copies, ratchet baselines | scripts/audit/doc-sizes.js, doc-templates.js, near-copies.js, baseline.js | done audit/doc-sizes.js:1-61, doc-templates.js:1-59, near-copies.js:1-215, baseline.js:1-33 | n/a | |
| Audit: silent catches, import cycles, hidden child windows, duplicate keys | scripts/audit/rules.js:1-310, import-cycles.js:1-130, hidden-children.js:1-149, duplicates.js:1-106 | done audit/smells.js:1-110 (`codeSmells` ratchet) | n/a | #379. |
| Audit: docs keep no prompt for an agent | scripts/audit/docs-guard.js:1-78 | done audit/docs-hygiene.js:1-77 (`agent-prompt`) | n/a | #379. |
| Audit: button routes, missing texts, picture parts | scripts/audit/routes.js, texts.js, parts-keys.js | missing | project-only: the application's code | |
| QA nights, simulations, database tests, coverage, problems, health | scripts/qa.js:1-453; sim.js; test-db.js; scripts/qa/ (25 files) | missing | project-only: QA games and simulations | The nightly run is dropped (#379). |
| Chat-service reports of checks and runs | scripts/qa/report-card.js:1-126, ci-board.js:1-155, ci-summary.js:1-42 | missing | project-only: the chat service | |
| Live host: auto-update, process manager, backups, health alert | scripts/auto-update.js:1-539; scripts/lib/ (8 files) | missing | project-only: the live application | |
| Product tools: pictures, previews, website, new module, start-up check | scripts/generate-*.js; preview-*.js; site/; new-module.js; check-startup.js | missing | project-only: the application | |

### Commands

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| `todos.js` (the story list) | scripts/qa/todos.js:8-38 | done `trickster story` (story/cli.js:3-13) | n/a | |
| `qa:local`, `qa:changed`, `qa:status` | package.json scripts | done `trickster check`, `check --light`, `runs` (bin/trickster.js:19-24) | n/a | |
| `audit` | package.json scripts; scripts/audit.js:1-52 | done `doctor --audit` (audit/run.js:1-63) | n/a | |
| `setup`, `prepare` | package.json scripts | done `doctor --setup`, `doctor --git-hooks` | n/a | |
| `qa:ui`, the session start command | package.json scripts | done `trickster dashboard [--ensure]` | n/a | |
| `tools` | package.json scripts | partial `npm run tools` in this repo only | #19 | |
| `ship.js [--light]`, merge | scripts/qa/ship.js:1-320 | done `trickster ship`, `trickster merge` | n/a | |
| `release.js` (switch, open, refresh, check, finish, merge-back) | scripts/release.js:2-11 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| `test`, `test:db`, `sim`, `qa*`, `doctor`, `start`, `launch-reset`, `site:*`, `new-module` | package.json scripts | missing | project-only: the project's lanes and tools | Its test commands become lanes in the config. |

### Checks and CI

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| CI on pull requests: the PR body and `--no-verify` commits | .github/workflows/pr-format.yml:1-28 | missing | dropped (owner 30-11: no GitHub Actions minutes, checks are local; was #19) | |
| Green main: fast checks after each merge, then deploy | .github/workflows/main-gate.yml:1-59 | missing | project-only: the live application's deploy | |
| Manual QA workflow | .github/workflows/qa.yml:1-126 | missing | project-only: QA games and simulations | |
| PR template | .github/pull_request_template.md | done `prGate.prTemplate` (lib/config.js:212) | n/a | |
| Lanes from the project's commands | package.json scripts; scripts/qa/changed.js:1-463 | done `lanes` (lib/config.js:75; docs/specs/trickster.md:341) | n/a | |
| Nightly smoke of the changed modules | CLAUDE.md:47; scripts/qa/nightly-modules.js:1-37 | missing | dropped (owner 30-11: no GitHub Actions minutes, checks are local; was #243) | |
| Release QA: every lane, no cache | CLAUDE.md:47-48; scripts/qa/release-status.js:1-30 | done `check --all` (`releaseRunsAll`, docs/specs/trickster.md:302) | n/a | The release status a merge waits on: #66. |

### Release flow

| Feature | Original file:lines | Trickster today | Story | Notes |
|---|---|---|---|---|
| Base and live branches; a hotfix from live | scripts/lib/branches.js:1-35; .claude/skills/hotfix/SKILL.md:1-14 | done lib/branches.js:1-20; skills/hotfix/SKILL.md:1-16 | n/a | |
| Release candidate cut from the base, one PR into live, QA, merge, finish | scripts/release.js:1-290 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| Hotfix merged back into the base | scripts/release.js:10 (`merge-back`) | partial skills/hotfix/SKILL.md:15 (by hand) | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| Release notes from tagged PR lines | scripts/lib/release-draft.js:1-126 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| A GitHub release per merged PR | scripts/release-notes.js:1-68; .github/workflows/release-notes.yml:1-30 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| Release list (gaps before release day) | scripts/qa/release.js:1-401 | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | |
| Release day: what goes live, backup, rollback | .claude/agents/release-captain.md:1-24; docs/dev/live-server.md | missing | project-only (owner 30-11: the first project's release flow is its extension; was #66) | The live server steps are project-only. |

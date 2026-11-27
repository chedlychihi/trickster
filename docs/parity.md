# Parity with the first project

Every feature of the first project's original workflow, as core / project-only / dropped on purpose, each with its test; story #25
owns this file except the Dashboard section (story #31).

## Dashboard

The first project's dashboard: `tools/dashboard/` (119 files, ~15,800 lines; read-only, live on
127.0.0.1:4777). Trickster's: `scripts/dashboard/` (33 files, ~2,130 lines, parts 1-3 built), measured against main at
9c8de94 on 27-11 (story #225). Line refs are the first project's unless a cell names a trickster file. Status: **done**,
**partial** or **missing**, with the trickster file:line. Story: the open owner: #75 (part 4, the story panel), "#31 part
5" (Checks and Runs), #222 (linked stories), "#31, no part yet" (a gap no part owns); or **project-only**, or **dropped
(owner decision)** naming the spec that left it out; n/a when done. Counts (27-11): 49 done, 34 partial, 48 missing
(13 of them project-only, 10 dropped), 1 different (path routes).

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
| Error box with Retry per page | dashboard-app.js:76,116 | missing (a failing part keeps its old HTML: parts.js:78-85) | #31, no part yet | Part 2 left it out. |
| Stale-while-revalidate cache | kept.js:9-55; server.js:115-132 | missing (readState per request: server.js:87, data.js:49-73) | #31 part 5 | Copy kept.js for the gh reads part 5 brings. |
| gh/git answers kept 60 s, errors cleaned of tokens | tasks.js:29,125-148,263-279,352-408 | partial lib/gh.js:25-28 (ghAsync; no cache, no `cleanError`) | #31 part 5 | Copy `cleanError`, `answers`; drop todo-sync, codex-changes, screens. |
| GitHub banner: what failed, last good read, Retry | board-page.js:142-148; look.css:19 | missing | #31 part 5 | dashboard-part3.md sent it to part 5. |
| Sidebar groups (main + More) | layout.js:7-14; shell.js:38 | done shell.js:11-18,33-38,51 | n/a | Extension pages under More; no Today. |
| Sidebar live counts + `/api/nav` | layout.js:121-139; server.js:101-110,251 | done shell.js:40-52 (part `nav-counts`, over SSE) | n/a | Needs-you badge, Checks dot, Codex jobs. |
| Checks dot: amber running, red failed | shell.js:9-14; shell-look.css:5-7 | done shell.js:42-48; board.css:46 | n/a | |
| Tab title "(n) …" | board-rules.js:108; dashboard-app.js:89-90 | done shell.js:63-64; live.js:84-87 | n/a | |
| Head "N agents working · M checks running" + agents dialog | shell.js:7,18-30; dashboard-app.js:125-128 | done board-head.js:33; board-actions.js:12 | n/a | |
| Head controls: filters, group switch, + Idea | shell.js:39 | done board-head.js:9-24; shell.js:68 | n/a | Owner line kept (shell.js:20-25; dashboard-part3.md Head). |
| Phone: sidebar becomes a top bar | shell-look.css:11-20 | done look.css:82-93 | n/a | |
| Hash routes and old-link aliases | layout.js:17-29 | different: path routes server.js | project-only: the original dashboard is a hash SPA | Keep paths; only the alias idea is worth copying. |
| Page status pills (tone, icon, hint) | layout.js:170-201 | partial look.css:63 `.pill` green/red; checks.js:8 | #31 part 5 | Copy `pill` shape and tones; QA/coverage/screens pills are project-only. |
| Host check, Origin + JSON on POST | server.js:195-205 | done server.js:72-79,103-104,123-124 (adds a start token) | n/a | Keep trickster's, stricter. |
| Single-instance start, opens the browser | start.js:64-99; launch.js:20-41 | partial launch.js:52-80, ensure.js:38-49 (no browser open) | #31, no part yet | Copy `browserCommand`/`openInBrowser` only. |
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
| Agents with the runs each started, role colour | running-strip.js:48-62; running-agents.js:15-26 | partial run-rows.js:44-51 (role colour, Codex jobs; no runs per agent) | #31, no part yet | A check record names its story (data.js:29). |
| Stop with one inline confirm; Re-run | running-strip.js:24-37,86-106; runner.js:19-25 | partial run-rows.js:41-42, board-actions.js:24-40, actions.js:47-64 (Stop; no Re-run) | #31 part 5 | dashboard-part3.md sent Re-run to part 5. |
| Last 5 runs, Log per row, All runs | running-strip.js:78-83; lifecycle-pieces.js:47-65 | done run-rows.js:57-62 | n/a | |
| Idle line; ship queue line | pipeline-render.js:122-130; running-strip.js:72 | partial run-rows.js:62 (idle line; no queue line) | #31 part 5 | Ship keeps a queue now (scripts/ship/queue.js:6-13). |
| Check results kept by mtime, usual times, a story's last check | check-results.js:34-107 | partial data.js:18-33 (reads all each time); usual run-rows.js:21-31; a story's check board-card.js:44 | #31 part 5 | Copy `createResults`' mtime cache. |
| Today page folded into the head (hand-off, plan) | today-page.js:1 (retired) | done board-head.js:21-24; `/today` is 404 (parts.js:11-12) | n/a | lists.js:32-44 `todayPage` is left unused. |

### Board cards and columns (part 3, #74; linked stories #222)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Stage-coloured id pill with stage glyph | board-page.js:31-32; dashboard-colours.js:5-14; look.css:5 | done board-card.js:49; stages.js:2-15 | n/a | |
| Stage glyph SVGs (pie fill per stage) | dashboard-colours.js:15-22 | done stages.js:17-31 | n/a | An extension stage gets the base ring. |
| Column head: glyph + label + count button | board-page.js:41-46; look.css:5 (.ch) | done lanes.js:8-18 | n/a | Count links `?col=<id>`. |
| Empty column collapses to a strip | board-page.js:45; look.css:68 | done lanes.js:12-16; board.css:51 | n/a | |
| Narrow columns (inbox, merge) | board-page.js:46; look.css:86 | missing | #31, no part yet | dashboard-part3.md: "to confirm"; Inbox is a strip now (inbox.js:28-31). |
| Kind chip (+ size) | board-page.js:32; board-rules.js:64 | done board-card.js:36,49 | n/a | |
| Coloured area/tag chips | board-page.js:26; linked-look.css:3-4 | done board-card.js:50; roles.js:17-19 | n/a | A colour per tag; the milestone chip too. |
| Parent chip "↑ #id main title" | board-page.js:11-16; linked-look.css:2 | partial board-card.js:40,49 (`part of #p`, faint; never a main story) | #222 | Copy `parentChip`. |
| Sub-stories bar (cell per child, N of M) | board-page.js:17-24; linked-rules.js:12-17; linked-look.css:5-7 | partial lanes.js:24-28 (lane head bar, `d of t done`; no main-story card) | #222 | Copy `barOf` + `.linked*`. |
| Segmented step/task bar | story-card.js:62-73; linked-look.css:16 | partial board-card.js:51 (`☑ d/t` text) | #222 | Copy `taskBar`. |
| Steps / pictures badges | board-rules.js:67-68; look.css:70 | partial board-card.js:51 (steps, green when all done; no pictures badge) | #75 | dashboard-part3.md sent the pictures badge to part 4; part 4's spec does not draw it. |
| "You" badge + orange left edge | board-rules.js:72; look.css:5 | done board-card.js:48-49; board.css:61 | n/a | |
| Late/stalled amber edge | board-rules.js:74; look.css:13 | done board-card.js:17-25; board.css:61 | n/a | 24 h, or 1.5x its estimate. |
| "changed by you" mark | board-page.js:32; board-rules.js:76; look.css:21 | missing (the store sets `changedByYou`: story/extras.js:54) | #75 | Part 4's spec draws it in the panel title only. |
| Changed-since-you-looked dot | board-page.js:71-74; story-panel.js:163-164 | done board-card.js:49; board-keys.js:11-22,44-52 | n/a | |
| Agent avatar (role letter, role colour) | board-rules.js:62; dashboard-colours.js:23-26 | done board-card.js:52; roles.js:5-16 | n/a | Colour from the agent file's `color:`. |
| Current step line ("doing · 12 min") | board-rules.js:70 | done board-card.js:52 | n/a | |
| Check dots per stage + total minutes | pipeline-render.js:96-103; look.css:102-103 | done board-card.js:53; run-rows.js:16-20 | n/a | |
| PR dot by state + link | board-rules.js:71; look.css:3 | done board-card.js:30-34,45,54 | n/a | URL from the origin remote (board-card.js:9-16). |
| Codex / work-submitted tag | board-page.js:32; story-card.js:16-23 | partial board-card.js:49; filters.js:14-15 (`· Codex`; no "work submitted") | #31, no part yet | Part 4 shows `Submitted` in the panel's hand-off only. |
| Before/After cover on Your-look cards | board-rules.js:69; look.css:69 | missing | #75 | dashboard-part3.md sent it to part 4; part 4's spec has no card cover. |
| Number pill coloured by state, every page | todo-label.js:18-27; todo-pill.css:4-15 | partial board-card.js:49, run-rows.js:35 (cards, Last runs); plain on Inbox and Running now rows (inbox.js:30, run-rows.js:32) | #31, no part yet | Copy `pill`; drop `#/todo`, drop the forced dark tokens (todo-pill.css:4). |
| Column sort (rank, else number) | board-rules.js:126-128 | done filters.js:2; board.js:46 | n/a | |
| Head filters: All/Mine/Codex, Area, Batch | dashboard-app.js:50-52; shell.js:39 | done board-head.js:9-24; filters.js:16-28 | n/a | Area and Batch became Main story and Milestone (dashboard-part3.md). |
| Column filter (click a count) | board-page.js:203 | done lanes.js:16; board.js:47 | n/a | `?col=<stage>`. |
| Group by main story bands | board-page.js:50-56,65; linked-rules.js:20-30; linked-look.css:8-9 | done lanes.js:19-30; board.js:79 | n/a | `?group=off` is Flat. |
| Keys j/k/h/l, Enter, 1-5, ?, a, p | board-rules.js:109-124; dashboard-app.js:130-148 | partial board-keys.js:53-72; client.js:103-110 (all but `p`) | #222 | `p` is Set parent. |
| Selected card outline; shortcuts sheet | look.css:5; palette.js:158-161 | done board.css:60; shell.js:72 | n/a | |
| Drag rank in Next with Undo | board-page.js:157-176 | missing | dropped (owner decision): dashboard-part3.md Not included | |
| After-merge band (lanes, sort, Show older) | board-page.js:66-133; board-rules.js:130-138 | done after-merge.js:23-35 | n/a | Extension stages after Merge take the release/live lanes. |
| Done grouped by release / live day | board-page.js:89-104; release-landing.js:9-20 | done after-merge.js:26-33 (by day) | project-only: release grouping | Plain day grouping built. |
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
| PR line + last check graph, Log, Re-run | story-panel.js:29-44; lifecycle-pieces.js:87-92; lifecycle.css:76-77 | missing | #75; Re-run #31 part 5 | |
| Earlier runs rows | lifecycle-pieces.js:47-65; lifecycle.css:14-27 | missing | #31, no part yet | Part 4 shows the last check only. |
| Your note: save, clear with 8 s Undo | story-panel.js:46-52,188-200 | missing | #75 | Store has saveNote (story/extras.js:49). |
| Codex cards: state, results, Show/Copy prompt, Start | story-panel.js:54-74,201-205 | partial board.js:95 (hand-off line) | #75 | cards.readCard + codex/jobs readJob. |
| Codex "Needs refresh" (files changed since prompt) | codex-changes.js:1-39; story-panel.js:60 | missing | dropped (owner decision): part 4 spec (#75) | |
| Codex inbox list (states, Copy, Start) | codex-inbox-page.js:1-62 | partial codex.js:8-21 | #31, no part yet | Copy job()/section() and the STATES order. |
| Owner-PC wording | story-owner.js:1-18 | missing | project-only: owner-login gate | codex.js `enabled()` decides. |
| Pictures: thumbs, Before/After, dialog, add | story-panel.js:76-87,144-152,207-208; tasks.js:508-521 | missing | #75 | Store: savePicture (story/pictures.js:31). |
| Edit design menu on pictures | story-panel.js:78,209-211 | missing | project-only: Satori pipeline | Drop. |
| Edit dialog: title, words, stage, needs, kind, PR, branch | story-panel.js:216-236,263-268; linked-ui.js:124-136 | missing | #75 | `<dialog>`, POST set via typedSet with expect=updatedAt. |
| Edit: steps add/done/delete with Undo | story-panel.js:221,232,245-255 | missing | #75 (add, tick); delete dropped (owner decision, #22) | |
| Delete story, delayed Undo, confirm with sub-stories | story-panel.js:256-262; linked-ui.js:137-146 | missing | dropped (owner decision): part 4 spec (#75), an item ends with a resolution (#22) | |
| Sub-stories section, Add, Link existing, Open next | linked-ui.js:27-58,94-110 | missing | #222 | Children by filtering `parent`. |
| Rolled-up PRs and checks of sub-stories | linked-ui.js:31-39 | missing | #222 | |
| Parent line, Set parent (P), one level | linked-ui.js:45-46,63-92 | missing | #222 | Part 4 adds a `Sub-story of #p` chip; links.parentFrom enforces one level. |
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
| Palette groups: Recent/Stories/Done/Actions/Pages/PRs | palette.js:87,90-127; dashboard-app.js:44 | partial shell.js:28-31; client.js:14-26 (flat: pages, open stories) | #31 part 5 | Copy `open` + `recent`; "Copy qa:local" becomes `trickster check`. |
| Palette: the selected story's actions | palette.js:130-147 | missing | #31 part 5 | Part 4's spec: "with part 5". |

### Checks and Runs pages (part 5)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Stage graph: column per stage, job cards, slower-than-usual | pipeline-render.js:35-93 | missing (checks.js:28-39: a line per lane) | #31 part 5 | Config lane groups for gates/unit/database/sims; drop `qaColumn`. |
| Checks hero: what runs now, Start a check | checks-page.js:32-50,123-130; checks-page.css:5-14 | partial run-rows.js:52-63 (Running now on the Board; no Start) | #31 part 5 | Lanes from config; drop qa:local. |
| Checks sub-tabs (branches, history, …) | checks-page.js:103-117 | partial checks.js:28-39 (one page) | #31 part 5 | Keep Branches, History, insights; problems/coverage/code health project-only. |
| Branch rows: failed first, first failure, copy | checks-page.js:14,80-102 | missing | #31 part 5 | gh pr list + results by branch. |
| History: newest as hero, compact rows | checks-insights.js:16-40; checks-page.css:51-59 | missing | #31 part 5 | Drop screen thumbnails, release runs. |
| Log viewer with numbered lines | checks-page.js:108-111 | partial checks.js:54 (last 8000 chars, no numbers) | #31 part 5 | Copy. |
| PR timeline, fail reason, Copy for Claude | checks.js:59-133; checks-data.js:114-153 | missing | #31 part 5 | Copy `prTimeline`/`checkReason`/claudeText; drop #ci words. |
| Runs by day calendar, a lane per kind | runs-page.js:47-68; runs-page.css:5-15,43-53 | partial checks.js:42-45 (one table) | #31 part 5 | Copy `byDay`; lanes are check lanes. |
| Runs list by day, Show older, filter counts | runs-page.js:72-116; runs-page.css:18-27 | partial checks.js:42-45 | #31 part 5 | Copy `runList`; meta = lanes and time. |
| Run page hero, pipeline, failing lines box | runs-page.js:124-193,223-244; runs-page.css:31 | partial checks.js:48-55 | #31 part 5 | Copy `hero`/`checkLine`/`.fail-box`; drop games, certificate. |
| Start/Stop runner, one job at a time | runner.js:32-122; runs.js:6-39 | partial actions.js:47-64 (Stop; no Start) | #31 part 5 | Start a check from the page; POST behind an ask rule. |
| Games, suites, replay | runs-page.js:195-220 | missing | project-only: the first project's QA games/sims | Skip. |
| Ship queue panel | checks-page.js:54-70; checks-data.js:87-93 | missing | #31 part 5 | dashboard.md lists the ship queue in merge order; ship keeps one (scripts/ship/queue.js:6-13). |
| main certified, release timeline, How work flows | checks.js:17-56; checks-insights.js:49-59; checks-page.js:72-78 | missing | project-only: release QA certificate | Skip. |
| Branches tab, code health parts | checks-extra.js:1-62 | missing | project-only: the first project's health baselines | Branches part goes with branch rows. |

### Pages only in the first project

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Screens catalogue, ratings, review by change | catalogue*.js/css, screens-page.js, screens-filter.js, reviews.js, review-page.js/css | missing | project-only: chat application screenshots | A project page as an extension. |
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
  rows, lanes, cards, After merge); left: linked-look.css's parent chip and bars (#222), lifecycle.css's panel parts
  (#75).

### Port order

Steps 1-4 of the first plan are built: tokens and colours, the pure rules and the Board (parts 1 and 3: #59, #74, #85),
the data and live layer (part 2: #70); server render won over a JSON state API. Left, by owner:

- **#75** (part 4): the Story panel rows above: lifecycle-pieces.js chips/groupSteps/decorate, lifecycle.css,
  story-panel.js (minus DesignEdit, MorePages), Copy and Undo toasts, and the pictures badge and Before/After cover
  part 3 sent it.
- **#31 part 5**: checks-page.js, checks-insights.js, checks.js, runs-page.js + css, pipeline-render.js graph, Start a
  check and Re-run, the GitHub banner, kept.js and the gh answers cache, the ship queue, the palette's groups and story
  actions.
- **#222**: linked-rules.js, linked-look.css, linked-ui.js (Sub-stories, Add, Link existing, Open next, rolled-up PRs,
  Set parent and `p`), story-card.js `taskBar`, board-page.js `parentChip`.
- **#31, no part yet**: the error box, runs per agent, the work-submitted tag, number pills on every page, narrow
  columns, opening the browser at start, earlier runs in the panel, the Codex inbox page.

Strip everywhere: the original storage prefix (dashboard-app.js:4,19), the first project's QA title (board-rules.js:108, shell.js:39), the repo URL
(board-page.js:9,32), the project-specific update command, chat service and release/live words (board-rules.js:6-38, linked-rules.js:4), kinds
`qa`/`screens` (story-card.js:3), Application/Tooling areas (linked-look.css:4), `#/todo` and to-do wording (todo-label.js).

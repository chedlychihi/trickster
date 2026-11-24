# Parity with the first project

Every feature of the first project's original workflow, as core / project-only / dropped on purpose, each with its test; story #25
owns this file except the Dashboard section (story #31).

## Dashboard

The first project's dashboard: `tools/dashboard/` (119 files, ~15,800 lines; read-only, live on
127.0.0.1:4777). Trickster's: `scripts/dashboard/` (15 files, ~950 lines, main at 1c27493, PR #50 merged). Line refs
are the first project's unless a cell names a trickster file. Status: **present**, **partial**, **missing**, or a story of
**project-only**. Stories: #4 panel, #5 Board head, #7 cards/filters/keys, #13 panel actions, #14 interaction, #16 theme
and options; "new" = no story yet. Counts (24-11): 6 present, 47 partial, 62 missing, 17 project-only.

**How each draws.** The original dashboard serves one static `page.html` (page.html:1-10); browser modules (`window.X`, UMD so the server
and tests `require` them) fetch JSON (`/api/tasks?board=1`, `/api/checks`, `/api/nav`), build escaped HTML and redraw on
SSE. Trickster draws each page on the server (board.js, shell.js) and `client.js` only binds events and reloads. A port
lifts the original dashboard's pure rule modules as they are (board-rules, linked-rules, dashboard-colours, pipeline-render, kept, checks)
and either moves the render strings server-side or adds a JSON state API first (see Port order).

### Shell, data layer, live updates

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Static page + module script tags | page.html:1-10 | partial shell.js:31-46 (server page) | new: JSON API + browser modules | Copy page.html minus screens/release/guide/map/design-edit and `/api/role-colours.js`. |
| Client kit: esc, local, request, act, render, refresh | dashboard-app.js:2-53 | partial client.js:7-12 (post, `alert()`) | #14 | Copy whole; original storage prefix to `trickster:`; keep the x-trickster-token header. |
| JSON state read, `fresh=1` re-read | dashboard-app.js:74-78 | missing | #14 | Needs `/api/state` from data.js readState. |
| Redraw keeps open panel, palette, typed text | dashboard-app.js:83-94 | partial client.js (skips reload while typing) | #14 | Copy the `preserved` and activeElement guards. |
| Live updates over SSE, 30 s fallback | dashboard-app.js:151-155; server.js:402-427 | partial client.js (3 s poll of `/api/version`, full reload) | #14 | Copy `events`/`push`/`tick`; signature = data.js versionOf + running-check file. |
| Live dot with connection state | dashboard-app.js:58-65 | partial client.js `[data-live]` | #14 | Copy `live`; drop "main certified". |
| Page cache, dimmed switch, skeleton | dashboard-app.js:101-111 | missing | new: cached page switch | Copy `pageCache`, `.switching`/`.skeleton` CSS. |
| Error box with Retry per page | dashboard-app.js:76,116 | missing | #14 | Copy as is. |
| Stale-while-revalidate cache | kept.js:9-55; server.js:115-132 | missing (readState per GET) | new: kept reads | Copy kept.js as is; use for gh and nav counts. |
| gh/git answers kept 60 s, errors cleaned of tokens | tasks.js:29,125-148,263-279,352-408 | partial lib/gh.js ghAsync | #14 | Copy `cleanError`, `answers`; drop todo-sync, codex-changes, screens. |
| GitHub banner: what failed, last good read, Retry | board-page.js:142-148; look.css:19 | missing | #14 | Needs `errors.gh` in state and the kit's `lastGoodRead`. |
| Sidebar groups (main + More) | layout.js:7-14; shell.js:38 | partial shell.js:8-15 (flat list) | #5 | CORE + Codex + extension pages under More; Today goes (#5); drop Screens/Release/Guide/Map. |
| Sidebar live counts + `/api/nav` | layout.js:121-139; server.js:101-110,251 | missing | new: sidebar live counts | Copy `badge`/`count`/`nav`: needs-you, red lanes, Codex jobs. |
| Checks dot: amber running, red failed | shell.js:9-14; shell-look.css:5-7 | missing | new: sidebar live counts | Red = last `trickster check` red; amber = the running-check record. |
| Tab title "(n) …" | board-rules.js:108; dashboard-app.js:89-90 | missing | #7 | Strip the first project's QA title; project name from config. |
| Head "N agents working · M checks running" + agents dialog | shell.js:7,18-30; dashboard-app.js:125-128 | missing | #5 | Copy `agentsLabel`/`watch`; agents-active.json + running record. |
| Head controls: filters, group switch, + Idea | shell.js:39 | partial shell.js:41 (title, project, owner, live, Idea) | #7 | Keep trickster's owner line; add filters and group switch. |
| Phone: sidebar becomes a top bar | shell-look.css:11-20 | missing | new: phone top bar | Copy the CSS block. |
| Hash routes and old-link aliases | layout.js:17-29 | different: path routes server.js | project-only: the original dashboard is a hash SPA | Keep paths; only the alias idea is worth copying. |
| Page status pills (tone, icon, hint) | layout.js:170-201 | partial look.css `.pill` green/red | #7 | Copy `pill` shape and tones; QA/coverage/screens pills are project-only. |
| Host check, Origin + JSON on POST | server.js:195-205 | present server.js (adds a start token) | n/a | Keep trickster's, stricter. |
| Single-instance start, opens the browser | start.js:64-99; launch.js:20-41 | partial launch.js (no browser open) | new: open the browser | Copy `browserCommand`/`openInBrowser` only. |
| Crash log | crash-log.js:11-25 | present crash-log.js | n/a | Same code. |
| Another process starts/asks the dashboard | client.js:10-57 | missing | project-only: chat application CI buttons | Skip. |

### Board head (#5)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Needs-you strip: look, merge, blocker, question | board-rules.js:42-53; board-page.js:62; look.css:4 | partial board.js:21-25,35 (needs + look, by id) | #5 | Copy `needsYou`; drop update (the project-specific command) and release-day blockers; keep `Blocker:` prefix. |
| Needs-you order: most-unblocking first | board-rules.js:47,52 | missing | #5 | `unblocks` = open stories whose `after` names it. |
| Needs-you row buttons: Open, Answer inline | board-page.js:62,177,202-222 | missing | #5 | Open = the #4 panel; Answer = POST answer with expect; drop Copy steps / Updated live. |
| Needs count toggles "only needs" | board-page.js:62,178; dashboard-app.js:51 | missing | #7 | Server-drawn: `?needs=1`. |
| Soft sound when Needs you grows | dashboard-app.js:66-73 | missing | new: opt-in sound | Copy; per browser. |
| Head line (needs, failed checks, release days) | board-rules.js:27-41; look.css:66 | partial board.js:49 (pipeline + red-lanes pill) | #5 | Keep needs/failed; release days and the project-specific update command are project-only. |
| Running now: a row per check, story chip, stage graph, total vs usual | running-strip.js:14-39,64-75 | partial running.js:18-23 (agents only) | #5 | Rows from a per-lane running record `trickster check` writes. |
| Agents with the runs each started, role colour | running-strip.js:48-62; running-agents.js:15-26 | partial running.js:11-23 | #5 | Copy `agentRows`/agentsOf; Codex jobs as rows (codex/jobs.js readJob). |
| Stop with one inline confirm; Re-run | running-strip.js:24-37,86-106; runner.js:19-25 | missing | #5 | Needs `/api/stop-check` killing the lane's pid tree. |
| Last 5 runs, Log per row, All runs | running-strip.js:78-83; lifecycle-pieces.js:47-65 | partial lists.js:23-27 (last check, Today only) | #5 | Copy `lastRuns`/`runRow`/`logHref`; Log to `/runs/<id>#<lane>`. |
| Idle line; ship queue line | pipeline-render.js:122-130; running-strip.js:72 | partial running.js:19 | #5 | Copy `idleLine`; queue is project-only unless ship gets one. |
| Check results kept by mtime, usual times, a story's last check | check-results.js:34-107 | partial data.js:17-31 (reads all each time) | #5 | Copy `createResults` over `.trickster/checks/*.json` lanes. |
| Today page folded into the head (hand-off, plan) | today-page.js:1 (retired) | partial lists.js (Today page) | #5 | The original dashboard retired it; drop Done today. |

### Board cards and columns (#7, #14, #16)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Stage-coloured id pill with stage glyph | board-page.js:31-32; dashboard-colours.js:5-14; look.css:5 | partial board.js:32 (faint `#id`) | #7 | Copy `STAGE_MARKS`/`stageMark`; key by registry.stages; drop release/live. |
| Stage glyph SVGs (pie fill per stage) | dashboard-colours.js:15-22 | missing | #7 | Copy `stageGlyph`; extension stage gets the base ring. |
| Column head: glyph + label + count button | board-page.js:41-46; look.css:5 (.ch) | partial board.js:45 (border-top `--c`, count) | #7 | Count = link `?col=<id>`. |
| Empty column collapses to a strip | board-page.js:45; look.css:68 | missing | #7 | Copy `.col.collapsed`. |
| Narrow columns (inbox, merge) | board-page.js:46; look.css:86 | missing | #16 | A config Board option, not hard-coded ids. |
| Kind chip (+ size) | board-page.js:32; board-rules.js:64 | partial board.js:32 (kind text) | #7 | Kinds from config, not fix/feature/qa/screens. |
| Coloured area/tag chips | board-page.js:26; linked-look.css:3-4 | partial board.js:31 (grey tag badge) | #7 | Strip Application/Tooling; colours from config (#16). |
| Parent chip "↑ #id main title" | board-page.js:11-16; linked-look.css:2 | missing | #7 | Copy `parentChip`; store has `parent`. |
| Sub-stories bar (cell per child, N of M) | board-page.js:17-24; linked-rules.js:12-17; linked-look.css:5-7 | missing | #7 | Copy `barOf` + `.linked*`; labels from registry. |
| Segmented step/task bar | story-card.js:62-73; linked-look.css:16 | partial board.js:29 (n/m text) | #7 | Copy `taskBar`; spec picks steps or tasks. |
| Steps / pictures badges | board-rules.js:67-68; look.css:70 | partial board.js:29 | #7 | `.steps-badge.all` green. |
| "You" badge + orange left edge | board-rules.js:72; look.css:5 | partial board.js:30 (badge only) | #7 | Add `.story-card.you` edge. |
| Late/stalled amber edge | board-rules.js:74; look.css:13 | missing | new: stalled 24 h or 1.5x estimate | storyEstimate exists; compute on the server. |
| "changed by you" mark | board-page.js:32; board-rules.js:76; look.css:21 | missing | #7 | Needs a `changedByYou` field set by Edit. |
| Changed-since-you-looked dot | board-page.js:71-74; story-panel.js:163-164 | missing | #7 | Browser-only (`recent`/opened at), keyed by `data-updated`. |
| Agent avatar (role letter, role colour) | board-rules.js:62; dashboard-colours.js:23-26 | partial board.js:30 (text badge) | #7 | Copy `avatarOf`; role colours from agent definitions, not todo-states. |
| Current step line ("doing · 12 min") | board-rules.js:70 | missing | #7 | From state.agents `doing`/`since`. |
| Check dots per stage + total minutes | pipeline-render.js:96-103; look.css:102-103 | missing | #7 | Copy `dots`; map to trickster lanes. |
| PR dot by state + link | board-rules.js:71; look.css:3 | partial board.js:31 (PR # badge) | #7 | Strip the hard-coded repo URL (board-page.js:9,32); URL from the git remote. |
| Codex / work-submitted tag | board-page.js:32; story-card.js:16-23 | missing | #7 | Generic when codex is enabled; strip Prompt/ownerPc. |
| Before/After cover on Your-look cards | board-rules.js:69; look.css:69 | missing | project-only: screens pictures | Only if story pictures land (#13). |
| Number pill coloured by state, every page | todo-label.js:18-27; todo-pill.css:4-15 | missing | #7 | Copy `pill`; drop `#/todo`, drop the forced dark tokens (todo-pill.css:4). |
| Column sort (rank, else number) | board-rules.js:126-128 | present board.js:44 (order ?? id) | #7 | Copy `sortColumn` if rank differs. |
| Head filters: All/Mine/Codex, Area, Batch | dashboard-app.js:50-52; shell.js:39 | missing | #7 | Copy `filtered()` server-side on the URL query; Area from tags. |
| Column filter (click a count) | board-page.js:203 | missing | #7 | `?col=<stage>`. |
| Group by main story bands | board-page.js:50-56,65; linked-rules.js:20-30; linked-look.css:8-9 | missing | #7 | Copy `bandsOf` + `.band`; `?group=main` instead of the original storage prefix's `groupBy` key. |
| Keys j/k/h/l, Enter, 1-5, ?, a, p | board-rules.js:109-124; dashboard-app.js:130-148 | partial client.js (Ctrl K, /, N, Esc) | #7 | Copy `keyboardOrder`/`stepCard`/`keyAction`; 1-5 to CORE pages. |
| Selected card outline; shortcuts sheet | look.css:5; palette.js:158-161 | missing | #7 | CSS + copy the sheet with trickster's pages. |
| Drag rank in Next with Undo | board-page.js:157-176 | missing | #14 | Needs POST move `{id, before}` and the toast host. |
| After-merge band (lanes, sort, Show older) | board-page.js:66-133; board-rules.js:130-138 | partial board.js:41,44 (Done column, last week) | #14 | Merge-and-after stages + Done, `sortLane`, `<details>`; strip release/live. |
| Done grouped by release / live day | board-page.js:89-104; release-landing.js:9-20 | missing | project-only: next-to-main release branch | Plain day grouping only. |
| On hold folded line | board-page.js:134-137 | partial board.js:47,52 (card section) | #14 | `<details class="hold-line">` with a count. |
| Stage hints as column tooltips | board-rules.js:11-24 | missing | #16 | Text per stage from registry/config; the original dashboard's texts are project words. |

### Story panel (#4, #13)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Panel over the Board, 420px, deep link, Esc/Close | story-panel.js:154-176 | present client.js:51-70, look.css:46 (PR #50) | #4 | Done; the original dashboard's `#/story` hash vs trickster path. |
| Panel head: coloured id chip, kind, Copy link | story-panel.js:120-122,177 | partial client.js (Close only) | #13 | Copy panel-head; Copy link = origin + `/story/<id>`. |
| Stepper with time per stage; On hold mark | lifecycle-pieces.js:24-44; lifecycle.css:5-13 | present lifecycle.js:92-106 | #13 | Take `.st small` colours (lifecycle.css:10,12). |
| Next line (who has it, what next) | story-panel.js:89-97 | missing | #13 | Build from stages next + agent + needs; drop the project-specific update command. |
| Answer box (Ctrl Enter) | story-panel.js:99-103,179-187; lifecycle.css:59 | partial board.js:64 (needs shown) | #13 | POST answer: a "You: …" step, needs cleared, with expect. |
| Tasks tick/untick, done by | story-panel.js:105-113,194 | partial board.js:62 (read-only) | #13 | Store has setTask; add POST task. |
| Property chips: branch, PR+check, size, agent, estimate, stalled | lifecycle-pieces.js:69-84; lifecycle.css:60-64 | partial lifecycle.js:117-126 | #13 | Copy `chips()`/.pchip; repo URL from the remote. |
| Your words with clickable links; About / Next up | story-panel.js:13-14,119,124 | partial board.js:65 (`<pre>`) | #13 | Copy `linked()` (escapes first); about/nextUp exist in the store. |
| Move log (from → to, by, when, why, refused) | story-panel.js:134-142; lifecycle.css:81 | partial board.js:61,69 | #13 | Derive `from` from the previous entry; no `refusedMoves` in core. |
| Undo last move | story-panel.js:140,178 | missing | #13 | undoStory only reopens Done; add undo-last-move with expect. |
| Move to stage | story-panel.js:225 | present board.js:70, client.js | #13 | Keep trickster's typedSet gate. |
| Steps grouped by stage, first line bold, fold | story-panel.js:17-23; lifecycle-pieces.js:95-118; lifecycle.css:65-70 | partial lifecycle.js:129-140 | #13 | Copy groupSteps + .step-group CSS; registry labels. |
| Step text chips (URL, PR, #story, branch) | lifecycle-pieces.js:121-135; lifecycle.css:71 | missing | #13 | Copy `decorate()`; branch prefixes from config. |
| Step menu: make it a sub-story | linked-ui.js:60-61,111-120 | missing | #13 | POST add with `parent`. |
| PR line + last check graph, Log, Re-run | story-panel.js:29-44; lifecycle-pieces.js:87-92; lifecycle.css:76-77 | missing | #13 | Per-story lastCheck + pipeline-render graph. |
| Earlier runs rows | lifecycle-pieces.js:47-65; lifecycle.css:14-27 | missing | #13 | Copy `runRow`; drop `qa` runs. |
| Your note: save, clear with 8 s Undo | story-panel.js:46-52,188-200 | missing | #13 | Store has saveNote; add POST note/note-clear; toast (#14). |
| Codex cards: state, results, Show/Copy prompt, Start | story-panel.js:54-74,201-205 | partial board.js:67 (hand-off line) | #13 | cards.readCard + codex/jobs readJob; Start needs a POST. |
| Codex "Needs refresh" (files changed since prompt) | codex-changes.js:1-39; story-panel.js:60 | missing | #13 | Rules onto story/cards.js; base branch from config. |
| Codex inbox list (states, Copy, Start) | codex-inbox-page.js:1-62 | partial codex.js:8-21 | #13 | Copy job()/section() and the STATES order. |
| Owner-PC wording | story-owner.js:1-18 | missing | project-only: owner-login gate | codex.js `enabled()` decides. |
| Pictures: thumbs, Before/After, dialog, add | story-panel.js:76-87,144-152,207-208; tasks.js:508-521 | missing | #13 | pictures.js exists; GET/POST picture routes, own body cap (BODY_MAX 16 KB). |
| Edit design menu on pictures | story-panel.js:78,209-211 | missing | project-only: Satori pipeline | Drop. |
| Edit dialog: title, words, stage, needs, kind, PR, branch | story-panel.js:216-236,263-268; linked-ui.js:124-136 | missing | #13 | `<dialog>`, POST set via typedSet with expect=updatedAt. |
| Edit: steps add/done/delete with Undo | story-panel.js:221,232,245-255 | missing | #13 | No step delete in core. |
| Delete story, delayed Undo, confirm with sub-stories | story-panel.js:256-262; linked-ui.js:137-146 | missing | #13 | removeStory exists; POST delete + `later` toast. |
| Sub-stories section, Add, Link existing, Open next | linked-ui.js:27-58,94-110 | missing | #13 | Children by filtering `parent`. |
| Rolled-up PRs and checks of sub-stories | linked-ui.js:31-39 | missing | #13 | Same per-child lastCheck gap. |
| Parent line, Set parent (P), one level | linked-ui.js:45-46,63-92 | missing | #13 | links.parentFrom enforces it; POST set {parent}. |
| Branch facts (not pushed, dirty, last commit) | linked-ui.js:15-25,55-56; tasks.js:170-230 | missing | new: branch facts fold | From git status/worktree. |
| Technical details JSON fold; h3 section rules | story-panel.js:130; lifecycle.css:72-80 | missing (.card boxes) | #13 | One line; copy the section rules. |
| Writes send expect=updatedAt | story-panel.js:178,182,191,267 | partial (store supports it, page never sends) | #13 | `data-updated` on the aside. |

### Interaction (#14)

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Toast with one button (Open / Undo) | dashboard-app.js:20-27 | missing (`window.alert`) | #14 | Copy `toast`; `#toast-host` in the shell. |
| Undo toast, 8 s | dashboard-app.js:29-31 | missing | #14 | Copy `undoable`; an undo route per action. |
| Delete held for Undo, flushed on tab close | dashboard-app.js:33-41,150 | missing | #14 | Copy `later` + pagehide keepalive. |
| Copy to clipboard with toast | dashboard-app.js:45 | missing | #14 | Copy as is. |
| Idea dialog: title, details, Stage/Area/Size chips, Create more | palette.js:15-62 | partial shell.js:44, client.js:30-41 | #14 | Copy `idea`; chips from config kinds; server accepts stage/kind/size. |
| Idea pictures: paste, drop, attach | palette.js:7-13,64-84 | missing | #14 | Needs the picture route (#13). |
| Palette groups: Recent/Stories/Done/Actions/Pages/PRs | palette.js:87,90-127; dashboard-app.js:44 | partial shell.js:25-28, client.js:15-27 (flat) | #14 | Copy `open` + `recent`; "Copy qa:local" becomes `trickster check`. |
| Palette: the selected story's actions | palette.js:130-147 | missing | #14 | Copy `drawStoryActions`; moves from registry.stages. |

### Checks and Runs pages

| Feature | Original dashboard file:lines | Trickster today | Story | Port notes |
|---|---|---|---|---|
| Stage graph: column per stage, job cards, slower-than-usual | pipeline-render.js:35-93 | missing (checks.js:31 pill per lane) | #5 | Replace gates/unit/database/sims with config lane groups; drop `qaColumn`. |
| Checks hero: what runs now, Start a check | checks-page.js:32-50,123-130; checks-page.css:5-14 | missing | #14 | Lanes from config; drop qa:local. |
| Checks sub-tabs (branches, history, …) | checks-page.js:103-117 | partial checks.js:28-41 (one page) | #14 | Keep Branches, History, insights; problems/coverage/code health project-only. |
| Branch rows: failed first, first failure, copy | checks-page.js:14,80-102 | missing | #14 | gh pr list + results by branch. |
| History: newest as hero, compact rows | checks-insights.js:16-40; checks-page.css:51-59 | missing | #14 | Drop screen thumbnails, release runs. |
| Log viewer with numbered lines | checks-page.js:108-111 | partial checks.js:55 (last 8000 chars) | #14 | Copy. |
| PR timeline, fail reason, Copy for Claude | checks.js:59-133; checks-data.js:114-153 | missing | #14 | Copy `prTimeline`/`checkReason`/claudeText; drop #ci words. |
| Runs by day calendar, a lane per kind | runs-page.js:47-68; runs-page.css:5-15,43-53 | partial checks.js:44-47 (table) | #14 | Copy `byDay`; lanes are check lanes. |
| Runs list by day, Show older, filter counts | runs-page.js:72-116; runs-page.css:18-27 | partial checks.js:44-47 | #14 | Copy `runList`; meta = lanes and time. |
| Run page hero, pipeline, failing lines box | runs-page.js:124-193,223-244; runs-page.css:31 | partial checks.js:50-56 | #14 | Copy `hero`/`checkLine`/`.fail-box`; drop games, certificate. |
| Start/Stop runner, one job at a time | runner.js:32-122; runs.js:6-39 | missing | new: start `trickster check` from the page | RUNS from config lanes; POST behind an ask rule. |
| Games, suites, replay | runs-page.js:195-220 | missing | project-only: the first project's QA games/sims | Skip. |
| Ship queue panel | checks-page.js:54-70; checks-data.js:87-93 | missing | project-only: the first project's ship-queue.json | Only if ship gets a queue. |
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
| More pages adapter + scoped tokens | more-pages.js, more-look.css:1-369 | missing | project-only: wraps the pages above | Its tokens matter (Visual system). |

### Visual system

- **Tokens.** The original dashboard's look.css:1 and trickster look.css:3 share the same dark palette (`--bg #0f1011`, `--panel`, `--card`,
  `--card-h`, `--line`, `--line2`, `--text`, `--muted`, `--faint`, `--accent #7b8cff`, `--you #f2994a`, `--green`,
  `--red`, `--amber`). The original dashboard adds `--blue #5e9bf5` and `--violet #a78bfa` (missing in trickster). more-look.css:4-17 adds
  the soft/line/ink triples per status (`--green-soft/-line/-ink`, yellow, red, accent), hero gradients, `--mono`,
  a spacing scale `--s1..--s6` (4-32 px), `--radius 10px`, and a **light theme** (more-look.css:20). Trickster has no
  spacing scale, no status triples, no light theme. #16's project theme = these tokens overridable from config.
- **Fonts.** Both Inter / Segoe UI 13px; the original dashboard's line-height 1.4, mono `JetBrains Mono, Cascadia Mono`; trickster 1.45,
  `ui-monospace`.
- **Stage colours.** The original dashboard's dashboard-colours.js:5-12: colour, glyph, soft background and text per stage. Trickster
  html.js STAGE_COLOURS has the same colours except tests (original dashboard blue = building, trickster violet = spec) and done
  (original dashboard grey `#8a8f98`, trickster green `#4cb782`, the original dashboard's `live`). Trickster has no glyph, soft background or text colour;
  extension stages fall back to `#38bdf8` (the original dashboard's `release`).
- **Kind / status / signal colours.** The original dashboard's SIGNALS (dashboard-colours.js:27): you, failed, stalled, pr-green/red/running/
  none; role avatars (23-26: codex white, claude `#d4a27f`, roles from the original dashboard's ROLE_COLOURS); area chips
  (linked-look.css:3-4); number pill states (todo-pill.css:4-15, forced dark tokens). Trickster: badge you/agent only.
- **Icons.** The original dashboard's icons.js: ~58 line icons (24 px, stroke 2), incl. undo, copy, repeat, stop, merge, eye, pencil,
  terminal, moon. Trickster html.js: 16. Same drawing style; port the missing ones into html.js PATHS.
- **Components.** The original dashboard's lifecycle.css (stepper, run rows, After-merge band, chips, steps), linked-look.css (parent chip,
  bars, bands), shell-look.css (dot, phone bar), look.css:2-105 (cards, strips, columns, toasts, dialogs).
  Trickster look.css:1-46 has the stepper, pipeline, columns and panel, nothing else.

### Port order

Shared first, so later cards reuse them:

1. **Tokens and colours** (in #7, first card): look.css:1 `--blue/--violet` + more-look.css:4-17 status triples and
   spacing; dashboard-colours.js (stageMark, stageGlyph, avatarOf, SIGNALS) keyed by registry stages; todo-label.js +
   todo-pill.css without forced tokens; the missing icons.js paths into html.js.
2. **Pure rules** (#7): linked-rules.js, story-card.js (taskBar, handoffs, submissionTag), board-rules.js (cardOf,
   needsYou, sortColumn, keyAction, bandsOf), pipeline-render.js `dots`. UMD: tests `require` them.
3. **Data layer** (#5, before the strips): kept.js; check-results.js over `.trickster/checks/`; running-agents.js;
   tasks.js `cleanError`/`answers` on lib/gh.js; a per-lane running record written by `trickster check`.
4. **Shell and client kit** (#14, before toasts/SSE): dashboard-app.js kit (toast, undoable, later, recent, local,
   SSE `events`), shell.js + shell-look.css (groups, badges, checks dot), layout.js `badge`/`pill`, server.js
   `/api/events` + `/api/nav`. Decide here: JSON API + browser modules, or server render strings.
- **#5**: 1, 3, then running-strip.js, lifecycle-pieces.js `runRow`/`logHref`, board-rules.js `needsYou`, board-page.js
  strip markup, look.css:4,89-93.
- **#7**: 1, 2, then board-page.js card and column markup, look.css:5,13,21,66-70,86,102-103, linked-look.css,
  dashboard-app.js filters and keys, palette.js shortcuts sheet.
- **#13**: 2, 4, then lifecycle-pieces.js chips/groupSteps/decorate, lifecycle.css, linked-ui.js, story-panel.js
  (minus DesignEdit, MorePages), codex-changes.js and codex-inbox-page.js on story/cards.js + codex/jobs.js; new POST
  routes (answer, task, note, undo-move, set, step, picture, delete).
- **#14**: 4, then palette.js (idea, open, drawStoryActions), board-page.js drag rank/After-merge/hold/GitHub banner,
  checks-page.js + checks-insights.js + checks.js, runs-page.js + css, pipeline-render.js graph.
- **#16**: after #7: tokens from step 1 overridable in `trickster.config.json`; Board options (narrow columns, card
  fields, sections, stage hints).

Strip everywhere: the original storage prefix (dashboard-app.js:4,19), the first project's QA title (board-rules.js:108, shell.js:39), the repo URL
(board-page.js:9,32), the project-specific update command, chat service and release/live words (board-rules.js:6-38, linked-rules.js:4), kinds
`qa`/`screens` (story-card.js:3), Application/Tooling areas (linked-look.css:4), `#/todo` and to-do wording (todo-label.js).

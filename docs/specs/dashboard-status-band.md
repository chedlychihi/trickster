<!-- template: spec v3 -->
# Dashboard Status band (#873 part 1)

Feature: A collapsible Status band on the Board
Targets: `docs/specs/pictures/dashboard-status-band-1.png@b1db807`, `-2.png@6b061b4` (owner confirmed); 1 expanded, 2 collapsed, confirmed 10-12; before: `docs/specs/pictures/dashboard-status-band-before.jpg`; reference: patterns in `docs/rules/ux-references.md` "Status overview"
Goal: The owner reads tracks, plan, next stories, hand-offs and status markdown in chat or in files. The dashboard shows none of it.
Who: the owner, at each Board visit.
Flow: see Spec values 1-8.
Settings: the hand-off folder (Spec value 4).
Notifications: none.
Not included: part 2 of #873 (the single status file the dashboard renders); editing a report; a Markdown link or image renderer.

Owner Q&A 10-12 (answers fixed). The pictures show the band under In flight and the reader under the columns; the owner then chose above In flight and a side pane, and those decisions win over the pictures.

## Decision (owner 10-12, spec Q&A)

1. A collapsible **Status** band on the Board, above In flight, built like In flight (same band styles). Collapsed by default; open or closed is remembered per browser.
2. Collapsed line: `Status  Plan <goal> · <n> left · <n> need you`.
3. Expanded, in order: PLAN (goal and open steps), TRACKS (one row per track: its open stories with their state), NEXT (the planner's next stories), NEEDS YOU, REPORTS.
4. The status parts come from the same data as the story status view (read in process, no CLI spawn per request).
5. REPORTS lists `.md` files grouped by folder: `session-reports/`, the hand-off folder, and `plan-*.md` / `plan-status-*.md` at the repo root. Newest first, with the time changed.
6. Clicking a report opens a side pane from the right over the Board (closes with Esc or its close button), rendering minimal Markdown (headings, tables, lists, code, paragraphs). Every text is escaped.
7. Live, like the Board: the band updates by itself through the Board's existing live mechanism.
8. Hand-off folder: a profile setting, default `.trickster/handoffs` in the repo (gitignored). Agents write their hand-off files there; the dashboard reads there; files outlive the session.

## Spec values

1. Collapsed by default; state kept per browser.
2. Report reads accept only a name from the listed set: no path segments, no `..`, no absolute path, no link; real path (`fs.realpathSync.native`) inside its folder; else 404.
3. At most 200 KB read per report; a larger one shows its first 200 KB and a note.
4. Hand-off folder default `.trickster/handoffs`; its profile key sits with the other profile keys.

## Reuse

- The band: `scripts/dashboard/band.js` `bandHtml`/`bandPart` (a `section` box around a `fold`, summary line, `data-fold-key`) is the pattern; the Status band is a second band of the same kind in a new `scripts/dashboard/status-band.js`, drawn by `boardParts` in `board.js` as `parts.status` and placed before `parts.inflight` in `boardPage`. It is registered where `inflight` is (`parts.js` `drawers`).
- Per-browser open state: `assets/board-keys.js` `SAVED` (the folds kept in `trickster:folds`) gets the key `status`; no new storage.
- Status data: `scripts/story/cli-status.js` `build(store).model` (`goal`, `tracks`, `needs`), read in process from `state.store`; NEXT from `scripts/story/planner.js` `rankPath`. New: only the `statusData` pick of those fields.
- Profile key: `scripts/lib/config-work.js` knobs (`work.profiles.<name>.<knob>`, like `builderCheck`), read through `scripts/lib/workflow-mode.js` `profileName`; the folder resolver is new in `scripts/story/handoff-folder.js` (no resolver exists; the folder is a literal in `cards.js`, `agents/*.md`, `skills/orchestrate/notice.md`, `rules/agent-reports.md`).
- Escaping and live: `scripts/dashboard/html.js` `esc`, `part`; `scripts/dashboard/ui` (`section`, `fold`, `row`, `pill`, `idPill`, `dot`); the Board's live swap by `data-part` (`assets/live.js`, `events.js`) carries the band with no new channel.
- Report reads: the `/api/` routes of `scripts/dashboard/server.js` (the `pictures` route is the model: name-checked file read, 404 otherwise); the side pane is a new `assets/board-status.js` (loaded with the other `board-*.js`).
- Screen patterns (`docs/rules/ux-references.md` "Status overview", researched 10-12): a health dot per track that opens its report; report age on the track row; one chip per child story; group-by with done/total in the track row; latest update on the overview and history in a list; the reader shows newest first.
- New: none exists for the Markdown renderer (`scripts/dashboard/markdown.js`, grep for `marked|markdown|renderMd` in `scripts/` finds none) and for the reports listing (`scripts/dashboard/reports.js`).

## Compare list

Today the band does not exist; each line takes the picture (owner 10-12), except where noted.

- band placement: today none, target under In flight → above In flight (owner 10-12, decision wins over the picture)
- band head: today none, target chevron, chart icon, `Status` bold, `Plan` muted, goal bold, 10-segment progress bar (green done), `· 2 left ·` muted, `4 need you` amber, right side `newest report 21:21` small muted → as the target
- band collapsed state: today none, target one line as target-2 (same head, chevron right) → as the target
- columns: today none, target three columns, left PLAN + NEEDS YOU, middle TRACKS + NEXT, right REPORTS → as the target
- column heads: today none, target small upper-case muted label, count beside it → as the target
- PLAN card: today none, target `2 left of 9`, goal title 15 px semibold, muted paragraph, 9-segment bar, two story rows with id pill, title and a `filed` pill → as the target
- NEEDS YOU rows: today none, target amber left edge, id pill, one-line title with ellipsis, `1 proposal` muted at the right → as the target
- TRACKS rows: today none, target track name bold, segmented bar, `4/8`, up to two story chips (id pill, state dot, state), `+n` → as the target; chips wrap, no clipped `+n` (owner 10-12)
- TRACKS legend: today none, target merged, working, tests, parked, filed with state dots → as the target
- NEXT rows: today none, target number, id pill, title, state text right-aligned muted → as the target
- REPORTS list: today none, target group labels (`Hand-off · .trickster/handoffs`, `Repo root`, `session-reports/`), file icon, name, time at the right, selected row with left accent → as the target
- report reader: today none, target under the columns with file icon, name bold, `repo root · 06-12 16:35 · 5 KB`, Close button, Markdown body → a side pane from the right over the Board, same header and body, closes with Esc or Close (owner 10-12)
- narrow width and states: today none, target not drawn → columns stack, and the empty, loading and error states are drawn (owner 10-12)

## Touches

**Files and callers**: `scripts/dashboard/board.js` (`boardParts`, `boardPage`), `scripts/dashboard/parts.js` (`drawers`), `scripts/dashboard/server.js` (report route), `scripts/dashboard/assets/board-keys.js` (`SAVED`), `scripts/dashboard/assets/board.css`/`ui.css`; new `status-band.js`, `reports.js`, `markdown.js`, `assets/board-status.js`, `scripts/story/handoff-folder.js`; `scripts/story/cards.js` `rules` (`{{prbody}}`, `{{handoff}}`); the hand-off folder text of `agents/*.md`, `skills/orchestrate/notice.md`, `rules/agent-reports.md`; `scripts/lib/config-work.js` (the key; see Open questions).
**Old tests**: `test/board-redesign-band.test.js` and `test/dashboard/in-flight.test.js` (the In flight band stays unchanged), `test/board-redesign-client.test.js` (folds survive a reload; `SAVED` grows by one key).
**Lanes**: dashboard, story, docs.
**Build items**: 8.
**In flight**: PR 405 (#870, profile proof): this change stays out of every file it changes (the ship, install and config schema scripts and the migrations), except `scripts/lib/config-work.js` for the `handoffDir` key.

## Alternatives and non-goals

- The reader under the columns (as the pictures): rejected by the owner for a side pane; the Board keeps its place.
- Status as its own page: rejected, the owner wants it on the Board.
- Read through a spawned `trickster story status`: rejected, read in process (Decision 4).
- Non-goals: part 2 of #873; editing a report; links and images in Markdown.

## Design probe

Uncovered: a report deleted while open (404, the pane says so: Spec value 2); a missing hand-off folder (group left out: Not included); a huge report (Spec value 3); a link in a listed folder (Spec value 2).
General form: the band is a second band of the In flight kind and the report list is a folder listing with a read-by-listed-name rule; a later page of files (checks logs) reuses `reports.js`.
Wins: the status the owner reads in chat is one click away on the Board; the hand-off folder is one setting instead of a literal in eleven prompts.
Cost: one extra part per live swap (read in process from files already read for the Board); no CLI spawn, no network.
Changeability: the folder is one profile key; the listed sources are data in `reports.js`; a new report kind is one entry.

## Rollout

The pinned copy reads a config without the key (default folder). Moving the folder in an existing project: files stay where they are; nothing is migrated. Undo: drop the key.

## Contract

- New: `GET /api/reports/<group>/<name>` (`group`: `handoff`, `root`, `session`) answers `{ name, at, html, truncated }` or 404.
- New: `work.profiles.<name>.handoffDir` (string, default `.trickster/handoffs`).
- Changed: the hand-off file path in agent prompts and the job card is `<handoff-dir>/<job>-<role>.md` (was `<scratchpad>/handoff/`).
- The Board's part list gains `status` (`/api/part/status`).

## Test plan

Each test is lasting.

1. The Board HTML has a Status band, collapsed, with the summary line (`test/dashboard/status-band.test.js`).
2. Expanded data holds plan, tracks, next and needs-you matching the story status view for a fixture store (same file).
3. Reports list: files from the three sources, grouped, newest first; other files not listed (`test/dashboard/status-reports.test.js`).
4. A report holding `<script>` renders as escaped text (same file).
5. `../x`, an absolute path, an unlisted name and a link are refused with 404 (same file).
6. The profile setting moves the hand-off folder; the default is `.trickster/handoffs` (`test/dashboard/status-handoff-folder.test.js`).
7. Agent prompts and skills that name a hand-off folder point at the profile folder (same file).
8. The band is drawn above In flight, and is its own live part (`test/dashboard/status-band.test.js`).
9. A report click opens the side pane; Esc and its close button close it; the band's open state survives a reload (`test/dashboard/status-band-client.test.js`).
10. A report over 200 KB shows its first 200 KB and a note (`test/dashboard/status-reports.test.js`).
Test files: `test/dashboard/status-band.test.js`, `test/dashboard/status-reports.test.js`, `test/dashboard/status-band-client.test.js`, `test/dashboard/status-handoff-folder.test.js`.

## Status

Spec agreed 10-12 (owner Q&A); targets confirmed 10-12. Tests first: the branch's `Tests first: dashboard status band (#873)` commit.
Implemented: the Status live part above In flight, browser fold persistence, three columns with wrapping chips,
bounded report reads and a right side reader, plus the profile hand-off folder. The Board cache watches plan.json
and all listed report metadata. Empty lists, reader loading and read failures have visible states.
The owner permits the `handoffDir` key in `scripts/lib/config-work.js`; other config schemas remain untouched.
The resolver rejects paths or existing ancestors that lead outside the repository, naming the profile key.

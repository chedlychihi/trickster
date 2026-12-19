<!-- template: spec -->
# Outdated 19-12, see docs/rules/dashboard-look.md: Dashboard components, one set of reusable parts before any new dashboard part (#365, parts 3-10: #406)

Feature (refactor). Owner 30-11: every dashboard change is rebuilt many times because elements are copied, not
reused. The read-only audit (01-12, at 095e9f1) was redone against main efe9883 for the file list, the repeated
elements and the styles (section "Audit at efe9883"). All page tests are page-level; none tests a component.

Re-spec 01-12 (#406 step 1): parts 3-10 are rewritten to #404's direction (`docs/specs/dashboard-plan.md`, its
keep-list `dashboard-plan-keep.md`, its build plan `dashboard-plan-build.md`, the look file
`docs/rules/dashboard-look.md`, the mock `docs/specs/pictures/dashboard-plan-mock.html`). Parts 1 and 2 are built.

Targets: `docs/specs/pictures/dashboard-components-board.png@406b745`,
  `docs/specs/pictures/dashboard-components-panel.png@a003683`, `docs/specs/pictures/dashboard-components-checks.png@4845862`,
  `docs/specs/pictures/dashboard-components-runs.png@e11cd43`, `docs/specs/pictures/dashboard-components-changes.png@f7579c3`,
  `docs/specs/pictures/dashboard-components-todo.png@7d72d34` (owner confirmed)
These six (today's dashboard, 1440x900, main v0.1.4-dev.86) are part 3's no-change baseline only. Look targets of
parts 4-6 and 10 (#404's, owner confirmed 01-12; on main with PR #204, then part 4's tests-first commit moves them into
the Targets line): `docs/specs/pictures/dashboard-plan-1.png@c827d42`, -2.png@705a3dc, -3.png@00c0220,
-4.png@cd9906f, -7.png@d51dfc6, -9.png@67970a5, -10.png@fa26ae1, -11.png@7d0757e, -12.png@bb9dfc8, -14.png@19cce32,
-15.png@604307e, -16.png@ebffa59. Shots: 1 board, 2 peek, 3 Edit dialog, 4 Inbox triage in the peek, 7 peek error,
9 image modal, 10 needs-you popover and 11 needs answer in the peek (both MOCK STATE), 12 Stop's confirm, 14 In
flight idle, 15 a check's lane rail and log open, 16 recent runs open.
Reuse: `html.js` `esc`/`icon`/`part`; `tokens.js` `TOKENS`, `rootCss` and `themeCss`; `stages.js`
`stageColour`/`stageGlyph`/`STAGE_MARKS`; `roles.js` `roleColour`/`tagColour`; `board-card.js` `cardContext`;
`board-truth.js` `prListed`; `run-rows.js` lane `marks`; `filters.js` `href`; the `SHEETS` list (part 2).

## Owner answers (01-12)

1. Styles: one `scripts/dashboard/assets/ui.css`, one block per component; `:root` generated from `tokens.js` at
   serve time (the palette in one place). The served sheets are emptied into it part by part and then deleted.
2. Markup: every `data-*` attribute stays (client JS and tests select on them). Class names may change per
   component; the tests that name a class change in the same part.
3. Near-copies converge: each family to at most 2 variants (for example id pill: `tag` or `round`).
4. No catalogue page or file. Looks are checked by screenshots of the real pages against the targets above, once
   per part that changes a look. (Re-spec: the targets are #404's mock shots, not today's dashboard.)
5. One unit test per component: every variant, hostile text (escaped), refused tone/stage/status outside the
   allowlist; plus one style check per component. (Re-spec: #404 Q2 retires CSS-value and class-name tests; the
   style check keeps only the token rules, Orchestrator choice 5.)
6. #404 (01-12): Q17, #406 builds pure code-structure parts before the mock and every look part after it, with the
   mock's values; item 6, #406 is built before the first project's switch.

## Audit at efe9883 (what changed since 095e9f1)

- Board sites (Decision 4): `board.js`, `board-*.js`, `band.js`, `goal.js`, `rail.js`, `after-merge.js`, `inbox.js`,
  `linked.js`, `lifecycle.js`, `panel*.js`, `edit-dialog.js`, `actions-panel.js`. The shell (`shell.js`, `topbar.js`:
  header, sidebar, nav pills, `+ Idea`, connection dot) is shared and may change on every page (#404 part 2 rewrites
  it). Shared helpers (`run-rows.js`, `board-cols.js` `HINTS`): the Board's call sites switch to the component; the
  helper's output for the other pages stays byte-equal. Other pages: `checks.js`, `changes-page.js`, `codex.js`,
  `lists.js`, `sweep.js` and the Runs / Run pages are not touched.
- New repeated elements: id pill 14 sites in 12 files (band.js:72, goal.js:64, rail.js:32/46, topbar.js:49,
  changes-page.js:26, checks.js:50, lanes.js:26 among them; `class="id"` and `class="id-pill"` both); rows rail-line,
  first-use-row, done-row, closed-row, flight-row, agent-row, need-row, last-run-line, change-row; folds 16 `<details>`
  in 9 files; dialogs 5; stage graphs the band's node graph and `parts-track`; pills over-limit, stale-pill,
  needs-pill, last-result, reason pill, `pr-green`.
- Inline `style=`: 25 sites in 8 files (band 3, board-card 7, board-cols 2, changes-page 2, lifecycle 2, linked 1,
  panel-head 3, run-rows 5).
- Duplicated helpers on main (re-checked 01-12): `checkOf` (board-card.js:76, panel-handoff.js:15), `pad` (html.js:74,
  panel-log.js:8), the GitHub PR URL (board-card.js:33, panel-handoff.js:13, panel-head.js:32, panel-log.js:23 without
  `encodeURIComponent`), `dayLabel` living in after-merge.js, `m:ss` lane times (band.js:18 `clock`,
  panel-handoff.js:26, run-rows.js:57); run-rows.js:13 `minutes` ("n min") is another format.
- `.lane` means a Checks row (look.css) and a board swimlane (board.css).

## Components (`scripts/dashboard/ui/`, pure functions: input object → HTML string)

Every text through `esc`; ids and other numbers through `esc(String(n))`; every href (also `filters.href()` output)
through `esc`. Stage, status and tone only through allowlists (an unknown value draws the neutral look, never
reaches markup). No inline `style=` except a value from an allowlist map (stage ink/soft, role colour). Each
component's root carries `data-ui="<family>"` and one `data-<param>` per variant (tests read these, never a class).

| Component | Replaces | Part | Mock anatomy (look file, shots) |
|---|---|---|---|
| `dot({ status, title })` | laneDot and prDot at Board sites, panel PR dot, changed-dot, band agent dot, nav dots (shell) | 4 | connection dot, changed dot (1) |
| `idPill({ id, stage, href, shape })` | the Board's id pills: band.js:72, goal.js:64, rail.js:32/46, board-card, panel-head, run pill; topbar.js:49 (shell) | 4 | `round`: coloured pill + stage glyph (1 cards, 2 peek head); `tag`: muted chip (1 In flight, 16 runs) |
| `prLink({ pr, repo, ci, check, short })` | prPill, linked prDot, panel PR chip, prLink, donePill, `pr-green` | 4 | PR chip with its dot on the status line (1) |
| `chip({ text, tone, icon, title, href })` | kind/tag/milestone/parent chips, `.pchip`, you/stale/kind badges, lane-cap | 5 | status chips: role, PR, risky, kind (1); "In progress" (1) |
| `pill({ text, status })` | red-lanes, hand-off, done, over-limit, stale, needs, last-result, reason; nav-count (shell) | 5 | "4 stale" (1), nav "new" and counts (1), "needs you" (10) |
| `button({ label, icon, kind, tone, small, href, data })` | `<a class="button">`, `<button>` variants, per-row size overrides | 5 | `+ Idea` primary, Stop red, Edit / Copy link (1, 2), triage bar (4), Retry (7, component only), Stop it / Keep running (12) |
| `fold({ summary, count, open, body })` | the `<details>` folds | 6 | chevron fold: In flight, Recent runs, history (1, 14, 16) |
| `menu({ summary, body, look })` | `<details>` menus and popovers | 6 | `pop`: needs-you popover (10); `menu`: Display, Hand-off, Plan |
| `section({ title, count, look, empty, actions, body })` | `.psec`, `section.card`, strips, rail-box, `rail.js` panel | 6 | `rule`: AGENTS 2, DETAILS (1, 2); `box`: In flight frame (1); calm empty line (14) |
| `row({ lead, text, sub, meta, actions, tone, look })` | the Board's row kinds: goal row (goal.js), band agent-row, flight-row, rail-line, first-use-row, done-row, closed-row, need-row, last-run-line | 7 | `two`: agent row 50 px, check head row (1, 12); `one`: run row 32 px (16), lane rail row 26 px (15) |
| `column({ stage, count, cards, empty })` + `gridOf` | board-cols.js columns, empty strips, stage tabs; the grid rule once | 9 | equal widths, min 200 px; empty stage a slim 78 px box: glyph, name, count (1, 14) |
| `stageGraph({ stages, at, times, look })` | lifecycle stepper, sub-story bar, `parts-track` | 9 | `stepper`: 9 steps, time under each reached step (2, 4, 11); `bar`: card sub-story bar with n/m (1) |
| `dialog({ title, body, buttons, width })` | the 5 dialogs (Idea, Edit, picture, confirm, shortcuts) | 10 | Edit 676 px (3), image modal title + Previous / Next / close (9) |
| `inlineForm({ fields, submit, cancel, hint })` | answer/triage boxes, panel answer box, note, step add, stage move, idea | 10 | answer box with `Ctrl Enter` and Answer (10, 11) |

Merged into other stories (re-spec 01-12): `card` (#385, part 8), `panel` (#404 part 3). Every component is adopted
on the Board only (`/`, its story panel and its dialogs; Decision 4).

The PR dot (part 4): card and panel use one rule. Known = the GitHub read's `ci` (prs.js) is success, failure or
pending: green, red, amber. Else the local check (`checkOf`): running = amber, red = red, passed = green, none =
faint. The dot's title names the source ("GitHub CI: failure", "Local check: running", "No check yet"). The same PR
shows the same colour on the card and in the panel. The hand-off card keeps showing the local check by name.

## Spec values

- dot and pill `status`: `STATUSES` in `ui/dot.js` (part 4): green, red, amber, faint, running, waiting, stopped,
  skipped, each with its glyph and colour from today's run-rows.js `marks`; `marks` and band.js `STATES` read it.
  Anything else: faint.
- chip `tone`: neutral (default), muted, faint, accent, you, green, red, amber, blue, violet, red-ink, `stage-<id>` for
  a known stage, `kind-<feature|fix|docs|other>`; tag tones from `tagColour`, role tones from `roleColour`. chip
  `icon`: an `ICON_NAMES` name (the mock's kind, route and role glyphs), else none.
- idPill `shape`: round (stage glyph inside, stage-coloured ring) | tag (square, muted, no glyph). button `kind`: plain |
  primary; `tone`: none | red (Stop); `small`: the rows' size (In flight, triage bar). fold: one look. menu `look`:
  menu | pop. section `look`: rule | box. row `look`: two | one. stageGraph `look`: stepper | bar.
  dialog `width`: the Edit 676 px or the modal's frame (9). "Variants" means layout or shape looks: no family has more
  than 2 of one parameter. `tone` and `status` are allowlisted colours, not variants.
- Compare list: for every element a part changes, take the mock's value (owner 01-12, #404), by token name
  (`tokens.js`); a mock value with no token adds a token first (part 2's rule); the part's PR lists the measured
  differences. The look file holds layout deltas only.
- Font-size and radius tokens: as part 2 built them (`--fs-1..13`, `--r-1..7`, `--radius`, `--r-pill`).
- `ui/` layout: one file per family (`ui/dot.js` … `ui/form.js`, under 260 lines each), `ui/index.js` re-exports
  them; each exports its allowlist (`STATUSES`, `TONES`, …) for its test.
- Sheets: component blocks in `ui.css`; page layout stays in the old sheets until #404 and #405 rewrite those pages.
  A part deletes the old rules its components replace (dead after adoption, part 1's dead-CSS definition).
- Tests: `test/dashboard-ui-<family>.test.js` (dot, id-pill, pr-link, chip, pill, button, fold, menu, section, row,
  column, stage-graph, dialog, form), `test/dashboard-html-helpers.test.js`, `test/dashboard-pr-dot.test.js`,
  `test/dashboard-board-rows.test.js`, `test/dashboard-board-columns.test.js`, `test/dashboard-dialogs.test.js`,
  `test/dashboard-other-pages.test.js`; all in lane `dashboard` (owns `scripts/dashboard/**`), in its command and files.

## Parts (one PR each, in order; build-in-parts; every page test green before the next)

1. Built. 2. Built.
Order: parts 4, 5 and 9 build their components and swap the card's sites in `board-card.js` with the smallest diff
(one call per site, no card redesign). #385 rebases on them and owns the card's look and keep-list rows 6, 7, 15, 51
and 68. Each keep-list row below has exactly one owning part.

3. **Kept: shared helpers into html.js** (pure structure, no look change). `checkOf(item, state)` returns the check
   or `null` (both callers already treat a missing one alike). `laneTime(seconds)` = `m:ss` (the three `m:ss`
   copies); run-rows.js `minutes` stays as it is. `githubPrUrl(repo, pr)` encodes `pr` and returns "" for a repo
   not `owner/name` or a pr not a positive integer; its 4 callers then draw plain text, as with no repo today (one
   is panel-log.js:23). `pad` (from html.js), `dayLabel` (moved from after-merge.js). The status map is part 4's.
   Target: the six #365 pictures stay equal. Keep-list: no row changes.
4. **Kept, retargeted: dot, idPill, prLink and the PR dot rule** (a behaviour change: its failing journey is in this
   part's tests-first commit). Adopted on the Board. Targets 1 (card pill, In flight `tag`, PR chip, changed
   dot, connection dot), 2 (peek head pill), 16 (run row `tag`). Keep-list rows 29, 48. Row 1's id copy is #404
   part 2.
5. **Kept, retargeted: chip, pill, button.** Adopted on the Board. Targets 1 (status chips, "4 stale", nav
   pills, `+ Idea`, Stop), 4 (triage bar), 10 (needs-you pill), 12 (Stop it / Keep running). The Retry button
   (target 7) is built and tested as a component only: the error state is #404 part 4. Keep-list row 27.
6. **Kept, retargeted: fold, menu, section.** Adopted at the Board's `<details>`, popover and section sites; their
   remembered fold state stays as today (row 3's In flight / After-merge memory is #404 part 2). Targets 1 (In flight
   frame and fold, AGENTS / RUNNING CHECKS sections), 2 (peek DETAILS sections), 10 (needs popover), 14 (calm empty
   line), 16 (Recent runs open). Keep-list rows 3, 14, 46, 49, 50, 72.
7. **Kept, retargeted (owner 01-12, must before the switch): row, `.lane` split.** `row` replaces the Board's row kinds
   with the mock's two row looks; the board swimlane becomes `.swimlane` (the Checks page keeps `.lane`, untouched).
   Targets 1 (agent rows, check head row, goal row), 12 (check row with its confirm), 15 (lane rail rows), 16 (run
   rows). Keep-list rows 10, 12, 13, 22, 69, 70 (the Done and closed rows). #404 part 2 regroups them with `row`.
8. **Merged into #385: card.** #385 rewrites the card to target 1 before the switch (same files, `board-card.js`); a
   second card build here would restyle toward the old card.
9. **Kept, retargeted (owner 01-12, must before the switch): column + grid, stageGraph.** One stage row of equal columns
   (min 200 px), an empty stage as the slim 78 px box, the Inbox stale count on its head, the grid rule once (the
   client reads it from a data attribute); the stepper in the story panel, the sub-story bar and parts track as `bar`.
   Targets 1 (columns, slim stages, sub-story bar), 2, 4 and 11 (stepper), 14. Keep-list rows 1, 2, 23, 47 (the
   columns and their folds only). The band node graph drops: the look file allows no per-job pipelines in In flight
   (row 10's job rows, part 7; the owner saw it in shot 14, 01-12).
10. **Kept, narrowed: dialog, inlineForm.** Adopted on the Idea dialog, the picture dialog (to target 9's frame), the
   Stop and Decline confirms, the shortcuts sheet, the answer, note, step-add, sub-story add / link and stage-move
   forms. Targets 3 (Edit frame: 676 px, Cancel left, `Ctrl Enter` and Save right), 9, 10 and 11 (answer box).
   Keep-list rows 8, 9, 11, 28, 33, 39-45 (row 38, the Edit fields, is #292). The panel shell merges into #404 part 3; deleting the old
   sheets moves to the story that rewrites the last page using them (#405).

## Test plan

Failing first, per part, in the part's first commit (`Tests first: #406 part <n> …`). Tests assert `data-ui`,
`data-<param>`, `data-*` hooks and visible text; never a class name, an inline style string or a CSS value (#404 Q2).
- Part 3, `test/dashboard-html-helpers.test.js`: `githubPrUrl` builds the URL for `owner/name` and a number, gives ""
  for a repo or pr with `/`, `"` or `javascript:`, and its callers then draw plain text; `checkOf` finds by story
  then by branch and gives `null` when none; `laneTime(0)`, `(65)`, `(3600)`; `pad` and `dayLabel` on fixed inputs,
  an invalid date gives ""; a source scan finds `githubPrUrl`, `checkOf`, `laneTime`, `pad`, `dayLabel` each defined
  once under `scripts/dashboard` (in html.js) and no `https://github.com/${` template outside it. Page tests unchanged.
- Standing, every part from 4 (`test/dashboard-other-pages.test.js`, written in part 4's tests-first commit): on one
  fixture, the `<main>` HTML of Checks, Runs, a Run, Changes, Codex, To-do and Sweep equals its saved copy (one
  assert per page; the shell is left out).
- Parts 4, 5, 6, 7, 9, 10, one file per family: every variant shows in its `data-<param>`; a `<script>`/quote title and
  text escaped; a hostile id (`1"><x`) and href (`javascript:` and a quote) escaped; an unknown stage, status, tone,
  icon or shape draws the neutral look with the hostile value nowhere in the HTML; `fold` `open` sets the attribute;
  `section` with no body draws its `empty` line; `dialog` has `role="dialog"`, a labelled title and a close button;
  `inlineForm` fields carry labels and the submit names its key hint; `row` draws `sub` only in `two` and its
  actions keep their `data-*`; `column` with no cards draws the slim box with name and count, `gridOf` gives one
  width rule for any count of non-empty stages; `stageGraph` marks the reached steps and `at`, a hostile time is
  escaped, an unknown stage is not drawn; `button` draws the Retry variant (target 7) with its label and `data-*`.
- Part 10 journey (`test/dashboard-dialogs.test.js`, client in a `vm` context as in dashboard-part2): Esc closes each
  dialog and returns focus; Ctrl Enter submits each form; a live swap while a field holds typed text keeps it (rows
  28, 44, 63, `data-dirty`); Stop's confirm keeps `data-stop-send` / `data-stop-cancel` (row 11); the Inbox actions
  and the Decline confirm still move the story (row 9); the In flight fold state survives a swap (row 3, part 6's
  test, in this file). The PR names each row's owner.
- Part 7 journey (`test/dashboard-board-rows.test.js`): the Board's In flight rows, the check's Stop and its
  confirm, On hold, Waiting first use and Done rows keep their `data-*` actions working (rows 10, 12, 13, 22, 69,
  70); the Checks page keeps its `.lane` HTML (the standing check).
- Part 9 journey (`test/dashboard-board-columns.test.js`): every stage draws one column; empty stages draw the slim
  box; `?col=` links and the Inbox stale count stay (rows 1, 2, 23); the story panel's stepper shows the times of
  reached steps (row 47); a story with parts shows its bar with n/m on its card (the site swap; row 15 is #385's).
- Part 4, `test/dashboard-pr-dot.test.js` (journey, server on port 0 in a temp project): one PR with GitHub `ci`
  failure and a green local check, then one with no `ci` and a running local check: the card (drawn through
  `drawCard`) and the panel show dots with the same `data-status` and title. Not in a `board-redesign*` file.
- `test/dashboard-ui-styles.test.js`: keeps no literal colour outside `:root`, every `var(--x)` a TOKENS name, no
  `@media (max-width:` under 1099 px, every file in `SHEETS` under 260 lines; it gains no per-component block check.
- Each part's adoption: the page tests that name a replaced class move to `data-ui` in the same part (named in the PR);
  `test/helpers/cascade.js`, `board-truth.js`, `board3.js` follow.
- No test reads another page's markup except the standing check (Decision 4).
- Pictures (parts 4-7, 9, 10): the Board, a story panel, an Inbox story, the needs popover and the Idea dialog shot at
  1440x900; shots 10 and 11 (MOCK STATE) with a fixture story that has a question, said as "mock state" in the PR; each named element cropped beside the same element of its target, measured (height, padding, radius,
  colour by token); each difference fixed or named. #404 part 2's picture diff does not exist yet.

## Orchestrator choices (re-spec 01-12)

1. Part 8 (card) merges into #385 (same `board-card.js`, same target); the panel shell into #404 part 3. Parts 7 and
   9 stay here (owner 01-12). #404 parts 2-3 reuse `row`, `column`, `stageGraph`, `section`, `inlineForm` and
   `idPill`: PR #204's `dashboard-plan-build.md` Touches needs a line saying so. That file is not on this branch:
   the coordinator adds the step on #404.
2. Components take the mock's values now on the Board's current layout; it mixes old and new until #404 part 2;
   accepted (#404 Q17: look parts build after the mock, with its values).
3. Old sheet deletion leaves #406: page layout CSS lives until #404 and #405 rewrite those pages; each #406 part
   deletes only the rules its components make dead.
4. Part 3 may start now; parts 4-10 wait for PR #204 (#404's spec and pictures) on main, since the Targets line
   check needs the pictures there. Until then the Targets line keeps the six #365 pictures.
5. Tests read `data-ui` and `data-<param>`, not classes; the style test keeps only its token and limit rules (#404
   Q2). A component test file is not a "CSS test" #404 retires.
6. dialog before #292's build: #292's Edit dialog uses `dialog()` (one modal shell); if #292 lands first, part 10
   moves it onto `dialog()` with its tests unchanged.
7. `dot`'s connection dot and its "speaks only when lost" words are #404 part 2; part 4 only draws the dot.

## Not in scope

The other pages (Checks, Runs, Run, Changes, Codex, To-do, Sweep: #405 keeps or drops them); #404's layout changes
beyond parts 7 and 9; the card (#385); the Edit dialog's fields (#292); page extensions getting the
components; any new page, feature or state (the peek's error state and Retry's site are #404 part 4); mobile (desktop 1440 px only, owner 30-11).

## Touches

`scripts/dashboard/**` (`ui/` new, `html.js`, the page builders, assets), `test/dashboard-ui-*.test.js`,
the six other new test files (Spec values, Tests), the page tests that name a replaced class,
`test/helpers/cascade.js`, `board-truth.js`, `board3.js`, lane `dashboard` in `trickster.config.json`,
`docs/specs/trickster.md` `## Status` (net 0), README if a page looks different. Files under 260 lines; no
dependency; no build step.

## First real run

After each part that changes a look (4-7, 9, 10), from the tag through Claude Code: `trickster dashboard --restart`,
the Board, a story panel, an Inbox story and the needs popover in the browser at 1440x900, the crops against the
targets; the owner's Look on parts 4, 5, 9 and 10. Part 3: the six #365 pictures re-shot and equal.

## Decisions (owner 01-12)

1. Two sheets: `ui.css` (components) and `ui-pages.css` (page layout). Re-spec: `ui-pages.css` is filled by #404 and
   #405 when they rewrite a page, not by #406.
2. Tokens are added so the accepted look stays exact; no literal is snapped to a nearby token.
3. Families split to keep at most 2 variants: fold plus a `menu` component menu|pop; section rule|box.
4. Board only (owner 01-12): parts 4-10 change the Board (`/`, its story panel and dialogs) and nothing else. The
   other pages stay untouched; the owner is not sure they are needed, and #405 decides keep or drop.
5. Parts 7 and 9 stay in #406 as musts before the first project's switch (owner 01-12), retargeted to #404's shots.

## Status
Spec agreed (owner answers 01-12). Parts 1 and 2 built (#365). Re-spec 01-12 (#406 step 1) to #404's direction: parts
3-7, 9 and 10 kept (Board only), 8 merged into #385; spec review round 1 fixed. Part 3 built: githubPrUrl, checkOf, laneTime, pad, dayLabel live once in html.js (test/dashboard-html-helpers.test.js).
Part 4 implemented: dot, idPill and prLink share the Board's CI-first/local-fallback PR rule; other-page HTML stays equal. Legacy PR-dot assertions follow the data-ui choice (5). Part 5 built: chip, pill and button on the Board; tests first: 728fbf4.
Part 6 built: fold, menu and section on the Board; tests first: ef46e8a.
Part 7 built: row on the Board, the swimlane is .swimlane; tests first: 920e468e (its two files are in test/dashboard/).
Part 10 built: dialog and inlineForm on the Board (the Stop and Decline confirms stay inline, keep-list row 11); tests first: d1b9a60. Part 8 built (#483): the Board's one card to target 1; tests first: eb9bb99cc. Part 9 built: column + gridOf and stageGraph on the Board (Tests has its own column since #680; the card's sub-story bar came with #483); tests first: 297bcea3.

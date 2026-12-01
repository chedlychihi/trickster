# Dashboard components: one set of reusable parts before any new dashboard part (#365, parts 3-10: #406)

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
-16.png@ebffa59. Shots: 1 board, 2 peek, 3 Edit dialog, 4 Inbox triage in the peek, 7 peek error, 9 image modal,
10 needs-you popover and 11 needs answer in the peek (both MOCK STATE), 12 Stop's confirm, 14 In flight idle, 16
recent runs open.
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

- Files: 56 in `scripts/dashboard/` (+1,315 lines). New builders `band.js`, `board-cols.js`, `goal.js`, `rail.js`,
  `topbar.js`, `board-truth.js` (no markup), `changes-page.js`, `self-update.js` (no markup); client
  `assets/board-drawer.js`, `assets/board-peek.js`.
- New repeated elements: id pill 14 sites in 12 files (band.js:72, goal.js:64, rail.js:32/46, topbar.js:49,
  changes-page.js:26, checks.js:50, lanes.js:26 among them; `class="id"` and `class="id-pill"` both); rows rail-line,
  first-use-row, done-row, closed-row, flight-row, agent-row, need-row, last-run-line, change-row; folds 16 `<details>`
  in 9 files; dialogs 5; stage graphs the band's node graph and `parts-track`; pills over-limit, stale-pill,
  needs-pill, last-result, reason pill, `pr-green`.
- Inline `style=`: 25 sites in 8 files (band 3, board-card 7, board-cols 2, changes-page 2, lifecycle 2, linked 1,
  panel-head 3, run-rows 5).
- Duplicated helpers on main (re-checked 01-12): `checkOf` (board-card.js:76, panel-handoff.js:15), `pad` (html.js:74,
  panel-log.js:8), the GitHub PR URL (board-card.js:33, panel-handoff.js:13, panel-head.js:32), `dayLabel` living in
  after-merge.js, lane time formats (band.js:18, panel-handoff.js:26, run-rows.js).
- `.lane` means a Checks row (look.css) and a board swimlane (board.css).

## Components (`scripts/dashboard/ui/`, pure functions: input object → HTML string)

Every text through `esc`; ids and other numbers through `esc(String(n))`; every href (also `filters.href()` output)
through `esc`. Stage, status and tone only through allowlists (an unknown value draws the neutral look, never
reaches markup). No inline `style=` except a value from an allowlist map (stage ink/soft, role colour). Each
component's root carries `data-ui="<family>"` and one `data-<param>` per variant (tests read these, never a class).

| Component | Replaces | Part | Mock anatomy (look file, shots) |
|---|---|---|---|
| `dot({ status, title })` | laneDot, prDot, panel PR dot, changed-dot, nav dots, band agent dot | 4 | connection dot, changed dot (1) |
| `idPill({ id, stage, href, shape })` | the 14 id pill sites | 4 | `round`: coloured pill + stage glyph (1 cards, 2 peek head); `tag`: muted chip (1 In flight, 16 runs) |
| `prLink({ pr, repo, ci, check, short })` | prPill, linked prDot, panel PR chip, prLink, donePill, `pr-green` | 4 | PR chip with its dot on the status line (1) |
| `chip({ text, tone, icon, title, href })` | kind/tag/milestone/parent chips, `.pchip`, you/stale/kind badges, lane-cap | 5 | status chips: role, PR, risky, kind (1); "In progress" (1) |
| `pill({ text, status })` | checks, red-lanes, hand-off, run-status, done, nav-count, over-limit, stale, needs, last-result, reason | 5 | "4 stale" (1), nav "new" and counts (1), "needs you" (10) |
| `button({ label, icon, kind, tone, small, href, data })` | `<a class="button">`, `<button>` variants, per-row size overrides | 5 | `+ Idea` primary, Stop red, Edit / Copy link (1, 2), triage bar (4), Retry (7), Stop it / Keep running (12) |
| `fold({ summary, count, open, body })` | the `<details>` folds | 6 | chevron fold: In flight, Recent runs, history (1, 14, 16) |
| `menu({ summary, body, look })` | `<details>` menus and popovers | 6 | `pop`: needs-you popover (10); `menu`: Display, Hand-off, Plan |
| `section({ title, count, look, empty, actions, body })` | `.psec`, `section.card`, strips, rail-box, `rail.js` panel | 6 | `rule`: AGENTS 2, DETAILS (1, 2); `box`: In flight frame (1); calm empty line (14) |
| `dialog({ title, body, buttons, width })` | the 5 dialogs (Idea, Edit, picture, confirm, shortcuts) | 10 | Edit 676 px (3), image modal title + Previous / Next / close (9) |
| `inlineForm({ fields, submit, cancel, hint })` | answer/triage boxes, panel answer box, note, step add, stage move, idea | 10 | answer box with `Ctrl Enter` and Answer (10, 11) |

Merged into other stories (re-spec 01-12): `row` (#404 part 2), `card` (#385), `column` + grid and `stageGraph`
(#404 parts 2-3), `panel` (#404 part 3). Parts 7-9 below.

The PR dot (part 4): card and panel use one rule. Known = the GitHub read's `ci` (prs.js) is success, failure or
pending: green, red, amber. Else the local check (`checkOf`): running = amber, red = red, passed = green, none =
faint. The dot's title names the source ("GitHub CI: failure", "Local check: running", "No check yet"). The same PR
shows the same colour on the card and in the panel. The hand-off card keeps showing the local check by name.

## Spec values

- dot and pill `status`: green, red, amber, faint, running, waiting, stopped, skipped (one map; the run-rows.js marks
  give the glyphs). Anything else: faint.
- chip `tone`: neutral (default), muted, faint, accent, you, green, red, amber, blue, violet, red-ink, `stage-<id>` for
  a known stage, `kind-<feature|fix|docs|other>`; tag tones from `tagColour`, role tones from `roleColour`. chip
  `icon`: an `ICON_NAMES` name (the mock's kind, route and role glyphs), else none.
- idPill `shape`: round (stage glyph inside, stage-coloured ring) | tag (square, muted, no glyph). button `kind`: plain |
  primary; `tone`: none | red (Stop); `small`: the rows' size (In flight, triage bar). fold: one look. menu `look`:
  menu | pop. section `look`: rule | box. dialog `width`: the Edit 676 px or the modal's frame (9). No family has more
  than 2 variants of one parameter.
- Values: from the mock's CSS for that element, by token name (`tokens.js`); a mock value with no token adds a token
  first (part 2's rule). The look file holds layout deltas only.
- Font-size and radius tokens: as part 2 built them (`--fs-1..13`, `--r-1..7`, `--radius`, `--r-pill`).
- `ui/` layout: one file per family (`ui/dot.js` … `ui/form.js`, under 260 lines each), `ui/index.js` re-exports
  them; each exports its allowlist (`STATUSES`, `TONES`, …) for its test.
- Sheets: component blocks in `ui.css`; page layout stays in the old sheets until #404 and #405 rewrite those pages.
  A part deletes the old rules its components replace (dead after adoption, part 1's dead-CSS definition).
- Tests: `test/dashboard-ui-<family>.test.js` (dot, id-pill, pr-link, chip, pill, button, fold, menu, section, dialog,
  form), `test/dashboard-html-helpers.test.js`, `test/dashboard-pr-dot.test.js`; all in lane `dashboard`
  (`trickster.config.json`, owns `scripts/dashboard/**`), added to its command and paths.

## Parts (one PR each, in order; build-in-parts; every page test green before the next)

1. Built. 2. Built.
3. **Kept: shared helpers into html.js** (pure structure, no look change). One `githubPrUrl(repo, pr)`, one `checkOf`,
   one `laneTime`, one status map, `pad`, `dayLabel` (moved from after-merge.js); every duplicate site above calls it.
   Target: the six #365 pictures stay equal. Keep-list: no row changes.
4. **Kept, retargeted: dot, idPill, prLink and the PR dot rule** (a behaviour change: its failing journey is in this
   part's tests-first commit). Adopted at every current site. Targets 1 (card pill, In flight `tag`, PR chip, changed
   dot, connection dot), 2 (peek head pill), 16 (run row `tag`). Keep-list rows 6, 10, 15, 29, 48, 51. Row 1's id
   copy is not here (#404 part 2).
5. **Kept, retargeted: chip, pill, button.** Adopted at every current site. Targets 1 (status chips, "4 stale", nav
   pills, `+ Idea`, Stop), 4 (triage bar), 7 (Retry, Copy link), 10 (needs-you pill), 12 (Stop it / Keep running).
   Keep-list rows 9, 11, 23, 27, 28 (their buttons and pills only; their placement is #404 part 2).
6. **Kept, retargeted: fold, menu, section.** Adopted at every current `<details>`, popover and section site; their
   remembered fold state stays as today (row 3's In flight / After-merge memory is #404 part 2). Targets 1 (In flight
   frame and fold, AGENTS / RUNNING CHECKS sections), 2 (peek DETAILS sections), 10 (needs popover), 14 (calm empty
   line), 16 (Recent runs open). Keep-list rows 3, 8, 12, 13, 14, 46, 49, 50, 72.
7. **Merged into #404 part 2: row, `.lane` split.** Most row kinds (band agent-row, flight-row, rail-line, need-row,
   last-run-line) and the board swimlanes are removed by #404 part 2; a row built now restyles rows that go.
8. **Merged into #385: card.** #385 rewrites the card to target 1 before the switch (same files, `board-card.js`); a
   second card build here would restyle toward the old card.
9. **Merged into #404 parts 2-3: column + grid, stageGraph.** Equal columns and slim empty stages are #404 part 2's
   layout, the stepper is part 3's peek; the band node graph is dropped (look file: no per-job pipelines).
10. **Kept, narrowed: dialog, inlineForm.** Adopted on the Idea dialog, the picture dialog (to target 9's frame), the
   Stop and Decline confirms, the shortcuts sheet, the answer, note, step-add and stage-move forms. Targets 3 (Edit
   frame: 676 px, Cancel left, `Ctrl Enter` and Save right), 9, 10 and 11 (answer box). Keep-list rows 8, 28, 33,
   39, 40, 41, 42, 44, 45; row 38's Edit fields are #292. The panel shell merges into #404 part 3; deleting the old
   sheets moves to the story that rewrites the last page using them (#405).

## Test plan

Failing first, per part, in the part's first commit (`Tests first: #406 part <n> …`). Tests assert `data-ui`,
`data-<param>`, `data-*` hooks and visible text; never a class name, an inline style string or a CSS value (#404 Q2).
- Part 3, `test/dashboard-html-helpers.test.js`: `githubPrUrl` builds the URL for `owner/name` and a number, refuses a
  repo or pr with `/`, `"` or `javascript:` (empty string); `checkOf` finds by story then by branch, as both old
  copies did on one fixture; `laneTime` and `pad` and `dayLabel` on fixed inputs, an invalid date gives ""; the
  status map sends an unknown status to faint; each helper name is defined once under `scripts/dashboard` (a source
  scan). Existing page tests unchanged.
- Parts 4, 5, 6, 10, one file per family: every variant shows in its `data-<param>`; a `<script>`/quote title and
  text escaped; a hostile id (`1"><x`) and href (`javascript:` and a quote) escaped; an unknown stage, status, tone,
  icon or shape draws the neutral look with the hostile value nowhere in the HTML; `fold` `open` sets the attribute;
  `section` with no body draws its `empty` line; `dialog` has `role="dialog"`, a labelled title and a close button;
  `inlineForm` fields carry labels and the submit names its key hint.
- Part 4, `test/dashboard-pr-dot.test.js` (journey, server on port 0 in a temp project): one PR with GitHub `ci`
  failure and a green local check, then one with no `ci` and a running local check: card dot and panel dot have the
  same `data-status` and title. Not in a `board-redesign*` file (#404 part 2 rewrites those).
- `test/dashboard-ui-styles.test.js`: keeps no literal colour outside `:root`, every `var(--x)` a TOKENS name, no
  `@media (max-width:` under 1099 px, every file in `SHEETS` under 260 lines; it gains no per-component block check.
- Each part's adoption: the page tests that name a replaced class move to `data-ui` in the same part (named in the PR);
  `test/helpers/cascade.js`, `board-truth.js`, `board3.js` follow.
- Pictures (parts 4, 5, 6, 10): the Board, a story panel, an Inbox story, the needs popover and the Idea dialog shot at
  1440x900; each named element cropped beside the same element of its target, measured (height, padding, radius,
  colour by token); each difference fixed or named. #404 part 2's picture diff does not exist yet.

## Orchestrator choices (re-spec 01-12)

1. Parts 7, 8, 9 and the panel merge into #404 parts 2-3 and #385: those screens are rewritten there; building them
   now would restyle toward the old board, and two stories would share `board-card.js`.
2. Atoms adopt the mock's values now on the current layouts. The board mixes new atoms with the old layout until #404
   part 2; accepted (#404 Q17: look parts build after the mock, with its values).
3. Old sheet deletion leaves #406: page layout CSS lives until #404 and #405 rewrite those pages; each #406 part
   deletes only the rules its components make dead.
4. Part 3 may start now; parts 4-10 wait for PR #204 (#404's spec and pictures) on main, since the Targets line
   check needs the pictures there. Until then the Targets line keeps the six #365 pictures.
5. Tests read `data-ui` and `data-<param>`, not classes; the style test keeps only its token and limit rules (#404
   Q2). A component test file is not a "CSS test" #404 retires.
6. dialog before #292's build: #292's Edit dialog uses `dialog()` (one modal shell); if #292 lands first, part 10
   moves it onto `dialog()` with its tests unchanged.
7. `dot`'s connection dot and its "speaks only when lost" words are #404 part 2; part 4 only draws the dot.

## Taste choice (owner)

- The other pages (Checks, Runs, Run, Changes, Codex, To-do, Sweep) take the mock's atoms in parts 4-6 too, or keep
  today's atoms until #405. Recommended: take them (one look per atom; #405 then changes only layout).

## Not in scope

Page layouts (#404 parts 2-4, #405); the card (#385); the Edit dialog's fields (#292); page extensions getting the
components; any new page or feature; mobile (desktop 1440 px only, owner 30-11).

## Touches

`scripts/dashboard/**` (`ui/` new, `html.js`, the page builders, assets), `test/dashboard-ui-*.test.js`,
`test/dashboard-html-helpers.test.js`, `test/dashboard-pr-dot.test.js`, the page tests that name a replaced class,
`test/helpers/cascade.js`, `board-truth.js`, `board3.js`, lane `dashboard` in `trickster.config.json`,
`docs/specs/trickster.md` `## Status` (net 0), README if a page looks different. Files under 260 lines; no
dependency; no build step.

## First real run

After each part that changes a look (4, 5, 6, 10), from the tag through Claude Code: `trickster dashboard --restart`,
the Board, a story panel, an Inbox story and the needs popover in the browser at 1440x900, the crops against the
targets; the owner's Look on parts 4, 5 and 10. Part 3: the six #365 pictures re-shot and equal.

## Decisions (owner 01-12)

1. Two sheets: `ui.css` (components) and `ui-pages.css` (page layout). Re-spec: `ui-pages.css` is filled by #404 and
   #405 when they rewrite a page, not by #406.
2. Tokens are added so the accepted look stays exact; no literal is snapped to a nearby token.
3. Families split to keep at most 2 variants: fold plus a `menu` component menu|pop; section rule|box.

## Status

Spec agreed (owner answers 01-12). Parts 1 and 2 built (#365). Re-spec 01-12 (#406 step 1) to #404's direction: parts
3-6 and 10 kept, 7-9 merged; no tests and no code yet. Next: PR #204 on main, then part 3's tests first.

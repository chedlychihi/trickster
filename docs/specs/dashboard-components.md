# Dashboard components: one set of reusable parts before any new dashboard part (#365)

Feature (refactor). Owner 30-11: every dashboard change is rebuilt many times because elements are copied, not
reused. The read-only audit (01-12, at 095e9f1) was redone against main efe9883 for the file list, the repeated
elements and the styles (section "Audit at efe9883"). All page tests are page-level; none tests a component.

Targets: `docs/specs/pictures/dashboard-components-board.png@406b745`,
  `docs/specs/pictures/dashboard-components-panel.png@a003683`, `docs/specs/pictures/dashboard-components-checks.png@4845862`,
  `docs/specs/pictures/dashboard-components-runs.png@e11cd43`, `docs/specs/pictures/dashboard-components-changes.png@f7579c3`,
  `docs/specs/pictures/dashboard-components-todo.png@7d72d34` (owner confirmed)
The targets are the current dashboard (owner 01-12: shots of /, /story/365, /checks, /runs, /changes, /todo at
1440x900 from main v0.1.4-dev.86); every part keeps this look. Look changes come later with the ux-reviewer.
Reuse: `html.js` `esc`/`icon`/`part`; `tokens.js` `TOKENS` and `themeCss` (already inlined by shell.js:66-70 as
`<style data-theme>`); `stages.js` `stageColour`/`stageGlyph`/`STAGE_MARKS`; `roles.js` `roleColour`/`tagColour`;
`board-card.js` `cardContext`; `board-truth.js` `prListed`; `run-rows.js` lane `marks`; `filters.js` `href`.

## Owner answers (01-12)

1. Styles: one `scripts/dashboard/assets/ui.css`, one block per component; `:root` generated from `tokens.js` at
   serve time (the palette in one place). The served sheets are emptied into it part by part and then deleted.
2. Markup: every `data-*` attribute stays (client JS and tests select on them). Class names may change per
   component; the tests that name a class change in the same part.
3. Near-copies converge: each family to at most 2 variants (for example id pill: `tag` or `round`).
4. No catalogue page or file. Looks are checked by screenshots of the real pages against the targets above, once
   per part that changes a look.
5. One unit test per component: every variant, hostile text (escaped), refused tone/stage/status outside the
   allowlist; plus one style check per component (its block exists in ui.css, no literal colours). Page tests keep
   the journeys.

## Audit at efe9883 (what changed since 095e9f1)

- Files: 56 in `scripts/dashboard/` (+1,315 lines). New builders `band.js` (In flight band), `board-cols.js` (Flat
  columns, empty strips, stage tabs), `goal.js` (goal block, rail boxes, parts track), `rail.js` (Waiting first use,
  Done panel; its own `panel()` is a foldable section), `topbar.js` (header zones, needs popover, last-run line),
  `board-truth.js` (rules, no markup), `changes-page.js` (What changed), `self-update.js` (no markup); client
  `assets/board-drawer.js`, `assets/board-peek.js`.
- Served sheets (shell.js:70 order, server.js:26): look.css 95, board.css 216, board-truth.css 87, panel.css 99 = 497
  lines. `:root` only in look.css:3.
- New repeated elements: id pill now 14 sites in 12 files (adds band.js:72, goal.js:64, rail.js:32/46, topbar.js:49,
  changes-page.js:26, checks.js:50, lanes.js:26; `class="id"` and `class="id-pill"` both); rows add rail-line,
  first-use-row, done-row, closed-row, flight-row, agent-row (band), need-row, last-run-line, change-row; strips and
  sections add goal-block, rail-box, inflight, the `rail.js` panel, empty-strip; folds 16 `<details>` in 9 files
  (band console and inflight, needs-menu); dialogs 5 (the agents dialog is gone); stage graphs add the band's node
  graph and `parts-track`; pills add over-limit, stale-pill, needs-pill, last-result, reason pill, `pr-green`.
- Inline `style=`: 25 sites in 8 files (band 3, board-card 7, board-cols 2, changes-page 2, lifecycle 2, linked 1,
  panel-head 3, run-rows 5).
- Font sizes: 13 literal values; only 11/12/13/16 px (105 uses) match a new token; 8, 10, 10.5, 11.5, 12.5, 14, 14.5,
  15, 18 px (33 uses) do not. Radii: 11 values; 4/6/8/999 px (62 uses) match.
- Media blocks: 640 px look.css:84 and board.css:215, 900 px board.css:82 (phone, go); 1099 px board.css:207 and
  board-truth.css:60/69/72 (stage tabs of a narrow desktop window, stay); reduced motion board.css:216 (stays).
- Dead code still there: `todayPage` (lists.js:33), `runningRows` (running.js:18), lifecycle `pipeline`/`chips`/
  `stepGroups` (lifecycle.js:41/49/61).
- Tests reading sheets by name: test/helpers/cascade.js:8 (look+board), board-redesign-client.test.js,
  board-redesign-routes.test.js, board-scroll.test.js, dashboard-colour-pass, dashboard-part1, dashboard-part3-rules,
  phase6-dashboard, journeys/story, target-compare, audit-smells; helpers test/helpers/board-truth.js and board3.js.
- `.lane` means a Checks row (look.css) and a swimlane (board.css).

## Components (`scripts/dashboard/ui/`, pure functions: input object → HTML string)

Every text through `esc`; ids and other numbers through `esc(String(n))`; every href (also `filters.href()` output)
through `esc`. Stage, status and tone only through allowlists (an unknown value draws the neutral look, never
reaches markup). No inline `style=` except a value from an allowlist map (stage ink/soft, role colour, grid width).

| Component | Replaces |
|---|---|
| tokens (one source; adds the font-size and radius tokens of Spec values) | look.css :root copy, stage hexes |
| `dot({ status, title })` | laneDot, prDot, panel PR dot, changed-dot, nav dots, avatar-dot, band agent dot |
| `idPill({ id, stage, href, shape, glyph })` | the 14 id pill sites |
| `prLink({ pr, repo, ci, check, short })` + `githubPrUrl` | prPill, linked prDot, panel PR chip, prLink, donePill, decorate's PR, `pr-green` |
| `chip({ text, tone, title, href })` | kind/tag/milestone/parent chips, `.pchip`, you/stale/kind badges, lane-cap |
| `pill({ text, status })` | checks pill, red-lanes pill, hand-off pill, run-status, done-pr/count, nav-count, over-limit, stale, needs, last-result, reason |
| `button({ label, icon, kind, href, data })` | `<a class="button">` and `<button>` variants, per-row size overrides |
| `fold({ summary, open, body, look })` | the `<details>` folds (look plain or box) |
| `menu({ summary, body, look })` | the `<details>` menus and popovers (look menu or pop: Display, Hand-off, Plan, needs popover) |
| `section({ title, count, look, tone, actions, body, empty })` | `.psec`, `section.card`, strips (box plus a tone), goal-block, rail-box, inflight, `rail.js` panel |
| `row({ lead, text, meta, actions, tone, href })` | the row kinds (audit 14 + 9 new) |
| `card({ item, context, variant })` + `cardMeta` | drawCard, mainCard (story plus its bar), doneCard |
| `column({ stage, cards, folded })` + `gridOf` | columns, empty strips, lane cells, After merge lane; the grid rule once (the client reads it from a data attribute) |
| `stageGraph({ stages, at, look })` | stepper, head pipeline (bar), sub-story bar, parts track, band node graph |
| `panel`, `dialog({ title, body, buttons })` | story panel shell, the 5 dialogs |
| `inlineForm({ fields, submit, cancel })` | answer/triage boxes, panel answer box, note, step add, stage move, idea |

The PR dot (story step 4): card and panel use one rule. Known = the GitHub read's `ci` (prs.js) is success, failure
or pending: green, red, amber. Else the local check (`checkOf`): running = amber, red = red, passed = green, none =
faint. The dot's title names the source ("GitHub CI: failure", "Local check: running", "No check yet"). The same PR
shows the same colour on the card and in the panel in both cases. The hand-off card keeps showing the local check
by name.

## Spec values

- dot and pill `status`: green, red, amber, faint, running, waiting, stopped, skipped (one map; the run-rows.js marks
  give the glyphs). Anything else: faint.
- chip `tone`: neutral (default), muted, faint, accent, you, green, red, amber, blue, violet, red-ink, `stage-<id>` for
  a known stage, `kind-<feature|fix|docs|other>`; tag tones come from `tagColour`, role tones from `roleColour`.
- idPill `shape`: tag (square, today's look.css) | round (`.run-pill`, panel head). `glyph`: stage | none.
- button `kind`: plain | primary. fold `look`: plain | box. menu `look`: menu | pop. section `look`: rule | box (a
  strip is box plus a `tone` from the chip tones). card `variant`: story | done (the main card is story plus its
  bar). stageGraph `look`: stepper | bar (the head pipeline is bar). No family has more than 2 variants.
- Tokens so the accepted #342 look stays exact (no snapping): font sizes `--fs-1..13` = 8, 10, 10.5, 11, 11.5, 12,
  12.5, 13, 14, 14.5, 15, 16, 18 px; radii `--r-1..7` = 2, 3, 4, 5, 6, 7, 8 px, `--radius` 10 px (as today),
  `--r-pill` 999 px; `0` and `50%` stay literal. A new size or radius adds a token first.
- card `context`: the object `cardContext(state)` returns (board-card.js:12: state, repo, estimates, cards).
- `ui/` layout: one file per family (`ui/dot.js` … `ui/form.js`, under 260 lines each), `ui/index.js` re-exports
  them; each component exports its allowlist (`STATUSES`, `TONES`, …) for its test and the style check.
- `:root`: `tokens.js` gets `rootCss(theme)` = `:root{` every TOKENS entry and the new fs/r tokens `}` then the
  `themeCss(theme)` overrides; shell.js always inlines it in its `<style data-theme>` (no new served route).
- Two sheets: `ui.css` (the components) and `ui-pages.css` (page layout: board grid, goal rail, band, panel
  layout), each one block per component or page, each under 260 lines. Served order: the old sheets, then ui.css,
  then ui-pages.css.
- One served-sheet list `SHEETS` (exported by shell.js) feeds shell.js, server.js `ASSETS` and test/helpers/cascade.js.
- Tests: `test/dashboard-ui-<family>.test.js` (dot, id-pill, pr-link, chip, pill, button, fold, section, row, card,
  column, stage-graph, panel, form) and `test/dashboard-ui-styles.test.js`; all in lane `dashboard`
  (`trickster.config.json` line 38, which owns `scripts/dashboard/**`), added to its command and paths.

## Parts (one PR each, in order; build-in-parts; every page test green before the next)

1. Clean-up, no markup change: delete dead code (`todayPage` and its `lastCheck`, `runningRows`, lifecycle
   `pipeline`/`chips`/`stepGroups`) and their tests, dead and duplicate CSS, the 640 px blocks (look.css:84,
   board.css:215), the 900 px block (board.css:82) and the part1 phone test. The 1099 px blocks and the reduced-motion
   block stay. Dead CSS = a class a served sheet styles that no `scripts/dashboard` script draws (literally or
   through a `prefix-${…}` template); duplicate CSS = a declaration that a later rule with the same selector and
   property overrides outside an @-block in served order (the earlier one never applies).
2. Tokens one source: `rootCss` inlined, look.css :root removed; the mirror test becomes "generated equals TOKENS".
   Every font-size and radius literal becomes its token (Spec values); no look changes. Create ui.css and
   ui-pages.css (served last) and `SHEETS`; cascade.js reads look, board, ui, ui-pages from it; a sheet leaves the
   cascade list only in the part that empties it.
3. Shared helpers into html.js: `githubPrUrl`, one `checkOf`, `laneTime`, one status map, `pad`, `dayLabel`.
4. Leaves: dot, idPill, prLink; the PR dot rule (a behaviour change: its failing journey is in this part's
   tests-first commit). Looks change: screenshot.
5. chip, pill, button (looks change).  6. fold, menu, section.  7. row; `.lane` split into two names.  8. card (looks change).
9. column + grid, stageGraph.
10. panel, dialog, inlineForm; look.css, board.css, board-truth.css and panel.css deleted (all old served sheets);
    `SHEETS` = ui.css, ui-pages.css.

## Test plan

- Per part, tests first (failing): the part's `test/dashboard-ui-<family>.test.js` files: every variant, a
  `<script>`/quote title escaped, a hostile id (`1"><x`) and href (`javascript:` and a quote) escaped, an unknown
  stage/status/tone drawing the neutral look with the hostile value nowhere in the HTML.
- `test/dashboard-ui-styles.test.js`: each component's block exists in ui.css (each page's in ui-pages.css), no literal colour outside `:root`, every
  `var(--x)` is a TOKENS name, no `@media (max-width:` under 1099 px, every file in `SHEETS` under 260 lines.
- `test/dashboard-part1.test.js`: the mirror test becomes "`rootCss()` equals TOKENS" (part 2); the phone test goes
  (part 1).
- Part 1 (tests first): `test/dashboard-ui-styles.test.js` starts with the served sheets' checks (only 1099 px and
  reduced-motion media blocks, no dead class, no overridden declaration); `test/phase6-dashboard.test.js` checks the
  dead builders are gone (lifecycle exports only `stepper`, running only `agentsOf`, lists only `todoPage`). Their
  old tests go in the same commit: the part1 phone test, the pipeline half of the phase6 lifecycle test, the two
  `stepGroups` tests in story-readers and Today's Plan card in planner-dashboard.
- PR dot journey (part 4, in `test/board-redesign-cards.test.js`): one PR with GitHub `ci` failure and a green local
  check, then one with no `ci` and a running local check: card dot and panel dot have the same colour and title.
- Existing page tests unchanged except class names the part renames (named in the PR): `test/dashboard-*.test.js`,
  `test/board-*.test.js`, `test/helpers/cascade.js`, `test/helpers/board-truth.js`, `test/helpers/board3.js`, and the
  sheet readers listed in the audit.

## Not in scope

Page extensions getting the components (later, after part 10); any new page or feature; mobile.

## Touches

`scripts/dashboard/**` (`ui/` new, the page builders, `tokens.js`, `shell.js`, `server.js`, assets),
`test/dashboard-*.test.js`, `test/board-*.test.js`, `test/helpers/cascade.js`, `test/helpers/board-truth.js`,
`test/helpers/board3.js`, the other sheet readers (audit list), lane `dashboard` in `trickster.config.json`,
`docs/specs/trickster.md` `## Status`, README if a page looks different. Files under 260 lines; no dependency; no
build step.

## First real run

After each part that changes a look (4, 5, 8; no literal snaps, Decision 2): `trickster dashboard --restart`,
the Board and a story panel opened in the browser at 1440x900 and screenshot against the targets; the owner's Look
OK on parts 4, 5 and 8.

## Decisions (owner 01-12)

1. Two sheets: `ui.css` (components) and `ui-pages.css` (page layout: board grid, goal rail, band, panel layout),
   each one block per component or page.
2. Tokens are added so the accepted #342 look stays exact; no literal is snapped to a nearby token.
3. Families split to keep at most 2 variants: fold plain|box plus a `menu` component menu|pop; section rule|box, strips
   as box plus a tone; card story|done, the main card as story plus its bar; stageGraph stepper|bar, the head pipeline
   as bar.

## Status

Spec agreed (owner answers 01-12). Part 1: tests first: the commit "Tests first: #365 part 1 dashboard clean-up". Part 2: tests first: the commit "Tests first: #365 part 2 tokens one source".

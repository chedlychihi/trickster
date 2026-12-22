<!-- template: spec v4 -->
# Board: columns fit their cards, 20 cards drawn per column, more on scroll

Built as value 7 of `board-sections.md`, on its branch and in its PR; that spec carries the agreement.

Goal: finish what the merged Board work (PR 489, #939, #974, #1096, #1115, Part A `3d0d7c29`) left open: the owner's 15-12 asks on column width and 20 cards per scroll, drawn on a picture first, then built. Everything already shipped is out of this spec.

Targets: `docs/specs/pictures/board-columns-1.png@223b6ad`, `-2.png@4e8c340`, `-3.png@bba91ee`, `-4.png@84b2cc6` (owner confirmed); redrawn by the ux-reviewer, confirmed by the owner 21-12, with their `.html`. To do cards have no description line. No redraw is left; a build waits only on the order below.

Owner answers (21-12): fixed widths; scroll-drawn cards with the `Show more` button kept as the keyboard fallback; first draw 20; Needs keeps its 4 items; the ideas list also draws 20 at a time on scroll; #965 owns Needs and the empty state (Part G of `dashboard-complete.md` no longer has them); the combined Waiting-for-merge column is dropped (nothing to show with real data).

**Build items:** 1 fixed column width and sideways scroll · 2 20 cards, more on scroll · 3 the redrawn target

Later: a combined "Waiting for merge" column for the stages after Look; reopen when a project has 3 or more after-merge stages holding cards.

## Root cause (still open, read on origin/main 21-12)
| Owner ask (15-12) | State today | Where |
|---|---|---|
| Draw 20 cards per column, more on scroll | a column draws 5 (`FIRST = 5`), then a "Show more n" button adds 20 (`STEP = 20`); nothing loads on scroll | `dashboard-src/board/Columns.jsx:14` |
| Fixed widths that fit the cards, page scrolls sideways | `.col{flex:1 1 0;min-width:0}` squeezes every column into the page width; no `--col-w` token exists | `dashboard-src/board/cards.css:29` |
| The ideas list draws 3, then a "Show more" button (no scroll draw) | `FIRST_IDEAS = 3` | `dashboard-src/board/Columns.jsx` |
| A redrawn target of the Board | none for width; `board-scroll-plan-1/2.png` cover scroll only | `docs/specs/pictures/` |

Shipped, so cut from this spec: the filter label (the chip in `Tools.jsx:62` names the filter) and the empty-state text ("No story matches <filter>", "Show every story" in `Columns.jsx`). The check icon for the no-match state is dropped: a check reads as success, and nothing matched.

Not in this spec (shipped or owned elsewhere): one column per stage with name, count, limit and slim rails, per-column scroll, To do order, Plan row and strips (#939, #974, #1096, #1115); short titles (Part A of `dashboard-complete.md`); its parts D to F in #989, #1016, #1019; Group by (#968).
Story step: the stuck ux-reviewer step "No verdict" (stopped twice) is closed by the orchestrator, not built here; the redraw is made by a fresh ux-reviewer run.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Width and sideways scroll: `--col-w`, `.col` fixed width, `.cols` scrolls (`cards.css`, `tokens.js`); items 1 and 3 | 2 |
| B | 20 cards per column (rows, then ideas), the next 20 on scroll (`Columns.jsx`); item 2 | 1 |

(Item 3, the picture target, is done and confirmed. Part C, "Part G of `dashboard-complete.md` loses Needs and the empty state", is dropped: its value 7 holds only the cover strip and the story windows.)

## Use cases
- The owner sees every column at a width that shows a whole card, and reaches the last columns by scrolling sideways → Spec value 1
- The owner reads a long column by scrolling it; the next 20 cards arrive without a click → Spec value 2
- The owner reads the ideas list like any other column: 20 first, the next 20 on scroll → Spec value 2
- A live update shrinks a column, or the owner changes the filter: the column stays sane → Spec value 2

## User journeys
First and daily:
- 1. the owner opens the Board with 8 stages in use 2. each column is at least the card width 3. the row of columns scrolls sideways to the last one, the page does not; the column headers stay in view (they sit above each column's own scrolling list) → test: board-columns-width
- 1. To do holds 45 cards 2. 20 are drawn 3. scrolling the column to its end draws 20 more, then 5 → test: board-columns-more
- 1. a column holds 15 rows and 30 ideas 2. 20 are drawn: the 15 rows, then 5 ideas 3. scrolling draws 20 more, then 5; ideas never come before a row → test: board-columns-more
Failure and recovery:
- 1. the column holds 20 cards or fewer 2. no more-button or end line is drawn → test: board-columns-more
- 1. a live update shrinks a column below the cards drawn (30 drawn, 12 left) 2. the column draws its 12, no button, no error 3. cards grow again: it draws up to 30 → test: board-columns-more
- 1. the owner changes the filter 2. each column starts again at 20 drawn (a column is keyed by id and filter id) → test: board-columns-more
Another person or machine:
- 1. a project with its own after-merge stages and a limit ("3 of 5") 2. its columns keep their count and limit text at the same width → test: board-columns-width
- 1. a column of 800 or more cards 2. scroll draws up to 800, then only the `Show more` button adds more → test: board-columns-more
Leaving and off:
- 1. one column is a rail (no cards) 2. it stays slim at its place; sideways scroll does not move it out of order → test: board-columns-width
- 1. a live change adds a card while the owner scrolled a column 2. the column's scroll position stays (as #1115) → test: board-columns-more
- 1. keyboard only 2. the `Show more` button, reached by Tab, draws the next 20 → test: board-columns-more

## Behaviour
| Rule | What |
|---|---|
| R1 | Layout as in the pictures: `.cols{flex:1;min-height:0;overflow-x:auto;overflow-y:hidden;padding-bottom:10px}`, `.col{flex:0 0 var(--col-w);min-height:0}`, `.list{flex:1;min-height:0}`; this replaces `.col .list{max-height:calc(100vh - 140px)}` (`cards.css:30`). `.cols` gets its height from its parent `.main` (`dashboard-src/style.css:29`, today `overflow:auto`, children `flex:none`): on the Board `.main` stops scrolling and `.cols` fills the rest, so `.cols` scrolls, not the page. `.col` has a fixed width `var(--col-w)`, a new token defined in `scripts/dashboard/tokens.js` beside `rail-w`, wide enough for one card (300px, as in the pictures); `.cols` (the row of columns) is the only element that scrolls sideways (`overflow-x:auto`); the page does not scroll sideways. The Plan row and Needs sit above `.cols`, outside it, so they do not move sideways; each column's header sits above its own `.list`, so it stays in view while the list scrolls |
| R2 | A rail keeps `--rail-w`; empty stages next to each other stay one rail at their place |
| R3 | `FIRST = 20` (was 5); `STEP = 20` |
| R4 | A scroll listener on each `[data-card-list]` draws the next `STEP` when `scrollTop + clientHeight` is within 150px (one card, the `contain-intrinsic-size`) of `scrollHeight`; the `Show more n` button stays for the keyboard (one text everywhere: code and tests say `Show more n`, and picture -2 says "Show more 25"; the Needs button keeps its own text). Drawing is synchronous: no loading line. Paging by scroll stops at 800 drawn; past that only the button adds cards |
| R5 | Grouped lists ("Next in the plan", track groups, "Other") count their cards in the same 20; a group heading counts as no card. In `group==="big"` the column draws every group in full, unpaged (a group folds as a whole and `content-visibility` keeps it cheap); R3 and R4 apply to the other columns. Rows and ideas share one list (`Columns.jsx:30-36`): rows first, ideas start only when every row is drawn, and the 20 count rows and ideas together (one `shown`, one button; `shownIdeas` and `FIRST_IDEAS` go) |
| R6 | A list is drawn from rows already in the state; no extra request and no change to the `/api/state` payload |
| R7 | The scroll position of a column and of the page survives a live update and a `Show more`. `shown` (cards drawn) is kept per column across live updates, even when the column shrinks below it (the slice just draws what is left); it resets to `FIRST` when the filter changes: `Board.jsx:64` passes the filter id `route.f` to `Columns` as a new prop `filterId`, and the Column's key becomes `id+":"+filterId` (today `one.column.id` only, `Columns.jsx:59`; `filter` there is just a label); the remount also resets folded groups |

## Spec values
1. A column is as wide as its cards need; the page scrolls sideways for the rest.
2. A column draws 20 cards at first and 20 more when scrolled to the end; it stays sane when it shrinks or the filter changes.
3. Needs is unchanged: 4 items, the rest behind a button.
4. Every text on the Board stays escaped plain text; no new request per scroll.

## Reuse
`stageWord`, `Columns`, `FIRST`, `STEP`, the `.col .list` scroll from #1115, the `.more` button class, `bigGroups`, `rowsOf`, the token file `scripts/dashboard/tokens.js`.

## Touches
| What | Files |
|---|---|
| Width, sideways scroll (R1, R2) | `dashboard-src/board/cards.css`, `scripts/dashboard/tokens.js` (`col-w`) |
| Board height (R1) | `dashboard-src/style.css` (`.main`) |
| Cards on scroll (R3 to R7) | `dashboard-src/board/Columns.jsx`, `dashboard-src/board/Board.jsx` (`filterId` prop) |
| Built bundle | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Target | `docs/specs/pictures/board-columns-1` to `-4` (.png and .html, on main): -1 first view (fixed width, rails, "3 of 5", the order; the screenshot compare for the rail, the limit and the order uses it), -2 To do at its end with "Show more 25" (its "Drawing the next 20" line is not built), -3 scrolled sideways to the last columns, -4 the no-match state (shipped, out); also compared with `dash-1.png`, `dash-8.png`, `board-scroll-plan-1.png`, `board-scroll-plan-2.png` |
| Tests | `test/journeys/board-columns-width.test.js` (new), `test/journeys/board-columns-more.test.js` (new); updated: `test/journeys/new-board-view.test.js`, `test/journeys/board-scroll-plan.test.js`, `test/journeys/no-inbox-page.test.js` (the ideas list draws 20, no longer three before `Show more`), `test/journeys/new-plan-full.test.js` (FIRST count, `Show more` text); lanes in `trickster.config.json` |
| Docs | `docs/changes/965-board-columns.md` (new), `docs/specs/new-dashboard.md` values 5 and 10 (`dashboard-complete.md` needs no edit: value 7 and Part G hold only the cover strip and the story windows) |

## Alternatives and non-goals
- Rejected: a request per scroll (rows are already in the state); a virtual list library (no new dependency, `content-visibility` already keeps 300 cards cheap); loading all cards at once; a combined Waiting-for-merge column (Later).
- Out: Group by (#968), Checks and Agents panels (#1019), Board top (#1016), the report and Agents parts (#989), narrow widths and keyboard maps, the check icon.

## Threat model
- No new input, route or write; the Board only draws rows it already holds. Classes to test: a title with markup stays escaped in the added cards; a very long column (800 cards) does not draw all at once; scroll events do not trigger a request.

## Design probe
Screens: `board-columns-1` to `-3`, 1440x900, real project data (8 or more stages in use, To do with 45 cards): fixed width with the sideways scroll bar, the last columns reached by scroll, a column at the end of its list. No loading line is built.
Uncovered: a project with 12 or more stages (very wide); a column of one card.
General form: the Board draws every stage as a column of a known width and every list in pages of 20 from rows it already holds.
Wins: cards are never squeezed; long columns cost nothing until scrolled.
Cost: sideways scroll on narrow screens; one more unit of state per column (how many are drawn).
Changeability: width is one token, the page size one constant.

## Rollout
Ships with the dashboard; no switch, no migration (no state or config format change). The built bundle is rebuilt in the same PR. Build order: #1127's board and order part (`docs/specs/tracks-tidy.md`, Part C) first, then #965's Part B. Part A touches only `cards.css`, `tokens.js` and docs and can run any time; only Part B (`Columns.jsx`) waits for #1127 (the tracks-tidy story), as both edit the To do column. #1127's Plan panel and terminal parts touch no board code and may run at any time. Each part merges alone.

## Contract
Board constants `FIRST = 20`, `STEP = 20` (`FIRST_IDEAS` removed; Needs `SHOWN = 4` unchanged); CSS token `--col-w` (new, `tokens.js`), `--rail-w` unchanged; `/api/state` unchanged; no flag, config key or exit code is new.

## Test plan
Each case reads the named thing and fails today for the named reason.
Journey board-columns-width (`test/journeys/board-columns-width.test.js`):
- reads the built `app.css`: `.col` takes `var(--col-w)` and `.cols` has `overflow-x:auto`, and `tokens.js` defines `col-w`; fails today (`flex:1 1 0`, no overflow-x, no token).
- the rail stays slim, the after-merge limit text ("3 of 5") and the sideways order: by screenshot against `board-columns-1.png` (no code reads this).
- reads the built `app.css`: `.cols` has `flex:1;min-height:0` and `.col .list` has no `max-height:calc(100vh - 140px)`; fails today.
Journey board-columns-more (`test/journeys/board-columns-more.test.js`):
- 45 cards draw 20, then 40, then 45 on dispatched `scroll` events on `[data-card-list]` with set `scrollTop`/`scrollHeight`/`clientHeight`; fails today (5 drawn, no scroll listener).
- 20 cards or fewer: no `.more` button and 20 drawn; reads the DOM; fails today (5 drawn, a button).
- a counting `fetch` stub sees 0 calls across all scrolls; guards against a request being added.
- 800+ cards: scroll stops at 800 drawn, the button adds more; fails today (no cap logic).
- a live update to 12 cards after 30 drawn, then growth to 40: draws 12 then 30; the filter change resets to 20; the scroll position is kept; DOM card counts; fails today (counts are 5).
- keyboard: focus the `.more` button, press Enter, 20 more draw; fails today at the first-20 count.
- a column with 15 rows and 30 ideas draws the 15 rows and 5 ideas, then 40, then 45 on scroll, rows always before ideas; fails today (3 ideas, own button).
- a filter change remounts the column: `shown` is back at 20; fails today (key by id only).
- Updated: `new-board-view`, `board-scroll-plan`, `no-inbox-page` (`test/journeys/no-inbox-page.test.js:49`: ideas share the 20 with the rows), `new-plan-full` (FIRST count, `Show more` text).
- Pictures: `board-columns-1.png` compared after each part. Temp folders with spaces and non-ASCII letters; literal timeouts.

## Critique
Critic's 8 findings, with the owner's decisions of 21-12:
- 1 taken: a `Targets:` line names `board-columns-1.png`; the redraw by the ux-reviewer is the blocking first step, builds start after the owner confirms.
- 2 taken: Part C owns Needs and the empty state; Needs and the empty state are removed from value 7 and Part G of `dashboard-complete.md` in the same commit (the cover strip and story windows stay in its Part G).
- 3 taken: the filter label and the empty-state text are cut (shipped in `Tools.jsx:62` and `Columns.jsx`); the check icon is dropped, it reads as success for "No story matches".
- 4 taken: the combined Waiting-for-merge column is removed (owner: nothing to show with real data); it is listed under `Later:`.
- 5 taken: parts re-split to A width and sideways scroll, B 20 cards on scroll, C Needs; Parts table, Rollout and Test plan match; `--col-w` is defined in `scripts/dashboard/tokens.js` next to `rail-w`.
- 6 taken: R4 names the scroll listener on `[data-card-list]`; R5 says the `group==="big"` branch draws in full, ideas draw like the other columns (owner 21-12); the no-script case is dropped (keyboard only); the redundant heading rule is dropped; `no-inbox-page.test.js` is in the Updated list.
- 7 taken: each test case names what it reads and why it fails today (built CSS and token, dispatched scroll, counting fetch stub, DOM reads, screenshot for the rest).
- 8 taken: R4 caps scroll paging at 800 cards; R7 covers a live shrink and the reset of `shown` on a filter change; R1 names `.cols` as the sideways scroller with the Plan row outside it; R8 names `.more` as reused.

- F1 taken: Parts table counts fixed (A 2 = items 1 and 3, B 1 = item 2).
- F2 taken: R7 names the new key `id+":"+filterId`, the new prop and `Board.jsx` in Touches.
- F3 taken: rows first, ideas after, the 20 count both (R5, journey, no-inbox-page).
- F4 taken: one text `Show more n` (code and tests win); no loading line, drawing is synchronous.
- F5 taken: R1 holds the picture's `.cols`, `.col`, `.list` rules and names `.main` (`style.css:29`); `.cols` scrolls, not the page.
- F6 taken: Touches says what pictures -1 to -4 cover; `--col-w` is 300px.
- F7 taken: Part C and build item 3 dropped; grep of `dashboard-complete.md` value 7 confirms only the cover strip and the story windows are left.
- F8 not taken now: listed under Known gaps.

## Known gaps
- R4's trigger has edge gaps (no re-check after a draw while the list is still short; `shown` resets when a column stops being a column).

## Decisions

Owner answers 21-12:

- Needs keeps its 4 items: the 4-to-5 change is dropped. The check-icon cut stays as written.
- The ideas list also loads 20 at a time on scroll, like the other columns; `FIRST_IDEAS = 3` goes.

## Status

Draft 21-12, revised 21-12 after the critic (8 findings) and the owner's decisions. Needs unchanged and ideas on scroll (owner 21-12). Pictures confirmed by the owner 21-12. Build order: #1127's board and order part first, then this spec's parts (both edit the To do column). Next: tests first.

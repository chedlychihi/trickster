<!-- template: spec v4 -->
# Board: columns fit their cards, 20 cards drawn per column, more on scroll (#965, what is still open)

Goal: finish what the merged Board work (PR 489, #939, #974, #1096, #1115, Part A `3d0d7c29`) left open: the owner's 15-12 asks on column width and 20 cards per scroll, drawn on a picture first, then built. Everything already shipped is out of this spec.

Targets: `docs/specs/pictures/board-columns-1.png@223b6ad`, `-2.png@4e8c340`, `-3.png@bba91ee`, `-4.png@84b2cc6` (owner confirmed); redrawn by the ux-reviewer, confirmed by the owner 21-12, with their `.html`. To do cards have no description line. No redraw is left; a build waits only on the order below.

Owner answers (21-12): fixed widths; scroll-drawn cards with the `Show more` button kept as the keyboard fallback; first draw 20; Needs keeps its 4 items; the ideas list also draws 20 at a time on scroll; #965 owns Needs and the empty state (Part G of `dashboard-complete.md` no longer has them); the combined Waiting-for-merge column is dropped (nothing to show with real data).

**Build items:** 1 fixed column width and sideways scroll · 2 20 cards, more on scroll · 3 Part G of `dashboard-complete.md` loses Needs and the empty state · 4 the redrawn target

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
| A | Width and sideways scroll: `--col-w`, `.col` fixed width, `.cols` scrolls (`cards.css`) | 1 |
| B | 20 cards per column (the ideas list too), the next 20 on scroll | 1 |
| C | Part G of `dashboard-complete.md` loses Needs and the empty state (Needs itself is unchanged, 4 items) | 1 |

(The picture target, build item 4, is the first step of Part A, drawn by the ux-reviewer and confirmed by the owner; Parts A to C start after it.)

## Use cases
- The owner sees every column at a width that shows a whole card, and reaches the last columns by scrolling sideways → Spec value 1
- The owner reads a long column by scrolling it; the next 20 cards arrive without a click → Spec value 2
- The owner reads the ideas list like any other column: 20 first, the next 20 on scroll → Spec value 2
- A live update shrinks a column, or the owner changes the filter: the column stays sane → Spec value 2

## User journeys
First and daily:
- 1. the owner opens the Board with 8 stages in use 2. each column is at least the card width 3. the page scrolls sideways to the last one; the column headers stay in view (they sit above each column's own scrolling list) → test: board-columns-width
- 1. To do holds 45 cards 2. 20 are drawn 3. scrolling the column to its end draws 20 more, then 5 → test: board-columns-more
- 1. the ideas list holds 45 ideas 2. 20 are drawn 3. scrolling draws 20 more, then 5 → test: board-columns-more
Failure and recovery:
- 1. the column holds 20 cards or fewer 2. no more-button or end line is drawn → test: board-columns-more
- 1. a live update shrinks a column below the cards drawn (30 drawn, 12 left) 2. the column draws its 12, no button, no error 3. cards grow again: it draws up to 30 → test: board-columns-more
- 1. the owner changes the filter 2. each column starts again at 20 drawn → test: board-columns-more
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
| R1 | `.col` has a fixed width `var(--col-w)`, a new token defined in `scripts/dashboard/tokens.js` beside `rail-w`, wide enough for one card (value set on the picture, start 300px); `.cols` (the row of columns) is the only element that scrolls sideways (`overflow-x:auto`); the page does not grow wider. The Plan row and Needs sit above `.cols`, outside it, so they do not move sideways; each column's header sits above its own `.list`, so it stays in view while the list scrolls |
| R2 | A rail keeps `--rail-w`; empty stages next to each other stay one rail at their place |
| R3 | `FIRST = 20` (was 5); `STEP = 20` |
| R4 | A scroll listener on each `[data-card-list]` draws the next `STEP` when `scrollTop + clientHeight` is within 150px (one card, the `contain-intrinsic-size`) of `scrollHeight`; the `Show more n` button stays for the keyboard. Paging by scroll stops at 800 drawn; past that only the button adds cards |
| R5 | Grouped lists ("Next in the plan", track groups, "Other") count their cards in the same 20; a group heading counts as no card. In `group==="big"` the column draws every group in full, unpaged (a group folds as a whole and `content-visibility` keeps it cheap); R3 and R4 apply to the other columns. The ideas list draws like the other columns (`FIRST` 20, `STEP` 20, scroll draw); `FIRST_IDEAS` goes |
| R6 | A list is drawn from rows already in the state; no extra request and no change to the `/api/state` payload |
| R7 | The scroll position of a column and of the page survives a live update and a `Show more`. `shown` (cards drawn) is kept per column across live updates, even when the column shrinks below it (the slice just draws what is left); it resets to `FIRST` when the filter changes (`filter` is part of the Column's key) |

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
| Cards on scroll (R3 to R7) | `dashboard-src/board/Columns.jsx` |
| Built bundle | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Target | `docs/specs/pictures/board-columns-1.png` (new), compared with `dash-1.png`, `dash-8.png`, `board-scroll-plan-1.png`, `board-scroll-plan-2.png` |
| Tests | `test/journeys/board-columns-width.test.js` (new), `test/journeys/board-columns-more.test.js` (new); updated: `test/journeys/new-board-view.test.js`, `test/journeys/board-scroll-plan.test.js`, `test/journeys/no-inbox-page.test.js` (the ideas list draws 20, no longer three before `Show more`), `test/journeys/new-plan-full.test.js` (FIRST count, `Show more` text); lanes in `trickster.config.json` |
| Docs | `docs/changes/965-board-columns.md` (new), `docs/specs/new-dashboard.md` values 5 and 10; `docs/specs/dashboard-complete.md`: Needs and the empty state leave value 7 and Part G (the cover strip and the story windows stay there) |

## Alternatives and non-goals
- Rejected: a request per scroll (rows are already in the state); a virtual list library (no new dependency, `content-visibility` already keeps 300 cards cheap); loading all cards at once; a combined Waiting-for-merge column (Later).
- Out: Group by (#968), Checks and Agents panels (#1019), Board top (#1016), the report and Agents parts (#989), narrow widths and keyboard maps, the check icon.

## Threat model
- No new input, route or write; the Board only draws rows it already holds. Classes to test: a title with markup stays escaped in the added cards; a very long column (800 cards) does not draw all at once; scroll events do not trigger a request.

## Design probe
Screens: one new picture, `board-columns-1.png`, 1440x900, real project data (8 or more stages in use, To do with 45 cards). It must show: columns at fixed width with the sideways scroll bar; the last columns reached by scroll; a column at the end of its list with the next 20 arriving (a short loading line); the ideas list drawing 20.
Uncovered: a project with 12 or more stages (very wide); a column of one card.
General form: the Board draws every stage as a column of a known width and every list in pages of 20 from rows it already holds.
Wins: cards are never squeezed; long columns cost nothing until scrolled.
Cost: sideways scroll on narrow screens; one more unit of state per column (how many are drawn).
Changeability: width is one token, the page size one constant.

## Rollout
Ships with the dashboard; no switch, no migration (no state or config format change). The built bundle is rebuilt in the same PR. Build order: #1127's board and order part (`docs/specs/tracks-tidy.md`, Part C) first, then #965's parts A, B, C, each merging alone: both edit the To do column, so they do not run side by side. #1127's Plan panel and terminal parts touch no board code and may run at any time. Part C's edit of `dashboard-complete.md` is in the same commit as this spec's revision.

## Contract
Board constants `FIRST = 20`, `STEP = 20` (`FIRST_IDEAS` removed; Needs `SHOWN = 4` unchanged); CSS token `--col-w` (new, `tokens.js`), `--rail-w` unchanged; `/api/state` unchanged; no flag, config key or exit code is new.

## Test plan
Each case reads the named thing and fails today for the named reason.
Journey board-columns-width (`test/journeys/board-columns-width.test.js`):
- reads the built `app.css`: `.col` takes `var(--col-w)` and `.cols` has `overflow-x:auto`, and `tokens.js` defines `col-w`; fails today (`flex:1 1 0`, no overflow-x, no token).
- the rail stays slim, the after-merge limit text ("3 of 5") and the sideways order: by screenshot against `board-columns-1.png` (no code reads this).
Journey board-columns-more (`test/journeys/board-columns-more.test.js`):
- 45 cards draw 20, then 40, then 45 on dispatched `scroll` events on `[data-card-list]` with set `scrollTop`/`scrollHeight`/`clientHeight`; fails today (5 drawn, no scroll listener).
- 20 cards or fewer: no `.more` button and 20 drawn; reads the DOM; fails today (5 drawn, a button).
- a counting `fetch` stub sees 0 calls across all scrolls; guards against a request being added.
- 800+ cards: scroll stops at 800 drawn, the button adds more; fails today (no cap logic).
- a live update to 12 cards after 30 drawn, then growth to 40: draws 12 then 30; the filter change resets to 20; the scroll position is kept; DOM card counts; fails today (counts are 5).
- keyboard: focus the `.more` button, press Enter, 20 more draw; fails today at the first-20 count.
- the ideas list with 45 ideas draws 20, then 40, then 45 on scroll; fails today (3 drawn, button only).
- Updated: `new-board-view`, `board-scroll-plan`, `no-inbox-page` (ideas 20, not three before `Show more`), `new-plan-full` (FIRST count, `Show more` text).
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

## Decisions

Owner answers 21-12:

- Needs keeps its 4 items: the 4-to-5 change is dropped. The check-icon cut stays as written.
- The ideas list also loads 20 at a time on scroll, like the other columns; `FIRST_IDEAS = 3` goes.

## Status

Draft 21-12, revised 21-12 after the critic (8 findings) and the owner's decisions. Needs unchanged and ideas on scroll (owner 21-12). Pictures confirmed by the owner 21-12. Build order: #1127's board and order part first, then this spec's parts (both edit the To do column). Next: tests first.

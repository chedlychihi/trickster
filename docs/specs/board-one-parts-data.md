<!-- template: spec -->
# Board one parts: the tables

Belongs to `board-one-parts.md`.

## Down arrows

| Place | Today | Small / tall |
|---|---|---|
| Needs you | scrolls a view, "Back to top" | "4 more" / "Show less" |
| Checks | same | "4 more" / "Show less"; an opened check adds its height |
| Agents (left half) | only a handle | "2 more" / "Show less" |
| Reports (right half) | scrolls, loads, "Back to top" | "16 more" / "Show less"; the wheel loads older |
| Plan: Needs you, Drift, Now, Done, Detours | taller, then pages of 12 | "26 more" / "Show less" |
| Plan: Next | scrolls a view | "6 more" / "Show less" |
| Plan: under Tracks | scrolls; open stories count | "3 more" / "Show less"; counts tracks, tall is all tracks, an open one stands whole |
| Inside a track | right arrow, next 12 | 3 stories (4 when there are only 4) / all: "14 more" / "Show less", 12 px medium muted |
| Done, left half | scrolls a view | "2 more new, 14 better, 6 fixed, 17 closed" / "Show less" |
| Done, right half | scrolls a view | "24 more days" / "Show less" |
| Done: rest of a day, fixes, closed | right arrow, a page | "14 more on Thursday", "3 more fixes", "5 more closed" / "Show less" |
| Column: a To do section over 5 cards | opens all | "7 more" / "Show less" |
| Column foot | scrolls, draws 20, opens sections | "2 more" / "Show less": as tall as its cards, at most two window heights; leaves folded sections alone |
| Checks page "n more of this day", story "n more" (`Checklist`, `History`, "Show all") | opens for good or "Show fewer" | "n more" / "Show less" |

## Openers

One state, set at the click: `data-open` on the box and `aria-expanded` on the head (a `<summary>` too). Signs and styles read `data-open`, never `[open]`.

- Opening: set `open`, measure, glide.
- Closing: `preventDefault`, glide to the head's height plus borders, then remove `open` when it finishes.
- A second click starts from the present height, and the cancelled glide changes nothing.
- `open` set by code or by the browser (`toggle`) updates `data-open`.
- `Board.jsx` `openDone` and `NeedRow` call the opener, so they glide too.
- Restoring at page load never glides.

| Place | Today | Change |
|---|---|---|
| `board/Section.jsx` | details, no glide | glides, sign turns |
| `shared/Fold.jsx` | CSS glide, content fades | replaced by the opener |
| `board/checks/ChecksStrip.jsx`, a check | CSS glide, sign right | same look |
| `board/needs/NeedRow.jsx` | CSS glide, no sign | its button stays the sign; in the story window the opener |
| `checks/Row.jsx`, a check and "passed" parts | CSS glide; parts jump, sign 12 px | 14 px |
| `checks/Checks.jsx`, Now and Earlier | details | as a section |
| `story/Codex.jsx`, a file | details, sign "›" | grey lines until read |
| `board/done/Days.jsx`, a day | `useOpen`, rows drop first | rows stay until closed |
| `board/plan/PlanTracks.jsx`, a track | `useOpen`, no sign | sign at the right end |
| `board/done/Rows.jsx` fixes and closed, `Went.jsx` "not finished" | jump | glide |
| `board/columns/Card.jsx`, Parts | jumps | glides, the step bar goes with it |
| `story/History.jsx` a long entry, a day's runs; `story/Sections.jsx` | jump, no sign or "›" | the icon at the right end or lead |
| An agent's row | none | sign at the right end |
| A report's row | a right arrow that never turns | arrow gone |

## Columns of Agents and reports

One x per kind of fact in every row, also opened ones.

| Column | Agent: line 1 / line 2 | Report: line 1 / line 2 |
|---|---|---|
| Sign, 16 px, no tile | role's colour | as today |
| Kind, 108 px | role / model; a finished Codex job "finished" | "Security review" / "Approved · New" |
| Story, the rest | title / number and "3 commits" or "6 files changed" | title / number |
| Time, agents 108 px, reports 84 px at the right end | "41 of ~50 min" / "commit 4 min ago" or amber "quiet for 14 min"; Codex orange "to collect" / "done 8 min ago"; value 14 "waiting for its run" | weekday / date and time |
| Arrow, 14 px | only where something opens | none |

Opened agent: a grey 6 px dot, the commit over kind and story, its time in the time column. A finished Codex job: its files, its command, "Copy" in the time column (`WARNING` as tooltip).

## Further rules

| Where | Rule |
|---|---|
| Two signs | down arrow under a list, in the sign column: more of what you see; right arrow beside a name: what you have not seen |
| "n more" | an opened row is counted in; all rows in view: no arrow |
| "19 more, scroll" | counts the rows below the view and goes at the end |
| Height handle | small is the dragged height; at 20 rows no arrow, only the wheel |
| Opener | content is clipped, it does not fade or slide; grey lines stand in the final height, another height glides once more |
| "n more" / "Show less" | the arrow turns from down to up |
| Stay as openers | section heads; a day, "7 small fixes", "17 closed", "3 not finished"; a card's Parts; a check's row |
| Needs row | its button stays the sign, no arrow beside it |
| Agents and reports | an opened agent moves nothing under the section |
| One half empty | "Nobody at work": the reports under it, 7 rows, then "14 more"; the same the other way round |
| Quick view | the title stays visible; `placeAt` (`place.js`) gets the title's box, not the row's, and its `full` branch goes |
| Eye | under the pointer the text colour; at rest no room is kept; the second line never shortens |
| Eye on a row | on the title's line, at the end of the title's column |
| Eye on a card | the plan place or "3 steps" gives way on hover, as today; the corner above belongs to the "!" |
| Eye on an idea | right edge of the number's line; one line without a number: at its end, left of the age |
| Titles | 277 of 404 cut titles (of 1117) have the whole one in their details, 127 stay cut; step texts are cut by the server at 120 |
| Agent's commits | their number is in `steps` |
| Reports | a second hand-off of a role reads "security reviewer 2" today: it needs the role's own name |
| Pictures | stories, tracks and reports are the board's own; which agent is on which story, times, commits, the Codex job and "New" are examples |

## Files

| Part | Files |
|---|---|
| A | new `dashboard-src/shared/{Opener,Foot,List}.jsx`, `shared/list.css`, `test/dashboard/board-openers.test.js`; `shared/motion.js` (`useOpen` leaves), `board/Board.jsx` (`openDone`), `board/plan/Docs.jsx` (new imports), `board/reports.css` (its `.scroll` and `.lf` rules leave); `shared/{keep,stay}.js`, `shared/motion.css`, `main.jsx`; `board/{Section.jsx,board.css}`; `board/plan/{PlanStrip,PlanTiles,PlanNow,PlanNext,PlanTracks}.jsx`, `plan.css`; `board/needs/*`; `board/checks/*`; `board/done/*`; `board/columns/{Columns,Card}.jsx`, `columns.css`; delete `board/{ListFoot,Group}.jsx`, `shared/Fold.jsx` and their callers' imports |
| B | `scripts/story/{text,agent-pulse,agents-cli}.js`, `scripts/dashboard/{rows,done,status-band,server,data,running,board-checks,documents}.js`, `scripts/dashboard/new/state.js` |
| C | new `dashboard-src/shared/GridRow.jsx`, `board/agents/*` (Reports moves in from `board/plan/Docs.jsx`); `board/plan/Docs.jsx` (deleted); `board/Board.jsx`, `board/reports.css`; `board/look/*`; `board/columns/{card.css,Ideas.jsx}`; `shared/menu.js` (binds the switch that `page.js` draws); `shared/{RightClick.jsx,StoryLine.jsx,Copy.jsx,parts.css,title.js,words.js,motion.js,PictureStrip.jsx}`; `board/tools/Tools.jsx`; `scripts/dashboard/new/page.js` |
| D | `dashboard-src/story/{Codex,Group,History,Sections,Checklist}.jsx`, `story/story.css`; `checks/{Checks,Row}.jsx`, `checks/checks.css`; the lint case in `test/dashboard/board-openers.test.js` |
| last | built `scripts/dashboard/assets/{app.js,app.css}`, `docs/rules/dashboard-look.md`, `docs/rules/dashboard-look-board.md`, `docs/changes/1346-board-one-parts.md` |

D is last, in the same PR. The eye is `RightClick.jsx`, a button without props. One listener in `QuickLook.jsx` opens the quick view for its line and stops the link. A puts `<RightClick />` before the number in `PlanTracks.jsx`. Value 5's test comes with D, when A and C are in.

Notes for the builders (read in the code, not run):

| Point | Read |
|---|---|
| Value 14 | An entry with `handed` is not shown. A later tool event already removes `handed` (`agents-tool.js`), so no time is kept. Filter where it is read (`running.js` `agentsOf`, `agents-cli.js`). The file, `gone` and `goneBy` stay as they are, so ship and agent slots do not change. The failing test writes an entry with `handed: true` and expects it on neither list; the cause is not searched here |
| Value 15 | `background.json` rows end on `TaskStop` or after 2 h only. The transcript holds `<task-notification>` with `<task-id>` and `<status>` (seen in the main transcript; a subagent's not tried): the row keeps the transcript path |
| Value 13 | stored titles are cut at 120 (`text.js` `titleFromText`); the page cuts again at 60 (`title.js` `titleOf`) |
| Value 5 | The test reads `.jsx` files only; `useOpen(` also stands only in `shared/`. `name="right"` also draws arrows that fold nothing. `NeedRow` in the story window goes through the opener. "Older days" becomes the shared foot's down arrow and stays a button that reads more days. "Fails most" loses its arrow |

## Old tests

| Test file (`test/dashboard/` unless said) | Do | What | Part |
|---|---|---|---|
| `plan-panel-tiles`, `plan-panel-columns`, `plan-panel-now` | update | order, foot words, "Show less" | A |
| `board-sections` | update | foot, one Agents and reports section | A, C |
| `board-scroll-plan`, `board-columns` | update | no "Back to top" | A |
| `done-days`, `done-section`, `done-section-list`, `done-went` | update | foot words, all at once | A |
| `board-resize` | update | sizes of both halves | C |
| `new-plan-docs`, `new-plan-docs-guards`, `new-plan-full`, `new-plan-lazy` | update | Reports as a half; titles; track in one answer | B, C |
| `board-agents-line`, `answer-heard`, `board-story-line`, `new-board-view`, `status-handoff-folder` | update | section name, rows, eye | C |
| `board-quick-look`, `board-cards`, `board-fixes` | update | place, arrows, eye, the Reports section's name | C |
| `plan-open-only` | update | "12 more", all in one answer | A |
| `window-read` | update | Reports as a half | C |
| `test/helpers/done-sample.js`, `test/helpers/board-sections-sample.js` | update | foot, all at once; section names | A |
| `board-motion` | update | switch in the menu (`data-motion-switch` stays), openers | A, C |
| `board-one-shape` | update | `row-line` files, no `.rc-at` words | A, C |
| `new-titles` | update | no cut at 60 | C |
| `test/unit/dashboard-look-place` | update | beside the title, the full-width case gone | C |
| `test/unit/board-row-stays` | keep | `stay.js` selector may need `summary` dropped | A |
| `test/story/agent-pulse` | update | value 14, 15 | B |

The list comes from a search of the tests for the changed words; a test it missed shows in the dashboard lane.

## Spec values

The values of `board-one-parts.md`; these tables are their places.

## Test plan

`board-one-parts.md`.

## Status

With `board-one-parts.md`.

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
| Inside a track | right arrow, next 12 | "14 more" / "Show less", all at once, 12 px medium muted |
| Done, left half | scrolls a view | "2 more new, 14 better, 6 fixed, 17 closed" / "Show less" |
| Done, right half | scrolls a view | "24 more days" / "Show less" |
| Done: rest of a day, fixes, closed | right arrow, a page | "14 more on Thursday", "3 more fixes", "5 more closed" / "Show less" |
| Column: a To do section over 5 cards | opens all | "7 more" / "Show less" |
| Column foot | scrolls, draws 20, opens sections | "2 more" / "Show less": as tall as its cards, at most two window heights; leaves folded sections alone |
| Checks page "n more of this day", story "n more" (`Checklist`, `History`, "Show all") | opens for good or "Show fewer" | "n more" / "Show less" |

## Openers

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

## Files

| Part | Files |
|---|---|
| A | new `dashboard-src/shared/{Opener,Foot,List}.jsx`, `shared/list.css`, `test/dashboard/board-openers.test.js`; `shared/{keep,stay}.js`, `shared/motion.css`, `main.jsx`; `board/{Section.jsx,board.css}`; `board/plan/{PlanStrip,PlanTiles,PlanNow,PlanNext,PlanTracks}.jsx`, `plan.css`; `board/needs/*`; `board/checks/*`; `board/done/*`; `board/columns/{Columns,Card}.jsx`, `columns.css`; `story/{Codex,Group,History,Sections,Checklist}.jsx`, `story.css`; `checks/{Checks,Row}.jsx`, `checks.css`; delete `board/{ListFoot,Group}.jsx`, `shared/Fold.jsx` and their callers' imports |
| B | `scripts/story/{text,agent-pulse,agents-cli}.js`, `scripts/hooks/{agents-entry,agents-status}.js`, `scripts/dashboard/{rows,done,status-band,server,data,running,board-checks,documents}.js`, `scripts/dashboard/new/state.js` |
| C | new `dashboard-src/shared/GridRow.jsx`, `board/agents/*` (Reports moves in from `board/plan/Docs.jsx`); `board/Board.jsx`, `board/reports.css` (its `.scroll` and `.lf` rules leave in A's first commit); `board/look/*`; `board/columns/card.css`; `shared/{RightClick.jsx,StoryLine.jsx,Copy.jsx,parts.css,title.js,words.js,motion.js,PictureStrip.jsx}`; `board/tools/Tools.jsx`; `scripts/dashboard/new/page.js` |
| last | built `scripts/dashboard/assets/{app.js,app.css}`, `docs/rules/dashboard-look.md`, `docs/rules/dashboard-look-board.md`, `docs/changes/1346-board-one-parts.md` |

Notes for the builders (read in the code, not run):

| Point | Read |
|---|---|
| Value 14, waiting | `agents-entry.js` `stillRuns` keeps a stopped entry with a listed command; `agent-pulse.js` `gone` drops it after `quietMinutes` (10) whether the command runs or not |
| Value 14, ended | `keep` sets `handed`; no time is kept, add one. Why an entry stayed after a hand-back is not tried: reproduce it in the failing test first |
| Value 15 | `background.json` rows end on `TaskStop` or after 2 h only. The transcript holds `<task-notification>` with `<task-id>` and `<status>` (seen in the main transcript; a subagent's not tried): the row keeps the transcript path |
| Value 13 | stored titles are cut at 120 (`text.js` `titleFromText`); the page cuts again at 60 (`title.js` `titleOf`) |
| Value 5 | `name="right"` also draws link arrows today (`NeedRow` in the story window): those go through the opener |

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
| `board-quick-look`, `board-cards`, `board-fixes` | update | place, arrows, eye | C |
| `board-motion` | update | switch in the menu, no View row, openers | A, C |
| `board-one-shape` | update | `row-line` files, no `.rc-at` words | A, C |
| `new-titles` | update | no cut at 60 | B |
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

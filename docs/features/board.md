<!-- template: module-note -->
Covers: dashboard-src/board/, scripts/dashboard/data.js, scripts/dashboard/rows.js, scripts/dashboard/new/state.js, scripts/dashboard/story-view.js, scripts/dashboard/placement.js, scripts/dashboard/needs.js, scripts/dashboard/finished.js, scripts/dashboard/done.js, scripts/dashboard/status-band.js, scripts/dashboard/numbers.js, scripts/dashboard/running.js, scripts/dashboard/board-checks.js, scripts/dashboard/story-data.js, scripts/dashboard/story-life.js, scripts/dashboard/plain-words.js
# Board

## What it does

The Board shows what needs your answer, what is running, what comes next and what finished. This page describes the checked-out code on 26-12-2026; the owner reviews this first page before it merges.

| Place | What you get | Code checked |
|---|---|---|
| Needs you | The server's waiting list, with answers, screen looks and commands to copy | `scripts/dashboard/needs.js:57`; `dashboard-src/board/needs/NeedRow.jsx:20` |
| Checks | This PC's red and running checks and GitHub's checks, with parts and logs | `scripts/dashboard/board-checks.js:18`; `dashboard-src/board/checks/ChecksStrip.jsx:30` |
| Agents and reports | Active agents, finished Codex jobs to collect and reports to read | `dashboard-src/board/agents/Strips.jsx:19` |
| Plan | Now, Needs you and Drift, Done and Detours, Next and Tracks; its goal and full lists load when opened | `dashboard-src/board/plan/PlanStrip.jsx:25`; `scripts/dashboard/status-band.js:64` |
| Done | Merged and closed stories since your previous visit, earlier days, and work still unfinished | `scripts/dashboard/done.js:106` |
| Stage columns | To do, Spec, Tests, Building, Checks, Look and Merge, plus configured extension stages | `scripts/dashboard/new/state.js:7`; `dashboard-src/board/data.js:49` |

## Agreed values

These are the behaviours implemented today, for future builders and reviewers to keep true. The source references are the evidence for this first reading, rather than a claim that every earlier spec still holds.

| Concern | Current behaviour | Code checked |
|---|---|---|
| One story record | Cards, Plan and Needs you share the server's `views` record; the browser uses the row's own stage if its record is behind it | `scripts/dashboard/story-view.js:128`; `dashboard-src/board/data.js:23` |
| Stage placement | A draft PR stays in Building until shipped, then Checks; a non-draft open PR can move a story to Merge; project extension stages take precedence | `scripts/dashboard/story-view.js:31`; `scripts/dashboard/placement.js:7` |
| Holds | A held story stays at its underlying stage with a hold mark; a To do hold is grouped in Next only when it is among the first six planned stories including held ones | `scripts/dashboard/story-view.js:31`; `scripts/dashboard/story-view.js:59` |
| To do | Groups are Next, Not in a track, Later, On hold, New today, This week, Older, in that order; ideas share this column and snoozed ideas stay out | `dashboard-src/board/data.js:29`; `dashboard-src/board/data.js:49` |
| Next | Eligible planned To do stories get places; the first six form Next; task counts omit moved or dropped tasks and agent reports, and parts have their own list | `scripts/dashboard/story-view.js:56`; `scripts/dashboard/story-view.js:59` |
| Other columns | Failed stories come first, then quiet agents, working stories, still stories and holds; ties follow story order, then number | `dashboard-src/board/data.js:49` |
| Cards | Show title, track, plan place, workers, checks, steps or parts, hold reason and pictures when present; Merge can show open steps and unanswered lows | `dashboard-src/board/card-model.js:74`; `scripts/dashboard/story-view.js:155` |
| Stable reading | Columns retain their order while the pointer is inside; a column that had cards stays visible while an answer waits; cards load 20 at a time | `dashboard-src/board/columns/Columns.jsx:1`; `dashboard-src/board/Board.jsx:49` |
| Waiting list | Held, finished and inbox stories do not ask for answers; a story contributes its first applicable need, with red checks and drift added afterwards; known waits sort oldest first and drift sorts last | `scripts/dashboard/needs.js:57` |
| Merge needs | A merge queued or running, with open steps, unanswered lows or a failed check does not ask the owner to merge; a recorded merge not yet written down belongs in Done | `scripts/dashboard/needs.js:53`; `scripts/dashboard/needs.js:66` |
| Answering | Answers and looks fold their row and offer Undo for eight seconds; a refused answer reopens with its text and server reason; Merge and Collect copy a command | `dashboard-src/board/needs/NeedRow.jsx:1`; `dashboard-src/board/needs/NeedRow.jsx:39` |
| Connection | Lost connection or a missing write key disables answers; reconnecting shows a confirmation toast and restores the current page | `dashboard-src/board/Board.jsx:40` |
| Story check | An open PR uses GitHub's check state; otherwise the newest local branch check is shown while running or when its SHA still matches the branch head | `scripts/dashboard/story-view.js:95` |
| Check section | Local reds are reduced to the newest per branch and disappear behind a newer running check; red rows precede running rows and passed PRs; a separate count shows local passes today | `scripts/dashboard/board-checks.js:18`; `dashboard-src/board/checks/ChecksStrip.jsx:30` |
| Check details | Opening a check shows all parts and the selected part's log; failed or running parts come first; a local running check has Stop and a full-log link | `dashboard-src/board/checks/ChecksStrip.jsx:70` |
| Agents | Quiet agents precede finished Codex jobs and other running agents; cards show their story, duration and branch commits since their start; collection is a copied command | `scripts/dashboard/numbers.js:96`; `dashboard-src/board/agents/Strips.jsx:19` |
| Usual times | A lane's usual time is the median from up to five whole green runs, requiring two samples; an agent role uses up to ten finished jobs, requiring five | `scripts/dashboard/numbers.js:36`; `scripts/dashboard/numbers.js:59` |
| Plan counts | The stretch shares count Done, Waiting, Working and To start; open stories below the line are counted separately; track waiting and working counts update independently of the cached plan | `scripts/dashboard/status-band.js:40` |
| Finished stories | Each finished story appears once, newest merge or end first; Put into and Dropped count as closed; a post-Merge extension can keep a finished story on the active Board | `scripts/dashboard/finished.js:12`; `scripts/dashboard/data.js:56` |
| New since visit | A merge counts as new if written down since the last visit or not written down yet; first visit uses zero, and activity after 30 quiet minutes starts another visit | `scripts/dashboard/finished.js:33`; `dashboard-src/board/seen.js:5` |
| Done lists | Results group New, Better, then undescribed; fixes and closed stories have their own lists; earlier days use the PC's calendar | `scripts/dashboard/done.js:53`; `scripts/dashboard/done.js:60` |
| Done reads | Full lists load only once the section is opened and has come into view; while scrolled or reading an open row, new counts can update without replacing the lists; failed reads keep existing content and offer retry | `dashboard-src/board/done/use-done.js:26` |
| Search and filters | `/` focuses search; search covers names, numbers and labels plus finished matches; exact numbers rank first; filters are Needs you, Failed, Risky changes and Codex | `dashboard-src/board/tools/Tools.jsx:10`; `dashboard-src/board/data.js:97` |
| Search address | Search and filter use `?q=` and `?f=`; copying the address preserves them, and typing updates the current history entry | `dashboard-src/board/route.js:7` |
| Quick look | Right click, the menu key or Shift+F10 opens a read-only preview beside a story; it reads steps on demand and shares card wording for workers, needs and checks | `dashboard-src/board/look/QuickLook.jsx:1`; `dashboard-src/board/look/QuickLook.jsx:20` |
| Story window data | The detailed read includes explanation, task lines and waiting questions, job card, documents, agent runs and history; moved tasks keep their destination; archived text is read from the archive | `scripts/dashboard/story-data.js:141`; `scripts/dashboard/story-data.js:167` |
| History | Life points retain fact times; approval uses the latest genuine approval; plain history prefers the agent's own wording and merges repeated keyed events | `scripts/dashboard/story-life.js:11`; `scripts/dashboard/plain-words.js:53` |

## Settings

| Setting or saved choice | Effect today | Code checked |
|---|---|---|
| `dashboard.wip.<stage>` | Supplies the stage column's limit value | `scripts/dashboard/new/state.js:10` |
| Project stage extensions | Adds columns, including stages after Merge; can keep stories on the Board after the normal finish | `scripts/dashboard/new/state.js:8`; `scripts/dashboard/data.js:56` |
| Active profile's `quietMinutes` | Time without activity before an agent is marked quiet; fallback is ten minutes; waiting and cloud agents do not acquire a quiet timer here | `scripts/dashboard/numbers.js:88`; `scripts/dashboard/numbers.js:96` |
| `state.retentionDays` | Limits the completed agent runs included in a story's detailed read; fallback is 30 days | `scripts/dashboard/story-data.js:35` |
| Browser section choices | Open sections and check rows survive reload; panel heights and split widths are kept per project when browser storage works | `dashboard-src/board/Section.jsx:37`; `dashboard-src/board/sizes.js:7`; `dashboard-src/board/checks/ChecksStrip.jsx:118` |
| Panel sizes | Most lists start at five rows, Agents at seven, Plan at eight; row heights are clamped to two through 20 where available; the Plan split is 30% through 70% | `dashboard-src/board/sizes.js:19`; `dashboard-src/board/plan/PlanStrip.jsx:58`; `dashboard-src/board/agents/Strips.jsx:83` |
| Visit | Browser storage keeps the last visit and activity per project; opening directly on a story delays recording activity until that story closes | `dashboard-src/board/seen.js:8` |

## Data

| Read | Contract today | Code checked |
|---|---|---|
| Snapshot | Story list, facts, plan, drift, active agents, Codex jobs, cards, checks and session form the server state; parent and level are removed from rows sent to this Board | `scripts/dashboard/data.js:22`; `scripts/dashboard/data.js:15` |
| `/api/state` | Compact story rows plus `views`, needs, plan summary, agents, check summaries, Board checks, columns and `doneHead`; completed stories normally load separately | `scripts/dashboard/rows.js:58`; `scripts/dashboard/numbers.js:118`; `scripts/dashboard/new/state.js:7` |
| Compact rows | Only allowlisted fields leave the server; most text is clipped at 300 characters; the description's first sentence is clipped at a word around 80; the basic checks list holds ten runs | `scripts/dashboard/rows.js:4`; `scripts/dashboard/rows.js:34` |
| Live rows | A boot mismatch or missed sequence requests a resync; after 15 seconds of disconnection the age label says when the last message arrived | `scripts/dashboard/rows.js:94`; `scripts/dashboard/rows.js:106` |
| `/api/plan` | Full goal, steps and tracks; a track read returns its remaining stories | `scripts/dashboard/status-band.js:64`; `scripts/dashboard/status-band.js:33` |
| `/api/done` | Summary or named list; ordinary pages hold 20 rows, `after` continues the list, `all=1` returns the remainder | `scripts/dashboard/done.js:106` |
| `/api/find?q=` | Up to six finished matches by title, short title, number, tag and kind; open search separately returns up to six | `scripts/dashboard/done.js:134`; `dashboard-src/board/data.js:97` |
| `/api/state/story/<id>` | Long text and detailed steps load on demand; missing archived text is named | `scripts/dashboard/story-data.js:167` |
| Agent visibility | Active records older than twelve hours are excluded; pulse listing and stop facts decide which remaining agents appear; finished stories have no active agent row | `scripts/dashboard/running.js:2`; `scripts/dashboard/data.js:39` |

## Why it is so

| Decision embodied in today's code | Reason visible in the implementation | Evidence |
|---|---|---|
| One server record per story | Cards and the Plan can say the same stage, task count and check state | `scripts/dashboard/story-view.js:1`; #965 |
| Compact rows and lazy detail | Finished stories and long text are fetched when needed instead of sent with each active snapshot | `scripts/dashboard/rows.js:1`; #911, #1175 |
| Shared needs list | The page draws the server's decisions instead of counting owner work a second way | `dashboard-src/board/data.js:1` |
| Frozen lists while reading | New activity can update counts without moving the row being read or answered | `dashboard-src/board/Board.jsx:49`; `dashboard-src/board/done/use-done.js:1` |
| No specs folded yet | This first page and its readers precede removal; future Board changes update this page in their own pull request | #1306, agreed 26-12-2026 |

## Tests

These existing tests cover the main contracts; they are the reading list for a Board change, not a claim that they were run for this documentation change.

| Contract | Test files |
|---|---|
| Shared record and card placement | `test/dashboard/board-one-record.test.js`, `test/unit/board-row-stays.test.js` |
| Board answers and view | `test/dashboard/new-board-answers.test.js`, `test/dashboard/new-board-view.test.js` |
| Finished stories | `test/dashboard/done-section.test.js`, `test/dashboard/done-section-list.test.js` |
| Area page delivery and gate | `test/unit/docs-structure.test.js`, `test/docs/docs-structure.test.js` |

## Folded specs

None yet

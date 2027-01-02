<!-- template: module-note -->
Covers: dashboard-src/board/, scripts/dashboard/data.js, scripts/dashboard/rows.js, scripts/dashboard/new/state.js, scripts/dashboard/story-view.js, scripts/dashboard/placement.js, scripts/dashboard/needs.js, scripts/dashboard/finished.js, scripts/dashboard/done.js, scripts/dashboard/status-band.js, scripts/dashboard/numbers.js, scripts/dashboard/running.js, scripts/dashboard/board-checks.js, scripts/dashboard/story-data.js, scripts/dashboard/story-life.js, scripts/dashboard/plain-words.js
# Board

## What it does

The Board shows what needs your answer, what is running, what comes next and what finished. This page describes the checked-out code on 26-12-2026; read by the owner on 26-12.

| Place | What you get | Code checked |
|---|---|---|
| Needs you | The server's waiting list, with answers, screen looks and commands to copy | `scripts/dashboard/needs.js`; `dashboard-src/board/needs/NeedRow.jsx` |
| Checks | This PC's red and running checks and GitHub's checks, with parts and logs | `scripts/dashboard/board-checks.js`; `dashboard-src/board/checks/ChecksStrip.jsx` |
| Agents and reports | Active agents, finished Codex jobs to collect and reports to read | `dashboard-src/board/agents/Strips.jsx` |
| Plan | Now, Needs you and Drift, Done and Detours, Next and Tracks; its goal and full lists load when opened | `dashboard-src/board/plan/PlanStrip.jsx`; `scripts/dashboard/status-band.js` |
| Done | Merged and closed stories since your previous visit, earlier days, and work still unfinished | `scripts/dashboard/done.js` |
| Stage columns | To do, Spec, Tests, Building, Checks, Look and Merge, plus configured extension stages | `scripts/dashboard/new/state.js`; `dashboard-src/board/data.js` |
| Edit layout | View menu: drag a head (touch: the six dots) to move, drag the lines to size; Done or Esc keeps it, Undo goes a step back, Standard layout resets; a section that lands behind the edit bar is scrolled into view | `dashboard-src/board/Board.jsx` |

## Agreed values

These are the behaviours implemented today, for future builders and reviewers to keep true. The source references are the evidence for this first reading, not old specs.

| Concern | Current behaviour | Code checked |
|---|---|---|
| One story record | Cards, Plan and Needs you share the server's `views` record; the browser uses the row's own stage if its record is behind it | `scripts/dashboard/story-view.js`; `dashboard-src/board/data.js` |
| Stage placement | A draft PR stays in Building until shipped, then Checks; a non-draft open PR can move a story to Merge; project extension stages take precedence | `scripts/dashboard/story-view.js`; `scripts/dashboard/placement.js` |
| Holds | A held story stays at its underlying stage with a hold mark; a To do hold is grouped in Next only when it is among the first six planned stories including held ones | `scripts/dashboard/story-view.js` |
| To do | Groups are Next, Not in a track, Later, On hold, New today, This week, Older, in that order; ideas share this column and snoozed ideas stay out | `dashboard-src/board/data.js` |
| Next | Eligible planned To do stories get places; the first six form Next; task counts omit moved or dropped tasks and agent reports, and parts have their own list | `scripts/dashboard/story-view.js` |
| Other columns | Failed stories come first, then quiet agents, working stories, still stories and holds; ties follow story order, then number | `dashboard-src/board/data.js` |
| Cards | Show title, track, plan place, workers, checks, steps or parts, hold reason and pictures when present; Merge can show open steps and unanswered lows | `dashboard-src/board/card-model.js`; `scripts/dashboard/story-view.js` |
| Tiles | A grid of 12: 4 to 12 wide, three in a row at most, the columns always full; a hidden section's room goes to the last of its row; under 900 px one column and no editing; the layout is stored at your first change | `dashboard-src/board/layout.js`; `sizes.js` |
| Stable reading | Columns retain their order while the pointer is inside; a column that had cards stays visible while an answer waits; cards load 20 at a time | `dashboard-src/board/columns/Columns.jsx`; `dashboard-src/board/Board.jsx` |
| Waiting list | Held, finished and inbox stories do not ask for answers; a story contributes its first applicable need, with red checks and drift added afterwards; known waits sort oldest first and drift sorts last | `scripts/dashboard/needs.js` |
| Start checks | No spec draft starts before the first round (your answers on the story); unattended, builds wait too (#1406) | `scripts/hooks/start-list.js`; `scripts/story/spec-ready.js` |
| Merge needs | A merge queued or running, with open steps, unanswered lows or a failed check does not ask the owner to merge; a recorded merge not yet written down belongs in Done | `scripts/dashboard/needs.js` |
| Merge ownership | A merge is left out only when trickster is known to merge it itself (automatic merging on, an approved verdict, a green ship no older than the newest build, no refused start at the current head (a risky one is tried once more), risky and ship-blocker rules allow it now); any doubt shows it | `scripts/story/needs-you.js`; `scripts/dashboard/needs.js` |
| Answering | Answers and looks fold their row and offer Undo for eight seconds; a refused answer reopens with its text and server reason; Merge and Collect copy a command | `dashboard-src/board/needs/NeedRow.jsx` |
| Connection | Lost connection or a missing write key disables answers; reconnecting shows a confirmation toast and restores the current page | `dashboard-src/board/Board.jsx` |
| Story check | An open PR uses GitHub's check state; otherwise the newest local branch check is shown while running or when its SHA still matches the branch head | `scripts/dashboard/story-view.js` |
| Check section | Local reds are reduced to the newest per branch and disappear behind a newer running check; red rows precede running rows and passed PRs; a separate count shows local passes today | `scripts/dashboard/board-checks.js`; `dashboard-src/board/checks/ChecksStrip.jsx` |
| Check details | Opening a check shows all parts and the selected part's log; failed or running parts come first; a local running check has Stop and a full-log link | `dashboard-src/board/checks/ChecksStrip.jsx` |
| Agents | Quiet agents precede finished Codex jobs and other running agents; cards show their story, duration and branch commits since their start; collection is a copied command | `scripts/dashboard/numbers.js`; `dashboard-src/board/agents/Strips.jsx` |
| Usual times | A lane's usual time is the median from up to five whole green runs, requiring two samples; an agent role uses up to ten finished jobs, requiring five | `scripts/dashboard/numbers.js` |
| Plan counts | The stretch shares count Done, Waiting, Working and To start; open stories below the line are counted separately; track waiting and working counts update independently of the cached plan | `scripts/dashboard/status-band.js` |
| Finished stories | Each finished story appears once, newest merge or end first; Put into and Dropped count as closed; a post-Merge extension can keep a finished story on the active Board | `scripts/dashboard/finished.js`; `scripts/dashboard/data.js` |
| New since visit | A merge counts as new if written down since the last visit or not written down yet; first visit uses zero, and activity after 30 quiet minutes starts another visit | `scripts/dashboard/finished.js`; `dashboard-src/board/seen.js` |
| Done lists | Results group New, Better, then undescribed; fixes and closed stories have their own lists; earlier days use the PC's calendar | `scripts/dashboard/done.js` |
| List heights | A list is as high as its first rows as drawn plus what is open; each half of Done keeps its own rows. A section with a set height scrolls inside: its lists (the Plan: only Next) show every row, Reports reads on at its last row, Done's halves fill it | `dashboard-src/shared/measured.js`; `dashboard-src/shared/Foot.jsx`; `dashboard-src/board/done/Done.jsx` |
| Done reads | Full lists load only once the section is opened and has come into view; every open list not read yet is read, also after Try again; while scrolled or reading an open row, new counts can update without replacing the lists; failed reads keep existing content and offer retry | `dashboard-src/board/done/use-done.js`; `dashboard-src/board/done/Done.jsx` |
| Search and filters | `/` focuses search; search covers names, numbers and labels plus finished matches; exact numbers rank first; filters are Needs you, Failed, Risky changes and Codex | `dashboard-src/board/tools/Tools.jsx`; `dashboard-src/board/data.js` |
| Search address | Search and filter use `?q=` and `?f=`; copying the address preserves them, and typing updates the current history entry | `dashboard-src/board/route.js` |
| Quick look | Right click, the menu key or Shift+F10 opens a read-only preview beside a story; it reads steps on demand and shares card wording for workers, needs and checks | `dashboard-src/board/look/QuickLook.jsx` |
| Story window data | The detailed read includes explanation, task lines and waiting questions, job card, documents, agent runs and history; moved tasks keep their destination; archived text is read from the archive | `scripts/dashboard/story-data.js` |
| History | Life points retain fact times; approval uses the latest genuine approval; plain history prefers the agent's own wording and merges repeated keyed events | `scripts/dashboard/story-life.js`; `scripts/dashboard/plain-words.js` |
| Story time | The story window and the merge line say the same sentence: how long an agent worked, what was waited for (a yes on the spec, the merge), and when no agent was at work; side by side counts once | `scripts/lib/story-clock.js` |

## Settings

| Setting or saved choice | Effect today | Code checked |
|---|---|---|
| `dashboard.wip.<stage>` | Supplies the stage column's limit value | `scripts/dashboard/new/state.js` |
| Project stage extensions | Adds columns, including stages after Merge; can keep stories on the Board after the normal finish | `scripts/dashboard/new/state.js`; `scripts/dashboard/data.js` |
| Active profile's `quietMinutes` | Time without activity before an agent is marked quiet; fallback is ten minutes; waiting and cloud agents do not acquire a quiet timer here | `scripts/dashboard/numbers.js` |
| `state.retentionDays` | Limits the completed agent runs included in a story's detailed read; fallback is 30 days | `scripts/dashboard/story-time.js` |
| Browser section choices | Open sections and check rows survive reload; the sections' order, widths and heights (`trickster-layout:<project>`) and split widths (`trickster-size:<project>`) are kept per project when browser storage works | `dashboard-src/board/Section.jsx`; `dashboard-src/board/sizes.js`; `dashboard-src/board/checks/ChecksStrip.jsx` |
| Panel sizes | Most lists start at five rows, Agents at seven, Plan's Next at eight; a section's lower edge sets its height in px, from 102 to its content's height, arrows 16 px, Enter or a double-click none; the wheel scrolls the list under the pointer; the Plan split is 30% through 70% | `dashboard-src/board/sizes.js`; `dashboard-src/board/plan/PlanStrip.jsx`; `dashboard-src/board/agents/Strips.jsx` |
| Visit | Browser storage keeps the last visit and activity per project; opening directly on a story delays recording activity until that story closes | `dashboard-src/board/seen.js` |

## Data

| Read | Contract today | Code checked |
|---|---|---|
| Snapshot | Story list, facts, plan, drift, active agents, Codex jobs, cards, checks and session form the server state; parent and level are removed from rows sent to this Board | `scripts/dashboard/data.js` |
| `/api/state` | Compact story rows plus `views`, needs, plan summary, agents, check summaries, Board checks, columns and `doneHead`; completed stories normally load separately | `scripts/dashboard/rows.js`; `scripts/dashboard/numbers.js`; `scripts/dashboard/new/state.js` |
| Compact rows | Only allowlisted fields leave the server; most text is clipped at 300 characters; the description's first sentence is clipped at a word around 80; the basic checks list holds ten runs | `scripts/dashboard/rows.js` |
| Live rows | A boot mismatch or missed sequence requests a resync; after 15 seconds of disconnection the age label says when the last message arrived | `scripts/dashboard/rows.js` |
| Freshness | A change shows within 2 s; a JSON record rewritten in place within 60 s; reports edited in place at the next tick | `scripts/dashboard/state-cache.js` |
| `/api/plan` | Full goal, steps and tracks; a track read returns its remaining stories | `scripts/dashboard/status-band.js` |
| `/api/done` | Summary or named list; ordinary pages hold 20 rows, `after` continues the list, `all=1` returns the remainder | `scripts/dashboard/done.js` |
| `/api/find?q=` | Up to six finished matches by title, short title, number, tag and kind; open search separately returns up to six | `scripts/dashboard/done.js`; `dashboard-src/board/data.js` |
| `/api/state/story/<id>` | Long text and detailed steps load on demand; missing archived text is named | `scripts/dashboard/story-data.js` |
| Agent visibility | Active records older than twelve hours are excluded; pulse listing and stop facts decide which remaining agents appear; finished stories have no active agent row | `scripts/dashboard/running.js`; `scripts/dashboard/data.js` |

## Why it is so

| Decision embodied in today's code | Reason visible in the implementation | Evidence |
|---|---|---|
| One server record per story | Cards and the Plan can say the same stage, task count and check state | `scripts/dashboard/story-view.js`; #965 |
| Compact rows and lazy detail | Finished stories and long text are fetched when needed instead of sent with each active snapshot | `scripts/dashboard/rows.js`; #911, #1175 |
| Shared needs list | The page draws the server's decisions instead of counting owner work a second way | `dashboard-src/board/data.js` |
| Frozen lists while reading | New activity can update counts without moving the row being read or answered | `dashboard-src/board/Board.jsx`; `dashboard-src/board/done/use-done.js` |
| One page per area | Board changes update this page in their own pull request | #1306, agreed 26-12-2026 |

## Tests

These existing tests cover the main contracts; they are the reading list for a Board change, not a claim that they were run for this documentation change.

| Contract | Test files |
|---|---|
| Tiles | `test/unit/board-layout.test.js`, `test/dashboard/board-tiles.test.js` |
| Shared record and card placement | `test/dashboard/board-one-record.test.js`, `test/unit/board-row-stays.test.js` |
| Board answers and view | `test/dashboard/new-board-answers.test.js`, `test/dashboard/new-board-view.test.js` |
| Finished stories | `test/dashboard/done-section.test.js`, `test/dashboard/done-section-list.test.js` |
| Area page delivery and gate | `test/unit/docs-structure.test.js`, `test/docs/docs-structure.test.js` |

## Folded specs

The Board specs, deleted on 28-12; git history keeps them.

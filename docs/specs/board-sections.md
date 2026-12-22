<!-- template: spec v4 -->
# Board sections: set heights, one story line, only what helps (#965)

Feature: each section of the board has its own set height and scrolls inside, every story line opens its story, and a section shows only what the owner acts on.
Targets: docs/specs/pictures/board-sections-1.png@7f2aa88, docs/specs/pictures/board-sections-2.png@5a3e1c0, docs/specs/pictures/board-sections-3.png@8af7619 (owner confirmed); 22-12, "yes, build it"
Components: header docs/specs/pictures/board-sections-part-header.png@c88597c; check docs/specs/pictures/board-sections-part-check.png@24c200f; agent docs/specs/pictures/board-sections-part-agent.png@804087a; plan docs/specs/pictures/board-sections-part-plan.png@df5cef8; resize docs/specs/pictures/board-sections-part-resize.png@ae8f445
Look: `docs/specs/board-look.md`, the drawing in words; where a value here differs, that file wins.
Goal: the owner, 22-12: "ask yourself what is the utility vs how to display it best".
Who: the owner, all day. Notifications, settings: none.
Way: long (it replaces sections of a page).

**Build items:** 1 set heights · 2 one story line · 3 reports without specs · 4 agents · 5 checks · 6 detours · 7 columns and 20 cards · 8 quiet head and small notes · 9 resizable panels · 10 font

Owner answers (22-12):
| Question | Answer |
|---|---|
| Understood, and spec now | yes |
| Plan and Tracks (after the first drawing) | a set height, scroll inside, not everything shown |
| The four boxes under the plan | 5 lines, scroll beyond, lazy loading |
| Agents | story, role, time, stuck; 22-12, after the drawing: keep the rich confirmed look, no plain list |
| The other unfinished Board stories (#989, #1016, #1019, #1045) | grouped here; the story window and the Checks page are the next group (#1186) |
| Checks | running and red only, GitHub included; keep the rich confirmed look |

## Problem
| Today | Effect | Where |
|---|---|---|
| Plan and Tracks share 312px, of which the Goal takes a part: four steps show beside seven tracks, their bottoms do not line up | looks unfinished, too little to read at once | `board/plan/plan.css` |
| A story is drawn by about nine components; in some only the number links, in some nothing | the owner clicks a title and nothing happens | `StoryRow`, `PlanSteps`, `PlanTracks`, `PlanTiles`, `PlanNow`, `Strips`, `ChecksStrip`, `Docs` |
| "All reports" lists every spec, dated by the last pull | hand-offs and night reports drown | `scripts/dashboard/reports.js` |
| The Agents list keeps an agent up to 12 h, with no sign that it is stuck | an ended agent looks at work | `scripts/dashboard/running.js` |
| Checks knows only this PC's checks | CI is the gate, so the strip says "No check is running" while GitHub runs | `board/checks/ChecksStrip.jsx` |
| Every story added to an open batch counts as a detour, planned ones too | 49 detours, few real | `scripts/dashboard/status-band.js` |

## Use cases
- Reads the plan and the tracks in place, each scrolled by itself → Spec value 1
- Opens a story from any line that names it → Spec value 2
- Finds the last hand-off or night report at once → Spec value 3
- Sees who works on what, and who is stuck → Spec value 4
- Sees what is being checked and what is red, on GitHub or this PC → Spec value 5
- Sees only unplanned work as a detour → Spec value 6
- Makes a section higher or a part wider, and finds it so again → Spec value 11

## User journeys
First and daily:
- 1. Open the Plan 2. running stories stand above finished ones, Steps has only what comes next. → test: board-sections
- 1. Drag Checks' edge two rows down 2. reload: still so 3. double-click: as before. → test: board-resize
- 1. Click a story's title 2. its window opens 3. close it: the page is where it was. → test: board-story-line
- 1. Done holds 79: "n more" 2. a click scrolls on, the box keeps its height. → test: board-sections
- 1. A PR's check runs on GitHub: "4 of 7 parts passed" 2. it turns red: on top, with the failed part. → test: board-checks-line
Failure and recovery:
- 1. The plan cannot be read 2. it says so and offers "Try again"; Now, Needs you and Drift still show. → test: board-sections
- 1. GitHub cannot be read 2. Checks says "GitHub: not read" and shows this PC's checks. → test: board-checks-line
- 1. An agent's process died 2. its line turns amber after the quiet time, and is gone when the list drops it. → test: board-agents-line
Another person or machine:
- 1. A project without GitHub 2. Checks shows this PC's checks, no GitHub words. → test: board-checks-line
- 1. An agent without a story 2. its line says its job and is no link. → test: board-agents-line
Leaving and off:
- 1. No batch 2. Detours and Done are left out. → test: board-sections
- 1. Keyboard only 2. Tab reaches a line once, then its buttons; Enter opens the story. → test: board-story-line

## Spec values
1. **Lists in set heights** (fixed-height panels with inner scroll). Order, contents and rows of every list: `board-look.md`.
   - Inside the Plan: Needs you beside Drift, Now, Done beside Detours, Steps beside Tracks. A story stands in one of Now, Steps, Done and Detours, never in two: one function sorts them on the server.
   - Steps holds only what has not started, in the plan's order; a done step is in Done, so no "Show done" under Steps.
   - A list is as high as its content up to its rows, whole rows only, then it scrolls inside. A live update never moves what is read: scrolled or a row open, only counts change.
   - One footer for every cut list: "n more", a click scrolls on by one view, at the end "Back to top". Never hides one single row.
   - An empty group is one line with its sentence. No batch: Done and Detours are left out.
   - Lazy loading: the plan's rows are read when the Plan opens; a list draws 20 rows, the next 20 near its end. `/api/plan` sends every row of Detours and Done (`TILE_LIMIT` goes).
   - The one slim scroll bar of `shared/base.css`, with room beside it; at a list's end the page scrolls on.
   - Replaces values 2 and 4 of `plan-panel.md`.
2. **One story line.** Every line that names a story opens it. One component, `shared/StoryLine.jsx`, has the title's link, the click area, the shade and the focus ring.

   | Part | Rule |
   |---|---|
   | Lead | optional: a stage sign, a dot, a tick |
   | Title | short title, one line, an ellipsis, full in `title`; the only link: `/story/<id>` |
   | Click area | the title's link covers the whole line; buttons and the PR link lie above it and keep their own action |
   | Facts | muted: `#id`, then the section's own facts, parted by " · " |
   | End | optional: state, time or one button |
   | Hover, focus | the line is shaded; a focus ring around the line |

   - Two lines (title over facts) everywhere; a story in an open track has one.
   - Own layout kept, only the link and the click area taken: Now (its pipeline bars), a track's stories (one line), the Plan row's "Next", a report's story.
   - The block "Needs you" with the Plan closed (`NeedRow.jsx`): the title is the link; the rest of its line still unfolds the answers.
   - Columns' cards, the hold list, the search and Done below the columns already link whole and stay.
   - "Open story" buttons go. The copy button of a number stays.
   - `#id`: under the title in a line of two rows. Now's "Story" heading goes.
   - Needs you, the box: the line opens the story; its button keeps the answer word. A row about Codex or a check without a story opens what it opens today.
   - A line without a story (a typed step, a red check on a branch) looks the same and is no link.
3. **Reports: hand-offs and night reports only.**
   - The Plan's list, "Show all" and their filters show Hand-off, Night report and Review. Specs and pictures are left out of the answer without `track` (`/api/reports`).
   - A spec is read in its story's window (already there). A track's "Notes and specs" stays.
   - Name: "Reports" (today "All reports"). Five rows, then "Show all n".
   - Newest first. "3 new" and "New" are what this browser has not opened yet (`createSeen`). "Latest" goes: it repeated these rows.
   - A subject has no commit number, no file path and no leading `#id` (the story stands in its own column).
4. **Agents at work: the confirmed cards (`dash-6.png`), finished.** Cards two across, a set height, scroll inside.
   - A card: tinted role icon, story title, role and model, `#id`, its time with a bar against the usual, its steps with ticks and times, the current one last with "now".
   - Where the steps come from: the commits on its branch since it started (subject and time, the last three), then what it does now (`doing`). An agent without commits shows only the "now" line. Nothing is invented.
   - Cost: commits are kept per branch sha, from the one branch listing of #1175; no git process on a redraw. The branch: `link.branch`, else the `agent-started` fact. The model is saved when the agent starts; unknown: left out.
   - A Codex job's card: "Wrote the change in n files", the first four names, "Finished". The runner saves the names in the job record when the job ends. "Collect the change" copies `trickster codex collect <id>` (collecting runs the job's code here, so it stays a command); "Hide the change" folds the names. No new write.
   - The title's link covers the card and opens the story; buttons lie above it. No "Open story", no Stop. An agent without a story shows its job and is no link.
   - Stuck: no sign of life for the profile's `quietMinutes` (default 10; 0: never): the card is amber, "quiet for 14 min". The server sends the time of the last sign and `quietMinutes`; the page counts.
   - Never stuck: a cloud agent, a Codex job, an agent with a shell call open.
   - An ended agent leaves at once. Order: stuck first, then the longest running. The closed row adds "1 quiet" in amber.
   - Now reads the same agent data: same role, time and amber quiet word. An agent at work wins over "On hold" in Tracks. In Now a story that waits for the owner stands first.
   - "usually" only from five or more finished jobs of the role. A job is one agent, all its working stretches added, without the idle time between (`numbers.js` counts every stretch as a job today, so a builder "usually takes 2 min").
5. **Checks: the confirmed panel (`dash-5.png`), finished; running and red only.** A set height, scroll inside.
   - The row: the segmented bar, the story, "1 of 4 parts passed, now the dashboard part"; with a red one "1 red" first.
   - A check unfolded: its part tiles joined by lines (tick; amber running tile with time and usual; waiting circle; red), and the box with what the running part says now, or the failing lines of a red one. "Full log" and Stop (asks first) for this PC, "Open on GitHub" for GitHub.
   - Several at once: red first, then the newest. The first is unfolded, each other is one line with its own small bar and unfolds on a click. Each says "GitHub" or "This PC". The title opens its story.
   - The state gets its own list, `boardChecks`, picked from all check records; the ten newest in `checks` stay as they are (cards and Now read them by place).
   - Red on this PC: only for `main` or the branch of an open story (the rule of `redChecks` in `needs.js`, "worked on" ones included), until a newer check of that branch starts or passes.
   - GitHub: the open PRs' checks the server already reads each minute (`scripts/dashboard/prs.js`), plus their parts, first failed part, start, end and address. The failing lines of a red one: one read when it turns red, kept until it changes (`gh run view --job <id> --log-failed`, GitHub Actions only, up to 16 MB, colour codes stripped): the first failing test with its lines, else the last 20 lines; unread or another service: the part's name and "Open on GitHub". Which checks count: today's filter in `ciOf`. The story: by `link.pr`, else by `link.branch`.
   - In a bar a failed part is red (the drawing left it grey).
   - Nothing runs and nothing is red: one quiet row, "All green, last one 12 min ago". "Before this one" leaves the board; the Checks page has it.
6. **Detours: unplanned work only.** `trickster story batch add <id> "<why>" --planned` marks the join as planned (`planned: true` in `batch.changes`): a step, no detour.
   - On a story already in the batch it marks its last join, so an open batch can be put right.
   - A sub-story whose main story is planned (from the start or by `--planned`) is planned too (`recordJoins`).
   - Without the flag: a detour, as today. `orchestrate/plan.md` says to use it when the next plan is added to an open batch.
7. **Columns: `board-stages-rest.md` is built here** (its values, pictures `board-columns-1` to `-3` and test plan), with one change to its R1: the page keeps scrolling, since an open Plan is taller than a screen. `.cols` scrolls sideways only; each column keeps its own list scroll and height.
8. **Quiet head and small notes.**
   - Nothing needs the owner: no "Needs you" block; the head says "Nothing needs you" as a small green chip (#1016).
   - Every work in progress shows (#1045): agents, Codex jobs, checks of this PC and GitHub, stories in flight in Now. No further list.
   - Punch list Dashboard, notes about these files: 14, 22, 23, 25 to 31. Notes 10 and 24 are answered by value 1.
9. Every text is a JSX text node; no project's own words; each file under 260 lines.

10. **One look for all parts**: headers, groups, rows, tiles, colours, type: `board-look.md`. A closed section with something red is red. A tile only where the owner acts and for who holds a story. Orange words only in Needs you.
11. **Resizable panels** (splitters with **container queries**).
    - An open section's lower edge sets its height in whole rows; the line between the halves of a pair sets their width. Double-click or Enter resets.
    - By keyboard: `role="separator"` with its values, arrows, Home, End.
    - Kept per browser (local storage), read safely: a broken or foreign value counts as none. A closed section ignores it; fewer rows than the size: the list closes up. A live update never writes it.
    - Every part follows its own panel's width, never the window's. Limits and widths: `board-look.md`, "Resizing" and "Narrower".
12. **The font ships with the dashboard**: Inter (`inter-latin-wght-normal.woff2`, 48 KB, SIL Open Font License, its text beside it) in `scripts/dashboard/assets/`, served by the dashboard itself, no outside address. Not loaded: Segoe UI, nothing jumps.

## Reuse
`StoryRow.jsx` (its two lines become `StoryLine`), `Head`, `Dot`, `Glyph`, `Copy`, `Strip`, the scroll draw of `Columns.jsx`, `useDocs`, `createPrs`, `quiet` of `scripts/story/agents-cli.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The look, the lists, the story line, lazy loading, the font | 1, 2, 10 |
| B | Agents and Checks: the confirmed panels, finished | 4, 5 |
| C | Reports without specs, planned joins | 3, 6 |
| D | Columns, 20 cards, quiet head, small notes | 7, 8 |
| E | Resizable panels | 9 |

## Touches
| What | Files |
|---|---|
| Look, font, resize | `dashboard-src/board/board.css`, new `dashboard-src/board/Section.jsx`, `Group.jsx`, `ListFoot.jsx`, `Splitter.jsx`, `sizes.js` (all `dashboard-src/board/`), `dashboard-src/shared/Lines.jsx`; `scripts/dashboard/assets/inter-latin-wght-normal.woff2`, `scripts/dashboard/assets/inter-OFL.txt`, `scripts/dashboard/server.js` (its assets are read as text today, the font is bytes), `scripts/dashboard/new/page.js`; `dashboard-src/shared/Strip.jsx` goes when nothing imports it |
| Shared | new `dashboard-src/shared/StoryLine.jsx`, `dashboard-src/shared/parts.css`; `dashboard-src/board/plan/StoryRow.jsx` goes (its `PrLink` moves) |
| Plan | `dashboard-src/board/plan/PlanStrip.jsx`, `PlanNow.jsx`, `PlanSteps.jsx`, `PlanTracks.jsx`, `PlanTiles.jsx`, `Docs.jsx`, `plan.css` |
| Agents, Checks, Needs | `dashboard-src/board/agents/Strips.jsx`, `dashboard-src/board/checks/ChecksStrip.jsx`, `dashboard-src/board/needs/NeedRow.jsx`, `dashboard-src/board/needs/needs.css`, the css of the two strips, `dashboard-src/board/Board.jsx` |
| Server | `scripts/dashboard/status-band.js`, `documents.js`, `running.js`, `rows.js`, `prs.js`, `numbers.js`, `needs.js`, `new/state.js` (all in `scripts/dashboard/`), `scripts/lib/gh.js`, `scripts/codex/jobs.js`, `scripts/hooks/agents-status.js`, `scripts/story/plan-computed.js`, `scripts/story/status.js` |
| Columns, head | `dashboard-src/board/columns/Columns.jsx`, `dashboard-src/board/columns/Card.jsx`, the columns' css, `dashboard-src/board/needs/Needs.jsx`, `dashboard-src/shared/base.css`, `dashboard-src/shared/Copy.jsx`, `scripts/dashboard/tokens.js` |
| Batch | `scripts/story/batch.js`, `skills/orchestrate/plan.md` |
| Built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Notes | `docs/specs/plan-panel.md` (values 2 and 4), `docs/specs/dashboard-complete.md` (values 5 and 6), `docs/rules/dashboard-look.md`, `docs/rules/taste.md` (five lines of `board-look.md`), new `docs/changes/965-board-sections.md` |
| New tests | `test/dashboard/board-sections.test.js`, `board-story-line.test.js`, `board-agents-line.test.js`, `board-checks-line.test.js`, `board-resize.test.js`, `test/story/batch-planned.test.js`, `test/dashboard/board-columns-width.test.js`, `test/dashboard/board-columns-more.test.js`, `test/dashboard/board-quiet-head.test.js` |
| Old tests that change | plan-panel-columns, plan-panel-tiles, plan-panel-now, new-plan-full, new-plan-docs, new-board-view, new-story-window (lines 31 and 40), `test/unit/dashboard-new-board.test.js` (line 53), `test/helpers/new-board-sample.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Boxes with "Show all" in place | owner: a set height, scroll inside |
| Free tiles, moved anywhere | owner: drag the edges only |
| The whole row as `<a>` | a PR link or a button inside a link is invalid and breaks the keyboard |
| Specs behind a filter | they are found in their story |
- Out: the Checks page's look (#1018), Group by (#968), phones, the story window, the generated report and pictures on cards (#1186).
- Joins here: #1016, #1019, #1045, and the Agents, Checks and Board parts of #989.

## Threat model
- A PR's check name and address come from GitHub: names and log lines are text; an address is a link only when it starts with `https://github.com/`.
- No new write.

## Design probe
Uncovered: a very low window, where a list's inner scroll and the page's meet.
General form: every list has a set height in whole rows and scrolls inside; a story is always the same line.
Wins: the page has one calm shape at any amount of data, and one line to learn.
Cost: long lists are read through a window; a longer plan answer (about 80 done rows, read only when the Plan opens).
Changeability: rows shown and rows drawn are two constants; line, group and footer are one component each; sizes and colours are variables.

## Rollout
- After #1175 (it changes `board/done/`, `board/tools/`, `plan.css`, `parts.css`, `Board.jsx` and `/api/state`).
- No setting, no migration. After the update the orchestrator marks the planned stories of the open batch with `--planned`.

## Contract
| New | Shape |
|---|---|
| `detours`, `done` in `/api/plan` | every row, no longer 12 |
| `agents[]` in `/api/state` | adds `doingAt` (null: never stuck), `model`, `steps: [{ text, at }]` (at most 3 commits), `job`; beside the list `quietMinutes` |
| a Codex job in `agents`, running or finished and not collected | adds `files` (at most 4 names and the total) |
| `boardChecks` in `/api/state` | this PC's running checks and the red ones of value 5, with their parts |
| `prChecks` in `/api/state` | `[{ pr, story, state, parts: [{ name, state, seconds }], failed, lines, startedAt, endedAt, url }]`, running and red only; absent: no GitHub; null: not read |
| `batch.changes[].planned` | true for `batch add --planned` |

## Test plan
Journey board-sections (`test/dashboard/board-sections.test.js`):
- the lists' order; no story in two of Now, Steps, Done, Detours, for a detour at work, a waiting step and a done step; rows per list and the footer's count, never for one row; 80 rows: the box keeps its height, 20 drawn, 20 more near the end, no request; an empty group; the plan's failure line
Journey board-resize (`test/dashboard/board-resize.test.js`):
- rows and share kept and read back; a broken value counts as none; limits; keys; reset; a live update writes nothing
Rule board-font (in `board-sections`): the font is served with its type, the licence lies beside it, no outside address in the page
Journey board-story-line (`test/dashboard/board-story-line.test.js`):
- every listed section opens its story: one link a line to `/story/<id>`; the PR link and buttons keep their own action; the Needs line still unfolds its answers; no link without a story; markup in a title stays text
Journey board-agents-line (`test/dashboard/board-agents-line.test.js`):
- a card shows role, model, time, the last three commits and the "now" line; none invented without commits; quiet turns amber at `quietMinutes` on the page's clock, 0 never; never for a cloud agent, a Codex job or an open shell call; stuck first; an ended agent is gone; a Codex job's card collects and hides; a resumed agent counts once in "usually"
Journey board-checks-line (`test/dashboard/board-checks-line.test.js`):
- red first and until replaced, unfolded with its red part and its failing lines; the others unfold on a click; a red branch of no open story is left out; GitHub parts from the rollup, only counting checks; one `gh` read per red check, none on a redraw; no GitHub, unread GitHub, unread lines; a foreign address is no link
- Rule batch-planned: `--planned` is a step and no detour, also on a story already inside and for the sub-stories of a planned main story; without it, a detour
- Rules board-columns-width and board-columns-more: as in `board-stages-rest.md`; the page still scrolls with the Plan open
- Rule board-quiet-head: nothing waits: a chip in the head and no block; one thing waits: the block

## Critique
Critic, 22-12, 8 findings, all taken:
| # | Finding | Now in |
|---|---|---|
| 1 | red checks of dead branches never leave | value 5 |
| 2 | the "Needs you" block unfolds on a click | value 2 |
| 3 | which lines are one or two rows; the closed Checks row | values 2, 5 |
| 4 | sub-stories and stories already inside missed `--planned` | value 6 |
| 5 | false or missing "stuck" | value 4 |
| 6 | GitHub data without end time, "no GitHub" and "not read" the same | value 5, Contract |
| 7 | paging by request repeats rows: cut | value 1 |
| 8 | Touches and old tests incomplete | Touches |

Critic, second pass, 22-12, 5 findings, all taken: Collect copies its command, Codex files saved by the runner, steps and model without a git process per redraw, `boardChecks`, which log lines are read.

Draft read of the drawing, 22-12, 8 findings: taken in values 1 to 5. Not taken: one list instead of Now and Agents (the owner chose an Agents line; both now read the same data), Drift folded behind its command (five lines, then scroll is settled).

## Status
- 22-12: critic (two passes) and draft read taken, the Board leftovers grouped in.
- 22-12, evening: the whole board drawn again with the owner in twelve drawings, read by two fresh critics (12 and 8 findings, all taken), accepted: "yes, build it". Resizable panels and the font are new. Next: a fresh critic on this text, the tests. Build after #973 and #1181.

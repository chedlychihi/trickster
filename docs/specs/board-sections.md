<!-- template: spec v4 -->
# Board sections: set heights, one story line, only what helps (#965)

Feature: each section of the board has its own set height and scrolls inside, every story line opens its story, and a section shows only what the owner acts on.
Targets: docs/specs/pictures/board-sections-1.png@976cc7c, docs/specs/pictures/board-sections-2.png@5523303, docs/specs/pictures/board-sections-3.png@82e7270 (owner confirmed); 22-12, "yes", then the four redrawn parts of value 10, "better now yes". Before them: `dash-5.png`, `dash-6.png`, `plan-panel-polish.png`
Goal: the owner, 22-12: "ask yourself what is the utility vs how to display it best".
Who: the owner, all day. Notifications, settings: none.
Way: long (it replaces sections of a page).

**Build items:** 1 set heights · 2 one story line · 3 reports without specs · 4 agents · 5 checks · 6 detours · 7 columns and 20 cards · 8 quiet head and small notes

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

## User journeys
First and daily:
- 1. Open the Plan with 9 steps left and 12 tracks 2. seven steps show 3. scroll them: the tracks stay 4. open a track: it scrolls inside. → test: board-sections
- 1. Click a story's title anywhere 2. its window opens 3. close it: the page is where it was. → test: board-story-line
- 1. Done holds 79 2. five lines show 3. scroll inside the box: 20 more are drawn. → test: board-sections
- 1. A PR's check runs on GitHub 2. Checks shows the story and "4 of 7 parts passed" 3. it turns red: the line goes on top with the failed part. → test: board-checks-line
Failure and recovery:
- 1. The plan cannot be read 2. it says so and offers "Try again"; Now, Needs you and Drift still show. → test: board-sections
- 1. GitHub cannot be read 2. Checks says "GitHub: not read" and shows this PC's checks. → test: board-checks-line
- 1. An agent's process died 2. its line turns amber after the quiet time, and is gone when the list drops it. → test: board-agents-line
Another person or machine:
- 1. A project without GitHub 2. Checks shows this PC's checks, no GitHub words. → test: board-checks-line
- 1. An agent without a story 2. its line says its job and is no link. → test: board-agents-line
Leaving and off:
- 1. No batch 2. Detours and Done are left out, Needs you and Drift share the width. → test: board-sections
- 1. Keyboard only 2. Tab reaches a line once, then its buttons; Enter opens the story. → test: board-story-line

## Spec values
1. **Set heights** (fixed-height panels with inner scroll).
   - The Goal and Steps column and the Tracks column are one panel: same top, same bottom. The headers stay, the lists scroll inside.
   - Steps shows seven whole rows. Tracks fills the same height, whole rows while every track is closed; an open track scrolls inside, its own line stays on top.
   - Now shows at most five rows, then scrolls; its head row stays.
   - The one slim scroll bar of `shared/base.css`, with room beside it: it never touches a text or a button.
   - A list shorter than its height keeps the height, so the page does not jump.
   - Done steps stay folded in one "n earlier steps" row. An open track shows 12 stories, then "Show n more", as today.
   - The four boxes (Needs you, Drift, Detours, Done) are equal: at most five rows, then they scroll inside. A box with fewer rows takes the height of the tallest box in its row.
   - Lazy loading: the plan's rows are read when the Plan opens; a box draws 20 rows, the next 20 when it is scrolled near its end. `/api/plan` sends every row of Detours and Done (`TILE_LIMIT` goes).
   - "and n more" goes; the count is in the head.
   - Order on the page: Needs you (Plan closed), Checks, Agents, Plan, the columns. In the open Plan: the four boxes, Now, Goal and Steps beside Tracks, Reports. What asks for the owner stands first.
   - The "n gaps" chip shows only while the Plan is closed. A detour's facts are `#id` and when it joined, the reason in `title`. Done has one count.
   - A step's word only when it says something: "Building", "Waits for you", "after #n"; a step that is simply next has none.
   - Replaces value 4's heights (312, 176, 258px) in `plan-panel.md`; the new ones stand in the picture.
2. **One story line.** Every line that names a story opens it. One component, `shared/StoryLine.jsx`, has the title's link, the click area, the shade and the focus ring.

   | Part | Rule |
   |---|---|
   | Lead | optional: a stage sign, a dot, a tick |
   | Title | short title, one line, an ellipsis, full in `title`; the only link: `/story/<id>` |
   | Click area | the title's link covers the whole line; buttons and the PR link lie above it and keep their own action |
   | Facts | muted: `#id`, then the section's own facts, parted by " · " |
   | End | optional: state, time or one button |
   | Hover, focus | the line is shaded; a focus ring around the line |

   - Two lines (title over facts): Steps and the four boxes.
   - Own layout kept, only the link and the click area taken: Now (its pipeline bars), a track's stories (one line), the Plan row's "Next", a report's story.
   - The block "Needs you" with the Plan closed (`NeedRow.jsx`): the title is the link; the rest of its line still unfolds the answers.
   - Columns' cards, the hold list, the search and Done below the columns already link whole and stay.
   - "Open story" buttons go. The copy button of a number stays.
   - `#id`: under the title in a line of two rows; muted right after the title in a line of one row. Now's "Story" heading goes.
   - Needs you, the box: the line opens the story; its button keeps the answer word. A row about Codex or a check without a story opens what it opens today.
   - A line without a story (a typed step, a red check on a branch) looks the same and is no link.
3. **Reports: hand-offs and night reports only.**
   - The Plan's list, "Show all" and their filters show Hand-off, Night report and Review. Specs and pictures are left out of the answer without `track` (`/api/reports`).
   - A spec is read in its story's window (already there). A track's "Notes and specs" stays.
   - Name: "Reports" (today "All reports"). Five rows, then "Show all n".
   - The newest night report stands first, then the rest by date. "Latest" goes: it repeated these rows.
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

10. **Four parts redrawn** (owner 22-12; where an older value differs, this one and the pictures win).
    - Section headers: bar, then the answer in bold ("1 red, 4 running"), then the story in muted text (Plan: "Next: …"); only a time at the right.
    - Story line: number in its own column in Now and Tracks; a PR number has no box.
    - Status chips 96 px, box buttons 62 px, both lined up at the right.
    - Reports: a dot and a plain word for the kind; the story column shows the title at 560 px.
    - A failed part is red in its bar.

## Reuse
`StoryRow.jsx` (its two lines become `StoryLine`), `Head`, `Dot`, `Glyph`, `Copy`, `Strip`, the scroll draw of `Columns.jsx`, `useDocs`, `createPrs`, `quiet` of `scripts/story/agents-cli.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Set heights, the story line, the boxes' lazy loading | 1, 2 |
| B | Agents and Checks: the confirmed panels, finished | 4, 5 |
| C | Reports without specs, planned joins | 3, 6 |
| D | Columns, 20 cards, quiet head, small notes | 7, 8 |

## Touches
| What | Files |
|---|---|
| Shared | new `dashboard-src/shared/StoryLine.jsx`, `dashboard-src/shared/parts.css`; `dashboard-src/board/plan/StoryRow.jsx` goes (its `PrLink` moves) |
| Plan | `dashboard-src/board/plan/PlanStrip.jsx`, `PlanNow.jsx`, `PlanSteps.jsx`, `PlanTracks.jsx`, `PlanTiles.jsx`, `Docs.jsx`, `plan.css` |
| Agents, Checks, Needs | `dashboard-src/board/agents/Strips.jsx`, `dashboard-src/board/checks/ChecksStrip.jsx`, `dashboard-src/board/needs/NeedRow.jsx`, `dashboard-src/board/needs/needs.css`, the css of the two strips, `dashboard-src/board/Board.jsx` |
| Server | `scripts/dashboard/status-band.js`, `documents.js`, `running.js`, `rows.js`, `prs.js`, `numbers.js`, `needs.js`, `new/state.js` (all in `scripts/dashboard/`), `scripts/lib/gh.js`, `scripts/codex/jobs.js`, `scripts/hooks/agents-status.js`, `scripts/story/plan-computed.js`, `scripts/story/status.js` |
| Columns, head | `dashboard-src/board/columns/Columns.jsx`, `dashboard-src/board/columns/Card.jsx`, the columns' css, `dashboard-src/board/needs/Needs.jsx`, `dashboard-src/shared/base.css`, `dashboard-src/shared/Copy.jsx`, `scripts/dashboard/tokens.js` |
| Batch | `scripts/story/batch.js`, `skills/orchestrate/plan.md` |
| Built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Notes | `docs/specs/plan-panel.md` (values 2 and 4), `docs/specs/dashboard-complete.md` (values 5 and 6), `docs/rules/dashboard-look.md`, new `docs/changes/965-board-sections.md` |
| New tests | `test/dashboard/board-sections.test.js`, `board-story-line.test.js`, `board-agents-line.test.js`, `board-checks-line.test.js`, `test/story/batch-planned.test.js`, `test/dashboard/board-columns-width.test.js`, `test/dashboard/board-columns-more.test.js`, `test/dashboard/board-quiet-head.test.js` |
| Old tests that change | plan-panel-columns, plan-panel-tiles, plan-panel-now, new-plan-full, new-plan-docs, new-board-view, new-story-window (lines 31 and 40), `test/unit/dashboard-new-board.test.js` (line 53), `test/helpers/new-board-sample.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Boxes with "Show all" in place | owner: scroll beyond five |
| The whole row as `<a>` | a PR link or a button inside a link is invalid and breaks the keyboard |
| Specs behind a filter | they are found in their story |
- Out: the Checks page's look (#1018), Group by (#968), narrow widths, the story window, the generated report and pictures on cards (#1186).
- Joins here: #1016, #1019, #1045, and the Agents, Checks and Board parts of #989.

## Threat model
- A PR's check name and address come from GitHub: names and log lines are text; an address is a link only when it starts with `https://github.com/`.
- No new write.

## Design probe
Uncovered: a very low window, where a list's inner scroll and the page's meet.
General form: every list has a set height in whole rows and scrolls inside; a story is always the same line.
Wins: the page has one calm shape at any amount of data, and one line to learn.
Cost: long lists are read through a window; a longer plan answer (about 80 done rows, read only when the Plan opens).
Changeability: rows shown and rows drawn are two constants; the line is one component.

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
- Plan and Tracks have one height and scroll inside in the built css; seven whole steps; Now five rows; a box shows five rows; 20 rows drawn, 20 more on scroll, no request; the plan's failure line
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
- 22-12: critic (two passes) and draft read taken, two corrections of the owner in, pictures confirmed, the Board leftovers grouped in. Next: the tests. Build after #1175.

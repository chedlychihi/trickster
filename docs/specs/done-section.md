<!-- template: spec v4 -->
# Done section of the board: what is finished, for you, at one look (#1194)

Feature: the board's Done section says how much is new since you last looked, what each thing does for you, how the night went, and what came before.
Targets: docs/specs/pictures/done-section-part-head.png@1acf2b7, docs/specs/pictures/done-section-part-went.png@cb1563f, docs/specs/pictures/done-section-part-row.png@78c6c46, docs/specs/pictures/done-section-part-days.png@c56c1f7 (owner confirmed)
Way: long; no whole page is drawn (user, 23-12): four part sheets and the layout note
States: full docs/specs/pictures/done-section-part-row.png; empty docs/specs/pictures/done-section-part-head.png; narrow docs/specs/pictures/done-section-part-row.png
Components: new head docs/specs/pictures/done-section-part-head.png@1acf2b7 (nearest the board's section header: no count since you last looked); new went docs/specs/pictures/done-section-part-went.png@cb1563f (nearest the Plan's Now row: one story, not three things); variant row docs/specs/pictures/done-section-part-row.png@78c6c46 (story line plus what it does for you); new days docs/specs/pictures/done-section-part-days.png@c56c1f7 (nearest an open track: stories, not days)
Goal: the user, 23-12: what got finished, what does it do for me, did the night go well, where is its report or picture.
Who: the user of any project, in the morning after a night run and when coming back to the PC. Notifications, settings: none.
Reuse: `mergedSince` of `scripts/story/changes.js` (the merges `/recap` counts); `allAgentRuns` of `scripts/dashboard/numbers.js`; `ghAsync`; from #965 `viewsOf`, `Section`, `Group`, `ListFoot`, `Splitter`, `StoryLine`, Quick look and the kept list of opened reports.
Not included: writing recap lines (#1010), the story window and the Checks page (#1186), phones, a release line and "Copy as text" (offers without a yes), why a story is not finished.

**Shared look** (header, group line, rows, colours, type): `board-cards-1` to `-5`, then `board-sections-*`, of the board story (#965); where they differ, board-cards wins. They come with its merge, so the line `Targets:` does not name them yet. No older dashboard spec or picture is a target, and nothing of the old Done section is kept for its own sake.

| File | Holds |
|---|---|
| this one | agreement, values, build, tests |
| `done-section-look.md` | problems, content, references, the four parts, layout |
| `done-section-data.md` | the server's answers, what opens and closes each thing, old tests |

Built after "Board: one column per stage, 20 cards at a time" (#965, `board-sections.md`), before "Story window and Checks page" (#1186).

## Screen brief
`done-section-look.md`, same heading.

## Content
`done-section-look.md`, same heading.

## Layout note
`done-section-look.md`, same heading.

## Use cases
- Comes back in the morning and sees how much is new → Spec value 5
- Reads what a finished story does for them → Spec value 7
- Presses F5 and still sees what is new → Spec value 3
- Opens the night's report, the story that is not finished, or the red run → Spec value 6
- Looks at the pictures of the result without leaving the board → Spec value 7
- Finds what came on Monday → Spec value 8
- Sees a story merged on GitHub once, in Done → Spec value 1
- Goes from the Plan's "34 of 43 stories done" to what is done → Spec value 4
- Uses it in a project without GitHub, reports or recap lines → Spec value 6
- Wants to send the list to a friend → Not included

## User journeys
First and daily:
- 1. Opens the board after a night 2. the closed head says "13 since yesterday 23:00", 1 not finished 3. opens it: New, Better, small fixes. → test: done-section
- 1. Presses F5 2. the same 13 3. comes back after an hour: only what came since. → test: done-visit
- 1. Opens Monday 2. its merged stories 3. a click opens one. → test: done-days
- 1. Opens the night report 2. "New" is gone. → test: done-went
Failure and recovery:
- 1. The list cannot be read 2. one line with "Try again", the board stands. → test: done-section
- 1. GitHub cannot be read 2. "Main not read", never green. → test: done-went
- 1. A story has no recap line 2. it stands under "Not described yet" 3. the line is written: it moves to its group. → test: done-section
Another person or machine:
- 1. First visit, or another browser 2. "20 in the last 24 hours", no bar. → test: done-visit
- 1. A new project without GitHub 2. "Nothing finished yet", does not open. → test: done-section
- 1. Two tabs of one browser 2. both have the same visit. → test: done-visit
Leaving and off:
- 1. A tab stays open overnight 2. the first move in the morning starts a new visit, without a reload. → test: done-visit
- 1. The browser keeps nothing 2. the last 24 hours, as on a first visit. → test: done-visit

## Spec values
1. **One list of finished stories.** Every ended story stands in Done once. A project's own stage after Merge keeps its story until that stage ends, as today. First match wins:

   | A story that | Is |
   |---|---|
   | ended as `put into` or `dropped` | closed |
   | has a merge that is work (`mergedSince`), or `resolution.pr`, or `resolution.merged` | merged |
   | GitHub shows as merged and nobody has written down yet | merged |
   | ended otherwise (`answered`, `done` with a reason) | closed |
   - Closed says "Put into #<id>, <short title>", else its reason as written, else "No reason given".
   - The board's Drift no longer lists "merged, not done"; `trickster story status` still does.
2. **Time and "new".** The time shown and the order are the newest merge's (`data.at`), for a closed one its end. New is what was written down after you last looked: a merge the watcher saw late still counts as new.
3. **A visit** is one stay on the Board. It ends after 30 minutes without pointer, key or focus on that page; "you last looked" is the end of the visit before. A reload or a second tab stays in the visit. Kept per project in this browser, sent only to this dashboard. No earlier visit or no storage: the last 24 hours.
4. **Place.** Right under the Plan. The page head's link "n finished since you left" goes. "34 of 43 stories done" in the Plan's header is a button that opens Done and scrolls to it, without opening or closing the Plan. The Plan keeps its own two lists of finished stories.
5. **Head**: part 1. The number is merged stories only. "Started, not finished": worked on since you last looked by an agent or Codex, and past Spec now, on hold too. Orange: an entry of the needs list that is no check and no drift.
6. **How it went**: part 2, each block only when it has something to say.
   - Report: the newest `night-report-*.md` written since you last looked, in `session-reports/` of the checkout or of a worktree under `devEnv.worktreeRoot`; one name twice: the newer file.
   - Main: finished runs of `branches.base` on GitHub. Red when a workflow's newest finished run failed; cancelled and skipped ones say nothing. Green: only when it was red since you last looked, "again since" the first pass after it. The newest 50 runs are read; more in the time: "the last 50 runs, none passed".
   - GitHub not read: "Main not read". No GitHub: no block.
7. **Since you last looked**: part 3. Groups and words come from `recap` on the story, unchanged, also when a later merge is newer than the line, as `/recap` does. Pictures: those labelled "After"; the word or Space opens Quick look on them.
8. **Earlier days**: part 4. A day holds what is not new, by this PC's calendar. Nothing new: the newest day stands open.
9. **States.** Rows are read when the section is open and in view, 20 at a time. A live update never moves what is read: scrolled or a row open, only counts change. A failed read keeps what is shown, with "Try again".
10. **Every state ends**: what opens it, what closes it and who notices if not: `done-section-data.md`, "What opens and closes each thing".

## Parts
One builder after the other, one branch, one pull request. The new section stands on the screen after part A; each part brings only the data it shows, and builds `app.js` and `app.css`.

| Part | One concern | Build items |
|---|---|---|
| A | The new section on the board, its head | 4 |
| B | Stories since you last looked | 4 |
| C | Earlier days | 3 |
| D | How it went | 4 |
| E | The visit | 2 |
| F | What the old section leaves behind | 4 |

- A: section under the Plan, old one and its link go · head in its cases · merged or closed, with time · `doneHead`
- B: rows with and without a line · small fixes and closed ones open in place · pictures in Quick look · `/api/done` for them
- C: day rows · an open day · their data
- D: the line and the list of the unfinished · report, worktrees too · main's runs read · main's words
- E: keep and end a visit · read again when a new one starts. Until then "last looked" is the time kept today
- F: the Plan's button · Drift · `numbers` and `doneSince` go · look rules, old specs, change note

## Touches
**Files and callers** (names from #965 as its spec gives them)

| Part | Files |
|---|---|
| A | `dashboard-src/board/Board.jsx`, `dashboard-src/board/done/Done.jsx`, `dashboard-src/board/done/done.css`, new `dashboard-src/board/done/words.js`, `dashboard-src/shared/Frame.jsx` (`jump` goes); new `scripts/dashboard/finished.js`, `scripts/dashboard/new/state.js` (`doneHead` beside `views`) |
| B | new `dashboard-src/board/done/Rows.jsx`, `dashboard-src/board/done/use-done.js`, `dashboard-src/board/look/QuickLook.jsx` (starts on a given picture), `scripts/dashboard/done.js` |
| C | new `dashboard-src/board/done/Days.jsx`; `done.js`, `use-done.js` again |
| D | new `dashboard-src/board/done/Went.jsx`, new `scripts/dashboard/github-runs.js`, `scripts/dashboard/prs.js` (starts its read), `scripts/dashboard/reports.js`; `done.js` again |
| E | `dashboard-src/board/seen.js`, `dashboard-src/shared/store.js`, `dashboard-src/main.jsx` |
| F | `dashboard-src/board/plan/PlanStrip.jsx`, `scripts/dashboard/needs.js`, `scripts/dashboard/status-band.js` (the Plan's list takes a merged story), `scripts/dashboard/numbers.js` (only Done read `numbersOf`), `scripts/dashboard/rows.js`, `scripts/dashboard/server.js` (same line) |
| F, docs | `docs/rules/dashboard-look.md`, `docs/rules/taste.md`, new `docs/changes/1194-done-section.md`; a line each: `docs/specs/keep-light.md` (value 3), `docs/specs/new-dashboard.md` (value 5), `docs/specs/board-look.md` ("Order"), `docs/specs/board-lists.md` ("merged, but not done") |
| each, built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |

No file outside the dashboard, its tests and `docs/` changes.
- A section imports no other section (`section-folders`): `Board.jsx` hands Done the report window and Quick look.
- `server.js` has 259 lines and gains none: `github-runs.js` keeps its last answer, `done.js` reads it there.

**Old tests**: `test/dashboard/new-board-done.test.js` goes; the others: `done-section-data.md`, "Old tests".
**Lanes**: dashboard, unit, story, docs
**Build items**: 21
**In flight**: #965 first. #1186 after it: its `github-runs.js` extends the one made here.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Main's block waits for #1186's store of GitHub runs | the morning's question stays open until then; this small reader is that store's first piece |
| Count merges, as `/recap`, instead of stories | a reopened story would stand in Done and in its column |
| New by the merge's own time | a merge written down late would never be new |

## Threat model
A sloppy agent, never a hostile one. Bug classes: closed shown as merged, unread as green, a result never new, text run as markup.
- Titles, recap lines, reasons, file and job names are text. A run's address is a link only when it starts with `https://github.com/`.
- Reports: a worktree folder's name is letters, digits, ".", "_" and "-"; its real path lies inside the repository; links are refused as today.
- Only reads. `gh` gets an argument array and 10 seconds.

## Design probe
Uncovered: a merge made outside trickster without a story → Not included.
General form: finished work is told by what it gives and since when it is new; `finished.js` is the one place that says merged or closed.
Wins: the morning's questions on one screen; the first piece of #1186's GitHub store.
Cost: one `gh` call a minute while a page is open, one more for a new red run; the list is kept until story, fact, run or view files change.
Changeability: a new kind of recap line is one row in one list; a new end is one row of value 1.

## Rollout
- After #965 is merged. No setting, no migration, nothing to undo.
- `trickster-seen:<project>` in the browser changes from a number to `{ base, at }`; an old number counts as no earlier visit, once.
- A page left open over the update keeps its old code; its Done list is right after a reload.

## Contract
New: `doneHead` in `/api/state`, a new shape of `/api/done`. Gone: `doneSince`, `numbers`. Field by field: `done-section-data.md`.

## Test plan
Journey done-section (`test/dashboard/done-section.test.js`):
  1. A story of each row of value 1, one reopened, one in a project's stage after Merge → merged, closed or not there; none twice, none in Drift
  2. 13 merged and 1 started since the last look → the closed head's words and pieces; 25 → shares; nothing new → "None since"; no story ever → does not open
  3. Lines of all kinds, some, none → the groups and their order; two names and "and 5 more"; closed ones with target, with reason, with neither
  4. A line written while the section is open → the story moves; scrolled → only the counts change
  5. 45 rows → 20, 40, 45, none twice; a failed read → "Try again", the rows stay; markup in a title, a line and a reason stays text
  6. The Plan's button opens Done and leaves the Plan as it was; every line has one link to its story; Space on a row opens its "After" pictures
Journey done-visit (`test/dashboard/done-visit.test.js`):
  1. Reload, second tab, 29 minutes → the same visit; 31 minutes → a new one, read again without a reload; the Checks page counts for none
  2. First visit, an old number, a broken value, no storage → the last 24 hours
  3. A merge from before the last look, written down after it → new
Journey done-went (`test/dashboard/done-went.test.js`):
  1. A report in the checkout, in a worktree, in both, older than the last look, behind a link → shown, shown, the newer, not, not; opened → "New" is gone
  2. One and three unfinished, one on hold, one that waits, one in Spec → title; list; its stage; orange; not there
  3. Fake `gh`: red on one system, on two, a cancelled newest, red then passed, all passed, unread, no GitHub → the words of value 6; one read a minute, none on a redraw; a foreign address is no link
Journey done-days (`test/dashboard/done-days.test.js`):
  1. Days across midnight and a change to summer time, only closed ones, no date → one row each, "none merged", "No date" last
  2. 45 days → 20, 40, 45; one day open at a time: its stories, the rest, its closed ones; names in the day's line open their story
Rules (`test/unit/done-words.test.js`): day and time words; as many names as fit, at most three

## Critique

Draft read: ux-reviewer 23-12 at 31cfdbf94706099ed46e96332abf99994d04c063

| # | Finding | Answer |
|---|---|---|
| 1 | A story stands in Done and in Drift | Taken: once, in Done; "4 lines open" gone |
| 2 | Sentences the first mornings will not have | Taken: titles and pull requests, drawn in parts 1, 3 and 4 |
| 3 | Unfinished piece grey in the head | Taken, but in the blue of the Plan's bar, not the yellow of the stage sign: in a board bar yellow means "quiet" |
| 4 | 400 px of nothing in the days | Taken: 200 px column; number and time behind the title; story column 440 px |
| 5 | Two texts that no recap gives | Taken: only `what`, unchanged, with a rule for the order |
| 6 | "Copy /recap" does not write the lines | Taken: button gone |
| 7 | Not newest first | Taken: by merge time everywhere |
| 8 | Red tile outweighs the results | Taken: plain sign, calm words |
| 9 | Page head link not named | Taken: under Keeps |
| 10 | Wrong counts of closed stories | Taken: one number, each its own reason when opened |
| 11 | The cut at eight rows is not shown | Taken as numbers in the layout note; not drawn, because no whole section is drawn any more |

Small parts: the tick stays (the board's sign for done; older days have none while closed). Taken: 11 pictures, #1094 as the last one, main green since 16:11, "written at" alone, no reason for "not finished".
Corrected besides: by merge time Sunday has 15 and Saturday 13 merged stories, and Earlier has 28 days (the read confirmed 14, 8 and 27 by finish time).

## Status

- 23-12: problems, content, references and four parts. Read by a new agent: 11 findings, 6 small ones; all improved once as above. The user agreed to the parts and answered the question.
- 23-12, evening: brought to today's story model (#1192) and the built recap line (#1010); values, parts, touches, contract and test plan written; the look cut into its own file. Next: the critic on this text, the user's yes, the tests. Build after #965.

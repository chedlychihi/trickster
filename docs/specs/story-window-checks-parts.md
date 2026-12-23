<!-- template: spec -->
# Story window and Checks page: problems, sheets and layout

Part of `story-window-checks.md` (agreement, values, build).

## Spec values

None here: `story-window-checks.md`.

## Problems and keeps

### Problems: story window

| # | Problem | Proof (dashboard, 23-12) | Part: piece |
|---|---|---|---|
| W1 | It contradicts itself about what you must do | #1101: "Nothing to do, it merges by itself" above "trickster merge 612"; #64: an empty "Needs you 1" card | 1: 3-6 |
| W2 | On hold gives no reason | #965 has a reason, not shown | 1: on hold |
| W3 | Details show raw signs | #1123: a table as pipes in eight lines; 11 of 92 stories hold other stories' text as a wall | 2 |
| W4 | The way of the story is drawn twice | Now bars and "Life of the story" | 1: 3 |
| W5 | History hides your decisions | 202 equal entries on #965 | 3: 18-22 |
| W6 | The spec cannot be read | raw text; on a branch only: "Not in this checkout yet" | 4 |
| W7 | The top is heavy | title cut by four chips; 290 to 470 of 1000 px; Edit and Move look usable where you can only look | 1: 1, 2, 7 |

### Problems: Checks page

| # | Problem | Proof | Part: piece |
|---|---|---|---|
| C1 | It misses nearly every check | 22-12: GitHub ran 101, the page has 2; main was red, the page says nothing | 5: 32-37 |
| C2 | Red hides behind "Stopped" | #1181, #1135: grey rows with failed parts | value 13 |
| C3 | "What failed" lists tests that passed | #1135: four ticked lines under each failed part | 5: 40 |
| C4 | 652 equal rows | up to 17 tries of one story on a day | 5: 34-37 |
| C5 | Reasons are codes | "unapproved" on 63 red parts, "timeout" on 23, none on 36 | value 15 |
| C6 | "Parts that fail often" misleads | 1 of 1 stands above `merge gate` with 36 of 100 | 5: 35 |
| C7 | One fact three times | row, tile and "What failed" | 5: 39 |

### Keeps

- Window: its own address, over the page, Esc closes; answers in place with Undo; commands to copy; adding notes, lines, pictures; typed text survives a live update; 720 px and resizing.
- Checks: story opened from a check, full log with find and next failure, rerun command; and value 16.

## Layout note for the builder

| Page | Sections, top to bottom | Scrolls | Space |
|---|---|---|---|
| Window, 720 px, full height, over the dimmed page | head · stage bar · what waits · tabs · tab body · bottom bar | only the tab body; head to tabs and the bottom bar stay | lines between sections, no gap; 20 px to icons, 50 px to all text, 16 px right |
| Tab Story | Details · Pictures · From other stories · Checklist · Last check · Codex change · Note | with the body; Details closes at 264 px, pictures are 300 px high | 20 px above a group name |
| Tab Documents | Documents · Where the work is | with the body; the reader takes the whole window | the same |
| Tab History | switch · days | the days; the switch stays | the same |
| Checks, the board's page frame | page head 56 px · Now · Earlier | the page; the lines view keeps the board's height | 12 px between sections, 25 px to the frame |

- Narrow: a window under 560 px puts who works on it under the stage bar, its title takes up to three lines; tables scroll sideways alone. Checks under 1000 and 720 px folds as the board's Checks section does.
- A section without data is left out, with its name.

## References

Public pages, opened without a login on 23-12.

| Page | Taken for |
|---|---|
| [GitHub Actions, a failed run](https://github.com/cli/cli/actions/runs/48437083612) | a reason as one sentence (5) |
| [GitLab pipelines](https://gitlab.com/gitlab-org/cli/-/pipelines) | result and time together (5) |
| [Buildkite, a failed build](https://buildkite.com/bazel/bazel-bazel/builds/39189) | opens on failed steps, says how many are hidden (5) |
| [GitHub pull request](https://github.com/cli/cli/pull/9000) | whole title, one state, formatted text (1, 2, 4) |
| Another kind: [GitHub Status history](https://www.githubstatus.com/history) | time as headings (3, 5) |

## Components

Pictures: `docs/specs/pictures/story-window-checks-part-<name>.png`. Dark only. "Waits for your merge" is white: the board allows orange words in three places only.

### 1. Top of the window (`top`)

| | |
|---|---|
| Pieces | 1 stage sign and whole title, up to two lines · 2 number, track, pull request, one word of risk · 3 six stages with their names, the current one stronger · 4 who works on it (one or more), only while someone does · 5 what waits, in words · 6 the action itself: command, answer field or button · 7 three tabs with counts · 44 start text with Copy, until the story starts |
| From | Board: Quick look head (1, 2), Plan's Now row (4; 3 is its bar with names under it), Needs you row and command line (5, 6). |
| Given up | "Life of the story" (dates are in History); You / Next / Waits lines (5); the stage word in the number line (3); kind chip; agent chip (4); Edit in the head (bottom bar) |
| Size and place | pinned; about 255 px while it waits, up to 325 px with two agents and a red check, 105 to 180 px otherwise |
| Behaviour | Copy says "Copied"; Close or Esc returns to the same spot; pointing at a stage shows its date |
| Any data | nothing waits: block 5 is gone · done: when and by which pull request, or why it closed without one; no bar · idea: no bar · on hold: stage sign stays, bar grey, pause sign once beside reason, end and since when · look only: one sentence instead of buttons · also drawn: copied, sent, loading, not read, connection lost |

### 2. Formatted text (`text`): Details, documents, reports, long history texts

| | |
|---|---|
| Pieces | 8 board group line · 9 text and code chips · 10 table with header band, its code without a chip · 11 "Show all" · 12 stories put into this one, each a row that opens |
| From | GitHub pull request; the board's group line and footer; `scripts/dashboard/markdown.js` reads this subset today |
| Given up | the scroll box of eight lines; `Part:` line that repeats the first sentence; "Merged from" walls |
| Behaviour | Show all opens in place; a wide table scrolls sideways alone; links open in a new tab |
| Any data | none: section left out · one sentence: no footer |

### 3. Checklist and History (`lists`): tabs Story and History

| | |
|---|---|
| Pieces | 13 "2 of 4 done" · 14 done-when sentence · 15 ticked line with its commit · 16 line in work with its agent · 17 open line, its box can be ticked by hand · 18 day · 19 Main points or Everything, one line above all days with the count · 20 repeats in one line · 21 your decision, stronger · 22 agent runs of the day in one line |
| From | board: check box, group line, running mark, footer. Days: GitHub Status |
| Given up | Done when and Steps as two lists; "claude" under each entry; Runs tab (result, time and tokens open under 22); note text beside each step (in History) |
| Size and place | rows of 30 px, 48 px with a second line; a coloured or pointed-at line keeps 8 px on both sides |
| Behaviour | a commit opens GitHub; a tick by hand can be undone; 22 and "more on this day" open in place; Main points (decisions, stages, hold) is the start |
| Any data | many: open lines first, done ones in one line · no spec: "Comes with the spec." · line from another story names it · moved line says where to · open lines: "the merge waits for 2" · new idea: "Written" |

### 4. Documents and reader (`documents`): tab Documents, Reports on the board

| | |
|---|---|
| Pieces | 23 kind as title, state under it, when · 24 branch and pull request · 26 back, title, whose, Copy text · 28 formatted text · 30 report: made when, from what; story names, answers and red parts are links |
| From | the board's Reports rows; part 2; GitHub pull request |
| Given up | paths as titles; the job card command (it is for agents; `trickster story card brief`); raw spec text |
| Behaviour | the arrow returns to the list where it was; a report opened from Reports is the same window without a story, and its arrow closes it |
| Any data | none: one sentence · branch only: Open on GitHub until the branch can be read · not read: Try again |

### 5. Checks page (`checks`)

| | |
|---|---|
| Pieces | 32 Now with its answer · 33 what is red or runs, once · 34 Earlier: stories and branches that passed in the end, the sum of the day lines, names the oldest day read; says that a red one stands in Now · 35 last line: the part that fails most, its arrow opens the list · 36 night or day with its sum · 37 one row a story: how it ended, its tries in words ("5 tries, 3 failed") and as signs: square passed, cross failed, dash stopped · 39 try switch, opens on the last try, failed parts first, the rest in one line · 40 the failing test's own lines |
| From | the board's Checks section and group line; GitLab, Buildkite and GitHub as above |
| Given up | list beside detail (the row opens in place); tiles; "Stopped" when a part is red; "Not enough runs" |
| Size and place | rows 51 px; order and number: value 13 |
| Behaviour | the open row's address stays; the story number opens the story |
| Any data | all green: one line, nothing to open · none yet · one part: no list, reason and command take the width · also drawn: no reason kept, search without result, Failed chosen, GitHub not read, running with Stop |

How a row counts: "Data rules". Reasons in words: value 15.

### 6. What hangs on a story (`story`): tab Story

| | |
|---|---|
| Pieces | 41 one large picture with its label, Full size, "1 of 8", back and on · 42 Codex change: files with lines added and removed, a file opens its lines · 43 the latest note · 45 the last check as one row, opens it on the Checks page |
| From | Quick look's picture part (41); checklist rows and the board's lines view (42) |
| Given up | small preview pictures (back and on do it, as in Quick look); older notes (in History); "What changed" as a card (one line in the head); parts of the last check (on the Checks page) |
| Behaviour | Full size opens the picture over the window; once collected, the group line opens the full change |
| Any data | none: left out · Codex works, is finished and waits (`trickster codex collect`), failed (reason, `trickster codex run`) · a flat picture is shown whole |

Not drawn, stay as today on the board's parts: the forms behind Add, Edit and Move to…, "Save or cancel your changes", the full log window.

From the board as they are: Checks section, open check, lines view, section head, group line, list footer, rows, Quick look head and picture part, Needs you row, command line, marks, tiles, font.

## Screen brief

No whole page is drawn ("Layout note").

| Question | Answer |
|---|---|
| When do you open it? | window: from a card, to decide or to see why it waits; Checks: something is red, or the morning after a night run |
| What must you know at first glance? | does it need me, and what do I do; is anything red now, and why |
| When does it let you down? | when it says "nothing to do" and waits for you; when red is grey |
| What may go? | second pipeline, Runs tab, kind chip, ten tiles, repeated "not run" |

Offers, all in the sheets: a story's tries in one row; open on what failed; documents in the window.

## Content

23-12: 92 stories, 652 checks of this PC, 500 runs on GitHub.

| Data | Usual / most | Empty |
|---|---|---|
| Title | 101 / 120 characters | never |
| Details, markdown | 269 / 2539 characters; 3 with tables, 11 with folded-in stories | seldom |
| Checklist lines | 0 / 34 | half |
| History | 3 / 202 entries; text 142 / 2000 characters | never |
| Checks | 90 to 101 a day; a night up to 18 stories | new project |
| Parts of a check | 3 / 10 here, 18 to 36 on GitHub | not started |
| Failure lines | 93 / 194 characters a line | 36 red parts |

Samples on the sheets, not data: the stage of #965 with its question, agents' times, the checklist's commits, "66 of 202", the Codex states, every case marked "example" or "sample", the proposal text of #64.

## Data rules

A run of GitHub (value 10):

- The newest 500 runs are kept, none older than `state.retentionDays` (30). A broken file or another repository: started again empty.
- The file holds the repository, `readAt`, and per run: id, attempt, branch, commit, workflow, result, times, address, parts (name, system, result, seconds); per red part the first failing test with its lines, at most 20 lines of 200 characters.
- Skipped jobs are no parts. `plan` and the closing `check (…)` job are none when lane jobs really ran; otherwise each job is a part.
- A red run is never green: when no part is red, its red job is shown as the red part.
- A run whose jobs cannot be read is not kept; the next round tries again. The first read fetches the last 100 runs, none older.

A part (value 13):

- `lane <name> (<system>)` on GitHub is part `<name>`; the system is kept. Windows does not clear a red Ubuntu part.
- A green run on this PC clears a red GitHub part of the same name on Ubuntu.
- A run on a Windows PC counts as this PC: a red GitHub Windows part stays red until GitHub runs it on Windows again.

A row (values 12, 13):

- The group line counts its rows: stories, then branches without a story. Main is no row of a night; its line in Now says since when it is red.
- Red now extends `redChecks` (`scripts/dashboard/needs.js`: main, or the branch of an open story) with open pull requests; an agent at work does not hide it here.
- Now and Failed look only at the story's newest row.

## Limits

- Checklist: up to 6 open lines, then "n more open"; up to 3 done lines stay, more fold into "n done"; a line just ticked stays until the window closes.
- History: 8 entries a day, then "n more on this day".
- Codex change: 5 files, then "n more files".

## Build items

- A (values 1-3): head, bar and agents; what waits; pinned top, bottom bar, look only. Runs stays until C.
- B (4, 5): formatted text; pictures, last check, Codex and note; From other stories. The checklist stays until C.
- C (6, 7): checklist; days and switch; agent runs in History, where the Runs tab goes.
- D (8, 9): documents list; reader and reports; spec from the branch. Uses the text of B.
- E (10-16): kept runs; Now and Earlier; open row and reasons; Failed, search, fails most, address.

## Draft read 1

23-12, at `f5c8f212`, by another agent.

| # | Finding | Answer |
|---|---|---|
| 1 | a passed story red, midnight cut the night | value 13 |
| 2 | unclear counts, a read limit as a sum | the rows add up to their line |
| 3 | features without a place | part 6, pieces 44 and 17; the rest "Given up" |
| 4 | pause sign and "On hold" twice | part 1 |
| 5 | stage three times, five unnamed | six names under the bar, not in the number line |
| 6 | one part: empty half | part 5 |
| 7 | many, order, page head not drawn | value 13; Failed drawn |
| 8 | "fails most" looked like the header | last line of Earlier, with an arrow |
| 9 | a check opened on an older try | on the last try; an arrow without a target is dimmed |
| 10 | the blue line touched one edge | same distance on both sides |
| 11 | History switch belonged to one day | one line above all days, with the count |
| 12 | report names led nowhere | links; its window is described |
| a-f | small looks and wording | taken |

## Test plan

In `story-window-checks.md`.

## Status

In `story-window-checks.md`.

<!-- template: spec -->
# Story window and Checks page (#1186)

Status: draft, 23-12. The part sheets are improved after draft read 1. No whole screen is drawn: the user decided on 23-12 that sheets and a layout note are enough. Nothing is built.
Way: long
Family: the board accepted on 23-12, "Board: one column per stage, 20 cards at a time" (#965, `board-sections.md` on its branch). Its parts are used unchanged; only what is listed under Components is new.
Words: idea, story, track, checklist (#1192, `story-model.md` on its branch).
Folded in: "Checks page look" (#1018), "Story window Details renders markdown" (#1132), "Story window: the Needs-you merge card" (#1133), and #989.

## Screen brief

### Problems: story window

| # | Problem | Proof (dashboard, 23-12) | Answered by |
|---|---|---|---|
| W1 | It contradicts itself about what you must do | #1101: "Nothing to do, it merges by itself" above "trickster merge 612"; #64: a "Needs you 1" card that is empty | Part 1, 3 to 6 |
| W2 | On hold gives no reason | #965 has a stored reason; the window shows none | Part 1, on hold |
| W3 | Details show raw signs | #1123: a table as pipes in a box of eight lines; 11 of 92 stories hold other stories' text as one wall | Part 2 |
| W4 | The way of the story is drawn twice | Now bars and "Life of the story"; on #64 out of order | Part 1, 3 |
| W5 | History hides your decisions | 202 equal entries on #965; "Put on hold" four times in one hour | Part 3, 18 to 22 |
| W6 | The spec cannot be read | raw text; on a branch only: "Not in this checkout yet" | Part 4 |
| W7 | The top is heavy | title cut by four chips; the top takes 290 to 470 of 1000 px; Edit and Move look usable where you can only look | Part 1, 1, 2, 7 |

### Problems: Checks page

| # | Problem | Proof | Answered by |
|---|---|---|---|
| C1 | It misses nearly every check | this PC only. 22-12: GitHub ran 101 checks, the page has 2; main was red, the page says nothing | Part 5, 32 to 37 |
| C2 | Red hides behind "Stopped" | #1181 and #1135: grey rows with failed parts | Part 5, result rule |
| C3 | "What failed" lists tests that passed | #1135: four ticked lines under each failed part | Part 5, 40 |
| C4 | 652 equal rows | 274 story-days, up to 17 tries of one story on a day | Part 5, 34 to 37 |
| C5 | Reasons are codes | "unapproved" on 63 red parts, "timeout" on 23, none on 36 | Part 5, one part |
| C6 | "Parts that fail often" misleads | a part with 1 of 1 stands above `merge gate` with 36 of 100 | Part 5, 35 |
| C7 | One fact three times | row, tile and "What failed" | Part 5, 39 |

### Keeps

- Window: its own address, opens over the page, Esc closes; answers in place with Undo; commands to copy; pictures; the Codex change with its diffs; adding notes, lines, pictures; typed text survives a live update; 720 px and resizing.
- Checks: story opened from a check, full log with find and next failure, Stop with a question, rerun command, search, All or Failed, live lines, the `?run=` address.

### Four questions (guessed from the story and the user's words, to confirm)

| Question | Answer |
|---|---|
| When do you open it? | Window: from a card, to decide or to see why it waits. Checks: something is red, or in the morning after a night run |
| What must you know at first glance? | Does it need me, and what do I do. Is anything red now, and why |
| When does it let you down? | When it says "nothing to do" and waits for you; when red is grey |
| What may go? | Second pipeline, Runs tab, kind chip, ten tiles, repeated "not run" |

### Offers (none is built without a yes)

1. **Tries of one story in one row**: see that a story needed seven tries and step through them. Costs a grouping key.
2. **Open on what failed**: the passed parts are one line. Seen in Buildkite. Costs one click to a passed part.
3. **Read documents in the window**: spec, hand-off, report as formatted text. Seen in GitHub. Costs a read of the file from its branch.

## Content

Read on 23-12: 92 stories, 652 checks of this PC, 500 runs on GitHub.

| Data | Usual / most | Empty |
|---|---|---|
| Title | 101 / 120 characters | never |
| Details, markdown | 269 / 2539 characters; 3 with tables, 11 with folded-in stories | seldom |
| Checklist lines (today Steps and Done when) | 0 / 34 | half |
| History | 3 / 202 entries; text 142 / 2000 characters | never |
| Checks | 90 to 101 a day; a night up to 18 stories | new project |
| Parts of a check | 3 / 10 here, 18 to 36 on GitHub | not started |
| Failure lines | 93 / 194 characters a line | 36 red parts |

Sample values, not data: the stage of #965 with its question, agents' times, the checklist's commits, the split "66 of 202", the Codex states, and every case marked "example" or "sample". The proposal text of #64 is a placeholder.

## Layout note for the builder

The builder joins the sections from the real shared parts; the built screen is checked against the sheets.

| Page | Sections, top to bottom | Scrolls | Space |
|---|---|---|---|
| Window, 720 px, full height, over the dimmed page | head · stage bar · what waits · tabs · tab body · bottom bar | only the tab body; head to tabs and the bottom bar stay | lines between sections, no gap; 20 px to icons, 50 px to all text, 16 px right |
| Tab Story | Details · Pictures · From other stories · Checklist · Last check · Codex change · Note | with the body; Details closes at 264 px, pictures are 300 px high | 20 px above a group name |
| Tab Documents | Documents · Where the work is | with the body; the reader takes the whole window | the same |
| Tab History | switch · days | the days; the switch stays | the same |
| Checks, the board's page frame | page head 56 px · Now · Earlier | the page; the lines view keeps the board's height | 12 px between sections, 25 px to the frame |

- Narrow: a window under 560 px puts who works on it under the stage bar; tables scroll sideways alone. Checks under 1000 and 720 px folds as the board's Checks section does.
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

Pictures: `docs/specs/pictures/story-window-checks-part-<name>.png`; numbers run on over all six. Dark, as the product and the accepted board; `light` is one sample with changed colour tokens only. "Waits for your merge" is white: the board allows orange words in three places only.

### 1. Top of the window (`top`)

| | |
|---|---|
| Pieces | 1 stage sign and whole title, up to two lines · 2 number, track, pull request, one word of risk · 3 six stages with their names, the current one stronger · 4 who works on it (one or more), only while someone does · 5 what waits, in words · 6 the action itself: command, answer field or button · 7 three tabs with counts · 44 start text with Copy, until the story starts |
| From | Board: Quick look head (1, 2), Plan's Now row (4; 3 is its bar with names under it), Needs you row and command line (5, 6). Tabs from today's window |
| Given up | "Life of the story" (dates are in History); You / Next / Waits lines (5); the stage word in the number line (3); kind chip; agent chip (4); Edit in the head (bottom bar) |
| Size and place | pinned; about 255 px while it waits, 105 to 180 px otherwise |
| Behaviour | Copy says "Copied"; an answer can be undone; Close or Esc returns to the same spot; pointing at a stage shows its date |
| Any data | nothing waits: block 5 is gone · done: when and by which pull request, or why it closed without one; no bar · idea: no bar · on hold: stage sign stays, bar grey, pause sign once beside reason, end and since when · look only: one sentence instead of buttons · also drawn: copied, sent, loading, not read, connection lost |

### 2. Formatted text (`text`): Details, documents, reports, long history texts

| | |
|---|---|
| Pieces | 8 board group line · 9 text and code chips · 10 table with header band, its code without a chip · 11 "Show all" · 12 stories put into this one, each a row that opens |
| From | GitHub pull request; the formatted night report the user sent; the board's group line and footer; `scripts/dashboard/markdown.js` reads this subset today |
| Given up | the scroll box of eight lines; `Part:` line that repeats the first sentence; "Merged from" walls |
| Behaviour | Show all opens in place; a wide table scrolls sideways alone; links open in a new tab |
| Any data | none: section left out · one sentence: no footer · HTML stays text |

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
| Behaviour | the arrow returns to the list where it was; a report opened from Reports is the same window without a story, and its arrow closes it; Esc closes the window |
| Any data | none: one sentence · branch only: Open on GitHub until the branch can be read · not read: Try again |

### 5. Checks page (`checks`)

| | |
|---|---|
| Pieces | 32 Now with its answer · 33 what is red or runs, once · 34 Earlier: how many stories passed in the end, of both sources · 35 last line: the part that fails most, its arrow opens the list · 36 night or day with its sum · 37 one row a story: how it ended, its tries as small squares · 39 try switch, opens on the last try, failed parts first, the rest in one line · 40 the failing test's own lines |
| From | the board's Checks section and group line; GitLab, Buildkite and GitHub as above |
| Given up | list beside detail (the row opens in place); tiles; "Stopped" when a part is red; "Not enough runs" |
| Size and place | rows 51 px, up to 5 a group, then "n more"; red first, then newest |
| Behaviour | one row open at a time; its address stays; the story number opens the story |
| Any data | all green: one line, nothing to open · none yet · one part: no list, reason and command take the width · also drawn: no reason kept, search without result, Failed chosen, GitHub not read, running with Stop |

How a row counts, so a passed story is never red and a night is not cut:

- Groups: "Night to <day>" from 18:00 to 08:00, "<day>" from 08:00 to 18:00. A story stands once, in the group of its newest try; tries less than 8 hours apart stay together.
- Result: the newest try of GitHub and this PC together. A part that is red wins over "stopped".
- The group line counts its rows: stories, then branches without a story. What is red now stands in Now only, and the group line says so. Main is no row of a night; its line says since when it is red.

Plain reasons: `unapproved` becomes "waits for your yes" with `trickster approve <part>`; `timeout` becomes "Ran out of time after 20 min"; `reused green of <sha>` becomes "This code passed before".

### 6. What hangs on a story (`story`): tab Story

| | |
|---|---|
| Pieces | 41 one large picture with its label, Full size, "1 of 8", back and on · 42 Codex change: files with lines added and removed, a file opens its lines · 43 the latest note · 45 the last check as one row, opens it on the Checks page |
| From | Quick look's picture part (41); checklist rows and the board's lines view (42) |
| Given up | small preview pictures (back and on do it, as in Quick look); older notes (in History); "What changed" as a card (one line in the head); parts of the last check (on the Checks page) |
| Behaviour | Full size opens the picture over the window; the group line opens the full change |
| Any data | none: left out · Codex works, is finished and waits (`trickster codex collect`), failed (reason, `trickster codex run`) · a flat picture is shown whole |

Not drawn, stay as today on the board's parts: the forms behind Add, Edit and Move to…, "Save or cancel your changes", the full log window.

Used from the board as they are: Checks section, open check, lines view, section head, group line, list footer, rows, Quick look head and picture part, Needs you row, command line, marks, tiles, font.

## Needs for the build

- GitHub's finished runs with their parts, kept as history (the board reads open pull requests only), and a key for "tries".
- The failing test's name, message and counts per part; the record keeps passed lines today.
- One answer to "what waits for you", used by board and window; the proposal's text; one source for hand-off, night report and plan status (Part D of `dashboard-complete.md`).
- Hold reason and end in the window; checklist lines with commit and agent (#1192).
- Spec text from its branch; `trickster story report` from stored data.
- Formatted text as page nodes, or a reviewed exception to "no HTML strings"; template comments dropped.

## Open questions

1. Does the Checks page also show GitHub's checks, from the same source as the board? Recommended: yes.
2. May the Runs tab fold into History, so the window has three tabs? Recommended: yes.
3. Does History open on your decisions and the stages, with agent reports folded? Recommended: yes.
4. Is a light look wanted? The product and the board are dark only. Recommended: dark now, light later for all pages at once.

## Next

Another agent reads the improved sheets. `Targets:`, States and Test plan follow the user's yes.

## Critique

Draft read 1, 23-12, at `f5c8f212`, by an agent that did not draw: 12 findings and 6 small ones, all taken.

| # | Finding | Answer |
|---|---|---|
| 1 | a passed story stood red, midnight cut the night | nights and days, newest try of both sources, tries as squares |
| 2 | counts did not say what they count, a read limit stood as a sum | stories are counted; the rows add up to their line |
| 3 | features of today had no place | part 6, start text (44), tick by hand (17); the rest under "Given up" |
| 4 | pause sign and "On hold" twice | once; the stage sign stays, the bar turns grey |
| 5 | the stage three times, five without a name | six names under the bar, the word left the number line |
| 6 | empty half with one part | no list; reason and command take the width |
| 7 | many not drawn, no order, no page head | red first, then newest, 5 rows and "n more"; Failed chosen is drawn |
| 8 | "fails most" looked like part of the header | last line of Earlier with an arrow |
| 9 | an open check stood on an older try | opens on the last try; an arrow without a target is dimmed |
| 10 | the blue line touched one edge | the same distance on both sides |
| 11 | the History switch belonged to one day | one line above all days, with the count |
| 12 | names in the report led nowhere | links; the report's window is described |
| a-f | flag, builder's colour, double line, centring, wording, one count | the board's flag, blue, one line, centred, "red since 00:17", 3 and 3 |

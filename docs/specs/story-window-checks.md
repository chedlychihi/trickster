<!-- template: spec -->
# Story window and Checks page (#1186)

Status: draft, 23-12. Steps 1 to 4 of the long way (problems, content, references, parts). No screen is drawn and nothing is built.
Way: long
Family: the board accepted on 23-12, "Board: one column per stage, 20 cards at a time" (#965, `board-sections.md` on its branch). Its parts are used unchanged; only what is listed under Components is new.
Words: idea, story, track, checklist (#1192, `story-model.md` on its branch).
Folded in: "Checks page look" (#1018), "Story window Details renders markdown" (#1132), "Story window: the Needs-you merge card" (#1133), and #989.

## Screen brief

### Problems: story window

| # | Problem | Proof (dashboard, 23-12) | Answered by |
|---|---|---|---|
| W1 | It contradicts itself about what you must do | #1101: "You: Nothing to do, it merges by itself" above "Needs you 1: trickster merge 612". #1020, done: "Waits: you". #64: a "Needs you 1" card that is empty | Part 1, pieces 3 to 6: one source, said once |
| W2 | On hold gives no reason | #965 has a stored reason (the story model comes first); the window shows none, only grey bars and an old "Next" line | Part 1, on hold |
| W3 | Details show raw signs | #1123: a table as pipes and backticks, in a box of eight lines. 11 of 92 stories hold other stories' text as one wall, the title twice | Part 2 |
| W4 | The way of the story is drawn twice | Now bars and "Life of the story"; on #64 out of order, "Merged" with 8 of 12 steps open | Part 1, piece 3; dates are in History |
| W5 | History hides your decisions | up to 199 equal entries; 153 decisions among 695 notes and 471 agent reports; "Put on hold" four times in one hour | Part 3, pieces 18 to 22 |
| W6 | The spec cannot be read | raw text with `<!-- template -->`; on a branch only: "Not in this checkout yet" | Part 4 |
| W7 | The top is heavy | title cut to one line by four chips, a kind called "other", the top takes 290 to 470 of 1000 px, Edit and Move look usable in a browser that can only look | Part 1, pieces 1, 2, 7 |

### Problems: Checks page

| # | Problem | Proof | Answered by |
|---|---|---|---|
| C1 | It misses nearly every check | it reads this PC only. 22-12: GitHub ran 101 checks (67 passed, 30 failed, 4 stopped), the page has 2. Main was red twice on 23-12; the page says nothing | Part 5, 32 to 34, 38 |
| C2 | Red hides behind "Stopped" | the last run of #1181 and of #1135 are grey "Stopped" rows; both have failed parts | Part 5, 37: red wins over stopped |
| C3 | "What failed" lists tests that passed | #1135: four lines with a tick under each failed part. The log has the reason (400 instead of 200) and the counts (8 failed, 353 passed) | Part 5, 40 |
| C4 | 652 equal rows | they are 274 story-days; up to 17 tries of one story on one day; no days, no summary | Part 5, 34, 36, 37 |
| C5 | Reasons are codes | "unapproved" on 63 red parts, "timeout" on 23, a 40-character sha, 36 red parts with no reason | Part 5, open check without test lines |
| C6 | "Parts that fail often" misleads | a part with 1 of 1 stands above `merge gate` with 36 of 100; "Not enough runs" ten times | Part 5, 35 and "Fails most" |
| C7 | One fact three times | row, tile and "What failed"; five of ten tiles did not finish | Part 5, 39 |

### Keeps

- Window: its own address, opens over the page, Esc closes; answers in place with Undo; commands to copy; pictures; the Codex change with its diffs; adding notes, lines and pictures; typed text survives a live update; 720 px and resizing.
- Checks: story opened from a check, full log with find and next failure, Stop with a question, rerun command, search, All or Failed, live lines, the `?run=` address.

### Four questions (guessed from the story and the user's words, to confirm)

| Question | Answer |
|---|---|
| When do you open it? | Window: from a card, to decide or to see why it waits. Checks: something is red, or in the morning after a night run |
| What must you know at first glance? | Does it need me, and what do I do. Is anything red now, and why |
| When does it let you down? | When it says "nothing to do" and waits for you; when red is grey |
| What may go? | Second pipeline, Runs tab, kind chip, "Bigger story" and milestone fields, ten tiles, repeated "not run" |

### Offers (none is built without a yes)

1. **Tries of one story in one row**: see that a story needed seven tries, step through them. 652 rows become about 274. Costs a grouping key (story and day). Not seen in the products read: GitHub Actions repeats the row, and that is its weak spot.
2. **Open on what failed**: a red check shows only its failed parts, the rest in one line. Seen in Buildkite ("2 of 17"). Costs one more click to a passed part.
3. **Read documents in the window**: spec, hand-off and report as formatted text. Seen in GitHub. Costs a read of the file from its branch.

## Content

Read on 23-12: 92 stories, 652 checks of this PC, the last 200 runs on GitHub.

| Data | Source | Usual / most | Empty |
|---|---|---|---|
| Title | story | 101 / 120 characters | never |
| Details | story, markdown | 269 / 2539 characters; 3 with tables, 3 with code, 11 with folded-in stories | seldom |
| Checklist lines | story (today Steps and Done when) | 0 / 34 | half: "Comes with the spec." |
| Hold reason and end | `hold` of the story | one sentence | stories not on hold |
| History | story log | 3 / 199; text 142 / 2000 characters | never ("Written") |
| Agent runs | runs of the story | 0 / 34 | often |
| Documents | spec, hand-offs, reviews | not counted per story | ideas |
| Checks | this PC and GitHub | 90 to 101 a day; 5 min / 112 min here, 1 to 9 min on GitHub, main 22 to 34 min | new project |
| Parts of a check | run record | 3 / 10 here, 22 to 39 on GitHub | not started |
| Failure lines | log | 93 / 194 characters a line | 36 red parts |

Order on the pages:

| Page | Order |
|---|---|
| Window, always | title, where it stands, what waits, tabs, bottom bar |
| Tab Story | Details, From other stories, Checklist, Pictures |
| Tab Documents | Documents (opens the reader), Where the work is |
| Tab History | days, newest first |
| Checks | page head (title, All or Failed, search; as today), Now, Earlier by day |

Sample values, not data: the question on #965, the red check on #1184, the builder's times, the commits and the running line in the checklist, the hand-off and review titles in Documents, "GitHub not read", and the cases marked "example" or "sample" in the pictures. The proposal text of #64 is a placeholder: the window does not show it today.

## References

Public pages, opened without a login on 23-12.

| Page | Taken for | Not taken |
|---|---|---|
| [GitHub Actions, a failed run](https://github.com/cli/cli/actions/runs/48437083612) and [its list](https://github.com/cli/cli/actions) | a reason as one plain sentence (part 5) | one pull request on three rows |
| [GitLab pipelines](https://gitlab.com/gitlab-org/cli/-/pipelines) | result and time together, a piece per stage in the row (part 5) | many small round marks |
| [Buildkite, a failed build](https://buildkite.com/bazel/bazel-bazel/builds/39189) | opens on failed steps, says how many are hidden (part 5) | its own colours |
| [GitHub pull request](https://github.com/cli/cli/pull/9000) | whole title, one state, formatted text, code that scrolls (parts 1, 2, 4) | the side column |
| Another kind: [GitHub Status history](https://www.githubstatus.com/history) | time as headings, what happened over when (parts 3, 5) | long incident text |

The document look also follows the picture of a formatted night report the user sent: large heading, table with a header band, code as small chips.

## Components

Pictures: `docs/specs/pictures/story-window-checks-part-<name>.png`; before and after first, then the data cases. Numbers run on over all five.

### 1. Top of the window (`top`)

| | |
|---|---|
| Question | What is it, where does it stand, does it need me? |
| Pieces | 1 stage sign and whole title, up to two lines · 2 number, stage, track, pull request, one word of risk · 3 six stages as one bar, with its name · 4 who works on it and how long it usually takes, only while someone does · 5 what waits, in words · 6 the action itself: command, answer field or button · 7 three tabs with counts |
| From | Board: Quick look head (1, 2), Plan's Now row (3, 4), Needs you row and command line (5, 6). Tabs from today's window |
| Given up | "Life of the story" (dates are in History); You / Next / Waits lines (5 says it once); kind chip; agent chip (4); Edit in the head (bottom bar); Runs tab (part 3) |
| Size and place | pinned; about 255 px while it waits, 105 to 180 px otherwise; one text edge at 50 px |
| Behaviour | Copy says "Copied"; an answer can be undone; Close or Esc returns to the same spot; pointing at a stage shows its date |
| Any data | nothing waits: block 5 is gone · done or idea: no bar · on hold: reason, end and since when, no bar · look only: one sentence instead of buttons · not drawn yet: loading (title from the card, grey lines below), not read ("Could not be read", Try again) |
| Used in | story window |

### 2. Formatted text (`text`)

| | |
|---|---|
| Question | What is wanted, readable without decoding? |
| Pieces | 8 board group line · 9 text and code chips · 10 table with header band · 11 "Show all" · 12 stories put into this one, each a row that opens |
| From | GitHub pull request; the user's picture; group line and footer of the board. `scripts/dashboard/markdown.js` already reads this subset safely |
| Given up | the scroll box of eight lines; `Part:` line that repeats the first sentence; "Merged from" walls |
| Size and place | 264 px, then "Show all" |
| Behaviour | Show all opens in place; a wide table scrolls sideways alone; links open in a new tab |
| Any data | none: section left out · one sentence: no footer · HTML stays text · broken table: shown as text |
| Used in | Details, documents, reports, long history texts |

### 3. Checklist and History (`lists`)

| | |
|---|---|
| Question | What is open before the merge? What happened, what did I decide? |
| Pieces | 13 "2 of 4 done" · 14 done-when sentence · 15 ticked line with its commit · 16 line in work with its agent · 17 open line · 18 day · 19 Main points or Everything · 20 repeats in one line · 21 your decision, stronger · 22 agent runs of the day in one line |
| From | board: check box, group line, running mark, footer. Days: GitHub Status |
| Given up | Done when and Steps as two lists; "claude" under each entry; Runs tab: result, time and tokens open under 22 |
| Size and place | rows of 30 px, 48 px with a second line |
| Behaviour | a commit opens GitHub; 22 and "more on this day" open in place; Main points is the start |
| Any data | no spec: "Comes with the spec." · line from another story names it · moved line says where to · open lines: "the merge waits for 2" · new idea: "Written" |
| Used in | tabs Story and History |

### 4. Documents and reader (`documents`)

| | |
|---|---|
| Question | What was written, and can I read it here? |
| Pieces | 23 titles over kind · 24 branch and pull request · 25 when · 26 back, title, whose · 27 Copy text · 28 formatted text · 29 tables · 30 report: made when, from what |
| From | the board's Reports rows; part 2; GitHub pull request |
| Given up | paths as titles; the job card command (it is for agents); raw spec text |
| Size and place | the reader takes the whole window and scrolls |
| Behaviour | the arrow returns to the list where it was; Esc closes the window |
| Any data | none: one sentence · branch only: Open on GitHub until the branch can be read · not read: Try again · template comments are dropped |
| Used in | tab Documents; Reports on the board |

One source fills hand-off, night report and plan status (Part D of `dashboard-complete.md`): waits for you, merged, red, next.

### 5. Checks page (`checks`)

| | |
|---|---|
| Question | Is anything red now? How did the night go? Why did this fail, and what do I do? |
| Pieces | 32 Now with its answer · 33 what is red or runs · 34 Earlier: the sum of the week · 35 the part that fails most, opens its list · 36 day with its sum · 37 one row for a story and day, with its tries · 38 parts of the last try and the result · 39 try switch, failed parts first, the rest in one line · 40 the failing test's own lines |
| From | 32, 33 and the open check: the board's Checks section, unchanged. Days: board group line. GitLab, Buildkite and GitHub as above |
| Given up | list beside detail (the row opens in place, as on the board); tiles; "Stopped" when a part is red; "Not enough runs" |
| Size and place | sections one under another; rows 51 px; lines view keeps its set height and scrolls |
| Behaviour | one row open at a time; its address stays; an unknown address says so; story number opens the story |
| Any data | all green: one line, nothing to open · none yet · more than 20 parts: shares · no reason kept: says so, Full log · search without result · GitHub not read: since when · running: board's open check with live lines and Stop |
| Used in | Checks page |

Plain reasons: `unapproved` becomes "waits for your yes" with `trickster approve <part>`; `timeout` becomes "Ran out of time after 20 min"; `reused green of <sha>` becomes "This code passed before".

### Covered by the board, not drawn again

Checks section, open check, lines view, section head, group line, list footer, rows, Quick look head, Needs you row, command line, marks and tiles, picture strip, font. The full log window keeps what it does today on the lines view.

## Needs for the build

- GitHub's finished runs with their parts, kept as history (the board reads open pull requests only), and a key for "tries".
- The failing test's name, message and counts per part; the record keeps passed lines today.
- One answer to "what waits for you", used by board and window; the proposal's text.
- Hold reason and end in the window; checklist lines with commit and agent (#1192).
- Spec text from its branch; `trickster story report` from stored data.
- Formatted text as page nodes, or a reviewed exception to "no HTML strings"; comments dropped.
- A stopped agent is marked ended (a stopped test-writer showed as running for an hour).

## Open questions

1. Does the Checks page also show GitHub's checks, from the same source as the board? Recommended: yes. Otherwise: this PC only, named so.
2. May the Runs tab fold into History, so the window has three tabs? Recommended: yes. Otherwise: four tabs as today.
3. Does History open on your decisions and the stages, with agent reports folded? Recommended: yes. Otherwise: everything open.

## Next

A new run draws both screens from these parts; another agent reads the drawing. `Targets:`, States and Test plan follow the user's yes.

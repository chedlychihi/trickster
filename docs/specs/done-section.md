<!-- template: spec -->
# Done section of the board: what is finished, for you (#1194)

Status: draft, 23-12. Steps 1 to 4 of the long way (problems, content, references, parts). No screen is drawn and nothing is built.
Way: long
Family: the board accepted on 23-12, "Board: one column per stage, 20 cards at a time" (#965: `board-sections.md`, `board-look.md` on its branch). Its parts are used unchanged; only what is listed under Components is new.
Words: idea, story, track, checklist (#1191, `story-model.md` on its branch).
Text of a finished story: the recap line of "Recap: what is new, and what it does for you" (#1010, `recap.md` on its branch). This section never writes a second text.
Components: head docs/specs/pictures/done-section-part-head.png@4b14d4b; went docs/specs/pictures/done-section-part-went.png@56eab8e; row docs/specs/pictures/done-section-part-row.png@a0fa48b; days docs/specs/pictures/done-section-part-days.png@99cd1d3

## Screen brief

What the section must answer (user, 23-12): what got finished since I last looked, what does it do for me, did the night go well, where is its report or picture.

### Problems

Dashboard and story list read on 23-12 at 02:15.

| # | Problem | Proof | Answered by |
|---|---|---|---|
| D1 | A tick does not mean that you got something | 34 stories "finished" in 24 hours, 17 of them merged. The other 17: 12 closed as double, moved or dropped, 5 closed by hand. Of all 881, 357 were closed without a result. "UI rules: one type ratio and 4 px grid" (#366) was dropped as stale and has the same green tick | Part 3, 16: closed ones in one line |
| D2 | The biggest results are not there | 16 merged stories have no finish time and stand last, under "No date", behind 865 rows. Three of them merged within the last 24 hours: design care for the built screen (#1181, PR 610), guard fixes (#1184, PR 609), usage cap (#1003, PR 599) | Needs for the build, 1: the time of the merge counts |
| D3 | It never says what a story does for you | second lines are notes for the builder: "Owner 19-12: trickster must do this itself", "Part: docs/specs/workflow-gaps-2012.md C"; 135 of 881 name a file. Titles are cut after about 45 signs in a row 950 px wide | Part 3, 10 and 13 |
| D4 | It cannot tell whether the night went well | it counts work: "2795 agent runs, 84 problems caught". The night to 22-12: 13 merged, one planned story not finished, main red on Windows in 14 of 14 runs. None of it is said | Part 1, 3; part 2 |
| D5 | The report and the pictures are not reachable | no link to the night report; "Plan panel" (#1096) has 9 pictures of the result, its row shows none | Part 2, 5; part 3, 14 |
| D6 | "Since you left" is lost by a reload | the browser saves the time every minute while the page is open, and a reload starts from it: press F5 in the morning and the list is empty | Needs for the build, 3: a visit |
| D7 | It stands where you do not see it | under all columns: at 1440 px it starts below To do, New ideas and On hold, 1,000 to 2,000 px down | Question 1 |
| D8 | Two lists of finished stories | the accepted board has "Done this batch" and "Detours" in the Plan as well; there is no batch in the new story model | Question 2 |

### Keeps

- A click opens the story; rows are read only when the section is seen; what is shown stays when a read fails, with "Try again".
- Newest first, days in plain words ("Monday 21-12"), "since you left" as the first answer.
- The board's search finds every finished story.

### Four questions (guessed from the story and the user's words, to confirm)

| Question | Answer |
|---|---|
| When do you open it? | In the morning after a night run, and when you come back to the PC |
| What must you know at first glance? | How many things are new for you, and whether something is not finished |
| When does it let you down? | When it ticks things you did not get, or hides what you got |
| What may go? | Agent runs and caught problems, the range buttons, ticks for closed stories, "Show more" pages of 30 |

### Offers (none is built without a yes)

1. **Release line** (version markers): a thin line between the days, "v0.1.5 released", shows which results your friends already have. Seen in Raycast and GitHub Releases. Costs a read of the release tags.
2. **Copy as text**: the recap of the shown stories in one click, to send to a friend. The text exists (#1010). Costs one button in the section.

### Questions for the user

1. Where does the section stand? **Right under the Plan (recommended)**: what comes, then what came; closed it is seen without scrolling. Or right under Needs you: first thing in the morning, but in the way during the day.
2. Do "Done this batch" and "Detours" leave the Plan? **Yes (recommended)**: one list of finished stories; the Plan keeps "34 of 43 stories done", and that count opens this section. Or both stay: a story then stands in two lists. It changes the accepted board; built after it, in this story.

## Content

| Data | Source | Usual / most | Empty |
|---|---|---|---|
| Merged stories a day | `resolution`, `link.pr`, merge time | 7 to 20 / 85 | 1 of the last 30 days; a new project |
| Closed without a change of their own | `resolution.kind`: `duplicate`, `moved`, `wont-do`; `done` without a pull request | 3 to 20 / 141 | often |
| What it is | recap line, `what` | not built; at most 140 signs | all stories merged before #1010: the title (43 / 120 signs) |
| What it does for you | recap line, `gives` | not built; at most 140 signs | the same: nothing is shown |
| Kind | recap line: `new`, `better`, `fixed` | not built | "Not described yet" |
| Pictures | `pictures` of the story | 1 to 7 / 43 | 863 of 881 |
| Open checklist lines | steps of the story | 0 / 5 (#1181, #1184) | almost always; never after #1191, whose merge waits for them |
| Night report | `session-reports/night-report-*.md` | one a night, 1 to 2 pages | days without a night run |
| Not finished | stories an agent worked on in the time, now in Tests to Merge | 1 / 5 | often |
| Main | runs of main on GitHub, as in the Checks section | 14 a night | project without GitHub |
| When you last looked | this browser | one time | first visit |

Order in the section: how it went, New, Better, Fixed, Not described yet, Earlier. Checklist, runs, history and documents belong in the story window (#1186).

Sample values, not data: all sentences about what a story is and does, the kinds, the two extra stories under "3 not finished", 12:04 as the report's time, "87 since Wednesday" with its 7, and what the pictures call an example. Titles, numbers, times and counts of the night to 22-12 and of 18-12 to 21-12 are real; the stage of #1172 is from the night report.

## References

Public pages, opened without a login on 23-12.

| Page | Taken for | Not taken |
|---|---|---|
| [Raycast changelog](https://www.raycast.com/changelog) | three kinds in this order: New, Improvements, Fixes (part 3) | large pictures, coloured signs |
| [Vercel changelog](https://vercel.com/changelog) | one sentence what it is, one what you can do now; days as the only order (parts 3, 4) | the empty column between day and text, authors |
| [GitHub release](https://github.com/cli/cli/releases) | what matters is told, small changes are only listed (part 3, small fixes) | commit titles as text |
| [GitHub Pulse](https://github.com/cli/cli/pulse) | one bar for a time: merged against still open (parts 1, 2) | commit and line counts |
| Another kind: [League of Legends patch notes](https://www.leagueoflegends.com/en-us/news/tags/patch-notes/) | one entry a patch: date, name, one sentence with its highlights (part 4) | picture tiles |

The user's own picture of it (17-12): "like patch notes".

## Components

Each picture: before, after, then the data cases. Numbers run on over all four.

### 1. Head (`head`)

| | |
|---|---|
| Question | How much is new for me, and is something not finished? |
| Pieces | 1 a parcel, the section's own sign: what was delivered; rows have the tick · 2 the number since you last looked, in the accent as in Reports, with the time · 3 a piece a story: green merged, grey started and not finished; the words name only the exception · 4 the newest story of kind New, else the newest |
| From | the board's section head, unchanged; the bar's meaning from GitHub Pulse |
| Given up | "881 stories" (a number that asks nothing); agent runs and caught problems; range buttons (part 4) |
| Size and place | 56 px as every head; place: question 1 |
| Behaviour | the whole head opens and closes; open state is kept; open: the last third is empty, as in every section |
| Any data | all finished · over 20 pieces: two shares · nothing new: "None since 22:30", the last one at the right · first visit: "20 in the last 24 hours", no bar · new project: one sentence, nothing to open · loading · not read: "Not read since 14:05", the old number stays |
| Used in | board |

### 2. How it went (`went`)

| | |
|---|---|
| Question | Did the night go well, and where is its report? |
| Pieces | 5 the newest report written since you last looked, New until opened · 6 what was started and is not finished, with its stage and the reason · 7 main, only when it is or was red, with the system |
| From | the board's two-line block, stage signs and red mark; the opened list is the one under a track |
| Given up | a sum of merged stories (the head has it); time and tokens |
| Size and place | first line of the open section, 50 px; blocks share the width |
| Behaviour | each block is its own target: report (reader of #1186), story, Checks. "3 not finished" opens its list below. One fact, one source: main says the same as the Checks section |
| Any data | a missing block closes up · one block alone · nothing to say: no line · under 720 px: under each other |
| Used in | Done section |

### 3. A finished story (`row`)

| | |
|---|---|
| Question | What did I get, and what does it do for me? |
| Pieces | 8 kind and count · 9 the board's tick for done · 10 what it is · 11 number and time · 12 checklist lines still open, only then · 13 what it does for you, up to two lines · 14 its pictures, as a word: at 64 px a dark screen shows nothing · 15 small fixes in one row, with what they are about · 16 stories closed without a change of their own |
| From | the recap: both sentences, kinds and order. Board: tick, two-line block, group line, folded list. Raycast, Vercel, GitHub release |
| Given up | the builder's note as second line; the chevron on each row (the whole row opens); `risky` and kind chips; pull request number (story window); a tick for closed stories |
| Size and place | 50 px a row; two columns, 6 to 7, the same edge in every row |
| Behaviour | row: opens the story · pictures or Space: Quick look on the "After" pictures · 15 and 16 open in place, a closed story says where it went ("into #1172") or why it was dropped · pointing shows a cut text whole |
| Any data | long: 10 is cut, 13 is whole at 1440 px · no line yet: own group with the title, "Copy /recap" (the command that writes them) · nothing new: one sentence · over 12 rows of New and Better: the list scrolls · loading · not read · under 720 px: 13 under 10 |
| Used in | Done section. Not in Quick look or the Plan |

Rows since you last looked have the title in 600, as open stories have; older ones 500, as the board's Done.

### 4. Earlier days (`days`)

| | |
|---|---|
| Question | What came when, before that? |
| Pieces | 17 number of days · 18 day · 19 merged stories · 20 its first two or three results · 21 a story in one line with number and time · 22 the rest of the day · 23 closed ones, as 16 |
| From | the board's track row and its opened list, footer "n more"; one entry a day from the patch notes |
| Given up | 7 days, All, and pages of 30: 881 rows become 27 day rows |
| Size and place | under the kinds, in the same scrolled list. The section shows 8 rows, then scrolls inside, and can be made higher as every section |
| Behaviour | a day opens in place, one at a time; days load as you scroll; an old story shows its title until it has a recap line |
| Any data | one day · only closed stories · no date at all: last row · end: "Back to top" · nothing new since you looked: the newest day stands open |
| Used in | Done section |

### Covered by the board, not drawn again

Section edge, resize handle, focus, scroll shade, footer, Quick look, story window, connection lost.

## Needs for the build

1. The finish time of a merged story is the time of its merge, also when nobody recorded it: all 16 without a date have a pull request.
2. The recap line on each story (#1010) in `/api/done`: `kind`, `what`, `gives`. This story is built after it.
3. A visit: "last looked" is the end of the last visit; a visit ends after 30 minutes without pointer, key or focus on the page. A reload stays in the same visit.
4. `/api/done` by day: merged and closed counted apart, with where a closed one went; "since" with its groups.
5. Stories worked on in a time and not finished: agent runs with a story, and its stage now.
6. The night report as a named kind. It is read from the main checkout; the reports of 21-12 and 22-12 lie in a worktree and would not be found.
7. Which reports were opened: the board's Reports section keeps that already.

## Test plan

None yet: written with the screen, after the parts are accepted.

## Status

- 23-12: problems, content, references and four parts. Next: a new agent reads the parts, then the user's answers to the two questions, then the screen.

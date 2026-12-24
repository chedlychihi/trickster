<!-- template: spec -->
# Done section: problems, content, references, the four parts, layout

Part of `done-section.md`, which holds the agreement, the values, the parts of the build and the tests. Written and accepted on 23-12, cut out of it the same day.

## Spec values

Every section below, up to the Test plan. Where a picture and this text differ, "Where picture and text differ" counts.

## Screen brief

What the section must answer (user, 23-12): what got finished since I last looked, what does it do for me, did the night go well, where is its report or picture.

### Problems

Dashboard and story list read on 23-12 at 02:15, before the story model of #1192. Counts of that evening: "Content".

| # | Problem | Proof | Answered by |
|---|---|---|---|
| D1 | A tick does not mean that you got something | 34 stories "finished" in 24 hours, 17 of them merged. Of all 881, 357 were closed without a result. "UI rules: one type ratio and 4 px grid" (#366) was dropped as stale and has the same green tick | Part 3, 16: closed ones in one line |
| D2 | The biggest results are not there | 16 merged stories were never marked finished and stand last, under "No date", behind 865 rows, and in the Plan's Drift. Three merged within the last 24 hours: design care for the built screen (#1181, PR 610), guard fixes (#1184, PR 609), usage cap (#1003, PR 599) | `done-section.md`, values 1 and 2 |
| D3 | It never says what a story does for you | second lines are notes for the builder: "Owner 19-12: trickster must do this itself"; 135 of 881 name a file | Part 3, 10 and 13, for every story with a recap line (31 on 23-12, 20:30); older ones: not answered, their title stands alone |
| D4 | It cannot tell whether the night went well | it counts work: "2795 agent runs, 84 problems caught". The night to 22-12: 13 merged, one story not finished, main red on Windows in 14 of 14 runs. None of it is said | Part 1, 3; part 2 |
| D5 | The report and the pictures are not reachable | no link to the night report; "Plan panel" (#1096) has 11 pictures of the result, its row shows none | Part 2, 5; part 3, 14 |
| D6 | "Since you left" is lost by a reload | the browser saves the time every minute while the page is open, and a reload starts from it: press F5 in the morning and the list is empty | `done-section.md`, value 3: a visit |
| D7 | It stands where you do not see it | under all columns: at 1440 px it starts 1,000 to 2,000 px down | Answers of 23-12, below |
| D8 | Two lists of finished stories | the accepted board has "Done this batch" and "Detours" in the Plan as well; there is no batch any more, only the line of the list (#1191) | Answers of 23-12, below |

### Keeps (what it does, not how it looked)

- A click opens the story; rows are read only when the section is seen; what is shown stays when a read fails, with "Try again".
- Newest first, days in plain words ("Monday 21-12"), "since you left" as the first answer.
- The board's search finds every finished story.
- Not kept: the page head's link "n finished since you left". Done stands right under the Plan and its closed head says the number.

### Four questions (from the story and the user's words)

| Question | Answer |
|---|---|
| When do you open it? | In the morning after a night run, and when you come back to the PC |
| What must you know at first glance? | How many things are new for you, and whether something is not finished |
| When does it let you down? | When it ticks things you did not get, or hides what you got |
| What may go? | Agent runs and caught problems, the range buttons, ticks for closed stories, "Show more" pages of 30 |

### Offers (none is built without a yes)

1. **Release line** (version markers): a thin line between the days, "v0.1.5 released", shows which results your friends already have. Seen in Raycast and GitHub Releases. Costs a read of the release tags.
2. **Copy as text**: the recap of the shown stories in one click, to send to a friend. Costs one button.

### The user's answers (23-12)

- The four section drawings are ok. Every line opens its story.
- "Done this batch" and "Detours" stay in the Plan, as on the accepted board: a finished story then stands in the Plan and in Done. The Plan's "34 of 43 stories done" opens the Done section.
- Done stands right under the Plan.

## Content

| Data | Source | Usual / most | Empty |
|---|---|---|---|
| Merged stories a day | `done-section.md`, value 1 | 2 to 24 / 69 | never in the last 30 days; a new project |
| Closed without a change of their own | `resolution.kind`: `put into` (198), `dropped` (185), `answered` (5); `done` without a merge (75) | 3 to 38 | often |
| What it is | `recap.what` | at most 140 signs | every story merged before #1010, and one whose line is not written yet |
| Its own title | `short`, else `title`, unchanged | 43 / 120 signs | never |
| What it does for you | `recap.gives` | at most 140 signs | the same: nothing stands there |
| Kind | `recap.kind`: `new`, `better`, `fixed` | one word | the same |
| Pictures | `pictures` of the story whose label starts with "After" | 1 to 7 / 43 | nearly every story |
| Night report | `session-reports/night-report-*.md` of the checkout and its worktrees | one a night | days without a night run; a project that writes none |
| Not finished | `done-section.md`, value 5 | 1 / 5 | often |
| Main | finished runs of the base branch on GitHub | 14 a night | project without GitHub |
| When you last looked | this browser | one time | first visit |

Counted on 23-12 at 20:30: 1,026 entries, 939 ended, 476 of them merged, none without a date.

Checklist, runs, history and documents belong in the story window (#1186).

Samples in the pictures, not data: every sentence with a recap line and its kind, "87 since Wednesday" with its 7, and what a picture calls an example. Titles, pull requests, times and counts are real, by merge time: the night to 22-12, then 19, 15, 13 and 3 merged on Monday 21-12 to Friday 18-12.

## References

Public pages, opened without a login on 23-12.

| Page | Taken for | Not taken |
|---|---|---|
| [Raycast changelog](https://www.raycast.com/changelog) | New, Improvements, Fixes in this order (part 3) | large pictures, coloured signs |
| [Vercel changelog](https://vercel.com/changelog) | one sentence what it is, one what you can do now; days as the only order (parts 3, 4) | the empty column between day and text |
| [GitHub release](https://github.com/cli/cli/releases) | small changes are only listed (part 3) | commit titles as text |
| [GitHub Pulse](https://github.com/cli/cli/pulse) | one bar for a time: merged against still open (part 1) | commit and line counts |
| Another kind: [League of Legends patch notes](https://www.leagueoflegends.com/en-us/news/tags/patch-notes/) | one entry a patch with its highlights (part 4) | picture tiles |

The user's own picture of it (17-12): "like patch notes".

## Components

Numbers run on over all four; 12 ("lines open") is gone.

### 1. Head (`head`)

| | |
|---|---|
| Question | How much is new for me, and is something not finished? |
| Pieces | 1 a parcel, the section's own sign · 2 the number since you last looked, in the accent as in Reports · 3 a piece a story, in the colours of the Plan's bar: green merged, blue started and not finished, orange when it waits for you; the words name only the exception · 4 the newest story of kind New, else the newest |
| Given up | "881 stories"; agent runs and caught problems; range buttons (part 4) |
| Behaviour | the whole head opens and closes; open: the last third is empty, as in every section |
| Any data | all finished: "all finished" · over 20 pieces: shares · nothing new: "None since 22:30" and the last one · nothing new but unfinished ones: "None since 22:30" and the bar with only their pieces and words, on a first visit too · first visit: "20 in the last 24 hours", no bar unless something is unfinished · new project: "Nothing finished yet", does not open |

### 2. How it went (`went`)

| | |
|---|---|
| Question | Did the night go well, and where is its report? |
| Pieces | 5 the newest report written since you last looked, "New" until opened, then only its time · 6 what was started and is not finished, with its stage sign and stage · 7 main, only when it is or was red: a plain sign, calm words |
| Given up | a sum of merged stories (the head has it); time and tokens; a reason for "not finished" (no source gives one) |
| Behaviour | each block is its own target: report (the window the board's Reports opens), story, the run on GitHub. "3 not finished" opens its list below |
| Any data | a missing block closes up; nothing to say: no line |

### 3. A finished story (`row`)

| | |
|---|---|
| Question | What did I get, and what does it do for me? |
| Pieces | 8 kind and count · 9 the board's tick · 10 what it is · 11 pull request (none: `#id`) and time · 13 what it does for you, up to two lines · 14 its pictures, as a word · 15 small fixes in one line: `what` of the newest two, unchanged but for one closing full stop, and the number of the rest · 16 closed stories, a number only · 24 a story without a recap line: its own title, pull request and time on one line |
| Given up | the builder's note as second line; the chevron on each row; `risky` and kind chips; a tick for closed stories; open checklist lines (a merge waits for them, #1192); a button that copies `/recap` (it does not write the missing lines) |
| Behaviour | a row opens the story · pictures or Space: Quick look on the "After" pictures, newest first · 15 and 16 open in place; 15 then hides its two names, 16 says for each where it went or its reason as written · pointing shows a cut text whole |
| Any data | no recap line at all (the first mornings): only lines of 24, no group name · some without: last group "Not described yet" · nothing new: "Nothing finished since 22:30." · long: 10 takes two lines, 13 is whole at 1440 px |

Rows since you last looked have the title in 600, older ones 500, as the board's Done.

### 4. Earlier days (`days`)

| | |
|---|---|
| Question | What came when, before that? |
| Pieces | 17 number of days · 18 day · 19 merged stories · 20 `what` of its first stories, unchanged but for one closing full stop, joined by " · ": New, Better, Fixed, inside newest first; as many as fit whole, at most three, then "and n more" · 21 a story: `what`, else its title, as 24 · 22 the rest of the day · 23 closed ones, as 16 |
| Given up | 7 days, All, and pages of 30: 881 rows become 28 day rows |
| Behaviour | a day opens in place, one at a time; days load as you scroll · every line inside a day opens its story, and so does each name in the day's line · the arrow, the day and "n merged" open the day |
| Any data | a day without recap lines: day and "19 merged" on one line, no text made from raw titles · only closed stories: "none merged" · no date and no merge: last row "No date" · nothing new since you looked: the newest day stands open |

Loading, not read, connection lost, focus, resize handle, scroll shade and Quick look: as every section of the board, not drawn.

## Layout note

| What | Rule |
|---|---|
| Order, open | how it went · New · Better · Fixed · Not described yet · closed ones · Earlier. Without recap lines: how it went · stories · closed ones · Earlier |
| Width | the section's full width (1170 px at 1440). Icons at 41 px, text at 71 px from the card's edge, as the board |
| Long title | a result's title takes two lines, a third is cut with "…"; the sign stays on the first line |
| Columns | story row: 440 px, 32 px apart, the rest. Small fixes and days: 200 px, 32 px apart, the rest. One-line rows: pull request and time 12 px behind the title, never at the right edge |
| Heights | head 56 · how it went 50 · story and day with results 50 · small fixes and day without results 36 · one-line row 28 · group line 48, its 24 px of air included · 1 px line between rows of 36 and 50 |
| Scrolls inside | everything under "how it went", which stays. As high as its content up to 408 px, group lines counted, whole rows only; higher by the section's handle. An opened day or list scrolls inside, the section does not jump |
| Footer | names what comes below: "24 more days", at the end "Back to top" |
| A usual morning | New and Better fill the 408 px; small fixes and the days start below the edge |
| Under 1100 px of the section's own width | story row: 40 percent and the rest |
| Under 720 px | what it does stands under what it is, pull request and time at the right (drawn); the blocks of "how it went" and a day's results stand under each other |
| Space between | 8 px to the sections above and below; none between "how it went" and the first group line |

## Where picture and text differ, this counts

| Spot | Counts |
|---|---|
| "Sentences of the recap (#1010) are samples: it is not built yet" | it is built: `recap` on the story |
| Closed stories: "Double: into #1172", "Moved into #1096" | "Put into #1096, Plan panel": only `put into` names another story now |
| "Main is red on Windows" | the system is named only when every failed job of the run names the same one, else "Main is red" |
| Day rows of part 4 | "Today 23-12", else week day and date, yesterday too |
| Times in the head and the rows | "today, 05:37", "yesterday 23:00", older "Wednesday 16-12" |

## Test plan

Sizes, colours and places are not tested by code: pictures of the built section beside the four parts show them. What it does: `done-section.md`.

## Status

- 23-12: cut out of `done-section.md`; sources and counts brought to the story model of #1192. Pictures unchanged.

<!-- template: spec -->
# Time and tokens on screen (#1312): the drawing

A draft, not agreed. Read once by a second agent on 26-12 and improved. Where the numbers come from: `lowest-cost.md` (#1247), Spec values 1 to 5.

What it is: The dashboard shows how long each story and each of its steps took.
Why: Today the board says that a story is finished, never what it cost.
How it works for you: Open a story: one line says how long it took from start to merge and how much of that agents worked. In Done, only a story far over the usual says so.
What changes: You see at once which story took far longer than usual. With tokens turned on, they stand beside each time in the story window.

Way: short
Drawings (waiting for the owner): docs/specs/pictures/cost-on-screen-1.png@0cd4c4c, -2.png@6c9e859, -3.png@35d88a0; pages -1.html@bbff766, -2.html@091d19b, -3.html@0fb1abe
First draft: -1.png@22bab85, -2.png@7a1afa5, -3.png@51d09a1
Breaks: 0 at 1528 and 1280, notes: cut names of a day, as today
States: full -1.png, -2.png, -3.png; empty -1.png (cases 5 and 6), Done with nothing measured looks as today; narrow none: the dashboard is desktop only
Components: same done-day; variant step-line (its time beside the commit); new story-time (nearest: "Notes for the builders", which holds a text, not a sum); variant done-row (the words of a long story); new done-main (nearest: "7 closed without a change of their own", which opens a list)

| Picture | Shows |
|---|---|
| -1 | Story window at its real width, "Where it stands": finished, opened, being built, long, partly measured, not measured |
| -2 | Board, Done: both halves, an opened day, a long story among the new ones, the other choice for question 1 |
| -3 | Both with tokens turned on |

## What the numbers say

Measured on 26-12 from the run log, the merge facts and this project's main session record.

| Fact | Number | What it means for the drawing |
|---|---|---|
| Usual agent work of a merged story, 21-12 to 25-12 | 1 h 12 min (105 stories) | "usual" has a base |
| Usual time from the first agent's start to the merge, same stories | 3 h 26 min, almost three times the work | a bare "1 h 28 min" is not the time the owner lived through |
| "Merging in one go" (#1157) | 73 h from start to merge, 2 h 2 min of work | time from start to merge says how long a story waited, so "long" is about work |
| Stories with more agent work than time | 12 of 105, among them #1316: 5 h 9 min in 5 h | "of it" is wrong there: "some side by side" |
| Stories of four times the usual work or more | about 10 of 105 | "long" stays rare, so four times is the line |
| Main conversation, one session record | 1 to 4 min for each of ten recent stories, once 49 min; 81% is shared | per story one line behind a click; its real size stands with the day |
| Agent runs with a part of the story on them | none: a row has the role, no part | a new field, or parts show no time |

## Rules of the drawing

1. **A part** shows the time of the runs that built it, in the quiet small type, before its commit. Not done yet, or nobody measured it: nothing.
   - One run built several parts: the time stands once, on the last one, with "parts 2 and 3" under it.
2. **The last line** is "Time it took", or "Time so far" until the story is finished. It is always there, under the folds.
   - Finished: "2 h 34 min from start to merge. Agents worked 1 h 28 min of it, about as usual." The first number is the one the merge message says (#1247, value 4).
   - Agents worked longer than that: "Agents worked 5 h 9 min, some side by side."
   - The end of the sentence: "about as usual", "less than usual", "twice the usual"; from four times on "Long: 4 times the usual" in yellow, with the step that took most.
   - Being built: "1 h 24 min since the start. Agents worked 41 min of it."
   - Some runs without a time: "2 runs were not measured." and no comparison.
   - Nothing known, or the story began before the oldest kept row: "Not measured. Numbers go back 30 days." It does not open.
3. **Opened**: one line a step, in the words of the bar at the top of the window. The steps add up to the agents' work. A step without a run is left out; runs that fit no step stand under "Other".
   - The main conversation is the last line: "2 min, on top".
4. **Done, a story**: nothing new, except from four times the usual work on: "Long: 4 times the usual" in yellow, before the pull request (among the new ones above it). Hovering says "5 h 9 min of agent work; the usual story takes 1 h 12 min".
5. **Done, a day**: ", 1 long" after its count, in the quiet type; no long one, nothing.
   - Opened, its last line is "Behind this day: agents 13 h side by side, main conversation 2 h 42 min". Some stories without numbers: "agents 22 h side by side, 1 story not measured". Nothing measured: no line.
   - The newest day at the left has no such line: its stories stand under New, Better and Fixed.
6. **Tokens**, when `runTokens` is on: behind the time of a part, of a step, of the story and of a day; no row of Done gets them. New and written ones, not those read again. "Usual" and "long" always mean time.
7. From ten hours on only whole hours; from two days on days ("3 days from start to merge"); from ten million tokens on only whole millions.

## Compare list

- done part, right side: today the commit, target its time and the commit
- running, next, later and asking parts: no difference
- last line of "Where it stands": today none, target "Time it took", opens in place
- a story without parts: today one sentence, target the sentence and the time line
- Done story, ordinary: no difference
- Done story, long: today "PR 666" over "today, 02:27", target "Long: 4 times the usual" above them; in an opened day before them in the same line
- Done day, its count: today "10 merged", target "10 merged, 1 long"; its names have about 45 px less room
- opened day, last line: today "7 closed without a change of their own" or the last story, target the line "Behind this day" after it
- arrow of a day: today 24 px left of the ticks (`done.css`, the later rule), target in the column of the ticks
- closed head of Done, not finished, report, main, footers: no difference, not drawn
- History tab: today it shows tokens to everybody and says "tokens not recorded"; not drawn, question 2

## Needs for the build

- `part` on a run's row, from the job card that started it. Older runs have none: their parts show nothing.
- The step of a run: from its role; a drawing agent before `built` is Spec, after it Look.
- The start of a story: its first row, as in the merge message (#1247, value 4); its end: the `merged` fact.
- The usual work: the middle one of all merged stories in the kept rows, worked out by the server.
- The main conversation's shared rows by date, and the setting `runTokens`, both from #1247.
- `story/<id>`: a time (and tokens) a part, both sums and the steps. `/api/done`: for a row, whether it is long and how many times the usual; for a day the count of long ones and its two sums.

## Rejected

- A small bar on every finished story: one story of 25 hours makes all others look the same, and each row gets a second thing to read.
- Time under each step of the bar at the top of the window: a finished story has no bar, and that is when the question is asked.
- A table of steps that stands open: the owner chose this section because it is calm; the steps are one click away.
- The time from start to merge in Done: 73 h for two hours of work reads as a costly story; it waited.
- "67 h of work" on a closed day: more hours than a day has, and nothing to do about it.
- A line "waiting" in the opened list: how long and why a story waited is the speedometer's (#1178).

## Critique

Second reader, 26-12, on the first draft at 709ef535, beside the running dashboard (0.2.1-dev.9).
Draft read: ux-reviewer 26-12 at 709ef535, improved in the commit that adds this section

| # | Lens | Found | Now | Caught earlier by |
|---|---|---|---|---|
| 1 | Task | "Time it took: 1 h 28 min" while the owner waited 2 h 34 min, and the merge message will say 2 h 34 min | both, in this order | brief |
| 2 | Task | a time in every row of Done asks for nothing; the picture row held four facts at the right | only a long story speaks | brief |
| 3 | Real content | "67 h of work" on one day | behind a click, "agents 67 h side by side" | critic |
| 4 | Look | "4 times the usual" and "long" for one thing, explained only by hovering | "Long: 4 times the usual"; the day's "1 long" is the same word | drawing |
| 5 | Look | a second sentence about tests and one about the main conversation in the opened list | one short line a step, all of one height | drawing |
| 6 | Real content | the window was drawn 124 px too narrow, so texts broke that do not break | drawn at 720 px | script |
| 7 | Look | the day's words at the right took a name from the days beside them | the day keeps today's shape | drawing |
| 8 | Real content | "not measured" three times over (part, day, old day); every older story would say it on each part, as no run knows its part | once, in the last line | critic |
| 9 | Real content | example 5: one run built parts 2 and 3, but parts 1 and 2 had the same commit | fixed | drawing |
| 10 | Look | tokens in Done made its rows the fullest on the board | only in the window and in the day's last line | drawing |

Caught earlier by: brief 2, drawing 5, script 1, critic 2

Samples in the pictures: cases 5 and 6 of -1.

## Open questions

| # | Question | Recommended |
|---|---|---|
| 1 | In Done, should only long stories say so, or every story show its time (-2, case 4)? | only long ones; the time of each is in its window |
| 2 | The History tab shows tokens to everybody today. Should it follow the setting too, so they are gone there until you turn them on? | yes, and it then says "not measured" like the rest |

<!-- template: spec -->
# Time and tokens on screen (#1312): the drawing

A draft, not agreed. Nobody but its drawer has read it. Where the numbers come from: `lowest-cost.md` (#1247), Spec values 1 to 5.

What it is: The dashboard shows how long each story and each of its steps took.
Why: Today the board says that a story is finished, never what it cost.
How it works for you: Open a story: each finished part has its time, and one line sums up the story. In Done, each story and each day has its time.
What changes: You see at once which story took far longer than usual. With tokens turned on, they stand beside each time.

Way: short
Drawings (waiting for the owner): docs/specs/pictures/cost-on-screen-1.png@22bab85, -2.png@7a1afa5, -3.png@51d09a1; pages -1.html@5924f16, -2.html@7e81ac0, -3.html@775e45a
States: full -1.png, -2.png, -3.png; empty -1.png (cases 5 and 6), -2.png (case 3); narrow none: the dashboard is desktop only
Components: variant step-line (its time beside the commit); new story-time (nearest: "Notes for the builders", which holds a text, not a sum); variant done-row (time beside the pull request); variant done-day (work of the day at the right); new done-main (nearest: "3 closed without a change of their own", which opens a list)

| Picture | Shows |
|---|---|
| -1 | Story window, "Where it stands": finished, opened, being built, long, partly measured, not measured |
| -2 | Board, Done: both halves, an opened day, days with missing numbers |
| -3 | Both with tokens turned on |

## What the numbers say

Measured on 26-12 from the run log and this project's main session record.

| Fact | Number | What it means for the drawing |
|---|---|---|
| Usual agent work of a merged story, 21-12 to 25-12 | 1 h 12 min (105 stories) | "usual" has a base |
| Stories of four times that or more | 10 of 106 | "long" stays rare |
| Main conversation, one session record | 1 to 4 min for each of ten recent stories, once 49 min; 81% is shared | per story it is one line behind a click; its real size stands with the day |
| Agent runs with a part of the story on them | none: a row has the role, no part | a new field, or parts show no time |
| #1356: building against all steps | 27 min of 1 h 28 min | the sum says "with spec, tests and reviews", so nobody misses an hour |

## Rules of the drawing

1. **A part** shows the time of the runs that built it, in the quiet small type, before its commit. Not done yet: nothing.
   - One run built several parts: the time stands once, on the last one, with "parts 2 and 3" under it.
   - Nobody measured it: "not measured". When nothing of the story is measured, no part says it.
2. **The last line** is "Time it took", or "Time so far" until the story is finished. It is always there, under the folds.
   - Finished: the agents' time, then "About as usual.", "Less than usual.", "Twice the usual." or, from four times on, "4 times the usual" in yellow with where most of it went.
   - Some runs without a time: "2 runs were not measured." and no comparison.
   - Nothing known, or the story began before the oldest kept row: "Not measured. Numbers go back 30 days." It does not open.
3. **Opened**: one line a step, in the words of the bar at the top of the window. The lines add up to the sum. A step without a run is left out; runs that fit no step stand under "Other".
   - The tests' own time and the main conversation overlap with the agents: they stand in words and are never added.
4. **Done, a story**: its agent time beside the pull request; from four times the usual on "5 h 9 min, long" in yellow, the only colour. Hovering says "4 times the usual, 1 h 12 min".
5. **Done, a day**: the sum of its stories, "13 h of work", and under it "1 long", "1 not measured" or nothing. When the newest day stands at the left, the same words follow its count. Opened, the last line is the main conversation of that date.
   - A whole day without numbers says "not measured" once, its stories say nothing.
6. **Tokens** stand beside each time when `runTokens` is on: new and written ones, not those read again. "Usual" and "long" always mean time.
7. From ten hours on only whole hours; from ten million tokens on only whole millions.

## Compare list

- done part, right side: today the commit, target its time and the commit
- running, next, later and asking parts: no difference
- last line of "Where it stands": today none, target "Time it took", opens in place
- a story without parts: today one sentence, target the sentence and the time line
- Done story, first line at the right: today "PR 689", target "1 h 28 min · PR 689"; a long text beside it can need one line more
- Done story of an opened day: today "PR 666 · 02:27", target "5 h 9 min, long · PR 666 · 02:27"
- Done day, right side: today nothing, target its work and what is long or missing; the names beside it have less room
- opened day, last line: today none, target the main conversation of that date
- arrow of a day: today 24 px left of the ticks (`done.css`, the later rule), target in the column of the ticks
- closed head of Done, not finished, report, main, footers: no difference, not drawn
- History tab: today it shows tokens to everybody and says "tokens not recorded"; not drawn, question 1

## Needs for the build

- `part` on a run's row, from the job card that started it. Older runs have none: their parts say "not measured".
- The step of a run: from its role; a drawing agent before `built` is Spec, after it Look.
- The usual time: the middle one of all merged stories in the kept rows, worked out by the server.
- The main conversation's shared rows by date, and the setting `runTokens`, both from #1247.
- `story/<id>`: a time (and tokens) a line, and the sum with its steps. `/api/done`: the same for a row and a day.

## Rejected

- A small bar on every finished story: one story of 25 hours makes all others look the same, and each row gets a second thing to read.
- Time under each step of the bar at the top of the window: a finished story has no bar, and that is when the question is asked.
- A table of steps that stands open: the owner chose this section because it is calm; the steps are one click away.

## Own critique (first draft, all applied)

| Lens | Found | Now |
|---|---|---|
| Task | parts said 27 min, the story 1 h 28 min, with no reason | "with spec, tests and reviews" |
| Task | "Tests" stood there twice with two meanings | the tests' own run time is told under Checks |
| Look | yellow on every day, so it said nothing | yellow only on the long story itself |
| Look | "Time it took" was louder than the running part | as quiet as a done part |
| Real content | tokens squeezed a part's sentence into three lines | they stand under the time |
| Real content | "took" in every row took the text's room | the time alone, beside the pull request |
| Better fit | bars and an open table | see Rejected |

Samples in the pictures: cases 5 and 6 of -1, the old day in -2 (its three stories are real, its date is not).

## Open questions

| # | Question | Recommended |
|---|---|---|
| 1 | The History tab shows tokens to everybody. Follow the setting too? | yes, and say "not measured" there as well: one word for one thing |
| 2 | Is "long" four times the usual? | yes: about one story in ten |

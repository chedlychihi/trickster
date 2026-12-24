<!-- template: spec -->
# Board hotfix: one shape, one sign size, one axis (#1316)

Goal: a row opens without a jump, and signs of one kind have one size and one axis (owner 24-12, with five pictures: "these need to be hotfixed").
Root cause: each list styles its open row by itself (`.plan-track[data-open]`, `.c-ck[open]`, `.done-day[data-open]`, `.need[open]`: a margin, a border and a radius only when open), and each section picks its own sign size (measured on the live page: 16, 18 and 20 px). Every value was checked by eye on one picture of one state; nobody measured the pair.
Targets: `docs/specs/pictures/board-follow-ups.png@b8ae2b2`, `docs/specs/pictures/board-follow-ups-2.png@7c5bbc6`, `docs/specs/pictures/board-hotfix-1.png@9706cf8`, `docs/specs/pictures/board-hotfix-2.png@15739fb` (owner confirmed)
UX round: values 1 to 4 replace what the first two show, on the owner's words of 24-12; the last two (Done, usual and open to its end) are confirmed 24-12: "All recommended".
Touches: `dashboard-src/board/**`, `dashboard-src/checks/checks.css`, `dashboard-src/shared/parts.css`, `dashboard-src/shared/motion.css`, `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css`, `test/dashboard/board-one-shape.test.js`, `docs/changes/1316-board-hotfix.md`, `docs/specs/board-hotfix.md`, `scripts/dashboard/done.js`, `test/dashboard/done-*.test.js`, `test/unit/done-words.test.js`

## Parts

| Part | One concern |
|---|---|
| A | One shape, one sign size, one axis, the Plan head (values 1 to 4) |
| B | The Done section in two halves (values 5 to 9) |

## Spec values

1. An open row has no box: no border, fill, radius or shadow. Its head line stays exactly where it is (only its arrow turns), with the closed row's edges. What belongs to it follows as plain rows of the list, with the same line between rows, and slides open in the open motion's time; a check's log lines stand plain (no box, fill, border or radius) and a long one scrolls inside its own width; the clicked row stays where it is on the screen, also when another one above it closes; after the last one comes that line, then the next row. The head's title stays bold; the content starts on the head's text edge or keeps its sign on the shared sign axis, in today's quiet type. Hover may tint a single row. It holds for tracks, checks (Board and Checks page), Needs you and Done's days (owner 24-12).
2. The sign at the right of a section head is 18 px, centred in a 20 px box, on one vertical axis in all six heads and on the head's middle line. The signs at the left keep their 16 px.
3. The closed Plan head uses its right side: the story being built that started first, with its stage and since when; nobody at work: the next one in the plan, as today. Only a plan with neither leaves it empty.
4. In a story's card every sign at the left (spec, tests, agent, check, pause, steps, arrow, a part's box) is centred on one vertical axis in one 18 px column, on the middle of its text's first line; all texts start at one edge.

5. The open Done section, over 1000 px wide, is one grid of two halves, `minmax(360px, left) 32px minmax(360px, right)`, first shown half and half; the splitter (line 2 px, grip 4 by 32) runs over the strip and the lists, and the choice stays. At the top of the left half stands "not finished", of the right half "Main is green" (or red). Left: what is new since the last visit, in the groups New, Better, Fixed, Closed; nothing new: one group `Today <dd-mm>` and the footer `<n> more today, <n> closed`. Right: the group `Earlier <n> days`, one row a day, newest first. Each half scrolls alone and has its own footer. Up to 1000 px: one column, one scroll, one footer, no splitter. The Plan section keeps its own limit.
6. Rows: at least 51 px, padding 24 left and 8 right, sign column 16, gap 14, the sign on the middle of its row, also when a title takes two lines (as drawn). A story row: title (up to 2 lines) over what it does (up to 3), at the right `<n> pictures · PR <n>` over the time. Group head 48, footer 36, strip 51 px; the lists start 405 px high and the height handle steps by 51.
7. A closed day says what came in it: `22 merged: <name> · <name>, and 20 more`; names are the recap names, new before better before fixed before undescribed ones; the first may be cut with "…", a second only shows whole. Stories of that day that stand at the left are counted: `30 merged, 4 of them at the left: …` ("above" in one column).
8. An open day follows value 1: its stories as plain rows of at least 36 px on the day's text edge, a line on top of each, 24 px free after the last one; then `<n> more on Wednesday` and `<n> closed without a change of their own`, which open the same way.
9. Footers say what is still to come and scroll on a click: left `1 more new, 13 better, 2 fixed, 12 closed` (a group with 0 is left out); right `23 more days` or `16 more on Wednesday, then 29 days`; at the end `Back to top`.

## Test plan

Test files: `test/dashboard/board-one-shape.test.js`
1. No style rule gives an open row a border, fill, radius, shadow or its own spacing; the four lists take the shared line.
2. Every section head draws its sign through one part with one size.
3. Plan head: a story at work, none at work but one to do, neither.
4. A card's facts line stands in the sign column.
5. Done, wide: two lists in one grid, each with its own scroll and footer; narrow: one list, one footer.
6. A closed day's words: names in order, the rest counted, those at the left counted; one name, no name, only closed ones.
7. Both footers over their steps: groups left, days left, inside an open day, the end; nothing new.
8. An open day has no box and its "more" and "closed" rows open the same way.
Measured by hand on the running page, closed and open, at 1100 and 1900 px: the boxes of values 1, 2 and 4 differ by at most 0.5 px.

## Status

- Done: part A built and measured; part B drawn and confirmed (owner 24-12: built like the two pictures, without the box of an open row). Part B built and measured. Value 6 follows the confirmed drawing: the sign stands on the middle of its row. Picture-check round done and measured at 1100 and 1700 px; a list already at its top cannot hold the clicked row when a taller one above it closes (the row moves up and stays in view).

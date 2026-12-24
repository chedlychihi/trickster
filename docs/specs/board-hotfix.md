<!-- template: spec -->
# Board hotfix: one shape, one sign size, one axis (#1316)

Goal: a row opens without a jump, and signs of one kind have one size and one axis (owner 24-12, with five pictures: "these need to be hotfixed").
Root cause: each list styles its open row by itself (`.plan-track[data-open]`, `.c-ck[open]`, `.done-day[data-open]`, `.need[open]`: a margin, a border and a radius only when open), and each section picks its own sign size (measured on the live page: 16, 18 and 20 px). Every value was checked by eye on one picture of one state; nobody measured the pair.
Targets: `docs/specs/pictures/board-follow-ups.png@b8ae2b2`, `docs/specs/pictures/board-follow-ups-2.png@7c5bbc6` (owner confirmed)
UX round: values 1 to 4 below replace what these targets show, on the owner's words of 24-12.
Touches: `dashboard-src/board/**`, `dashboard-src/checks/checks.css`, `dashboard-src/shared/parts.css`, `dashboard-src/shared/motion.css`, `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css`, `test/dashboard/board-one-shape.test.js`, `docs/changes/1316-board-hotfix.md`, `docs/specs/board-hotfix.md`

## Parts

| Part | One concern |
|---|---|
| A | One shape, one sign size, one axis, the Plan head (values 1 to 4) |
| B | The Done section in two columns (its drawing first) |

## Spec values

1. A row that opens has one box, closed and open: same left and right edge, same 8 px radius, no margin that comes or goes, and nothing in its head line moves by a pixel. Open changes colour only (fill `--card`, line `--line2`) while its content grows, both in the open motion's time. It holds for tracks, checks (Board and Checks page), Needs you and Done's days, from one shared rule. The line between two rows stays; it is not drawn along an open row's box.
2. The sign at the right of a section head is 18 px, centred in a 20 px box, on one vertical axis in all six heads and on the head's middle line. The signs at the left keep their 16 px.
3. The closed Plan head uses its right side: the story being built that started first, with its stage and since when; nobody at work: the next one in the plan, as today. Only a plan with neither leaves it empty.
4. In a story's card every sign at the left (spec, tests, agent, check, pause, steps, arrow, a part's box) is centred on one vertical axis in one 18 px column, on the middle of its text's first line; all texts start at one edge.

## Test plan

Test files: `test/dashboard/board-one-shape.test.js`
1. No style rule gives an open row its own margin, radius, padding or border width; the four lists take the shared rule.
2. Every section head draws its sign through one part with one size.
3. Plan head: a story at work, none at work but one to do, neither.
4. A card's facts line stands in the sign column.
Measured by hand on the running page, closed and open, at 1100 and 1900 px: the boxes of values 1, 2 and 4 differ by at most 0.5 px.

## Status

- Done: causes found. Next: part A's build; part B's drawing. Open: none.

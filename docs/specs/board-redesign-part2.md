<!-- template: spec -->
# Board redesign, Part 2: "Board tells the truth" (story #355, a part of #342)

Part of `docs/specs/board-redesign.md` (that file is at its size limit; this one holds Part 2 and its tests).
Decisions are the owner's, 29-11, on #342's log. Targets stay out of git (main checkout, `docs/pictures/342/truth/`):
`truth-C2.png` (1440x900), `truth-C2-390.png` (390x844) and `group-B.png` (Group by main).

Superseded for the Board's stage row by `docs/specs/dashboard-plan.md` "Board (part 2)" (#680): no stage counts strip,
no Group by main.

## Spec values

### Board model
- A card is a unit of work: a sub-story or a loose story, never a main story. Mains show as progress (the goal rail,
  the To-do sidebar) and as the chip on their cards.
- A card's column follows its latest fact. A story that is not Done and whose PR is in the open-PR read (state.prs) is
  drawn in Merge, whatever its stage (Spec, Build, Checks). An unknown read (null) moves nothing. The stage counts,
  the filters and the needs-you rows use this same column.
- A Merge card carries a state pill `[data-state-pill]`: "fix round" while an agent works on the story, else
  "waiting merge" (the PR chip stays).

### Cards
- A sub-story whose title reads "<text> part N: <name>" (N a number with an optional letter, "1b") is named "Part N ·
  <Name>" (first letter upper-cased) on its card and its rail line; the full title stays in `title`. The main's title is
  never repeated in it. Other titles keep the short title of Part 1.
- One chip rule on every card of every column (Next rows too): the main chip `[data-main-label]` first, the kind chip
  second, then the route chip. A story with no main shows a dashed "no main" chip (`[data-main-label][data-none]`).
  Inside a main's lane (Group by main) the main chip is dropped.
- The agent chip moves out of the chip row: a rich card's last row `[data-card-foot]` holds the agent chip, the id
  and the time.

### Goal rail (left, replaces the sidebar on the Board; `[data-goal-rail]`)
Removed by `docs/specs/dashboard-plan.md` "Board (part 2)" (#783): the goal is In flight's first row.
- `[data-rail-nav]` at its top: the side nav's links as a 2-column block.
- The goal line `[data-goal]`: the batch goal (`list.batch.goal`, else its name); "No goal set" without a batch.
- `[data-goal-merged]`: "N of M parts merged", summed over the boxes. `[data-goal-states]` counts, over the boxes'
  parts that are not merged, `[data-count="you"]` (waits on the owner), `[data-count="agent"]` (an agent on it) and
  `[data-count="todo"]` (to do).
- A box `[data-rail-main="<id>"]` per main story with at least one not-Done sub-story in `list.batch.ids`. Head: `#id`,
  the main's short title, `[data-parts-count]` "N/M" (Done parts / parts; parts are its sub-stories not in the Inbox and
  not moved, duplicate or wont-do), a track `[data-parts-track]` with one `<i data-part-state title="#id title ·
  stage">` per part in part order, and `[data-needs-marker]` "1 needs you" / "N need you" only when N > 0 parts wait on
  the owner (see Part states; a part with an agent on it never counts).
- Lines: the Done parts collapse into one `[data-rail-merged]` ("Part 1–2 · Invariants, Typed steps"); a part in
  progress is a `[data-rail-part="<id>"]` line: "Part N · name", its state text, and `[data-part-meta]` with "#id", "PR
  #n" (only while open), the agent's role and its time; the first To-do part in part order is `[data-rail-next]`
  (dashed); further To-do parts are one `[data-rail-todo]` line ("Part 6–7 · to do"). Merged parts are not drawn again.

### Part states (rail line, track cell, `data-part-state`) and tones (`data-tone`)
| State | When | Tone |
|---|---|---|
| merged | Done | muted |
| fix-round | in Merge by the rule above, an agent on it | accent |
| waiting-merge | in Merge, no agent | you |
| your-look | stage Your look | you |
| building | Spec, Build or Checks, no PR | accent with an agent, else muted |
| next / todo | To do (the first is next) | dashed |

Orange (`you`) is only for what waits on the owner; a part an agent works on is the accent colour (owner 29-11).

### Needs-you pill
- The pill keeps "N need you"; its popover opens with `[data-needs-title]` "N stories wait on you" ("1 story waits on
  you") and groups its rows by kind: `[data-need-group="look|merge|question|blocker"]`, each with a heading naming the
  group and its count; each row has `[data-need-state]` (Your look, waiting merge, fix round, or the question).
  The rows are the same as before, except that a story in Merge by an open PR is a merge row.

### Next
- With a batch, Next draws the goal path first (stories in `batch.ids` order) under "Goal path N", then every other Next
  story below it in the same scroll (#370, owner 30-11: no fold, no 30-row cap, no "+N more in Next").

### Stage counts and empty columns
- The proportional stage bar is gone. The legend becomes seven equal labelled cells (`[data-legend="<id>"]`, text
  "Next 58"; links as before, Inbox opens the drawer): a zero cell is dimmed (`data-zero`); Your look and Merge with
  a count carry `data-you`.
- An empty column is a slim strip `[data-empty-strip="<id>"]` in its own place among the columns (label and count 0),
  the other columns share the width. `[data-end-rail]` is gone.

### In flight
- The console `[data-console]` is a `<details>`, closed by default; its summary is one line (the lane, the last line).
  The agent rows are shown.

### Group by main (Display option, version B; `?group=main`)
- Off by default (Flat). Each lane `[data-lane="<id>"]` has a 196 px label column `[data-lane-label]`: `#id`, the main's
  name, `[data-parts-track]` (as in the rail), "N of M merged", `[data-needs-marker]`, `[data-lane-parent]` (the main's
  own main's short title when it has one) and `[data-lane-agents]` ("N agents"). Lane cards drop the main chip and read
  "Part N · name". The "No main" lane `data-lane="none"` is last: label "No main", "stories outside a main story",
  "N open".
- The choice is remembered per browser (`trickster:display`): a Board opened without `group` in its URL while "main" is
  stored goes to `?group=main`; a stored "flat" or an explicit `group` in the URL changes nothing.

### Card description (#385, owner 01-12)
- A rich card (every column but Next) shows the story's details under its title in `[data-card-desc]`: the whole text,
  escaped, and the same text in its `title` (full text on hover). No details, or only whitespace: no element (the text is trimmed).
- `board.css` clamps it to 2 lines with an ellipsis (`-webkit-line-clamp: 2`); desktop only. The look is checked by a shot.
- Tests: `test/board-redesign-cards.test.js` "card description: …" (text and title, none without details, escaped, the clamp rule).

## Old tests this changes (rewritten in the tests-first commit)
- `board-redesign.test.js` "stage bar: …": rewritten (no proportional segments; the labelled cells agree with the
  columns and the filter). "empty columns fold into the end rail …": rewritten (in-place strips).
- `board-redesign-cards.test.js` "chips: a Checks card with a running agent has the agent chip first …": rewritten
  (main chip, kind, route; the agent in the foot).
- `dashboard-part3-cards.test.js` "card: id pill and kind …": the card text starts with the main chip, not the agent.
- `dashboard-linked.test.js` "1. By main story …": the lane head is the label column ("1 of 3 merged").
- All other old tests stay as they are.

## Test plan
Files: `test/board-truth.test.js` (cards, columns, needs, Next, counts, console), `test/board-truth-rail.test.js`
(goal rail, Group by main), `test/board-truth-client.test.js` (remembered Display); helper `test/helpers/board-truth.js`
(board3 plus a parts project, a github origin and a fake gh with open PRs). Each is in the dashboard lane.
- Rules (served pages): the column rule (open PR → Merge, unknown read → stays, merged PR → stays) and the state pill;
  "Part N · name" on cards and the tooltip; chip order and the foot; no-main chip; the goal rail (goal, merged sum,
  boxes only for the goal path, track, counts, marker without agent-parts, lines, collapsed merged, next dashed, tones);
  the needs pill title and groups; Next goal path and fold; labelled stage counts; strips; folded console; Group by
  main (label column, lane cards, No main last, off by default).
- Client: the stored "main" goes to `?group=main` once; a stored "flat" and an explicit URL change nothing.
- Screen (builder, not a unit test): `trickster shot` of `/` at 1440x900 against `truth-C2.png`, at 390x844 against
  `truth-C2-390.png`, and `/?group=main` against `group-B.png`, measured side by side; one owner look.
  Colours, widths and the 40 px strip are visual-only: checked by the shots.

## Gaps for the owner (not decided here)
- How a part's number is known: taken from the title ("… part N: name"); a story without it is not a "Part".
- Without a batch the rail shows "No goal set" and no boxes.
- The rail marker excludes a part an agent works on, while the needs-you pill still counts a fix round in Merge.

## Status

- Spec written 29-11 from the owner's decisions on #342; targets are the pictures named at the top.
- Tests first: "Tests first: #355 Board tells the truth (failing)" (25 new tests failing, 5 rewritten old tests failing, the
  rest of the old tests untouched). Next: the build.
- Built 29-11 (story #355): `board-truth.js` (column rule, "Part N · name"), `goal.js` (part states, the goal rail), the label column in
  `lanes.js`, stage cells and strips in `board-head.js` and `board-cols.js`, the popover groups in `topbar.js`, the folded console in
  `band.js`, the remembered Display in `assets/board-keys.js`, the look in `assets/board-truth.css`. Shots in `docs/pictures/355/`.
- Changed in the tests, not the spec: three regexes had lost their backslashes (`/^Next \d+$/`, `/\sdata-none\b/` in the tests-first
  commit, `\bmuted\b` in the rewritten `board-redesign.test.js` test); `dashboard-part3.test.js` "lanes: …" now reads the label column
  (merged, "No main", no fold).
- Tests first #385: "Tests first: #385 Board card description (failing)" (4 new tests in `board-redesign-cards.test.js`,
  failing; old tests untouched).
- Built 01-12 (story #385): `[data-card-desc]` after the title in `board-card.js` `drawCard`, the 2-line clamp `.card-desc` in
  `assets/board.css` (11px, `--muted`). Checked by a 1280 px shot of board3.

<!-- template: spec -->
# Dashboard: linked stories on the Board and in the panel (story #222, owner 27-11)

Part of the dashboard parity (#31; `docs/parity.md` rows "Parent chip", "Sub-stories bar", "Segmented step/task bar",
"Keys … p", "Sub-stories section", "Rolled-up PRs and checks", "Parent line"). Part 4 (`docs/specs/dashboard-part4.md`,
#75) left sub-story rows, Add, Link existing and rolled-up PRs to this story. Pictures: the first project's dashboard
at 1x, 27-11 (`docs/specs/pictures/dashboard-linked-<n>.png`): 1 parent chip on a sub-story card; 2 main-story card
with its sub-stories bar, `N of M done`, 2 lines and `+ n more`; 3 segmented bar (dropped, decision 4); 4 panel Sub-stories section; 5 rolled-up PRs and checks; 6 parent line; 7 Set-parent picker.

Feature: linked stories the first project's way, fitted to trickster's model (a main story is a lane, one level only).
Targets: docs/specs/pictures/dashboard-linked-1.png@d24ac7e, -2.png@dd8b6d2, -4.png@166a417,
  -5.png@47e6c99, -6.png@119e138, -7.png@e4f951d (owner confirmed)
Reference: 127.0.0.1:4777 (the first project's dashboard, read-only)
Goal: from the Board alone the owner sees which main story a card belongs to, how far each main story is, how far a
  story's steps are, and can add or link sub-stories without a terminal.
Who: the owner and collaborators, many times a day, from the Board and the story panel.
Flow:
  1. By main story (`?group=main`, a Display option since #342; Flat is the default): each lane head shows the restyled sub-stories bar and `N of M done`; no main card inside
     a lane (the head already is one).
  2. Flat (`?group=off`): each active main story is a card in the column of its children's stage, with the bar, its
     first 2 sub-story lines and `+ n more`; every sub-story card carries the parent chip `↑ #p <main title>`.
  3. Any card with steps keeps today's text `☑ d/t` (decision 4).
  4. The owner opens a main story: the panel's Sub-stories section lists its children, `Add` adds one, `Link
     existing` links a story without a main, `Open next sub-story` opens the first open one; under it, one compact row
     per sub-story with a PR.
  5. On a selected card the owner presses `p`: the story's panel opens (`/story/<id>`), then part 4's Edit dialog
     with `Main story` focused; on a main story a toast refuses (one level only).
Approach: port `barOf` + `.linked*` cells, `parentChip` and the Sub-stories list from the
  first project's board-page.js, linked-rules.js, story-card.js, linked-ui.js and linked-look.css; drawn on the server,
  escaped in one place, no build, no dependency.
Who can do what: reading: anyone who can open the dashboard. Add, Link existing and `p` act as `you` through the same
  gates as the command line (`typedSet`, `links.checkParent`/`parentFrom`, the main story's cap); refused, never forced.
Created / changed: one POST route `POST /api/stories/<main>/subs` `{ title }`, in `POST_ROUTES` (server.js): first
  `mains.findMain`; a non-main or Done story is refused 400 `#<id> is not an active main story` (mains.js); then
  `addStory(list, { title, parent: <main> }, { by: "you", config })` at stage `todo`, answer 200
  `{ id, stage, warning? }`
  (a full main story queues it in the Inbox; `warning` is mains.js's `#<m>: <c>/<c> open; queued in the Inbox`). Link
  existing reuses part 4's Edit POST with `{ fields: { parent: <main> }, expect }` and its `#<id> saved` toast + Undo.
  No new stored format; a Flat main card's column is computed at render, never stored.
Ends / cleanup: nothing stored by the page; a refused Add or link writes nothing.
Settings: none new. Read: `stories.caps.openPerMain`, the registry's stages.
Notifications: part 2's toasts (refusals, `Added #<id>` or the `warning` text when queued, part 4's `#<id> saved`).
Touches (on main after part 4): `scripts/dashboard/lanes.js` (bar helper, the Done-main rule, `d` count),
  `board-card.js` (parent chip, the `card-counts` steps line unchanged, `titleOf` prefix and the
  `part of #p` branch removed, the main card), `board.js` (Flat main cards: parts, members), part 4's `panel.js`
  (the Sub-stories section, `.psec` look) and `assets/panel-edit.js` (`p` focus, Link existing), new `linked.js`
  (bar, chip, Sub-stories section, rolled-up rows), `server.js` (`POST_ROUTES`) + `actions.js` (the subs route),
  `assets/board-keys.js` (`p`), `assets/board.css` (`.linked-bar`, chip), `shell.js` (the shortcuts sheet line),
  README, this Status. Files < 260.
Reuse: `lanes.js` cell markup (stage colour + `#id title · stage` title), `links.childrenOf`, `links.groupStage`,
  `links.checkParent`/`parentFrom`, `mains.findMain`/`openFor`/`queueFor`/`active`,
  `filters.mainOf`/`mainsOf`, `drawCard`,
  `stages.stageGlyph`/`stageColour`, part 4's chips row (`Sub-story of #p`), Edit dialog (`Main story`), toasts and
  `expect=updatedAt`, `typedSet`, `run-rows.laneDot`/`minutes`; from the first project: `barOf`, `parentChip`,
  the Sub-stories rows.
After: #75 (part 4, PR #108) merged: it moves the panel to `panel.js`, rewrites the card's steps line and adds the
  Edit dialog, Edit POST, `steps.noTick` and the `Sub-story of #p` chip this spec builds on. The tests start after it.
Not included: Hide/Show on the main card (dropped, decision 2); the first project's separate parent line (decision 7);
  the full check graph per sub-story (decision 8); Add on a plain story (`story main add` makes main stories); a main
  card inside a lane; tasks (trickster stories have steps).
Comparable tools: Linear (sub-issue progress bar on the parent, parent chip on children), Jira (child issues panel with
  a progress bar, "Add child issue"), GitHub Projects (sub-issues progress, parent field).

Since #680 the Board has no By main story view (`docs/specs/dashboard-plan.md` "Board (part 2)").

## Spec values

The owner's 9 decisions (27-11), each as agreed:
1. Main-story card: By main story keeps the bar in the lane head, restyled like the first project's (cells
   `flex:1; min-width:4px; max-width:16px`, gap 2px, height 6px, radius 2px, stage colour) plus `N of M done` (11px
   `--muted`). Flat: each active main story (`mains.active`) is a card in the column of `groupStage(children)`
   (computed at render, never stored) with the bar, its first 2 sub-stories as lines (stage glyph in stage colour,
   `#id title`, 12px `--muted`, one line with ellipsis, a link to `/story/<id>`) and `+ n more` (`--faint`) when more.
   No main card inside a lane. Its column: `columnOf(groupStage(children))` over the children not at `inbox` and not
   resolved `moved`, `duplicate` or `wont-do` (`tests` maps to `spec` as for every card); `hold` or `done`, or no
   such child: no card. Shown only when at least one shown child matches the filters (`?who`, `?milestone`,
   `?needs`, `?col`, `?main`). It is its own live part `card-<main>`, listed in `members[col-<column>]`, its
   signature including its children's stages, so a child's move redraws or moves it. Selectable (j, k, Enter); `p`
   on it refuses.
2. No Hide/Show on the main card.
3. Parent chip `↑ #<p> <main title>` (600 11px monospace, `--accent`, 1px border accent at 45%, radius 4px, padding
   0 5px, one line with ellipsis, `title="Sub-story of #<p> <main title>"`) under the card title, before the milestone
   and tag chips, wherever no lane names the main story: Flat, After merge, On hold. No chip inside a lane. Decided
   per story when its one `card-<id>` part is drawn (outside a lane), never per view, so a live swap keeps it.
   It replaces the `[<main>] ` title prefix (`titleOf`); the `part of #p` branch of `drawCard` is removed.
4. Step bar: dropped (owner 27-11, #237 Q&A): cards keep today's text `☑ d/t`; no segmented or fill bar.
5. Panel Sub-stories section, on main stories only, after Steps: h3 `Sub-stories · d of t done` (13px 600 `--muted`),
   the bar full width, one row per sub-story (26px, padding 4px 6px, gap 8px: stage glyph, `#id` bold, title with
   ellipsis, stage `--faint`, PR dot and `#pr` when it has one; hover `--card-h`), then buttons `Add`, `Link existing`,
   `Open next sub-story` (a plain link to the first sub-story not at Done; absent when none). Empty: `None yet: add
   one, or link a story that exists.` `Add` turns into an input; Enter posts, Esc cancels; the toast is `Added #<id>`,
   or the `warning` text when a full main story queued it. On a main story at Done: no `Add`, no `Link existing`.
6. Key `p` (Set parent) on a selected card: opens its panel (`/story/<id>`), then part 4's Edit dialog with
   `Main story` (`parent`) focused; on a main story or a Flat main card a toast
   `#<id> is a main story: a sub-story can't have its own (one level only)`. `Link existing`: a short filtered
   list (input "A number or a word of the title", 8 results `#id title` + stage `--faint`, Enter takes the first)
   of stories with no main story, not Inbox, not main; picking one posts part 4's Edit with
   `{ fields: { parent: <main> }, expect }`; part 4's `#<id> saved` toast with Undo.
7. Parent line: part 4's `Sub-story of #p` chip only.
8. Rolled-up PRs: under the Sub-stories rows, h3 `Their pull requests and checks`, one compact row per sub-story with
   a PR: PR dot, `#pr`, `#id title` (ellipsis), `laneDot` per lane of its last check, minutes. None: no heading.
9. Empty lane (#46, story step 1): a main story at stage Done gets no lane unless `?main=<id>` names it; `d` in
   `d of t done` counts a sub-story at stage Done or with `resolution.kind === "done"`.

## Compare list

- Parent chip presence: today none (Flat: `[main]` title prefix; `part of #p` faint), target chip → chip in Flat,
  After merge, On hold; none in lanes (owner 27-11)
- Main-story card presence: today none, target a card in its own column → Flat only, column from children (owner 27-11)
- Sub-stories bar cells: today fixed 6x6px, target `flex:1; min-width:4px` → target, max 16px (owner 27-11)
- Main card lines and `+ n more`: today none, target 2 lines + `+ n more` → target (owner 27-11)
- Main card Hide/Show: today none, target link-btn → none (owner 27-11)
- Main card's own signals: built without them, target tag and milestone chips under the title, `☑ d/t`, check dots
  and PR row → target, drawn by drawCard's pieces (owner 28-11, review of #222)
- Card `☑ d/t` count: today every step, panel `Steps · d/t` leaves out wont-do, moved, duplicate and parked steps →
  one helper (`steps.stepCount`) for both (owner 28-11, review of #222)
- Step progress: today `☑ d/t` text, target segmented bar (tasks) → today's text kept (owner 27-11, #237 Q&A)
- Panel Sub-stories section: today none, target section → target, main stories only (owner 27-11)
- Rolled-up checks: today none, target full stage graph per child → compact row per child with a PR (owner 27-11)
- Parent line in the panel: today none (part 4 chip), target separate meta line → part 4's chip only (owner 27-11)
- Set parent: today none, target `p` + free picker → `p` opens Edit's `Main story` (owner 27-11)
- Done main story lane: today an empty folded lane `0 of 1 done`, target none → no lane unless `?main` (owner 27-11)

## Edge cases

- A main story with no sub-stories: lane head bar empty, `0 of 0 done`; Flat: no main card (no column); panel: the
  empty line and buttons.
- A sub-story whose main story is at Done: Flat and After merge still draw the chip (the title stays readable).
- 30+ sub-stories: the bar's cells shrink to 4px min and wrap never (overflow hidden, every cell keeps its title).
- `p` while typing in an input or with a dialog open: nothing (part 4's key rule).
- A main story whose only open child is queued in the Inbox: no Flat card; one open child elsewhere: the card in that
  child's column (the queued one ignored).
- Link existing on a story that got a main story meanwhile: `expect` refuses with part 2's stale toast.
- Add with an empty or 121+ character title: refused 400 as `story add` refuses (the message shown in the toast).
- Add on a plain story or a main at Done (a crafted POST): 400 `#<id> is not an active main story`, nothing written.
- Titles with `<script>` or `"><b>` in the chip, the lines, the rows and the list: escaped.

## Test plan

Journey (`test/dashboard-linked.test.js`, a server the test starts and stops on port 0, a temp project with spaces and
non-ASCII letters; fixture: main A (open, 3 sub-stories: Build, To do, Done-by-stage without resolution; one with a
PR and a check record), main B at Done with one child, main C full (cap reached), a plain story D without main):
1. By main story: A's lane head has 3 cells with each child's stage colour and title, `1 of 3 done`; B has no lane;
   `?main=B` draws B's lane; no main card in any lane; no parent chip in a lane.
2. Flat: A's main card in its children's column with 2 lines and `+ 1 more`; each child card has `↑ #A <title>` and
   no `[A]` prefix; no `part of #`. Main C (one child queued in the Inbox, one open) has its card in the open child's
   column; B (Done) has none; a filter no child of A matches hides A's card.
3. Step bar: dropped (decision 4); part 4's `☑ d/t` card tests stay as they are.
4. Panel on A: `Sub-stories · 1 of 3 done`, 3 rows in order, `Open next sub-story` → the first not Done; rolled-up
   row for the child with a PR (PR dot, lane dots, minutes). Panel on D: no Sub-stories section.
5. `POST /api/stories/<A>/subs {title}` (token, Origin rules as the other POSTs) answers 200 `{ id, stage: "todo" }`
   and the story has `parent: A`; on C it answers `stage: "inbox"` with the `warning`; on D and on B 400
   `#<id> is not an active main story`, nothing written; an empty title 400. Panel on B: no Add, no Link existing.
6. Link existing (part 4's Edit POST `{ fields: { parent: A }, expect }`) puts D under A; a stale `expect` is refused.
7. Live: the `card-<id>` part of an On hold sub-story of A contains the chip (By main story); after a child of A moves,
   the snapshot changes `card-<A>` (Flat), and `col-*` members once A's column changes.
Abuse: every title above with `<script>` and `"><b>` comes back escaped in the chip, lines, rows, list and toasts.
Rules (unit, `test/dashboard-linked-rules.test.js`): the sub-stories bar helper (a cell per shown child, stage colour, title);
the `d` count (stage Done or resolution done); the Done-main lane rule; the chip's where-shown rule (per story); the
Flat main card's column (inbox and moved/duplicate/wont-do children ignored, hold/done none); the next-sub-story pick.
Client (`test/dashboard-linked-client.test.js`, assets in a `vm` with a fake `fetch`): `p` opens the panel, then
the Edit dialog with `Main story` focused; `p` on a main story shows the refusal toast and posts nothing; no key acts
while typing; Add's Enter posts `{ title }`, Esc cancels; Link existing's Enter takes the first result and posts
`{ fields: { parent }, expect }`.
Kept green: parts 1-4, the lanes and Flat tests (rewritten only where the prefix and `part of` go).
Not testable here: the look (the real run, side by side with the pictures).
Test files: `test/dashboard-linked.test.js`, `test/dashboard-linked-rules.test.js`,
  `test/dashboard-linked-client.test.js`

## Status

Spec agreed 27-11; tests start after PR #108 (#75) merges, branch to be updated from main then. Specced from the
side-by-side comparison (ux-reviewer, 7 elements measured at 1x) and the owner's Q&A: all 9 recommendations accepted,
the #46 empty-lane fix included, target pictures owner confirmed, the spec review's 5 findings applied (part 4
contract, the subs route's gate and answer, step count via `steps.noTick`, live parts, the Flat main card's column).
27-11 (#237 Q&A): the segmented step bar dropped; cards keep `☑ d/t`. Branch updated from main (part 4 merged).
Tests first: commit "Tests first: #222 Board linked stories (failing)" (24 failing: 21 new in the three Test files, 3
rewritten in dashboard-part3.test.js and dashboard-part3-cards.test.js where the `[main]` prefix and `part of #` go);
the rule names and the DOM contract are in each test file's head.
Built 27-11: `scripts/dashboard/linked.js` (the rules, the Flat main card, the Sub-stories section and rolled-up rows),
lanes.js, board.js, board-card.js (chip; `titleOf` removed), after-merge.js (chip on Done cards), panel.js, actions.js +
server.js (`POST /api/stories/<main>/subs`), board-keys.js (`p`), panel-edit.js (Add, Link existing), board.css,
panel.css, shell.js; the 24 tests pass. Looked at by screenshot against pictures 1, 2, 4, 5, 6, 7.

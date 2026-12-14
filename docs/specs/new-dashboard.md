<!-- template: spec v4 -->
# The new dashboard (story #404, parts #405 and #939 to #943)

Feature: the dashboard is built new, in Preact, after the agreed drawing: the Board with what needs the owner on top, one story window, the Inbox and the Checks with a live log. The old pages go, each when its successor is complete.
Goal: the owner, 14-12: "make the whole dashboard smooth, professional and complete"; "yes build these, with Preact"; "for the story card keep the labels, the graphics and the short description"; "don't forget the done under the board".
Who: the owner and every user of trickster's dashboard, on a computer. Who changes a screen of it: one part, one place.
Flow:
  1. The base: the tools, colours, shared parts and the frame with its menu → nothing changes for a user yet
  2. The new Board opens beside the old one, with a link in the old menu → the owner uses it with the real list
  3. The story window is complete → the new Board takes the place of the old one
  4. Inbox and Checks follow, each taking the place of its old page
  5. The old pages and their code are deleted; a last look over every screen
Who can do what: as today: every program on this PC may read, every change needs the key (#900). No new right.
Created / changed: `dashboard-src/` with the sources, the built files in `scripts/dashboard/assets/`, one new field per story (`short`, value 8).
Ends / cleanup: the old drawing code of a page in the part that replaces it; the trial's Svelte half never comes in.
Settings: `dashboard.theme` as today. None new.
Notifications: none of their own; the orange count in the menu.
Reuse: the trial of #929 (branch feature/a-929-board-trial): `store.js` (state and live changes), `view.js`, `board-data.js`, `vite.config.js`, the fake page for tests; `/api/state` and `/api/events` with rows and numbers (#843), the route table (`routes.js`), every address that writes today, `run-rows.js` (usual times, results), `status-band.js` (the plan's model), `docs/rules/taste.md`.
Not included: phones and narrow windows (the owner); a light look (the owner); a page about trickster itself (#874); the film of 14-12 (#945); pages of the project's own (`/x/<name>`) keep their own look inside the new frame.
Open questions: none.

## Use cases

- The owner wants to see first what waits for them when they open the dashboard → Spec value 3
- The owner wants to know what runs, how long it takes and who works when agents are busy → Spec value 4
- The owner wants to see what was finished while they were away when they come back → Spec value 5
- The owner wants to answer, move and add to a story without leaving the page when they open it → Spec value 6
- The owner wants to empty the Inbox fast when many ideas wait → Spec value 7
- The owner wants to read a title at a glance when stories have long technical names → Spec value 8
- The owner wants to find out why a check failed when one is red → Spec value 9
- The owner wants a page that moves smoothly and never jumps when something changes → Spec value 10
- The owner wants to be sure that a button does something when it is there → Spec value 11
- A user wants to see that the data is old when the connection is gone → Spec value 12
- A user without Preact or Vite wants a working dashboard when they install trickster → Spec value 1
- Someone who changes a label wants it changed everywhere when they edit one place → Spec value 2
- A project with its own colours wants to keep them when the pages change → Spec value 2

## User journeys

First and daily:
- 1. the Board opens 2. two things need the owner 3. they answer one, the row folds and the count goes down 4. the story's card moves → test: new-board
- 1. a story is opened 2. its steps, pictures and history are read 3. a note is added, the story moved, with undo → test: new-story-window
- 1. the Inbox opens 2. one key sorts each idea 3. a wrong one is undone → test: new-inbox
Failure and recovery:
- 1. a check fails 2. the Checks page names the failed part and the line 3. the failed parts run again → test: new-checks
- 1. the connection goes 2. the page says since when its data is old and keeps it readable 3. it comes back and catches up → test: new-board
- 1. an answer is refused by the server 2. the row says why and stays as it was → test: new-board
Another person or machine:
- 1. a teammate updates trickster 2. the new pages open with nothing to install or build → test: dashboard-build-rules
Leaving and off:
- 1. a page is not replaced yet 2. it opens in its old form from the new menu → test: new-base
- 1. an old address (`/todo`, `/runs`, `/codex`, `/sweep`, `/changes`) is opened from a bookmark 2. it lands on the place that has its job now → test: new-finish

## Spec values

1. Built with Preact and Vite in `dashboard-src/`, for developing trickster only; the two built files are committed and installed. A check builds again and compares, so a built file is never edited by hand or forgotten. They are the one exception of the code audit (the owner, 14-12), by name, in `scripts/lib/finished.js`: not counted by the smell count and the line limit, still counted by the size of the install. No address is loaded from outside this PC.
2. One place for each thing: colours and sizes in one file with the project's theme on top; a label, dot or button is one part with a list of its kinds, and a kind no list has fails a test. A new label is one line in the list. A test adds one and finds it on the card, in the window and in the filter.
3. Needs you comes first and counts everything that waits for the owner: a question, a look at pictures, a pick, a Codex change to collect, a failed check nobody works on. The same number stands in the menu on every page. Each row opens in place with its answers; an answer folds the row to one line with Undo. With nothing waiting: one quiet line.
4. Under it one line each for the plan, the running check and the agents, that opens in place. Each says its state and one time with its verb ("running 3 min, usually 18"). The plan shows its tracks as progress bars, the check its parts with a live log line, the agents what each does and Stop with a question first.
5. The Board: one column per stage, an empty one slim; cards keep labels, graphics and the short description (80 characters, shown whole). Search and filter work on titles, numbers and labels and stand in the address. Under the Board: Done, grouped by day, in plain words, with "since you left" as first choice (the last time this browser had the page open), and one line of numbers: finished, agent runs, problems the reviewers caught.
6. One story window, opened over the page from any place and by its address. It has one form per stage: what happens now, what waits for the owner (with the pictures at full size), the steps, the checks, the notes; then the story's life in one line of points: written, agreed, tests, built, sent back and why, merged, each with its time. Add (note, step, picture), Move to, Edit and Not doing (asks first) write through today's addresses.
7. Inbox: the list left, the idea right. One key each for to do, not doing, later and same as another; the next idea opens, the counts follow, Undo stays until the next choice. Similar stories are offered with their reason. "Old" holds what waits over 14 days, sorted the same way; this takes the Sweep page's job.
8. A story has a short plain title of at most 60 characters (`short`): the list and card show it, the window shows the full one under it. `trickster story add` and `story edit` take `--short`; without one the title is shortened as today. The open stories get one in part 2, written by the orchestrator, shown to the owner as one list.
9. Checks: the runs left, one run right, opened on the running one, else the newest failure. It shows the parts as a graph with their usual time, and the failed part's decisive line first. The log comes live from the lane's log file, at most 200 lines in the page, with find, next failure and copy. Run the failed parts again, or Stop, with a question. "Parts that fail often" is a second view.
10. Smooth: a change moves only its own card; opening, folding and leaving take 0.2 s or less; scroll, folds, text being typed and the focus stay. Nothing moves under "reduce motion". The first cards are there within 0.5 s on the owner's list, a change within 0.1 s of its message; a column of 300 cards scrolls without dropped frames.
11. Every control does what it says, or is not there. One table in the code lists the controls with their address; a test clicks each one in a page with sample data and fails on one without a result. Keys shown on screen work; a window takes the focus, holds it and gives it back; everything is reachable by keyboard; text has a contrast of 4.5 or more.
12. States, each with a picture: loading (the real layout, quiet), nothing to do, many, one action failed (the reason, the row as before), connection lost (a red line over the page, nothing shifts, the actions wait), back again.
13. Side by side: until it replaces the old one, a new page opens at `/new…` and the old menu links to it. The new Board takes `/` when the story window is complete too; Inbox and Checks get their own address when their part ships. A part that is not complete replaces nothing.
14. A part is complete when the ux-reviewer's picture check says it matches its pictures, the owner looked at it, and its old to-dos are done or closed.

## Touches

**Files and callers**: new `dashboard-src/`, `scripts/lib/finished.js`, `scripts/dashboard/new/` (the page's frame and the data that `board-data.js` starts); `scripts/audit/smells.js`, `scripts/checks/cheap-gates.js`, `scripts/checks/packages.js` (value 1); `scripts/dashboard/routes.js`, `server.js`, `events.js`, `rows.js`, `state-cache.js`; the story commands add and edit (`--short`, the files are named in part 2's card) and the list's format; `docs/specs/dashboard.md`, `docs/parity.md`, `docs/rules/dashboard-look.md`. Deleted in part 6: the old pages of `scripts/dashboard/` and their assets.
**Old tests**: many dashboard tests draw the old pages (166 test files name the dashboard); each goes in the part that replaces its page, its rule kept in the new test where it still holds.
**Lanes**: dashboard, unit, docs, the size of the install.
**Build items**: 1 the exception, alone and first (the installed version judges a PR); 2 the base; 3 the Board; 4 the story window; 5 the Inbox; 6 Checks; 7 the finish.
**In flight**: #930 and #933 touch the same look rules; whichever is second adapts.

## Alternatives and non-goals

Plain JavaScript without Preact: no exception needed, about 4 more files for each change, the owner picked Preact. Svelte: twice the size sent, a compiler's code in the audit. All pages at once: nothing to use for weeks. Keeping the old pages behind a setting: two dashboards to keep right.

## Design probe

Uncovered: what a project's own page needs from the frame beyond its menu
General form: one state, one list of parts, one window; a page is an arrangement of them
Wins: a change is one edit; the owner answers where they see the question
Cost: two build tools for developers, about 60 KB in the install, seven PRs
Changeability: a new page is one file and one route; a new label one line
Not applied: own data for each page; one state keeps them in agreement

## Rollout

Part by part, each in a released dev version. Undo: `trickster update --rollback`; until part 6 the old pages are still in the code. `short` is an optional field: an older version ignores it and keeps it.

## Contract

Kept: every address that writes, `/api/state` (only fields added), `/api/events`, `/story/<id>`, the theme. New: `/new…` until the swap, `/inbox`, `/api/checks/<id>/log`, `short`. Old page addresses lead to the new place.

## Test plan

Threat model: another page on this PC that makes the dashboard change something; a title or log line with code in it that runs; a log that names a file outside the run's own folder; a built file that is not what the sources say.
The journeys run the real server with a sample project and the built file in the fake page of #929.
Journey new-base (`test/journeys/new-base.test.js`): the new menu opens old pages until they are replaced; the frame, theme and state's age.
Journey new-board (`test/journeys/new-board.test.js`): what needs you with its answers, undo and a refusal; strips, cards, Done; the connection gone and back.
Journey new-story-window (`test/journeys/new-story-window.test.js`): each stage's form, add, move, edit, not doing, undo; the address opens it.
Journey new-inbox (`test/journeys/new-inbox.test.js`): sort with keys, undo, counts, same as, old ideas.
Journey new-checks (`test/journeys/new-checks.test.js`): the running run, a failed one with its line, the live log, run again and stop.
Journey new-finish (`test/journeys/new-finish.test.js`): every old address lands on its new place; no old page is left.
Journey dashboard-build-rules (`test/unit/dashboard-build-rules.test.js`): the built files equal the sources, nothing loads from outside, an install has all it needs.
Rules (unit tests): one kind one place (value 2), every control has a result (value 11), contrast of every pair of colours, no text set as HTML, the log address refuses every path that is not the run's own log.
First real run: the owner's list (about 750 stories) after each part, with the times of value 10 measured and written in the PR.
Test files: `test/journeys/new-base.test.js`, `test/journeys/new-board.test.js`, `test/journeys/new-story-window.test.js`, `test/journeys/new-inbox.test.js`, `test/journeys/new-checks.test.js`, `test/journeys/new-finish.test.js`, `test/unit/dashboard-build-rules.test.js`

## Critique

Scope: the owner's answers of 14-12 on #404 and #405; the ux-reviewer's two reads of drawing 4.

## Status

14-12: draft. The owner said yes to the line of numbers (value 5) and the life of a story (value 6), both taken from the surprise of #945. Waits for drawing 5 (its read, then the owner's yes to the changed pictures), the critic, then part 1.

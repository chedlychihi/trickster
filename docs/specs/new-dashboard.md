<!-- template: spec v4 -->
# The new dashboard (story #404, parts #405 and #939 to #943)

Feature: the dashboard is built new, in Preact, after the agreed drawing: the Board with what needs the owner on top, one story window, the Inbox and the Checks with a live log. The old pages go, each when its successor is complete.
Goal: the owner, 14-12: "make the whole dashboard smooth, professional and complete"; "yes build these, with Preact"; "for the story card keep the labels, the graphics and the short description".
Who: the owner and every user of trickster's dashboard, on a computer. Who changes a screen of it: one part, one place.
Flow:
  1. The data and the base: the server's new facts, the tools, colours, shared parts and the frame → nothing changes for a user yet
  2. The new Board opens beside the old one, with a link in the old menu → the owner uses it with the real list
  3. Board, story window and Inbox are complete → the new Board takes the place of the old one
  4. Checks follows and takes the place of the runs
  5. The old pages and their code are deleted; a last look over every screen
Who can do what: as today: every program on this PC may read, every change needs the key (#900). No new right.
Created / changed: `dashboard-src/` with the sources, the built files in `scripts/dashboard/assets/`, one new field per story (`short`, value 8).
Ends / cleanup: old drawing code is deleted only in the finish, each file when a test shows that no page imports it; the trial's pages and its Svelte half never come in.
Settings: `dashboard.theme` as today. None new.
Notifications: none of their own; the orange count in the menu.
Reuse: the data of `docs/specs/new-dashboard-data.md`; from the trial of #929 (a local branch, not on main) the base copies `store.js`, `view.js`, `board-data.js`, `vite.config.js` and the fake page for tests by name; `/api/events`, the route table (`routes.js`), every address that writes today, `status-band.js` (the plan's model), the safe text renderer `markdown.js`, `docs/rules/taste.md`.
Not included: phones and narrow windows (the owner); a light look (the owner); a page about trickster itself (#874); the film of 14-12 (#945). Pages of the project's own (`/x/<name>`) stay pages of their own, with a link in the new menu: the server allows no page inside another.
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
- A user wants a working dashboard with nothing to build when they install trickster → Spec value 1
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

1. Built with Preact and Vite in `dashboard-src/`, for developing trickster only, exact versions with a lock file that the package check reads; the two built files are committed (no line-end change by git) and installed. The Ubuntu check builds again and compares; it runs only where `dashboard-src/` exists and its failure names `npm run build`. The built files are the one exception of the code audit (the owner, 14-12), by name, in `scripts/lib/finished.js`: read by one filter in the audit's list of sources and one in the line check, so every gate agrees; still counted by the size of the install. No address is loaded from outside this PC.
2. One place for each thing: colours and sizes in one file with the project's theme on top; a label, dot or button is one part with a list of its kinds, and a kind no list has fails a test. A new label is one line in the list. A test adds one and finds it on the card, in the window and in the filter.
3. Needs you comes first and counts everything that waits for the owner; the kinds, their source and their answers are one table in the data spec (its value 2). The same number stands in the menu on every page and in the tab's title. Each row opens in place with its answers; an answer folds the row to one line with Undo. With nothing waiting: one quiet line.
4. Under it one line each for the plan, the running check and the agents, that opens in place. Each says its state and one time with its verb ("running 3 min, usually 18"). The plan shows its tracks as progress bars, the check its parts with a live log line, the agents what each does and Stop with a question first.
5. The Board: one column per stage (a project's after-merge columns too, with the limits it set), an empty one slim; cards keep labels, graphics and the short description (first sentence, cut at a word with "…" over 80 characters). Search and filter work on titles, numbers and labels and stand in the address. Under the Board: Done by day, in plain words, "since you left" as first choice, and one line of numbers: finished, agent runs, problems the reviewers caught.
6. One story window, opened over the page from any place and by its address. It has one form per stage: what happens now, what waits for the owner (pictures at full size with Look OK and Needs changes, as today), the start prompt to copy, a Codex job with its changes, the steps, the checks, the notes, the agent runs with their tokens; then the story's life in one line of points: written, agreed, tests, built, sent back and why, merged, each with its time. Add (note, step, picture), Move to, Edit and Not doing (asks first) write through the server's addresses.
7. Inbox: the list left, the idea right. One key each for to do, not doing, later and same as another; what a key will write stands beside it before it is pressed (data spec, value 4). The next idea opens, the counts follow, Undo stays until the next choice. Similar stories are offered with their reason. "Old" holds what waits over 14 days, sorted the same way, with the proposed home and the quick wins; this takes the Sweep page's job.
8. The list, the cards and Done show a story's short title (data spec, value 3), the window the full one under it.
9. Checks: the runs left, one run right, opened on the running one, else the newest failure. It shows the parts in the order they run, side by side where they run together, with their usual time, and the failed part's decisive line first. The log is live (data spec, value 5), at most 200 lines drawn at once, with find, next failure and copy. Run the failed parts again, or Stop, with a question. "Parts that fail often" is a second view.
10. Smooth: a change moves only its own card; opening, folding and leaving take 0.2 s or less; scroll, folds, text being typed and the focus stay. Nothing moves under "reduce motion". The first cards are there within 0.5 s on the owner's list, a change within 0.1 s of its message; a column of 300 cards scrolls without dropped frames.
11. Every control does what it says, or is not there. One table in the code lists the controls with their address; a test clicks each one in a page with sample data and fails on one without a result. Keys shown on screen work; a window takes the focus, holds it and gives it back; everything is reachable by keyboard; text has a contrast of 4.5 or more. A browser without the key reads everything; its controls are off, with one line why.
12. States, each with a picture: loading (the real layout, quiet), nothing to do, many, one action failed (the reason, the row as before), connection lost (a red line over the page, nothing shifts, actions wait), back again.
13. Side by side: until it replaces the old one, a new page opens at `/new…` and the old menu links to it. The new Board takes `/` when the story window and the Inbox are complete too, so no key or answer of today is missing for a day; Checks gets its address when its part ships. A part that is not complete replaces nothing.
14. Seven parts, each one PR, in this order:
   | Part | Story | Ready to merge when |
   |---|---|---|
   | 0 exception | #405, its first job | the audit's two filters read it; then it is released and pinned here, before part 2 |
   | 1 data | its own story | old pages look and work as before |
   | 2 base | #405 | 0 is in this repo's installed version |
   | 3 Board | #939 | 1 and 2 |
   | 4 story window | #940 | 3 |
   | 5 Inbox, then the swap of `/` | #941 | 3 and 4 complete |
   | 6 Checks | #942 | 1 and 2 |
   | 7 finish | #943 | all; here the old files go |
15. A part is complete when the ux-reviewer's picture check says it matches its pictures, the owner looked at it, and its old to-dos are done or closed.

## Touches

**Files and callers**: new `dashboard-src/`, `scripts/lib/finished.js`, `scripts/dashboard/new/` (the page's frame); part 0: `scripts/audit/run.js`, `scripts/checks/cheap-gates.js`; part 2: `scripts/checks/packages.js`, `.gitattributes`, `trickster.config.json` (linked folders); `scripts/dashboard/routes.js`, `server.js`; `docs/specs/dashboard.md`, `docs/parity.md`, `docs/rules/dashboard-look.md`. Deleted in the finish: the old pages of `scripts/dashboard/` and their assets.
**Old tests**: 166 test files name the dashboard; each goes in the finish with its page, its rule kept in the new test where it still holds.
**Lanes**: dashboard, unit, docs, the size of the install.
**Build items**: the parts of value 14.
**In flight**: #930 and #933 touch the same look rules; whichever is second adapts.

## Alternatives and non-goals

Plain JavaScript: no exception needed, about 4 more files per change; the owner picked Preact. Svelte: twice the size, a compiler's code in the audit. All pages at once: nothing to use for weeks. The old pages behind a setting: two dashboards to keep right.

## Design probe

Uncovered: a project's own page has the old look until its owner changes it
General form: one state, one list of parts, one window; a page is an arrangement of them
Wins: a change is one edit; questions are answered where they are seen
Cost: two build tools for developers, about 60 KB in the install, eight PRs
Changeability: a new page is one file and one route; a new label one line
Not applied: own data for each page

## Rollout

Part by part, each in a released dev version. Undo: `trickster update --rollback`; the old pages stay in the code until the finish.

## Contract

Kept: every address that writes, `/api/state` (only fields added), `/api/events`, `/story/<id>`, `/codex/<id>/changes`, the theme. New: `/new…` until the swap, `/inbox`; the data spec's addresses. At the finish old page addresses lead to the new place: `/todo` and `/changes` to the Board, `/runs` to Checks, `/sweep` to the Inbox's Old, `/codex` to the Board filtered on Codex.

## Test plan

Threat model: another page on this PC that makes the dashboard change something; a title, note or link with code in it (`javascript:`, `data:`), since the page holds the key; a built file that is not what the sources say; a hand-written file that passes as built.
The journeys run the real server with a sample project and the built file in the fake page of #929.
Journey new-base (`test/journeys/new-base.test.js`): the new menu opens old pages until they are replaced; the frame, theme and state's age.
Journey new-board (`test/journeys/new-board.test.js`): what needs you with its answers, undo and a refusal; strips, cards, Done; the connection gone and back.
Journey new-story-window (`test/journeys/new-story-window.test.js`): each stage's form, add, move, edit, not doing, undo; the address opens it.
Journey new-inbox (`test/journeys/new-inbox.test.js`): sort with keys, undo, counts, same as, old ideas.
Journey new-checks (`test/journeys/new-checks.test.js`): the running run, a failed one with its line, the live log, run again and stop.
Journey new-finish (`test/journeys/new-finish.test.js`): every old address lands on its new place; no old page is left.
Journey dashboard-build-rules (`test/unit/dashboard-build-rules.test.js`): the built files equal the sources, nothing loads from outside, an install has all it needs.
Rules (unit tests): one kind one place (value 2), every control has a result, with and without the key (value 11), contrast of every pair of colours, no text set as HTML, the built file with a swallowed error passes the audit and a hand-written one with the same text does not, no old file is deleted that a page imports.
First real run: the owner's list (about 750 stories) after each part, with the times of value 10 measured and written in the PR.
Test files: `test/journeys/new-base.test.js`, `test/journeys/new-board.test.js`, `test/journeys/new-story-window.test.js`, `test/journeys/new-inbox.test.js`, `test/journeys/new-checks.test.js`, `test/journeys/new-finish.test.js`, `test/unit/dashboard-build-rules.test.js`

## Critique

Scope: the owner's answers of 14-12 on #404 and #405; the ux-reviewer's two reads of drawing 4.
Critic: spec-reviewer 14-12 at 66cc44164, 12 findings
- The live log has no source → Spec value 9
- The exception reaches more gates, and the installed version judges → Spec value 1
- The trial is not on main → Spec value 14: part 2 copies files by name
- Two ways to number the parts → Spec value 14
- The swap loses the Inbox and its keys → Spec value 13
- Old things lost without a word → Spec value 6 (look, start prompt, Codex, agent runs), 5 (own columns, limits), 7 (homes, quick wins)
- "Needs you" had three counts → Spec value 3
- Undo, one-key sorting and run again had no address → Spec value 7
- Data that no address gives → Spec value 5
- Who builds again and compares → Spec value 1
- Parts too big → Spec value 14
- No target; no state without the key → Spec value 11; the target comes with drawing 5

## Status

14-12: the critic's 12 findings are in; the data has its own spec. Waits for drawing 5: its second read, then the owner's yes to the changed pictures. Part 0 and part 1 show nothing new and do not wait for it.

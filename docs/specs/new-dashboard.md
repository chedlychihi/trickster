<!-- template: spec v4 -->
# The new dashboard (story #404, parts #405, #939, #940, #941, #942, #943)

Feature: the dashboard, built new in Preact after the agreed drawing: the Board with what needs the owner on top, one story window, the Inbox, the Checks with a live log.
Targets: docs/specs/pictures/dash-1.png@262be7b, -2.png@d7c8dd0, -3.png@0186360, -4.png@7363be4, -5.png@4824253, -6.png@52f045f, -7.png@2479152, -8.png@7c5107f, -9.png@138d735, -10.png@037ce97, -11.png@efa571a, -12.png@9fa14d7, -13.png@85a9c78, -14.png@a4c0a03, -15.png@b8615be, -16.png@3583a2b, -17.png@11172a6, -18.png@e691a06, -19.png@33c434d, -20.png@7b7bb3d, -21.png@9d33e76, -22.png@a6b0791, -23.png@aa287c1, -24.png@31e6c9a, -25.png@f50db00, -26.png@3f82eea, -27.png@10bd918, -28.png@d2b2443, -29.png@a449523 (owner confirmed)
Goal: the owner, 14-12: "make the whole dashboard smooth, professional and complete"; "yes build these, with Preact"; the card keeps "the labels, the graphics and the short description".
Who: the owner and every user of trickster's dashboard, on a computer.
Flow:
  1. The data and the base → nothing changes for a user yet
  2. The new Board opens beside the old one, with a link in the old menu
  3. Board, story window and Inbox are complete → the new Board takes the old one's place; Checks follows
  4. The old pages and their code are deleted; a last look
Who can do what: as today: every program on this PC may read, a change needs the key (#900).
Created / changed: `dashboard-src/` with the sources, the built files in `scripts/dashboard/assets/`, one new field per story (`short`, value 8).
Ends / cleanup: old drawing code goes in the finish, each file when a test shows that no page imports it; the trial's Svelte half never comes in.
Settings: none new.
Notifications: none.
Reuse: the data of `docs/specs/new-dashboard-data.md`; from the trial of #929 (a local branch) the base copies `store.js`, `view.js`, `board-data.js`, `vite.config.js` and the fake page for tests; `/api/events`, `routes.js`, `status-band.js`, the safe text renderer `markdown.js`, `docs/rules/taste.md`.
Not included: phones and narrow windows, a light look (the owner); a page about trickster itself (#874). Pages of the project's own (`/x/<name>`) stay pages of their own, linked in the new menu: the server allows no page inside another.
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
- A user wants to see when the data is old and the connection gone → Spec value 12
- A user wants nothing to build when they install trickster → Spec value 1
- Someone who changes a label or a project's colours wants it changed everywhere when they edit one place → Spec value 2

## User journeys

First and daily:
- 1. the Board opens 2. two things need the owner 3. they answer one, the row folds and the count goes down 4. the story's card moves → test: new-board
- 1. a story is opened 2. its steps, pictures and history are read 3. a note is added, the story moved, with undo → test: new-story-window
- 1. the Inbox opens 2. one key sorts each idea 3. a wrong one is undone → test: new-inbox
Failure and recovery:
- 1. a check fails 2. the Checks page names the failed part and the line 3. the command to run them again is copied → test: new-checks
- 1. the connection goes 2. the page says since when its data is old and keeps it readable 3. it comes back and catches up → test: new-board
- 1. an answer is refused by the server 2. the row says why and stays as it was → test: new-board
Another person or machine:
- 1. a teammate updates trickster 2. the new pages open with nothing to install or build → test: dashboard-build-rules
Leaving and off:
- 1. a page is not replaced yet 2. it opens in its old form from the new menu → test: new-base
- 1. an old address (`/todo`, `/runs`, `/codex`, `/sweep`, `/changes`) is opened from a bookmark 2. it lands on the place that has its job now → test: new-finish

## Spec values

1. Built with Preact and Vite in `dashboard-src/`, for developing trickster only, exact versions with a lock file that the package check reads; the two built files are committed (no line-end change by git) and installed. The Ubuntu check builds again and compares; it runs only where `dashboard-src/` exists and its failure names `npm run build`. They are the one exception of the code audit (the owner, 14-12), by name, in `scripts/lib/finished.js` (#948); the size of the install still counts them. Nothing loads from outside this PC.
2. One place for each thing: colours and sizes in one file with the project's theme on top; a label, dot or button is one part with a list of its kinds, and a kind no list has fails a test. A new label is one line in the list. A test adds one and finds it on the card, in the window and in the filter.
3. Needs you comes first and counts everything that waits for the owner; the kinds, their source and their answers are one table in the data spec (its value 2). The same number stands in the menu on every page and in the tab's title. Each row opens in place with its answers; an answer folds the row to one line with Undo for 8 seconds; only then it is sent, at once when the page closes, so nothing written has to be taken back. For those 8 seconds columns and heights stay, then the page settles once. Undo stands in one place: the row, or the window. The same holds for moving and sorting. With nothing waiting: one quiet line.
4. Under it one line each for the plan, the running check and the agents, that opens in place. Each says its state and one time with its verb ("running 3 min, usually 18"). The plan shows its tracks as progress bars, the check its parts with a live log line, the agents what each does and Stop with a question first.
5. The Board: one column per stage (a project's after-merge columns too, with the limits it set), empty ones next to each other one slim rail (46 wide) at their place; cards keep labels, graphics and the short description (first sentence, cut at a word with "…" over 80 characters). Search and filter work on titles, numbers and labels and stand in the address. Under the Board: Done by day, in plain words, "since you left" as first choice, and one line of numbers: finished, agent runs, problems the reviewers caught. The head's link "n finished since you left" leads there. The To do column stands in the order of work (the owner, 14-12): first the open plan's stories in the plan's order, under `Next in the plan`, each with its place (no plan open: the planner's path); then each track under its name, a part with its main story, the rest under `Other`; inside a group the stories' own order. The order is the planner's (`rankPath`: the running batch, then its ranking), worked out by the server once; the page sorts nothing a second way.
6. One story window, opened over the page from any place and by its address. It has one form per stage: what happens now, what waits for the owner (pictures at full size; yes, or what to change), the start prompt to copy, a Codex job with its changes, the steps, the checks, the notes, the agent runs with their tokens; then the story's life in one line of points: written, agreed, tests, built, sent back and why, merged, each with its time. Add (note, step, picture), Move to, Edit and Not doing (asks first) write through the server's addresses.
7. Inbox: the list left, the idea right. One key each for to do, not doing, later and same as another; what a key will write stands beside it: to do under the proposed home, else the last one used here (none: the page asks); not doing with the reason "not doing (owner, at the dashboard)"; later in 14 days. The next idea opens, the counts follow. Similar stories are offered with their reason. "Old" holds what waits over 14 days, with the proposed home and the quick wins; this takes the Sweep page's job.
8. The list, the cards and Done show a story's short title (data spec, value 3), the window the full one under it.
9. Checks: the runs left, one run right, opened on the running one, else the newest failure. It shows the parts in the order they run, side by side where they run together, with their usual time, and the failed part's decisive line first. The log is live (data spec, value 4), at most 200 lines drawn at once, with find, next failure and copy. The command that runs the failed parts again is there to copy; Stop asks first. "Parts that fail often" is a second view.
10. Smooth: a change moves only its own card; opening, folding and leaving take 0.2 s or less; scroll, folds, text being typed and the focus stay. The sections left open (plan, checks, agents, the window's folds) are kept in this browser, per project, and open again next time; a "needs you" row starts closed. Nothing moves by itself under "reduce motion". The first cards are there within 0.5 s on the owner's list, a change within 0.1 s of its message; a column of 300 cards scrolls without dropped frames.
11. Every control does what it says, or is not there. One table in the code lists the controls with their address; a test clicks each one in a page with sample data and fails on one without a result. Keys shown on screen work; a window takes the focus, holds it and gives it back; everything is reachable by keyboard; text has a contrast of 4.5 or more. A browser without the key reads everything; its controls are off, with one line why.
12. States, each with a picture: loading, nothing to do, many, one action failed (the reason, the row as before), connection lost (a red line over the page, nothing shifts, answers are off and say so), back again.
13. Side by side: until it replaces the old one, a new page opens at `/new…` and the old menu links to it. The new Board takes `/` when the story window and the Inbox are complete too, so no key or answer of today is missing for a day; Checks gets its address when its part ships. A part that is not complete replaces nothing.
14. Parts, each one PR, in this order: 0 the exception (#948), released and installed here before 2; 1 data (#947), the old pages stay as they are; 2 base (#405); 3 Board (#939), after 1 and 2; 4 story window (#940); 5 Inbox (#941), then the swap of `/`; 6 Checks (#942), after 1 and 2; 7 finish (#943). "+ Idea" comes with the Inbox, "Group by" with the finish.
15. A part is complete when the ux-reviewer's picture check says it matches its pictures, the owner looked at it, and its old to-dos are done or closed.

## Story window (#940)

Owner 14-12: the three parts that had no picture are drawn, not cut; "Build this". The states are in the drawing (`#story-todo`, `#story-collect`, `#story`).

- Start prompt: a To do story shows the prompt with Copy in place of the old button. With a job card it is the card's brief line, else "Start story #N (title) with trickster: spec first, then failing tests, then the build."
- Codex: the job's changes are a list (file, lines added and removed, new or deleted), a file opens its diff. Collecting is the command to copy with its no-sandbox warning, never a button; the Board's row under "Needs you" shows the same command.
- Agent runs: one row per agent with role, time, duration, outcome, "Read" (input plus cache write) and "Written" (output) tokens; cache reads are not shown; unrecorded tokens show "–". The critic's lines below fix the rest.

Critic's lines, taken (owner 14-12 picked "Read"):

- Data: `/api/state/story/<id>` gets `prompt` (text), `runs` [{role, at, seconds, outcome, read, written}] (all of the story's rows) and `codex` {state, reason, startedAt, finishedAt, files [{path, added, removed, kind: new|deleted|changed|binary}]}. A file's diff comes from `GET /api/codex/<id>/diff?file=<n>`, n the place in that list, never a path; at most 2,000 lines; the diff is read once per finished job and kept.
- Runs: one row per agent id (its latest tokens and seconds: a resumed agent's row is cumulative). DONE, DONE_WITH_CONCERNS, APPROVED and ended read "done"; CHANGES "changes"; BLOCKED "blocked"; there is no "stopped". A running row comes from the running agents; the Codex row from the job, tokens "–". No rows recorded (or older than `state.retentionDays`): no section.
- Command: `trickster codex collect <id>`, without `--yes` (the command asks in the terminal). The warning, in the window and on the Board's row: "Collect runs the job's code on this PC with no sandbox. Read the changes first."
- Prompt: shown on a To do story, and on a Building story with a card and no agent or job, not on hold. With a card: "Start story #N (title) with trickster: its job card is saved (trickster story card brief N)."; a `codex` card: `trickster codex run N`; without a card the sentence above, without "spec first, " on the tiny route.
- Codex states: running (a line with the time), done (list and command), done with no change (one line), red (the job's reason and `trickster codex run N`), collected (one line with the time), unreadable (the reason and Try again).
- Test plan, added to new-story-window: markup in a file name and in a diff line stays text; a file number outside the list is refused; a job whose git settings changed shows the refusal; each Codex state; runs with a resumed agent; a browser that refuses the copy.

## Compare list

- Every page and state: take the target (the owner, 14-12, on drawing 5: "yes, build it"); the page itself with every state is `docs/specs/pictures/new-dashboard.html` (#<state> after the address)
- Pictures 1-13 Board, 14-19 story window, 20-23 Checks, 24-27 Inbox, 28-29 Board (from "finished since", back again); texts and numbers in them are samples
- Project name, theme and menu links of the project: keep today's

## Touches

**Files and callers**: new `dashboard-src/`, `scripts/dashboard/new/` (the page's frame); part 2: `scripts/checks/packages.js`, `.gitattributes`, `trickster.config.json` (linked folders); `scripts/dashboard/routes.js`, `server.js`; `docs/specs/dashboard.md`, `docs/parity.md`, `docs/rules/dashboard-look.md`. The finish deletes the old pages.
**Old tests**: 166 test files name the dashboard; each goes in the finish with its page, a rule that still holds moves to the new test.
**Lanes**: dashboard, unit, docs.
**Build items**: the parts of value 14.
**In flight**: #930 and #933 touch the same look rules; whichever is second adapts.

## Alternatives and non-goals

Plain JavaScript: more files per change; Svelte: twice the size; all pages at once: nothing to use for weeks.

## Design probe

Uncovered: own pages keep the old look
General form: one state, one list of parts; a page is an arrangement of them
Wins: one edit
Cost: two build tools, 60 KB
Changeability: a page is one file and one route
Not applied: data per page

## Rollout

Part by part, each in a dev version. Undo: `trickster update --rollback`; the old pages stay until the finish. The owner, 14-12: the installed size may be 2,840,000 bytes until #943 deletes the old pages, then at most 2,704,694 again.

## Contract

Kept: every address that writes, `/api/state` (only fields added), `/api/events`, `/story/<id>`, `/codex/<id>/changes`, the theme. New: `/new…` until the swap, `/inbox`; the data spec's addresses. At the finish old page addresses lead to the new place: `/todo` and `/changes` to the Board, `/runs` to Checks, `/sweep` to the Inbox's Old, `/codex` to the Board filtered on Codex.

## Test plan

Threat model: another page on this PC that makes the dashboard change something; a title, note or link with code in it, since the page holds the key; a built file that is not what the sources say.
The journeys run the real server with a sample project and the built file in the fake page of #929.
Journey new-base (`test/journeys/new-base.test.js`): menu, frame, theme, the state's age.
Journey new-board (`test/journeys/new-board.test.js`): answers, undo, a refusal; strips, cards, Done; connection gone and back.
Its files: `new-board-answers`, `new-board-view` and `new-board-done` in `test/journeys/`, `dashboard-new-board` and `dashboard-new-todo` in `test/unit/`.
Journey new-story-window (`test/journeys/new-story-window.test.js`): each stage's form, every change, the address.
Its files: `new-story-window-codex` in `test/journeys/` (prompt, Codex, runs), `new-story-data` in `test/dashboard/`.
Journey new-inbox (`test/journeys/new-inbox.test.js`): keys, undo, counts, same as, old ideas.
Journey new-checks (`test/journeys/new-checks.test.js`): running, failed, live log, the copied command, stop.
Journey new-finish (`test/journeys/new-finish.test.js`): old addresses; no old page left.
Journey dashboard-build-rules (`test/unit/dashboard-build-rules.test.js`): built equals sources, nothing from outside, complete install.
Rules (unit tests): one kind one place (value 2), every control has a result, with and without the key (value 11), contrast of every pair of colours, no text set as HTML, the built file with a swallowed error passes the audit and a hand-written one with the same text does not, no old file is deleted that a page imports.
First real run: the owner's list (about 750 stories) after each part, the times of value 10 in the PR.
Test files: `test/journeys/new-base.test.js`, `test/journeys/new-board.test.js`, `test/journeys/new-story-window.test.js`, `test/journeys/new-inbox.test.js`, `test/journeys/new-checks.test.js`, `test/journeys/new-finish.test.js`, `test/unit/dashboard-build-rules.test.js`

## Critique

Scope: the owner, 14-12; four reads of the drawings.
Draft read: ux-reviewer 14-12 at 7943b9ab
Critic: spec-reviewer 14-12 at 66cc44164, 12 findings
- The live log has no source → Spec value 9
- More gates than one; the installed version judges → Spec value 1
- The trial is not on main → Spec value 14
- Two ways to number the parts → Spec value 14
- The swap loses the Inbox and its keys → Spec value 13
- Old things lost without a word → Spec value 5, 6 and 7
- "Needs you" had three counts → Spec value 3
- Undo, one-key sorting, run again had no address → Spec value 3 and 9
- Data that no address gives → Spec value 5
- Who builds again and compares → Spec value 1
- Parts too big → Spec value 14
- No target; no state without the key → Spec value 11
Idea 1: → Spec value 10
Idea 1: → Spec value 5
Owner: agreed 14-12, values 20d6f752, main e98fd9839

## Status

Base (#405) built: `/new` with the frame (menu, head, state's age, loading, connection lost and back), the shared parts, the build in `dashboard-src/`. The Board (#939) built. Story window (#940): tests first: d3938a8bb.
Frame wording that differs between this drawing and the corrected copy of drawing 5 (the lost line's text, the loading strips) stands in `dashboard-src/shared/Lost.jsx` and `Skeleton.jsx`, one place each.

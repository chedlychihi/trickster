<!-- template: spec v4 -->
# A dashboard that is easy to change: one clean base of parts (story #911)

Targets: `docs/specs/pictures/dashboard-base-sample.png@ecd2520` (owner confirmed); picked 12-12 with two notes, kept in value 7; for the trial Boards of #911. #843 changes nothing on screen.

Feature: the dashboard gets its state as small data and draws it in the browser from shared parts. A new label, colour or dot is changed in one place and shows everywhere. Two small trials on the Board decide which of two
  tools draws it.
Goal: the owner, 12-12: a UX change should be one edit, and the Board should be there within a moment. Today HTML is put together as text on the server in 84 files; the Board is 458 KB, and a change anywhere rebuilds it.
  Measured 13-12 (724 stories, 12,806 facts): a rebuild takes 2 to 3 s on the server. 0.7 s of it is one tiny file read again for every fact, 0.4 s starts PowerShell twice, 0.25 s reads 605 check files, 0.17 s hashes
  everything again. With the first one gone, reading the story list takes 60 ms in place of 770.
Who: the owner and every user of the dashboard; whoever changes a screen of it.
Flow:
  1. Before it: the waste in the server goes, as #843 on its own (value 1). Every `trickster story` command gets faster with it.
  2. Part 1: the server gives the state as data, and after that only what changed. The pages of today keep working.
  3. Part 2: the Board is built twice on that data, in Preact and in Svelte, at two trial addresses. The owner compares and picks.
  4. After the pick: the picked Board becomes the Board, the other one is deleted, and each page moves in its own PR (#405, values 8 and 9).
Who can do what: as today (#900): any program on this PC may read, every change needs the key. The data address is a read: same host check, no key.
Created / changed: a folder `dashboard-src/` with the sources (developing trickster only), the finished files in `scripts/dashboard/assets/`.
Ends / cleanup: the old drawing code of a page is deleted in the PR that moves it; the trial that lost is deleted with the pick.
Settings: none. `dashboard.theme` works as today.
Notifications: none of their own.
Reuse: `scripts/dashboard/ui/` (chip, dot, fold, row, button, each with its list of allowed kinds, #406): the lists move to one data file that the old and the new parts both read; `state-cache.js` (one state per change), `events.js` (the live
  connection with `hello` and `boot`), `tokens.js` (colours, sizes, the project theme), the connection dot of `assets/live.js`. New: the data address; none exists (searched `json` in `scripts/dashboard/server.js`: only counts and versions).
Not included: a new look (value 6); a light theme; a page that presents trickster (#874, on this base later); changing what a page shows; phones.
Open questions: none.

## Use cases

- The owner wants a changed label, colour or dot to appear everywhere when one shared part is edited → Spec value 6
- The owner wants the Board within a moment when the state changed → Spec value 2
- The owner wants every story command to answer faster when the list is long → Spec value 1
- The owner wants to compare Preact and Svelte on the same Board when the trial is built → Spec value 4
- A project's user wants the dashboard without installing anything extra when trickster is installed → Spec value 5
- A project with its own colours wants to keep them when its dashboard moves → Spec value 6
- A project with a page of its own (an extension) wants it to keep working when the base changes → Spec value 8
- A user wants to see that the data is old when the server is gone → Spec value 3

## User journeys

First and daily:
- 1. the Board opens 2. a story moves 3. only that card changes, folds and scroll stay → test: new-board
Failure and recovery:
- 1. the server stops 2. the page says since when its state is old 3. the server comes back and the page catches up by itself → test: new-board
Another person or machine:
- 1. a teammate updates trickster 2. the new page opens with nothing to build → test: new-board
Leaving and off:
- 1. a page has not moved yet 2. it opens in its old form from the same menu → test: new-board

## Spec values

1. The server's waste, shipped first as #843: the clone's letter is read once per read, not per fact; the facts are parsed once per read, not three times; a check file that did not change (size and time) is not parsed again, while
   "does it still run" is always asked anew; on Windows the start time of a process is kept only while that process lives. Target on this PC with this list: a rebuild under 0.5 s, `trickster story show` under 1 s (3.2 s on 13-12).
   Then the pause between two rebuilds goes from 5 s to 1 s. Nothing looks different.
2. Part 1, data first: `GET /api/state` gives what the Board needs as JSON: one row per story (no long texts), agents, checks, the status; a story's details come when it is opened. Times are sent as times, never as "5 min ago". The server
   compares the new rows with the last ones and sends, on the live connection, only those that differ, the ones that left, and one running number. A page that missed a number, or meets a restarted server, asks for everything again. The
   files' size and time start a rebuild, their content decides whether something changed, and once a minute everything is read again, so a missed change lives a minute at most. Target: a changed card on screen within 2 s. The size
   of the data is measured on the owner's list before the trial starts, its ceiling is that number. One table lists every address with its right, and a test reads it (takes in #842).
3. The state's age (takes in #840): nothing while live; `as of 10:42`, the time of the last message from the server, once the connection is gone for over 15 seconds; it goes away by itself.
4. Part 2, the trial: the same Board screen twice, at `/trial/preact` and `/trial/svelte`, from the same data and styles, reading only, not in the menu. One script measures on this PC, three runs each: time to the first card, time to draw a
   changed row, scrolling a column of 300 cards, size sent, lines of code, and files touched for three sample changes (a new dot colour, a label on cards and panel, a new chip). The owner sees the table, clicks both, and picks.
5. The build rule: a build and outside packages are allowed for developing trickster only, in `dashboard-src/` with its own `package.json` and lock file. The finished files have fixed names, no source maps, pinned line endings, and lie in the
   repository, so an installed trickster needs nothing extra and the running dashboard loads nothing from the internet. CI builds them again on Ubuntu with a fixed Node version and compares: a difference fails and names the command.
   Finished files are left out of the line limit by name; the secret scan still reads them. The sources are part of a release like the tests are; only the packages are not. Packages: the build tool (Vite), the picked one, nothing else
   without the owner's yes.
6. One base of parts: colours, sizes and spaces come from `tokens.js` only, in CSS names as today, so `dashboard.theme` keeps working. A part lives in one file with its style and reads its allowed kinds from the one list. A check fails on a
   style name nobody defines (today `--r-8`, 4 places) and on a colour written directly in a part. The look stays: each moved page is compared with a picture of the old one.
7. The trial's look: `docs/specs/pictures/dashboard-base-sample.png`, with each running check collapsible (log and Stop inside, one arrow per check) and the goal banner in today's blue. These two are the only differences to today.
8. Moving over, for #405: the Board first, then story panel, To-do, Checks and Runs, Codex and Changes, each its own PR; old and new side by side in the same menu. Kept for good: an extension's page as HTML from its own `render` with the
   full state, the address that serves it, `/story/<n>` opened directly, filters in the address. From the pick on, a screen wish waits for its page's move, unless the page is broken.
9. Long columns, for #405 (takes in #804): a column draws the cards in sight and more when scrolled; the count, search and the keyboard reach every card.

## Touches

**Files and callers**: #843: `scripts/story/store.js`, `scripts/lib/check-runs.js`, `scripts/lib/process-start.js`, `scripts/dashboard/data.js`, `state-cache.js`.
  Part 1: `scripts/dashboard/server.js`, `events.js`, new `routes.js` and `rows.js`, `scripts/dashboard/ui/` (the kinds list), `assets/live.js`.
  Part 2 is a later story: its files are under Rollout.
**Old tests**: none change in parts 1 and 2 but those of the speed and the event stream. About 64 test files read `scripts/dashboard`; the PR that moves a page rewrites its own.
**Lanes**: dashboard, unit, docs; a new lane for the build comparison, Ubuntu only.
**Build items**: 5 in part 1, 6 in part 2.
**In flight**: after #892 and #713 (the same card and Inbox files). #874's page waits for the pick.

## Alternatives and non-goals

Only part 1: the cheapest gain and worth doing alone, but a UX change stays spread over many files. React: the same way of working as Preact with a bigger download. No framework, own small parts in plain JavaScript: no build, but the
redraw logic would be ours to write and repair. HTML pieces from the server (htmx): keeps the rebuild on the server. Building at install time: every project would need the packages.

## Design probe

Uncovered: none known
General form: a page is made of shared parts fed by one state; the next page is a list of parts and a set of rows
Wins: part 1 pays on every command the day it merges; later a UX change in one file
Cost: a build while developing, finished files in the repository, two trial boards of which one is thrown away
Changeability: the next address is a row in one table, the next look a kind in one part

## Rollout

The files of part 2, its own story (the trial):
  Part 2: new `dashboard-src/`, `scripts/dashboard/assets/`, `.gitattributes`, `scripts/checks/packages.js` (a second `package.json`), the line limit's exceptions and the lane in `trickster.config.json`, `devEnv.linkDirs` for worktrees, `.github/workflows`
  (the build comparison: the owner's yes), `CLAUDE.md` and `docs/specs/trickster.md` ("no dependencies, no build").

#843 can merge at once. Parts 1 and 2 change nothing for users: the trial addresses are not in the menu. The pick is the owner's. If the trial disappoints, #843 and part 1 stay and the pages of today go on.

## Contract

New: `/api/state`, the row messages on `/api/events`, `dashboard-src/` with its build. Kept: every address, read without a key, `dashboard.theme`, extension pages and their `render`, the keyboard.

## Test plan

Threat model: a web page the owner visits, or a program on this PC, that reads or changes through the dashboard. Classes: another host name pointing here, markup in a title, a change without the key, old state shown as live.
Journey new-board (`test/journeys/new-board.test.js`, a real server, the finished files run in a small page without a browser):
  1. Open → the cards of the sample list; a story moves → one row sent, one card changed, an open fold stays open; a story leaves → its card goes
  2. The server stops → `as of <time>`; it returns → the message goes, a change made meanwhile is there; a skipped number → everything is asked again
  3. A copy of the installed files alone → the page works, nothing is loaded from elsewhere
  4. No key → reading works, a change is refused; another host name → refused; a title with markup stays text in data and page
  5. An old page, an extension page and `/story/<n>` opened directly → as today
Journey fast-state (`test/journeys/fast-state.test.js`, with #843; 700 stories, 12,000 facts, 600 checks):
  1. Reading the list opens `clone.json` once; a second rebuild parses no unchanged check
  2. A check file rewritten with the same size, a half-written one, a process number used again → the right state within a minute, never a dead check shown as running
Rules (unit tests): every address is in the table with its right; every style name is defined; no direct colour in a part; both part systems read one list of kinds; a size limit for the finished files.
First real run: both trial Boards on the owner's own list, the table of value 4 in the story, then the owner's pick.
Test files: `test/journeys/new-board.test.js`, `test/journeys/fast-state.test.js`, `test/unit/dashboard-routes.test.js`, `test/unit/dashboard-kinds.test.js`

## Critique

Scope round 12-12: a trial in Preact and Svelte; a build for developing only; the server's data first; page by page; the look of the sample picture.
Critic: spec-reviewer 13-12 at eeb728f3, 10 findings
- a key on reads breaks the live connection and #900 → Who can do what
- 1 s is impossible with the 5 s pause → Spec values 1 and 2
- one signature by size and time can lose a change → Spec value 2
- kept process starts and check files can show a dead check as running → Spec value 1
- `scripts/dashboard/ui/` already has the parts and their kinds → Reuse, Spec value 6
- line endings, line limit, packages, the secret scan for finished files → Spec value 5, Touches
- who decides what changed, deletions, times, filters, extensions → Spec values 2 and 8
- extension pages need their address for good, `/story/<n>` → Spec value 8
- no tests for markup, host name and a wrong state → Test plan
- two parts too many: the waste goes to #843, the moves to #405 → Flow, Rollout
Build note #843: a live process keeps its read start for 10 minutes, so a process number used again by another program can show wrong for that long, not one minute as the Test plan says.
Owner: agreed 13-12, values ac5591bf, main 11695b483
Checked: 13-12 at main bba534da2, value 1 merged as #843; the other merges touch cards, Inbox and band texts, not what values 2 to 9 build

## Status

agreed 13-12 by the owner, all values as written. Value 1 is merged as #843 (PR 442). Part 1 tests first: commit "Tests first: the dashboard gives its state as data (#911) (failing)" (17 failing). Part 1 built on feature/a-911-dashboard-base (data, table of addresses, kinds list, state age); part 2 (the trial Boards) is next.

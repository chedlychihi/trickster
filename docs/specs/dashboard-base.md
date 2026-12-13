<!-- template: spec v4 -->
# A dashboard that is easy to change: one clean base of parts (story #911)

Feature: the dashboard gets its state as small data and draws it in the browser from shared parts. A new label, colour or dot is changed in one place and shows everywhere. Two small trials on the Board decide which of two
  tools draws it.
Goal: the owner, 12-12: a UX change should be one edit, and the Board should be there within a moment. Today HTML is put together as text on the server in 84 files; the Board is 458 KB, and a change anywhere rebuilds it.
  Measured 13-12 (724 stories, 12,806 facts): a rebuild takes 2 to 3 s on the server. 0.7 s of it is one tiny file read again for every fact, 0.4 s starts PowerShell twice, 0.25 s reads 605 check files, 0.17 s hashes
  everything again. With the first one gone, reading the story list takes 60 ms in place of 770.
Who: the owner and every user of the dashboard; whoever changes a screen of it.
Flow:
  1. Part 1: the waste in the server goes. Every `trickster story` command gets faster with it.
  2. Part 2: the server gives the state as data, and after that only what changed. The pages of today keep working.
  3. Part 3: the Board is built twice on that data, in Preact and in Svelte, at two trial addresses. The owner compares and picks.
  4. Part 4: the picked one becomes the Board; the other one is deleted. Then each page moves in its own PR (#405).
Who can do what: reading and writing as today: this PC only, the key for every change (#900). The new data address needs the key too.
Created / changed: a folder `ui/` with the sources (developing trickster only), the finished files in `scripts/dashboard/assets/`.
Ends / cleanup: the old drawing code of a page is deleted in the PR that moves it; the trial that lost is deleted with the pick.
Settings: none. `dashboard.theme` works as today.
Notifications: none of their own.
Reuse: `scripts/dashboard/state-cache.js` (one state per change), `events.js` (the live connection), `tokens.js` (colours, sizes, the project theme), the look list of `docs/specs/dashboard-components.md`. New: the data address; none exists (searched `json`
  in `scripts/dashboard/server.js`: only counts and versions).
Not included: a new look (value 6); a light theme; a page that presents trickster (#874, on this base later); changing what a page shows; phones.
Open questions: none for the draft; the owner's second round decides values 3, 7 and 8.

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

1. Part 1, the server's waste (takes in #843): the clone's letter is read once per read, not per fact; a check file that did not change is not parsed again; the start time of a process is asked once per process; one signature per
   change, not two. Target on this PC with this list: a rebuild under 0.5 s, `trickster story show` under 0.3 s for the store. Nothing looks different.
2. Part 2, data first: `GET /api/state` gives what a page needs as JSON: the stories as card rows (without their long texts), agents, checks, the status. A story's details come when it is opened. The live connection then sends
   only the rows that changed, with a number; a page that missed one asks for everything again. Target: the Board's data under 100 KB as sent (compressed), a changed card on screen within 1 s of the file change. One table lists
   every address with who may use it, and a test reads it (takes in #842).
3. The state's age (takes in #840): the top bar shows nothing while live; `as of 10:42` when the connection is gone for over 15 seconds; it goes away by itself.
4. Part 3, the trial: the same Board screen twice, at `/trial/preact` and `/trial/svelte`, from the same data and the same styles, reading only. Measured by one script on this PC, three runs each: time to the first card, time from a
   change to the card, size sent, files touched for three sample changes (a new dot colour, a label on cards and panel, a new chip), and lines of code. The owner sees the table, clicks both, and picks. Both miss a target of
   value 2: the owner is told before any pick.
5. The build rule: a build and outside packages are allowed for developing trickster only, in `ui/` with its own `package.json` and lock file. The finished files have fixed names and lie in the repository, so an installed trickster
   needs nothing extra and the running dashboard never loads anything from the internet. CI builds them again and compares: a difference fails with "run npm run build in ui/". Packages: the build tool (Vite), the picked one,
   nothing else without the owner's yes.
6. One base of parts: colours, sizes and spaces come from `tokens.js` only, in CSS names as today, so `dashboard.theme` keeps working. A part (dot, chip, pill, card, row, fold, panel) lives in one file with its style and its list of
   allowed kinds. A check fails on a style name nobody defines (today `--r-8`, 4 places) and on a colour written directly in a part. The look stays: each moved page is compared with a picture of the old one.
7. The trial's look: `docs/specs/pictures/dashboard-base-sample.png`, with each running check collapsible (log and Stop inside, one arrow per check) and the goal banner in today's blue. These two are the only differences to today.
8. Moving over: the Board first, then story panel, To-do, Checks and Runs, Codex and Changes, each its own PR; old and new work side by side in the same menu. An extension's page stays HTML from its own module, shown inside the new
   frame. `trickster.config.json` needs no change. An old page is never repaired twice: from the pick on, a screen wish waits for that page's move, unless it is broken.
9. Long columns: a column draws the cards in sight and more when scrolled (takes in #804), the count stays right, search and the keyboard reach every card.

## Touches

**Files and callers**: part 1: `scripts/story/store.js`, `scripts/lib/check-runs.js`, `scripts/lib/process-start.js`, `scripts/dashboard/data.js`, `scripts/dashboard/state-cache.js`.
  Part 2: `scripts/dashboard/server.js`, `events.js`, new `scripts/dashboard/routes.js` and `scripts/dashboard/rows.js`, `assets/live.js`.
  Part 3: new `ui/` (sources, `package.json`, lock file), `scripts/dashboard/assets/`, `.github/workflows` (the build comparison: the owner's yes), `CLAUDE.md` and `docs/specs/trickster.md` ("no dependencies, no build"), the list of files a
  release holds (`ui/` stays out).
  Part 4: `scripts/dashboard/board*.js`, `band.js`, `status-band.js`, `shell.js`, and the old sheets, piece by piece.
**Old tests**: about 64 test files read `scripts/dashboard`. Those that compare HTML text of a moved page are rewritten against the data and the part's allowed kinds in the PR that moves the page; server, key and live tests stay.
**Lanes**: dashboard, unit, docs; a new lane `ui` (the build comparison), on Ubuntu only.
**Build items**: 4 in part 1, 5 in part 2, 6 in part 3, part 4 gets its own list after the pick.
**In flight**: after #892 (same card files) and #713 (triage in the Inbox). #874's page waits for part 4.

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

Part 1 can merge at once. Parts 2 and 3 change nothing for users: the trial addresses are not in the menu. The pick is the owner's. If the trial disappoints, parts 1 and 2 stay and the pages of today go on.

## Contract

New: `/api/state`, the row messages on `/api/events`, `ui/` with its build. Kept: every address, the key, `dashboard.theme`, extension pages and their `render`, the keyboard. The old `/api/part/<id>` goes with the last moved page.

## Test plan

Journey new-board (`test/journeys/new-board.test.js`, a real server, the finished files run in a small page without a browser):
  1. Open → the cards of the sample list; a story moves → one row sent, one card changed, an open fold stays open
  2. The server stops → `as of <time>`; it returns → the message goes, a change made meanwhile is there
  3. A copy of the installed files alone → the page works, nothing is loaded from elsewhere
  4. A page that has not moved and an extension page open from the same menu
  5. No key → `/api/state` refuses; a title with markup stays text
Journey fast-state (`test/journeys/fast-state.test.js`, 700 stories, 12,000 facts, 600 checks):
  1. Reading the list opens `clone.json` once; a second rebuild parses no unchanged check and starts no process
Rules (unit tests): every address is in the table with its right; every style name is defined; no direct colour in a part; a fixed size limit for the finished files.
First real run: both trial Boards on the owner's own list, the table of value 4 in the story, then the owner's pick.
Test files: `test/journeys/new-board.test.js`, `test/journeys/fast-state.test.js`, `test/unit/dashboard-routes.test.js`, `test/unit/ui-parts.test.js`

## Critique

Scope round 12-12: a trial in Preact and Svelte; a build for developing only; the server's data first; page by page; the look of the sample picture.

## Status
draft 1 of 13-12. Next: the critic, then the owner's second round.

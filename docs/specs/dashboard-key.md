<!-- template: spec v4 -->
# The dashboard's key is not in the page (story #900)

Feature: the page no longer carries the key its buttons need; a browser gets it once from a link and keeps it; the status answer names no process or folder.
Goal: any program on this PC that opens the page can read the key today and act as the owner (Look OK, moves, Undo). Part 2 of #841.
Who: the owner, in one or two browsers; every project that uses the dashboard.
Flow:
  1. The owner runs `trickster dashboard --link` → the default browser opens the dashboard, and that browser can make changes from then on.
  2. The dashboard restarts or updates itself → the same browser goes on, no new link.
  3. Another browser opens the plain address → everything is shown; a button says how to get the link.
Who can do what: reading: every program on this PC, as today. Changing: a browser that has the key. Getting the link: the owner; a subagent is refused.
Created / changed: one key per clone, in its state folder, at the first start after the update; one entry in the browser's storage of that address.
Ends / cleanup: `trickster dashboard --new-key` replaces the key, every browser needs the link again; the uninstall removes the state folder.
Settings: none.
Notifications: none.
Reuse: `scripts/dashboard/server.js` `tokenOk` and its header (unchanged), `scripts/dashboard/launch.js` `options`, `findOurs`, `ping`, `scripts/dashboard/port-owner.js` `provenOurs`,
  `scripts/hooks/fact-guard.js` (its line on the start token). New: one small asset that holds the key in the browser; none exists (three assets read `data-token` on their own).
Not included: hiding what the dashboard shows; stopping a program that runs as the owner and reads the owner's files: it can read the key file too.
Open questions: none from the scope round.

## Use cases

- The owner wants to change stories from their browser when the link was opened once → Spec value 2
- The owner wants no new link when the dashboard restarts or updates → Spec value 1
- The owner wants to know why a button does nothing when a browser has no key → Spec value 4
- The owner wants to use a second browser when the first one works → Spec value 3
- A program reads the page and tries a change when no one gave it the key → Spec value 5
- An agent asks for the link when it works on a story → Spec value 6
- Session start wants to know whether the running dashboard is this clone's when it checks the port → Spec value 7
- The owner wants every browser locked out when the key got out → Spec value 8

## User journeys

First and daily:
- 1. `--link` opens the browser 2. a story is moved 3. the dashboard updates itself 4. the next move works → test: key-link
Failure and recovery:
- 1. a browser without the key presses a button 2. nothing changes, the text names the command 3. after the link it works → test: key-missing
- 1. the key file is gone or broken 2. the next start makes a new one 3. the old browser is told to open the link → test: key-missing
Another person or machine: none: the dashboard answers this PC only, each clone has its own key
Leaving and off:
- 1. `--new-key` 2. every browser reads only, until the link is opened again → test: key-new

## Spec values

1. The key: 24 random bytes as hex, in `<state>/dashboard-key`, made at the first start without one, readable by the owner's account only where the system can say so. Every start uses
   it. `dashboard.json` no longer holds a token. A file that is empty or not 48 hex characters is replaced.
2. The link: `http://127.0.0.1:<port>/#key=<key>`. The part after `#` is never sent to a server. The page's script takes it, keeps it in `localStorage` under
   `trickster-key`, and removes it from the address bar before anything else runs. `localStorage` belongs to that address and port, so another local server never sees it.
3. `trickster dashboard --link` opens the link in the default browser and prints `Opened the dashboard in your browser`, never the key. `--link --print` prints the link instead, for another
   browser or a machine without one. No dashboard running: it says so and names `trickster dashboard`.
4. Without a key the page shows everything. A button that changes something shows `This browser can only look. To make changes, run: trickster dashboard --link`. The same text
   when the server refuses the key, and the stored key is dropped.
5. The page, its parts and the event stream hold no key. `data-boot` and the stream's `boot` become a random id of their own, new at each start (today they are the key). No
   command prints the key except `--link --print`: the two lines of `trickster dashboard` that print it go.
6. `fact-guard.js` refuses a subagent the key file, `dashboard --link` and `dashboard --new-key`, with today's text. The main conversation may run `--link`, never `--link --print`.
7. `/api/ping` answers `{ app }` alone. With the right key in the header it answers as today (pid, main, version, code, sha). `launch.js`, `ensure.js` and `--restart` send the key of
   their own clone. An answer without the details is "a dashboard, not proven ours": never stopped, as a foreign one today.
8. `trickster dashboard --new-key` writes a new key; a running dashboard takes it at once, without a restart.
9. The update: a dashboard of the older version answers the ping in full, so it is found and replaced as today. A page still open from before reloads once, as after
   every start, and then says what value 4 says until the link is opened.
10. After the update, session start says once per clone: `Dashboard: to make changes in your browser, run trickster dashboard --link`.

## Touches

**Files and callers**: `scripts/dashboard/server.js`, `scripts/dashboard/shell.js` (`data-token` goes), `scripts/dashboard/launch.js`, `scripts/dashboard/ensure.js`, `scripts/dashboard/port-owner.js`,
  `scripts/dashboard/assets/client.js`, `scripts/dashboard/assets/panel.js`, `scripts/dashboard/assets/board-actions.js`, new `scripts/dashboard/assets/key.js`, new
  `scripts/dashboard/key.js`, `scripts/hooks/fact-guard.js`.
**Old tests**: `test/helpers/legacy-phase6-1.js` ("the page carries the start token", turned around), `test/phase6-launch.test.js` (the printed token, a new token per start),
  `test/dashboard-linked-client.test.js`, `test/dashboard-part4-client.test.js`, `test/dashboard/peek-panel.test.js`, `test/dashboard/peek.test.js`, `test/board-redesign-routes.test.js`,
  `test/switch-part-c-start.test.js`, `test/unit/dashboard-session-start.test.js`, `test/unit/dashboard-update-replaces.test.js`, `test/dashboard-priority.test.js`.
**Lanes**: dashboard, unit.
**Build items**: 5.
**In flight**: #857 changes the board's files, not these.

## Alternatives and non-goals

A cookie: sent to every port of 127.0.0.1, so any local dev server would receive it. A key typed into the page: declined 12-12, a manual step. Trimming only the ping: declined 12-12.
A new key at each start: declined 12-12, a link after every update.

## Design probe

Uncovered: a browser that clears its storage needs the link again → Spec value 4
General form: one key per clone, one place in the browser that reads it; every later route uses the same header
Wins: the browser works on after an update; today every restart reloads the page for the new token.
Cost: one command once per browser.
Changeability: the key's life sits in `scripts/dashboard/key.js`, its use in the browser in one asset.

## Rollout

No config and no state format change. Going back to an older version: it ignores the key file and puts its own token in the page again.

## Contract

New: `trickster dashboard --link`, `--link --print`, `--new-key`, `<state>/dashboard-key`. Changed: `/api/ping` without the key answers `{ app }`; `dashboard.json` loses `token`. Removed: `data-token`, the two printed
token lines.

## Test plan

Journey key-link (`test/dashboard/key.test.js`):
  1. `--link` with a fake opener → the link's port and key, the key not printed
  2. The page takes the key, the address is clean, a move works → after a restart too
Journey key-missing (`test/dashboard/key.test.js`):
  1. No key → each changing button shows the text, the story is as before
  2. Refused: a wrong key → 403, the stored key is dropped
  3. The key file broken → a new one at the next start
Journey key-new (`test/dashboard/key.test.js`):
  1. `--new-key` on a running dashboard → the old key is refused, the new one works
  2. Race: two starts without a key file → one key
Rules (unit tests): no page, part or stream event holds the key; ping with and without it; the guard's refusals; an old dashboard's full ping is still replaced.
First real run: the owner's own dashboard: the link once, a move, an update, a move.
Test files: `test/dashboard/key.test.js`

## Critique

## Status
draft 12-12 after the scope round (the link once; kept across restarts). Next: the critic, then the Q&A round.

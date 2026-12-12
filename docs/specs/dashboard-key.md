<!-- template: spec v4 -->
# The dashboard's key is not in the page (story #900)
Targets: none (no new look: the existing message place shows one new text, the sentence agreed in Spec value 4).

Feature: the page no longer carries the key its buttons need; a browser gets it once through a link that works one time, and keeps it; the status answer names no process or folder.
Goal: any program on this PC that opens the page can read the key today and act as the owner (Look OK, moves, Undo). Part 2 of #841.
Who: the owner, in one or two browsers; every project that uses the dashboard.
Flow:
  1. The owner runs `trickster dashboard --link` → the default browser opens the dashboard, and that browser can make changes from then on.
  2. The dashboard restarts or updates itself → the same browser goes on, no new link.
  3. Another browser opens the plain address → everything is shown; a button says how to get the link.
Who can do what: reading: every program on this PC, as today. Changing: a browser that has the key. Getting the link: the owner, or the main conversation when the owner asks (the app's browser
  pane); a subagent is refused.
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
- The owner wants to change stories in the Claude app's browser pane when they ask for it in the chat → Spec value 6
- An agent asks for the link when it works on a story → Spec value 6
- Someone finds the link in the browser's history when it was used before → Spec value 2
- Session start wants to know whether the running dashboard is this clone's when it checks the port → Spec value 7
- The owner wants every browser locked out when the key got out → Spec value 8

## User journeys

First and daily:
- 1. `--link` opens the browser 2. a story is moved 3. the dashboard updates itself 4. the next move works → test: key-link
Failure and recovery:
- 1. a browser without the key presses a button 2. nothing changes, the text names the command 3. after the link it works → test: key-missing
- 1. the key file is gone while the dashboard runs 2. it writes its key again 3. the browser goes on → test: key-missing
- 1. a link is opened a second time, or after 2 minutes 2. the page says so and names the command → test: key-link
Another person or machine: none: the dashboard answers this PC only, each clone has its own key
Leaving and off:
- 1. `--new-key` 2. every browser reads only, until the link is opened again → test: key-new

## Spec values

1. The key: 24 random bytes as hex, in `<state>/dashboard-key`, made at the first start without one, readable by the owner's account only where the system can say so. Every start uses
   it. `dashboard.json` no longer holds a token. An empty or broken file is replaced at a start; while a dashboard runs and the file is gone, it writes its own key again.
2. The link: `http://127.0.0.1:<port>/#code=<code>`. The code works once, for 2 minutes, and lives only in the running dashboard's memory (the last 5). The page sends it to `POST /api/key`
   (Host and Origin checked as on every POST), gets the key, keeps it in `localStorage` under `trickster-key` and cleans the address bar. A used, old or unknown code: 403, and the page says
   `This link was used or is too old. Run: trickster dashboard --link`.
3. `trickster dashboard --link` opens the link in the default browser and prints `Opened the dashboard in your browser`. `--link --print` prints the link instead. No dashboard running: it
   says so and names `trickster dashboard`. The command never prints the key.
4. Without a key the page shows everything. A button that changes something shows `This browser can only look. To make changes, run: trickster dashboard --link`. The same when the server
   refuses the key, which the page then drops; a refusal for another reason (Host, Origin, a rule of the story) keeps its own text. Another port is another address for the browser: the link again.
5. The page, its parts and the event stream hold no key. `data-boot` and the stream's `boot` become a random id of their own, new at each start (today they are the key). The two lines of
   `trickster dashboard` that print the token go, and the help text with them.
6. `fact-guard.js` refuses a subagent the key file, `dashboard --link` and `dashboard --new-key`, with today's text. The main conversation may run `--link --print` to open the app's browser pane, only
   when the owner asks for it. A subagent's file reading is not guarded, as with `dashboard.json` today.
7. `/api/ping` answers `{ app }`. With `?n=<nonce>` it adds `proof`, the HMAC-SHA256 of the nonce under the key. Only after a right proof do `launch.js`, `ensure.js` and
   `scripts/story/orchestrate.js` send the key, and then the ping answers as today (pid, main, version, code, sha). The key never goes to a port that did not prove it has it. No proof: "a
   dashboard, not proven ours", never stopped, as a foreign one today.
8. `trickster dashboard --new-key` writes a new key and tells the running dashboard with the old one; from then on the old key is refused, without a restart.
9. The update: an older dashboard answers the plain ping in full, so it is found and replaced as today. A page still open reloads once and then only looks until the link is opened.
   A newer dashboard met by older code is not recognised; it follows the pin by itself (`self-update.js`).
10. A request to `http://localhost:<port>` is sent on to `http://127.0.0.1:<port>`, the same page: the key belongs to one address.

## Touches

**Files and callers**: `scripts/dashboard/server.js`, `scripts/dashboard/shell.js` (`data-token` goes), `scripts/dashboard/launch.js`, `scripts/dashboard/ensure.js`, `scripts/dashboard/port-owner.js`,
  `scripts/dashboard/assets/client.js`, `scripts/dashboard/assets/panel.js`, `scripts/dashboard/assets/board-actions.js`, new `scripts/dashboard/assets/key.js`, new
  `scripts/dashboard/key.js`, `scripts/hooks/fact-guard.js`, `scripts/story/orchestrate.js` (the running dashboard's version), `bin/trickster.js` (help).
**Old tests**: `test/helpers/legacy-phase6-1.js` ("the page carries the start token", turned around), `test/phase6-launch.test.js` (the printed token, a new token per start),
  `test/dashboard-linked-client.test.js`, `test/dashboard-part4-client.test.js`, `test/dashboard/peek-panel.test.js`, `test/dashboard/peek.test.js`, `test/board-redesign-routes.test.js`,
  `test/switch-part-c-start.test.js`, `test/unit/dashboard-session-start.test.js`, `test/unit/dashboard-update-replaces.test.js`, `test/dashboard-priority.test.js`, `test/helpers/panel-env.js`,
  `test/dashboard-orphan.test.js`, `test/story-readers.test.js`, `test/attended-away.test.js`.
**Lanes**: dashboard, unit, story.
**Build items**: 6.
**In flight**: #857 changes the board's files, not these.

## Alternatives and non-goals

A cookie: sent to every port of 127.0.0.1, so any local dev server would receive it. A key typed into the page: declined 12-12, a manual step. Trimming only the ping: declined 12-12.
A new key at each start: declined 12-12, a link after every update. The key itself in the link: declined 12-12, it stays in the browser's history.
A full ping for one more release: not needed, only code older than the running dashboard would read it.

## Design probe

Uncovered: a browser that clears its storage needs the link again → Spec value 4
General form: one key per clone, one place in the browser that reads it; every later route uses the same header
Wins: the browser works on after an update; today every restart reloads the page for the new token.
Cost: one command once per browser.
Changeability: the key's life sits in `scripts/dashboard/key.js`, its use in the browser in one asset.

## Rollout

No config and no state format change. Going back to an older version: it ignores the key file and puts its own token in the page again.

## Contract

New: `trickster dashboard --link`, `--link --print`, `--new-key`, `<state>/dashboard-key`, `POST /api/key`, `/api/ping?n=`. Changed: `/api/ping` without the key answers `{ app }`; `dashboard.json` loses `token`. Removed: `data-token`, the two printed
token lines.

## Test plan

Journey key-link (`test/dashboard/key.test.js`):
  1. `--link` with a fake opener → a link with a code, the key neither in it nor printed
  2. The page swaps the code, the address is clean, a move works → after a restart too
  3. Refused: the code a second time, after 2 minutes, with a foreign Origin → 403, no key
  4. `localhost` → sent on to 127.0.0.1 with path and query kept
Journey key-missing (`test/dashboard/key.test.js`):
  1. No key → each changing button shows the text, the story is as before
  2. Refused: a wrong key → 403, the stored key is dropped
  3. The key file gone while it runs → written again; broken at a start → a new one
Journey key-new (`test/dashboard/key.test.js`):
  1. `--new-key` on a running dashboard → the old key is refused, the new one works
  2. Race: two starts without a key file → one key
Journey key-update (`test/dashboard/key.test.js`):
  1. An old dashboard with a full ping → found and replaced
  2. A foreign server on the port that answers `{ app }` → no key is ever sent to it, it is not stopped
Rules (unit tests): no page, part or stream event holds the key; the ping's three forms; the guard's refusals; a refusal that is not about the key keeps its text.
First real run: the owner's own dashboard: the link once, a move, an update, a move.
Test files: `test/dashboard/key.test.js`

## Critique

Critic: spec-reviewer 12-12 at 049c70dd, 8 findings
- old code meets a new dashboard, and a lost key has no way back → Spec value 9
- the lasting key is sent to whatever answers on the port → Spec value 7
- `localhost` and 127.0.0.1 are two browsers' worth of storage → Spec value 10
- the app's browser pane, and who may print the link → owner: the main conversation, when the owner asks
- the key would stay in the browser's history → owner: a code that works once, for 2 minutes
- files and tests missing in Touches → Spec value 7
- the once-per-clone line at session start needs a state of its own → Spec value 4
- the wrong text for other refusals → Spec value 4
Owner: agreed 12-12, values 9655d22d

## Status
agreed 12-12. tests first: 61d13265. Next: the builder.

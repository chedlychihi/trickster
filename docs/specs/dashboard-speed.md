<!-- template: spec -->
# Dashboard speed: cache the state, load hidden parts when opened (#659)

Owner, 05-12: "the dashboard is so slow, with loading all this data at once [...] its unusable for me currently".

Measured on this repo's state (486 stories, 6792 facts): nothing is cached between requests. Every request runs
`readState` (0.8 s) and draws every story (page 868 KB, about 2 s of blocking work). While a tab is open a 1 s timer
(`scripts/dashboard/events.js`) runs the full `readState` and `snapshot` again, and the client then fetches each
changed part, each fetch rebuilding the state. Under a running check the page took 77 s.

## Spec values

1. **One state per change.** The server keeps the last `readState` result and reuses it while the state is unchanged.
   Unchanged = the same size and modified time for `stories.json`, `facts.jsonl`, `agents-active.json`, the mode and
   profile files, and the `checks/` folder listing. Any difference rebuilds it once. The cache lives in the server
   process only; nothing is written to disk.
2. **Never stale after a write.** A dashboard action (a move, a look, any POST) drops the cache before it answers, so
   the next read shows the change even within one file-system time tick.
   **At most one rebuild per 5 s.** Measured 05-12: with agents and Codex working, a key file changes every 5-7 s and
   a rebuild under a running check takes seconds, so every request rebuilt. A change by another process therefore
   shows within 5 s, not at once: a request inside 5 s of the last rebuild's start gets the kept state, and the live
   timer does the one rebuild when the 5 s are over, never a page request. Value 2 still holds for the dashboard's own
   writes.
3. **Everything uses it.** Pages, part fetches, `/api/version` and the live timer read through the cache. `/api/version`
   and the timer do no story drawing when the state is unchanged. The parts drawn from one state are kept with it, so
   78 part fetches after a reconnect draw once.
4. **Hidden parts load when opened.** The Inbox drawer's rows and the Done fold's cards are not in the first page:
   the page holds their counts and an empty container; opening one fetches its part. The deep link
   `/?col=inbox` still shows the drawer filled (no link opens the Done fold today; none is added). The command
   palette and `/story/<id>` find what they find today (the palette lists open stories only).
5. **Estimates in one pass.** `storyEstimate` builds its phase samples once per state, not once per card.
6. **Budgets, as tests.** On a fixture of 500 stories and 7000 facts: a second request for `/` with no change does not
   call `readState` again; the first page is under 300 KB; the timer's tick on an unchanged state reads no story file.
   No wall-clock assertion.
7. **Unchanged:** every route's HTML for a visible part, the owner-only routes and their start token, escaping of
   every shown text, the 127.0.0.1 bind.

## Test plan

- Two requests with no change: one `readState`. A changed `facts.jsonl` (size or time): rebuilt. A POST move then a
  GET in the same tick: the move shows.
- `/api/version` and a timer tick on an unchanged state: no rebuild, no card drawn.
- First page: no Inbox row and no Done card in the HTML, counts present; the Inbox and Done parts return them; a deep
  link to the open drawer shows rows.
- 500 stories: `storyEstimate`'s sample builder runs once per state.
- Page size under 300 KB on the fixture.

## Status

Specced 05-12 from the owner's report and the measurements (story #659). Tests first: the commit "Tests first: #659 dashboard speed (failing)" (test/dashboard-speed-cache.test.js, test/dashboard-speed-parts.test.js). Round 3 05-12: the 5 s gap is built (state-cache.js `gapMs`, the timer's `get({ timer: true })` rebuilds; a request rebuilds only past 60 s with no timer, kept so a page without a tab is never hours old; tests use `rebuildGapMs: 0`). Built 05-12: scripts/dashboard/state-cache.js, lazy Inbox and Done parts, one-pass estimates. Five old tests that read Done cards in the first page now fetch `/api/part/done` (board-redesign, board-scroll, legacy-phase6-1).

<!-- template: spec -->
# #404 Dashboard: problems found (sweep 01-12)

Sources: live shots of 11 pages at 1440x900 (scratchpad dash-sweep/shots), server timings, a code review of
scripts/dashboard, research (dash-sweep/research.md). Ranked by how much they hurt.

## A. Speed: the server is always busy (root cause of "slow, not responsive, not light")
1. Every request takes 2-9 s, even the 78-byte /api/version: one Node thread is saturated, not one slow route.
2. A 1 s live tick re-reads all state (~0.4-0.6 s: ~600 files, 4044 facts) and re-hashes every part (1.0-1.8 s):
   more than 1 s of work per 1 s tick, so clicks queue behind it (events.js:11-18). The board shows
   "Connection lost: reconnecting..." because of it.
3. Every GET re-reads everything again; nothing is cached between requests (data.js:36, 49-72).
4. Opening a card fetches the whole /story/N page (all state, whole board, shell) and cuts the panel out
   (client.js:82-86); the cheap /api/part/panel-N route exists but is unused. No loading state. 3.8-5 s.
5. Estimates cost O(items x facts) per draw (~900 ms); a `git config` process runs in every board and panel draw.
6. Assets are served no-store and re-read per request.

## B. Board layout and hierarchy
7. "In flight" (ships, consoles, agents) fills half the first screen; the board starts below the fold.
8. Two stage rows: the counts strip (Inbox 16, Next 58, ...) and the columns repeat each other.
9. Columns are uneven: Next is narrow with its own scroll, Build is wide for one card, Spec/Your look/Merge collapse
   to thin rotated strips.
10. The header has 7 status items in one row (Inbox/Triage, agents, last run, needs-you menu, connection, Idea).

## C. Cards
11. Story numbers: Next cards show no number at all; other cards show an 11 px grey #id at the bottom right.
12. Titles are cut to "Everyone a ..." because the band and kind chips take the line.
13. The band shows the wrong parent: many stories carry "Orchestrator guardrails" (a parent data bug found today:
    #84 was its own parent).
14. Chips compete: band, kind, route, "no main", agent, Codex, progress, minutes; no clear first read.

## D. Story panel
15. 3.8-5 s to open (A4); no skeleton, no instant open from the card data already on screen.
16. Details render as a monospace code box; long step lines cut with no way to read them in place.

## E. Missing basics (quality of life)
17. No keyboard: no j/k, Enter/Space to open, Esc is there only in the panel; no search box on the board.
18. No copy-id on cards; deep links exist (/story/N) but the panel is not a peek (it reloads the page).
19. No loading/empty/error states besides the reconnect banner.

## F. Why redesigns don't converge
20. 25 test files pin markup and CSS (class names, exact text, CSS values): every visual change breaks tests.
21. No written UI guideline (type scale, spacing, card anatomy, density); targets are screenshots of the current look.
22. Tokens hand-copied in tokens.js, look.css and 2 tests (#365 part 2 started the fix).

## G. Screens page (the first project's, owner's idea)
23. The first project's Screens are drawn from recorded chat messages, not browser shots. For trickster the screens
    would be browser shots of the dashboard itself, taken from the latest test or check run.

## Spec values

An annex of `docs/specs/dashboard-plan.md`: the values are there.

## Test plan

In `docs/specs/dashboard-plan-build.md`, one list per build part.

## Status

As `docs/specs/dashboard-plan.md`.

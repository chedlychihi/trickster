<!-- template: spec -->
# Dashboard plan: one agreed direction for speed, the board, the peek, the basics and Screens (story #404)

Feature: the dashboard stops being redesigned piece by piece. One plan, one mock, five build parts: a speed base, the
  board (layout, columns, cards, In flight, header), an instant peek, the basics (keys, search, copy, states, image
  modal) and a Screens page in core.
Targets: docs/specs/pictures/dashboard-plan-1.png@c827d42, -2.png@705a3dc, -3.png@00c0220, -4.png@cd9906f, -5.png@887a2a2, -6.png@d50c352, -7.png@d51dfc6, -8.png@26502c5, -9.png@67970a5, -10.png@fa26ae1, -11.png@7d0757e, -12.png@bb9dfc8, -13.png@eaf7120, -14.png@19cce32, -15.png@604307e, -16.png@ebffa59 (owner confirmed); confirmed in chat 01-12 and recorded on #404's log; the mock is docs/specs/pictures/dashboard-plan-mock.html; shots 10, 11 and 13 are labelled MOCK STATE (no story needs an answer and no lane is red today).
Goal: the owner's words (01-12): the story number is hard to see, the story panel takes over 5 s, information is
  messy, basic quality-of-life UX is missing, the dashboard does not feel responsive or light; and redesign after
  redesign never converged.
Who: the owner and collaborators, all day, from the Board; agents that build or review dashboard screens.
Flow: (1) this spec and its review; (2) the mock of board + peek with real data, agreed in Q&A rounds; (3) the
  re-spec of #385, #292, #373 and #406 against both (before the first project's switch); (4) after it, parts 1-5,
  one PR each.
Who can do what: unchanged; every POST keeps the start token, Host and Origin checks.
Created / changed: part 1 adds an in-memory state cache; part 5 keeps the latest screens set under `.trickster/screens/`
  (Screens page section); the fold state of In flight and After-merge is kept per browser.
Ends / cleanup: the 25 markup- and CSS-pinning dashboard test files are retired or rewritten part by part.
Settings: no new key. Part 5 widens `ui.screenshotLane.pages`: an entry is a path string (as today) or `{ name, path,
  steps }` (Screens page section); every string config stays valid, so no migration.
Notifications: the connection dot speaks only when the connection is lost; toasts with Undo stay.
Touches, Test plan, Failure modes, Known limits, First real run: `docs/specs/dashboard-plan-build.md`.
Keep-list (every feature today: kept, moved or dropped): `docs/specs/dashboard-plan-keep.md`.
Reuse: the parts route (`/api/part/<id>`, server.js), the shell and `esc`/`icon` in html.js, `tokens.js` `rootCss`
  (#365 part 2), the components of `docs/specs/dashboard-components.md` (`ui.css`), the screenshot lane
  (`scripts/lanes/screenshots.js`), `trickster shot`, the ux-reviewer's picture check (#364), story pictures
  (`scripts/story/pictures.js`).
Not included: the other pages (Checks, Runs, What changed, Codex, To-do, Sweep): story #405 (owner round 5, Q19);
  they gain only part 1's speed. The self-parent store bug: story #407 (Q18). A narrow-screen layout (desktop only,
  owner 30-11). A JSON client app.
Open questions: none (owner answers A-D and the spec review's F12, 01-12; the review's settled choices
  below).

## Owner answers (Q&A rounds 1-5, 01-12), as decided

1. Round 1: speed and visuals in one plan (no separate speed must). The In flight block keeps its place on top; its
   design must take far less space. Story id first, top-left on every card (Next included), muted but readable,
   click copies (the "muted" is replaced by Q1 below: a coloured pill). All of #404 after the first project's switch
   (Q&A now).
2. Round 2: #385, #292, #373 and #365's later parts stay musts before the first project's switch; the rest of #404
   after it. Panel: an instant peek (opens from the card's data on screen, fills from a small panel request, slides
   over the board, the URL changes, Space/Enter opens, Esc closes). Look guarded by picture checks against agreed
   targets plus behaviour tests; CSS-value and class-name tests retired. Screens page in core: one place that
   monitors every UX part of an app built with trickster (for trickster itself: the dashboard), the current screens
   only; before/after pictures stay on the stories.
3. Round 3: In flight: one row per job (id, title, current step, time); lane pills, Stop and console open on click.
   Columns: equal widths for non-empty stages; empty stages stay a slim labelled column (horizontal label, count);
   the whole board scrolls. Card: top line #id + main story short name, title max 2 lines, one bottom status line
   (agent/check/PR + time), kind/route as small icons, the rest in the peek. Basics: keyboard (j/k, Space/Enter
   peek, Esc, /, ?), one search box + filters in the URL, click id copies '#n (title)' + copy link in the peek,
   loading/empty/error states; keep the image feature: images on story cards open an image modal on click, Esc
   closes. The plan starts with an inventory of every existing feature as a keep-list.
4. Round 4: the header keeps title, needs-you, search, Idea (agents and last run into In flight, Inbox/Triage into
   the sidebar count, connection as a small dot that speaks only when lost). Budgets strict: any page under 1 s on
   this repo's data; the peek shows at once and is complete under 300 ms; a click answers under 200 ms; the server
   idles when nothing changes. Peek order: now (id, title, pipeline, what's happening, needs-you), then details as
   normal text and full-text steps, history folded. UI workflow: the existing rules (web-design, screens,
   ux-references, taste, the #364 picture check) stay; the gap is a feature keep-list per screen spec.
5. Round 5: one card per story (replaces the 29-11 taste line "units of work, not stories"; parts show as a
   sub-story bar on the story's card). #404 covers the speed base, the board (layout, cards, In flight, header) and
   the peek; the other pages are a separate later story. One full HTML mock of board + peek with real data, agreed in
   Q&A rounds (2 good choices per question); it becomes the targets and the dashboard's look file (`docs/rules/dashboard-look.md`, a taste line).
   Build after the switch, one PR per part, checked against the mock and the budgets: 1 speed base (cache state,
   tick only on change, peek route), 2 board layout + cards + In flight + header, 3 peek, 4 basics (keys, search,
   copy, states, image modal kept), 5 Screens page; picture tests replace CSS tests part by part.
6. Order (01-12, 15:48): #404's spec and mock rounds move before the switch (planning only, no build); then #385,
   #292, #373 and #406 are re-specced against them and built before the switch; #404's own build parts stay after it.
7. Spec Q&A A-D (01-12), the answers to this spec's questions:
   - Q1 card id: a coloured pill with a stage icon. Q2 the goal and plan line: a row in In flight. Q3 the pipeline
     counts strip is dropped. Q4 group by main story is dropped (flat board; the card's top line names the main
     story). Q18 #84's self-parent bug: its own fix story, #407. Q19 the other pages: #405.
   - Q5 one search box (filters the board live, Enter opens the first match's peek, Ctrl K and / focus it). Q6 Inbox
     triage moves into an Inbox card's peek, no board strip. Q7/Q8 In flight ends with a folded "last 3 runs" line; the
     agents dialog is dropped. Q9/Q10 the owner line moves to the sidebar foot; In flight and the After-merge band stay
     foldable with remembered state.
   - Q11 budgets checked by a fixture test plus the first real run in the browser. Q12 an automated picture diff
     flags changes per part, the ux-reviewer judges the flagged ones against the mock, the owner confirms the targets
     once. Q13 the config lists each screen (name, URL or how to draw it); pictures from the latest green check on main.
     Q14 the keep-list requirement joins rule `screens` in this spec's PR.
   - Q15 #385 stays: the card keeps a 2-line description under the title (card = id pill + main story, title, 2-line
     description, status line). Q16/Q17 #292's Edit dialog is drawn in the mock; #406 builds only pure code-structure
     parts (no look change) before the mock, the rest after. Q20 keys a, h/l and 1-5 kept, p dropped.
8. Spec review round 1 (coordinator 01-12): Q13's list is `ui.screenshotLane.pages` widened, not a new `screens` key
   (no migration); Inbox triage moves into the peek in part 2, so no PR leaves the Inbox without triage; the budget
   test gates on counts, its ms checks carry a margin; the look file holds deltas only. Owner (F12): the in-place card
   peek stays (a held click), the Inbox stale count stays (on the Inbox column head), the head line's failed count goes.

## Problems it solves (`docs/specs/dashboard-plan-problems.md`, by number)

| Problems | Solved by |
|---|---|
| 1-6 (busy server, 1 s tick, no cache, whole page for a panel, estimates and `git config` per draw, no-store assets) | part 1 |
| 7-10 (In flight half the screen, two stage rows, uneven columns, 7 header items) | part 2 |
| 11-14 (number hidden, titles cut, wrong band, competing chips) | part 2; 13's store bug: story #407 |
| 15-16 (panel 3.8-5 s, details in a code box, cut step lines) | parts 1 and 3 |
| 17-19 (keys, search, copy id, states) | parts 2-4 (17 is partly wrong: j/k/h/l/Enter exist in `board-keys.js`) |
| 20-22 (tests pin markup, no written guideline, tokens copied) | the mock and its look file, picture diffs per part, rule `screens`'s keep-list; 22 done by #365 part 2 |
| 23 (Screens page) | part 5 |

## Why the rules did not stop the loops (owner round 5)

The UI rules (#364) landed 30-11, after most redesigns; 14 taste picks were made piecemeal, with no overall direction;
the targets were screenshots of the current look. The guards in this plan: one mock of the whole board + peek before
any build, its values written as the dashboard's look file (a taste line, adding to rule `web-design`), a feature keep-list in every screen spec (rule
`screens`, added in this PR, Q14), and picture diffs instead of tests that pin today's markup.

## Behaviour per area

### Speed base (part 1)

- State is read once and cached. A cheap change signal decides whether anything is read again: the size and modified
  time of each store file and folder listing, `trickster.config.json`, `agents-active.json` (today's `versionOf`
  inputs), and the PR poll's last answer (`prs.js`). A full hash of every input runs every 60 s as a backstop for a
  change the signal missed. No route reads state before it knows it needs it.
- The live tick does nothing while the signal is unchanged: no file read, no draw, no hash. On a change, only the parts
  whose input changed are drawn and hashed. One clock for all streams (as today).
- Times on screen stay right while the server idles: the page sends each running time and age as a start time
  (`data-since`), and the client counts the elapsed and relative labels itself.
- Estimates are computed once per state version (not per card); the repository's remote is read once at start.
- `/api/part/panel-<id>` (the peek's route) draws the panel alone: never the board, the shell or the palette.
- Assets are read once at start and served with a version-keyed cache header.
- Every route logs its time in ms (one line, the existing dashboard log).
- Carries #404 step 4 (from #5's review): `versionOf` stats `codex/`; a finished lane no longer shows running until
  the next lane starts (`check.js:48`); Codex jobs are not re-read per request.

### Board (part 2)

- Header: title, needs-you (its popover), the search box, + Idea; a small connection dot that speaks ("Connection
  lost: reconnecting") only when lost. Inbox/Triage becomes the sidebar's Inbox count; the owner line moves to the
  sidebar foot (Q9).
- In flight on top, compact and foldable (fold state remembered per browser, Q10): the goal and plan line as its first
  row (Q2); one row per job: id, title, current step, time; a click on a job row opens its lane pills, Stop (with its
  one confirm) and the live console; it ends with a folded "last 3 runs" line (Q7). Nothing running: one calm line.
  The agents dialog is gone (Q8).
- One stage row only: the columns (the pipeline counts strip is dropped, Q3). Non-empty stages share equal widths; an
  empty stage is a slim labelled column (horizontal label and count). Every stage column shows at most 5 cards' height and scrolls inside to the rest (its head stays
  visible; a live update keeps its scroll, #806). Done is no column: it is a foldable section under the row (count in
  its head, folded at first, the fold kept per browser). The board is flat: group by main story is dropped (Q4). The Inbox column head carries the stale
  count (F12); the head line's failed count is dropped.
- One card per story: top line a coloured id pill with its stage icon (Q1; a click copies `#n (title)`, built here)
  and the main story's short name; the title (at most 2 lines); a 2-line description under it (Q15, #385); one bottom
  status line: agent, check or PR, and a time. Kind and route as small icons. A story with parts shows a sub-story
  bar. Everything else is in the peek. A story that is its own parent shows no main (the store fix is #407).
- The After-merge band stays, foldable with remembered state (Q10).
- Inbox triage (Q6) moves in this part: a click on an Inbox card opens the existing story panel (the first peek)
  with Accept, Duplicate, Decline and Snooze added; the triage drawer is removed in the same PR, never before, so no
  PR leaves the Inbox without triage. Part 3 replaces the panel's open path with the full peek (URL, Space/Enter,
  panel route) and keeps the four actions.

### Peek (part 3)

- Space or Enter on a focused card, or a click, opens it: at once from the card's data already on screen, then filled
  from `/api/part/panel-<id>`; it slides over the board; the URL becomes `/story/<id>` (back/forward work, a deep
  link draws the board with the peek open). Esc closes and returns focus to the card. Space/Enter are built here.
- A held click still widens a card in place (`board-peek.js`, kept by the owner, F12); it never opens the peek.
- A reply for a story that is no longer the open one is dropped (open A then B: B's peek shows only B).
- Order: now (id, title, pipeline, what's happening, needs-you with its answer box), then details as normal text (no
  monospace box) and full-text steps (no cut lines), then history folded (move log, technical details, estimate).
- An Inbox story's peek keeps part 2's triage actions.
- Every action the story panel has today stays in the peek (keep-list, Story panel rows); the Edit dialog follows the
  mock (Q16, #292). A live update never replaces the answer box or a field with typed text.

### The basics (part 4)

- Keys: j/k move between cards, h/l between columns, Esc closes, a and 1-5 as today, Ctrl K and / focus search, ?
  opens the shortcuts sheet; p is dropped (Q20). (Space/Enter come with part 3, the id copy with part 2.)
- One search box (Q5): it filters the board live; Enter opens the first match's peek. The search text and every
  filter live in the URL (a reload or a shared link shows the same board); every value read from the URL is escaped.
- The peek has Copy link. A toast confirms each copy.
- States: loading (the peek's skeleton from the card's data, a pressed state on actions), empty (with its next
  action), error (what failed and Retry); per rule `web-design` "States".
- Images: a picture on a card or in the peek opens the image modal on click; Esc closes it.

### Screens page (part 5)

- In core: the one place that monitors every UX part of an app built with trickster; for trickster itself, the
  dashboard's screens; the current screens only; before/after pictures stay on the stories. A grid with search and
  a filter; a click opens the picture in the image modal.
- Which screens: `ui.screenshotLane.pages`. An entry is a path string (as today: its name is the path) or
  `{ name, path, steps }`; `steps` reaches a state that needs clicks: a list of `{ click: "<css selector>" }`,
  `{ key: "<key>" }` or `{ waitMs: <n> }`, run in order in the shooter's browser before the picture. A state the
  page can reach by URL (`/story/<id>`, `?q=`) uses its path and no steps.
- Where the pictures come from and live: the screenshot lane already shoots every page on the base (main) side of
  a UI story's check. When that check is green, its base-side pictures are copied to `.trickster/screens/`
  (`<name>.png` plus `screens.json`: name, path, the check run, its time and main's sha), replacing the earlier set.
  Only the latest set is kept; a red or branch-side run never replaces it.
- A project with no `ui.screenshotLane`: no Screens entry in the sidebar; `/screens` shows the empty state naming
  the key to set.

### Rule `screens` (this PR, Q14)

- `rules/screens.md` "Before a screen" step 5: a screen's spec carries its feature keep-list (every feature the screen
  has today, kept, moved or dropped; a drop names its reason and the owner sees it before the build).

## Spec values

Budgets (strict, owner round 4), on a fixture of this repo's size (~230 stories, ~4,000 facts, ~310 check records):

| What | Budget | Checked by |
|---|---|---|
| Any page, first byte to drawn | under 1 s | fixture test: reads and draws counted; ms with a 2x margin |
| Peek | shows at once (card data); the panel route under 300 ms | fixture test (server route only); real run |
| A click (move, tick, copy, open, filter) | answers under 200 ms (INP 200 ms) | the first real run in the browser |
| Server with nothing changing | idle: no read, draw or hash per tick | fixture test: counts are zero |

The budget test gates on counts (file reads, draws, bytes sent); its ms checks carry the margin, since a shared
machine's clock is not a gate. Measured before (01-12, `dash-sweep/timings.md`): every route 2-9 s under a saturated
loop; readState ~0.4-0.6 s per request and per tick; one tick 1.4-2.1 s per 1 s; `/story/<id>` 3.8-5 s.
The layout, card, peek and type values come from the agreed mock (its look file), not from this spec.

## Choices settled by the spec review

1. The dashboard look: this repo's `docs/rules/dashboard-look.md`, pointed to by a taste line in `docs/rules/taste.md`
   (rule `screens`, step 2: taste wins). It adds to rule `web-design` and never replaces it, so the core rule stays
   loaded (an override would drop it). It holds the mock's deltas
   only (layout, card anatomy, In flight row, peek), never a copy of the core rule; colours, type sizes and spacing
   values stay in `tokens.js` (the one source, problem 22), named by token.
2. The change signal: file sizes and modified times, widened as in the Speed base section, with the 60 s full-hash
   backstop (`fs.watch` is not simpler on Windows).

## Test plan

In `docs/specs/dashboard-plan-build.md`, "Test plan" (one list per build part); the screens are checked by picture
against the Targets above, not by CSS tests.

## Status

Spec written 01-12 (story #404, branch `feature/a-404-dashboard-plan`): rounds 1-5, the 01-12 order, the owner's
answers A-D and spec review round 1's fixes; rule `screens` gains the keep-list line with its test. Mock step done 01-12: the owner
confirmed the 16 targets above; the look rules are in `docs/rules/dashboard-look.md` (a taste line). Next: build parts 1-5. No
dashboard tests and no code in this branch yet.

Part 1 built (#679, on top of #659): `test/dashboard/speed.test.js`, `test/dashboard/budget.test.js`. Left: the finished
lane that shows running (`scripts/lanes/`); drawing only the changed parts on a change; a full-hash backstop in place of
the 60 s rebuild; running times drawn by the band, goal rail, top bar and Done rows.

Part 2, stage row built (#680): `test/dashboard/board-stage-row.test.js`; names as the mock, a Tests column, no counts
strip, group by main story or failed count on the Board, the id copy. The other pages keep their counts strip (#405).
Left: In flight (#783), picture diff (#780).

Part 2, Inbox triage built (#781): `test/dashboard/panel-triage.test.js`; the four actions and keys 1, 2, 3, H in an
Inbox story's panel, the drawer removed, every opener goes to `/#inbox`, the snoozed count on the column head.

Part 2, header and sidebar built (#782): `test/dashboard/header-sidebar.test.js`; the header is the title with the open
and done counts, needs-you, the search box (it opens the palette; live filtering is part 4), + Idea and the connection
dot, which speaks only after 5 s without the stream; the sidebar is 212 px, the Inbox last with its count, the owner line
at its foot.

Part 2, In flight and After-merge built (#783): `test/dashboard/in-flight.test.js`; the goal row (the goal rail is gone),
agents then one folded row per running check, the folded last 3 runs, both folds kept per browser. The filter row's Plan
menu stays (its lanes and parked count have no other place).

Part 3, the peek built (#681): `test/dashboard/peek.test.js`, `test/dashboard/peek-panel.test.js`; click, Space or Enter
open it from the card's data, the panel route fills it, `/story/<id>`, now / details / history. Left: Copy link on a
story outside the Board shows only the id until the reply; j/k move no DOM focus (part 4).

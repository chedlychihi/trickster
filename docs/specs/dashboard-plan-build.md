<!-- template: spec v3 -->
# Dashboard plan: the mock, the build parts, tests and status (story #404)

Part of `docs/specs/dashboard-plan.md` (decisions, behaviour, budgets) and `dashboard-plan-keep.md` (the keep-list).
Q<n> names the owner's answer to that question (Spec Q&A A-D, 01-12; `dashboard-plan.md`, Owner answers item 7);
"row <n>" a keep-list row.

## Mock step (before the first project's switch, planning only)

1. One HTML mock of the board, the peek and the Edit dialog (Q16, #292), filled with real data: a snapshot of this
   repo's stories, In flight jobs and one story's full peek, taken on the day it is drawn (real ids, titles, steps;
   no invented rows; rule `web-design`, "A redesign" 6); desktop width 1440 x 900 only.
2. Q&A rounds on it: each open look question gets 2 good choices (rule `visual-templates`), drawn in the mock; the
   owner picks; each pick is one taste line in `docs/rules/taste.md`.
3. Once agreed: the mock is saved at `docs/specs/pictures/dashboard-plan-mock.html`; its shots
   `docs/specs/pictures/dashboard-plan-<n>.png` (1 the board, 2 the peek open, 3 the Edit dialog) and one per state
   agreed in the rounds (empty board, loading peek, error, connection lost) become the `Targets:` line of
   `dashboard-plan.md`, each with its confirmed hash (rule `feature-spec`, Screen comparison). The owner confirms the
   targets once (Q12). Parts 2-5 start their tests-first commit only after that confirmation.
4. The mock's deltas to rule `web-design` (layout, card anatomy, In flight row, peek width and order) are written as
   this repo's `docs/rules/dashboard-look.md`, pointed to by a taste line in `docs/rules/taste.md` (it adds to the
   rule, never replaces it). It holds deltas only, never a copy of the core rule; colours, type sizes and spacing stay in `tokens.js`, named by token (problem 22). The core
   rule stays project-neutral.
5. The keep-list is re-run against main before the last round (keep-list, "Inventory gaps").

## Before the first project's switch

- This spec (three files) and rule `screens`'s keep-list line with its test (Q14), the mock and its rounds: no
  dashboard tests, no dashboard code.
- `docs/specs/dashboard.md` is trimmed in this PR (its parts 1-2 test plan moved to `dashboard-tests.md`, a pointer
  left): 217 of 260 lines before any part adds one.
- Then the re-spec of the sub-stories, each against this spec and the mock, before its build:
  - #385 (Board cards: title plus a 2-line description) stays (Q15): the card is the id pill + main story, the title,
    a 2-line description, the status line. Its spec, targets and tests are rewritten to the mock's card; its open
    PR #186 follows them.
  - #292 (Edit dialog): re-targeted on the mock's Edit dialog (target 3), replacing its 28-11 target picture 4 (Q16).
  - #373 (370 review lows: a CSS test that passes after any rewrite, a stale comment, a double blank line): the CSS
    test is retired by the part that retires its file; the comment and blank line are a tiny fix now.
  - #406 (#365 parts 3-10, components in `ui.css`): only pure code-structure parts (no look change, e.g. part 3's
    shared helpers) build before the mock; every part that changes a look builds after it, with its values (Q17).

## Build parts (after the switch; one PR each, in order; each green before the next)

Each part: tests first (the branch's first commit, verified failing), built against the mock and the budgets; the
screenshot lane's pictures go through the automated picture diff against the targets; the ux-reviewer judges each
flagged difference against the mock (Q12); then the owner's Look.

1. **Speed base.** Changes: the state cache keyed by the widened change signal and its 60 s backstop; tick only on
   change; `data-since` times counted by the client; estimates once per state version; the remote read once;
   `/api/part/panel-<id>` without the board or shell; assets read once with a version-keyed cache header; a per-route
   ms log; #404 step 4's three items; the budget fixture (Q11). Checks: speed and budget tests. No look change.
2. **Board.** Changes: header (four items and the connection dot), In flight (goal and plan row, job rows, folded
   "last 3 runs" line, foldable), one stage row with equal columns and slim empty columns, the Inbox stale count on
   its column head, the flat board, one card per story with its anatomy and the id copy, the After-merge fold, the
   sidebar's Inbox count and owner line; the first peek (the existing story panel, opened by a click on an Inbox
   card, with Accept, Duplicate, Decline and Snooze added; part 3 replaces the panel's open path with the full peek
   (URL, Space/Enter, panel route) and keeps the four actions), and the triage drawer removed in the same PR, so no
   PR leaves the Inbox without triage; the agents dialog, the counts strip, the failed count and group by main
   removed (parity rows 52 and 109 become dropped); the picture diff (below). Checks: board picture vs target 1 and its states; board and
   picture-diff tests; the retired files of part 2.
3. **Peek.** Changes: the full peek over the board, filled from the panel route, URL `/story/<id>`, Space/Enter, the
   "now / details / history" order, details as text, full-text steps, the Edit dialog to target 3; every panel action
   kept; the in-place card widen kept on a held click. Checks: peek and dialog pictures vs targets 2 and 3; the panel
   route budget; the panel action tests move to the peek.
4. **Basics.** Changes: keys (j/k, h/l, Esc, Ctrl K and /, ?, a, 1-5; p removed), the one search box, filters and
   sort in the URL, Copy link, loading / empty / error states, the image modal on cards and in the peek. Checks: state
   pictures vs their targets; the key, URL, copy and modal tests.
5. **Screens page.** Changes: `ui.screenshotLane.pages` entries as a string or `{ name, path, steps }`; the steps run
   in the shooter's browser; a green UI check copies its base-side pictures to `.trickster/screens/`; a core Screens
   page (nav entry, grid, search, filter, image modal). Checks: its journey; the config check; its own picture;
   `docs/parity.md` row "Screens catalogue" done for the core part.

## Picture tests replace the markup- and CSS-pinning tests

The 01-12 review counted 25 dashboard test files that pin class names, inline styles or CSS text (e.g.
`dashboard-part3-cards.test.js`: 49 class or style asserts; `dashboard-part1`, `part3-rules`, `colour-pass` and
`ui-styles` read the sheets). Rule, per part: each file whose screen the part changes is split; its behaviour asserts
move to `data-*` selectors and visible text (kept), its class-name, style-string and CSS-value asserts are deleted, and
the look is guarded by the part's pictures against the targets. A part retires only its own screens' asserts.

The picture diff (Q12, built in part 2, used by every later part): the built screen's picture and its target are
compared pixel by pixel (PNG decoded with Node's own `zlib`, no dependency); differing regions are flagged with their
box and share of pixels; the ux-reviewer judges each flagged region against the mock; an unflagged picture needs no
judgement. Targets change only by the owner's confirmation.

| Part | Files it rewrites (indicative; the part's test-writer confirms each) |
|---|---|
| 1 | `dashboard-part2*.test.js`, `phase6-dashboard.test.js` (the tick and route contract) |
| 2 | `dashboard-part1`, `dashboard-ui-styles`, `dashboard-colour-pass`, `dashboard-part3`, `-part3-cards`, `-part3-rules`, `-part3-fixes`, `-part3-stop`, `board-redesign`, `-band`, `-cards`, `-routes`, `board-truth`, `-rail`, `board-scroll`, `-more`, `dashboard-linked`, `-linked-rules` |
| 3 | `dashboard-part4`, `-part4-cards`, `-part4-rules`, `-part4-actions`, `board-redesign-client` |
| 4 | `dashboard-part3-client`, `-part3-actions`, `-part4-client`, `board-truth-client`, `dashboard-linked-client` |

After part 4 no dashboard test reads a served sheet or names a class only for its look.

## Failure modes

- The cache misses a change: a file rewritten with the same size inside the file system's time resolution (rare:
  NTFS times are finer than a millisecond). The 60 s full-hash backstop catches it; a write through the story store
  always changes `stories.json`'s size or time.
- A tick throws while drawing a changed part: that part keeps its last version, the stream stays (as today).
- The peek's panel request fails or is slow: the peek keeps the card's data, shows the error state with Retry; Esc
  still closes. A late reply for another story is dropped.
- A deep link to a missing story: the board with a "story not found" line, not a 500.
- Copy fails (no clipboard permission): the toast shows the text to copy by hand.
- No browser for pictures: the screenshot lane is skipped and named; the part is not done until its pictures exist.
- The picture diff flags noise (font smoothing, a clock): the ux-reviewer marks it same; fixed data and a frozen clock
  in the shot fixture keep it rare.
- No green UI check yet: the Screens page shows its empty state naming `trickster check`.
- A screen's `steps` fail (a selector not found): that screen keeps its earlier picture, marked stale with the reason;
  the other screens still update.
- The mock shows something the data does not have: left out or replaced by what exists, and said (rule
  `web-design`).

## Known limits

- Budget ms are measured on this machine (with a margin); the gate is the counts. A bigger store is not promised.
- The keep-list came from a worktree older than main (rows 68-72 added by hand); it is re-run before the mock's last
  round.
- desktop only: no narrow-screen layout, shots or tests (owner 30-11).
- The picture diff compares pixels, not meaning: the ux-reviewer judges what it flags.
- Screens refresh only with a green UI check (the lane runs for UI stories); a project without UI stories keeps its
  first set.
- The other pages keep today's look until #405.

## Spec values

The budgets are in `docs/specs/dashboard-plan.md`, "Spec values"; layout and look values in the mock and its look file.

## Touches

`scripts/dashboard/**` (server, data, events, parts, board, board-card, lanes, panel, shell, prs, assets);
`scripts/story/estimates.js` (once per state); `scripts/lanes/screenshots.js` and `shoot.js` (the picture diff,
`steps`, the screens set); `scripts/lib/config.js` (`ui.screenshotLane.pages` entries); `rules/screens.md` (this PR);
`docs/specs/dashboard.md` (trimmed in this PR), `board-redesign.md` and the `dashboard-part*` specs (a line naming this plan
as superseding their board and panel sections, in the part that changes them); `docs/rules/taste.md`;
`docs/parity.md` (Dashboard; rows 52 and 109 in part 2); `trickster.config.json`: in each part, the lanes: every new test file added to its lane's `files` and `command` (dashboard lane; picture diff
in the lib lane), every retired file removed from both (`test/merge-train.test.js` names every test file);
`docs/specs/trickster.md` `## Status` and `README.md` in each part's PR. Files stay under 260 lines.

## Alternatives and non-goals

The choices and their alternatives are in `docs/specs/dashboard-plan.md`. Not here: the other pages (#405), narrow screens.

## Design probe
Uncovered: other pages keep today's markup (follow-up #405); narrow screens (Not included, desktop only).
General form: the `ui/` components and the one state cache; later parts adopt them, none copies markup or adds a cache.
Wins: each part pays on its own screen now; part 2 regroups ready rows and columns later.
Cost: one PR per part, affected tests and one review each; the owner looks at screen changes once.
Changeability: a look change goes in one `ui/` file and `ui.css`; a speed change in the state cache.

## Rollout

One PR per part, behind no flag; each part ends with its first real run.

## Contract

No config or state format change before part 5, which widens `ui.screenshotLane.pages`.

## Test plan

Failing first, per part, in the part's first commit (`Tests first: #404 part <n> …`). Servers start on port 0 in a
temp project (spaces and non-ASCII in its path) and are stopped by the test. Each test names its keep-list rows.

1. Speed base (`test/dashboard-speed.test.js`): an unchanged store: N ticks read no file and draw nothing (injected
   readers count); a change to the config, `agents-active.json` or the PR poll's answer is seen; the 60 s backstop
   finds a same-size rewrite; a move draws only its column and the head; `/api/part/panel-<id>` never calls the board
   or shell drawers; estimates once per state version; the remote read once; an asset's second request reads no
   file; a route logs its ms; `versionOf` follows `codex/`; a finished lane shows finished at once; a running time is
   drawn as `data-since` and the client's label advances with a fake clock and no server tick (rows 10, 30, 63, 64,
   66). Budgets (`test/dashboard-budget.test.js`): a generated fixture of 230 stories, 4,000 facts, 310 check records;
   the gate: reads, draws and bytes per page and per panel route at most the counted values; ms under 2x the budget
   (page 1 s, panel route 300 ms; the server route only); an idle fake-clock minute reads, draws and hashes nothing.
2. Board (`test/dashboard-board.test.js`): header holds exactly title, needs-you, search, + Idea and the dot (rows 8,
   27-29, 31, 34); the dot's words only on a lost stream; In flight: goal and plan row, one row per job (id, title,
   step, time), the folded "last 3 runs" line; a job row's click opens lane pills, Stop and console (rows 10-12, 22);
   In flight's and After-merge's fold survives a reload and a live swap (rows 3, 14); one stage row, no counts strip,
   no group option, no failed count, the Inbox stale count on its column head (rows 1, 2, 4, 23, 24); one card per
   story: id pill with stage icon, click copies `#n (title)`, main's short name, title, 2-line description, status
   line, kind and route icons, sub-story bar and "+n more", changed dot (rows 6, 15); clicking an Inbox card opens
   the story panel with Accept, Duplicate, Decline and Snooze, each one moves the story out of the Inbox, and no
   drawer is drawn (rows 9, 71); On hold, Waiting first use, Done fold (rows 13, 69, 70); no agents dialog
   (row 17); owner line in the sidebar foot (row 32); a self-parent shows no main; a hostile title stays escaped.
   Picture diff (`test/picture-diff.test.js`): equal PNGs flag nothing; a changed box is flagged with its bounds;
   different sizes are flagged whole; a broken PNG is refused by name.
3. Peek (`test/dashboard-peek.test.js`): Space and Enter open it with the card's data before the request ends (rows
   5, 35, 61); open A then B with A's reply last: the peek shows B only; the URL is `/story/<id>`, back closes, a
   hostile story id is a 404 (row 36); Esc returns focus; order now, details, history (folded) (rows 44, 46, 47, 49,
   50, 51); details not in a code box; a live swap while the answer box holds typed text keeps it; two tabs on one
   story: a move in one updates the other; a held click widens the card in place and opens no peek (row 68); every
   panel action works from the peek (rows 37-45, 48).
4. Basics (`test/dashboard-basics.test.js`): j/k, h/l, a, 1-5, Ctrl K, /, ? (rows 7, 33, 61); p does nothing; typing
   filters live, Enter peeks the first match (row 25); search, filters and sort survive a reload through the URL
   (rows 16, 18-21); a hostile `?q=` or filter value is drawn escaped; Copy link and its toast (rows 37, 62); loading,
   empty and error states (row 65); an image opens the modal, Esc closes it (row 41).
5. Screens (`test/dashboard-screens.test.js`): a string page and a `{ name, path, steps }` page are both accepted by
   the config check, a bad step refused naming it; a green UI check's base-side pictures replace the set in
   `.trickster/screens/`, a red one does not; the page lists that set only, search and filter, a click opens the
   modal (row 26); a failed step keeps the earlier picture marked stale; no `ui.screenshotLane`: no nav entry and
   `/screens` names the key.
Rule (`test/ui-rules.test.js`, this branch): `rules/screens.md` requires a screen spec's feature keep-list.
Not testable by a test: whether a flagged difference matters (the ux-reviewer), the 200 ms click (the first real run),
and the owner's Look.
Test files: `test/dashboard-speed.test.js`, `test/dashboard-budget.test.js`, `test/dashboard-board.test.js`,
`test/picture-diff.test.js`, `test/dashboard-peek.test.js`, `test/dashboard-basics.test.js`,
`test/dashboard-screens.test.js`, `test/ui-rules.test.js`; the rewritten files above.

## First real run

Each part, after its merge, from the tag through Claude Code: `trickster dashboard` on this repo's data in the
browser, the per-route log read for the budgets, a click timed for the 200 ms budget, the board and a peek opened by
click and by Space, a story moved and undone, the server left idle for a minute (the log shows no reads, the times on
screen still advance), and the pictures through the diff against the targets. Part 5: the Screens page after a green
UI check, then the same in a fresh repo after `trickster setup`.

## Status

Spec only (01-12): owner answers A-D, spec review round 1 and the owner's F12 folded in. Next: the mock step, the
re-spec of #385, #292, #373, #406.

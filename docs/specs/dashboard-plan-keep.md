<!-- template: spec -->
# Dashboard plan: the keep-list (story #404)

Part of `docs/specs/dashboard-plan.md`. Every dashboard feature of the 01-12 inventory (`features.md` of the sweep, ~79
features in 9 groups), each **kept**, **moved** (same job, other place or shape) or **dropped** (only with a reason, and
seen by the owner). A build part that changes a row's screen keeps that row working; its behaviour test names the
row (Test plan in `dashboard-plan-build.md`). The other pages' rows are untouched by #404 (story #405), part 1's
speed aside.

Column "Owner": the owner's answer that decided the row (Spec Q&A A-D, 01-12, `dashboard-plan.md` item 7). Row 1 also
gains the copy of a card's id (`#n (title)`, part 2). `docs/parity.md` rows 52 (head line + agents dialog) and 109 (group
by main story bands), done today, become dropped (owner 01-12) in part 2, which removes them.

## Board (/)

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 1 | Column grid: glyph, label, count, count link `?col=` | kept; one stage row, equal widths | 2 | |
| 2 | Empty column folds narrow (rotated strip) | moved: a slim labelled column, horizontal label and count | 2 | |
| 3 | Lane fold toggle, saved per browser | kept: In flight and After-merge fold, remembered per browser | 2 | Q10 |
| 4 | Group by main-story bands; `?group=off` flat | dropped: the board is flat, the card names its main | 2 | Q4 |
| 5 | Click a card opens the panel (history push) | moved: opens the peek, URL `/story/<id>` | 3 | |
| 6 | Changed-since-you-looked dot | kept, on the card's bottom status line | 2 | |
| 7 | Selected card outline | kept (keyboard focus) | 4 | |
| 8 | Needs-you strip: Open, inline Answer, Ctrl Enter | kept in the header's needs-you popover; Answer also in the peek's "now" | 2, 3 | |
| 9 | Inbox triage: Accept, Duplicate, Decline, Snooze | moved: part 2 adds the four actions to the existing story panel, opened by a click on an Inbox card; part 3 replaces the panel's open path with the full peek (URL, Space/Enter, panel route) and keeps them; no board strip, no PR leaves the Inbox without triage; the header item becomes the sidebar count | 2 | Q6 |
| 10 | Running now rows (story chip, lane cells, idle line) | moved: In flight, one row per job (id, title, current step, time) | 2 | |
| 11 | Stop a running check, inline confirm | moved: opens on a click of its In flight row, with the lane pills and console | 2 | |
| 12 | Last 5 runs, Log, All runs | moved: a folded "last 3 runs" line ending In flight | 2 | Q7 |
| 13 | On hold folded line | kept | 2 | |
| 14 | After-merge band, Show older | kept, foldable with remembered state | 2 | Q10 |
| 15 | Parent chip, sub-story bar, "+n more" | moved: main story's short name on the card's top line; sub-story bar kept; "+n more" kept | 2 | Q4 |
| 16 | Sort (number, desc, newest) | kept, in the URL | 4 | |
| 17 | Agents count opens the agents dialog | dropped: the agents are In flight job rows | 2 | Q8 |

## Head and filters

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 18 | Who: All / Mine / Codex | kept, in the URL | 4 | |
| 19 | Main story filter | kept, in the URL | 4 | |
| 20 | Milestone filter with done counts | kept, in the URL | 4 | |
| 21 | Needs-only toggle | kept, in the URL | 4 | |
| 22 | Plan line (goal + first 3 with estimates); goal rail (taste 29-11) | moved: a row in In flight | 2 | Q2 |
| 23 | Pipeline strip links (Inbox stale count) | strip dropped: repeats the columns (problem 8), counts in the column heads; the Inbox stale count kept, on the Inbox column head | 2 | Q3; stale count: owner 01-12, spec review F12 |
| 24 | Head line (needs, failed, running) | moved: needs to the header's needs-you, running to In flight; the failed count dropped | 2 | owner 01-12, spec review F12 |

## Header and sidebar

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 25 | Search / jump palette (Ctrl K, /), Enter opens the first match | kept as the one search box: filters live, Enter peeks the first match, Ctrl K and / focus it | 4 | Q5 |
| 26 | Nav: Board, To-do, Codex, Checks, Runs; More (Sweep) | kept; Screens added | 5 | |
| 27 | Nav counts (needs, checks dot, codex) | kept; the Inbox count added | 2 | |
| 28 | + Idea (N) dialog, Ctrl Enter, Esc | kept | 2 | |
| 29 | Live dot | kept: a small dot that speaks only when the connection is lost | 2 | |
| 30 | "changed: refresh" button | kept, only while a field is dirty (updates apply otherwise) | 1 | |
| 31 | Reconnect banner after 5 s | moved: the connection dot's words | 2 | |
| 32 | Owner line | moved: the sidebar foot | 2 | Q9 |
| 33 | Shortcuts sheet (?) | kept | 4 | |
| 34 | Tab title shows the needs count | kept | 2 | |

## Story panel (becomes the peek)

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 35 | Opens over the board, Close / Esc | moved: the peek slides over the board, Esc closes | 3 | |
| 36 | Deep link `/story/<id>`, back / forward | kept | 3 | |
| 37 | Copy link + toast | kept in the peek | 3 | |
| 38 | Edit (button or `e`): title, details, done when, needs, kind, size, milestone, main, PR, branch; Undo | kept; the dialog drawn in the mock (#292) | 3 | Q16 |
| 39 | Done-when add | kept | 3 | |
| 40 | Steps tick (Undo), "more" fold, add step | kept; steps in full text | 3 | |
| 41 | Pictures: thumbnails open the picture dialog (Esc); add by file or paste | kept: the image modal (owner round 3) | 3, 4 | |
| 42 | Note edit / clear (Undo) / save | kept | 3 | |
| 43 | Sub-stories: add, link existing, open next | kept | 3 | |
| 44 | Answer box | kept, in the peek's "now" | 3 | |
| 45 | Move to stage (Undo), undo last move | kept | 3 | |
| 46 | Move log grouped by stage | kept, in history (folded) | 3 | |
| 47 | Lifecycle stepper with times, On hold | kept as the pipeline in "now" | 3 | |
| 48 | Hand-off card: show prompt, copy card, Start copies `codex run` | kept, in details | 3 | |
| 49 | Estimate fold | kept, in history (folded) | 3 | |
| 50 | Technical details fold | kept, in history (folded) | 3 | |
| 51 | Main / sub chip | kept: the main's short name in "now" | 3 | |

## Other pages (story #405; only part 1 touches them, for speed)

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 52 | Checks: latest per lane, red runs, slowest lanes, empty state | kept | 1 | |
| 53 | Runs: table | kept | 1 | |
| 54 | Run page: lane cards with logs, Stop | kept | 1 | |
| 55 | Changes: job diff | kept | 1 | |
| 56 | Codex: job cards (state, branch, reason, Changes, prompt fold), only when enabled | kept | 1 | |
| 57 | To-do: idea form | kept | 1 | |
| 58 | To-do: groups by state | kept | 1 | |
| 59 | To-do: other clone list | kept | 1 | |
| 60 | Sweep: rows with Open | kept | 1 | |

## Page-wide

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 61 | Keys j/k, h/l, Enter, p, a, ?, 1-5, / | kept except p (dropped); Space/Enter peek (part 3), Esc, Ctrl K added | 3, 4 | Q20 |
| 62 | Toasts with Undo / Open | kept | 4 | |
| 63 | Live updates over SSE, deferred while a dialog or field is dirty | kept; tick only on change; deferred only while a field is dirty | 1 | |
| 64 | Version check reloads | kept | 1 | |
| 65 | 404 / 500 pages | kept; plus the error states | 4 | |
| 66 | Pictures from `/api/pictures` | kept | 1 | |
| 67 | Stories API POSTs (start token, JSON checked) | kept unchanged (safety) | all | |

## Found on main beyond the inventory (01-12, `docs/specs/board-redesign.md`)

The inventory read a worktree older than main; these are on main and were not in it.

| # | Feature today | Plan | Part | Owner |
|---|---|---|---|---|
| 68 | Card peek in place (Space or a held click widens the card, `board-peek.js`) | kept: a held click widens the card in place; Space and Enter open the peek over the board (round 2) | 3 | owner 01-12, spec review F12 |
| 69 | Waiting first use panel under the grid | kept | 2 | |
| 70 | Done column open / folded | kept | 2 | |
| 71 | Triage drawer (Inbox open) | dropped in the same PR that adds the Inbox card's peek triage (row 9) | 2 | Q6 |
| 72 | Needs-you popover in the header | kept (row 8) | 2 | |

## Inventory gaps

The inventory did not read the spec behaviour lines and test names; Sweep, Codex and Checks were sampled. Before the
mock's last round the inventory is re-run against main (spec lines and test names included) and every new row is
added here with its plan; a row found later stops its part until it has one.

## Spec values

An annex of `docs/specs/dashboard-plan.md`: the values are there.

## Test plan

In `docs/specs/dashboard-plan-build.md`, one list per build part.

## Status

As `docs/specs/dashboard-plan.md`.

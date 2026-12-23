<!-- template: reference -->
# menu-section
https://code.claude.com/docs/en/agent-view

Researched 2026-12-23

One compact section beside an input box: a few actions plus a live list of running agents (story #1197).

## How it was read
| Source (WebFetch, summarised by its small model) | Got | Missing |
| --- | --- | --- |
| [Claude Code agent view](https://code.claude.com/docs/en/agent-view), both parts | whole page | no horizontal wrapping rule |
| [lazygit Config.md](https://raw.githubusercontent.com/jesseduffield/lazygit/master/docs/Config.md), [options_map.go](https://raw.githubusercontent.com/jesseduffield/lazygit/master/pkg/gui/options_map.go) | docs and code | clicking the hints |
| [tmux Getting Started](https://raw.githubusercontent.com/wiki/tmux/tmux/Getting-Started.md) | status line | how alerts look |
| [VS Code status bar guide](https://code.visualstudio.com/api/ux-guidelines/status-bar) | guide | overflow behaviour |
| [Warp managing cloud agents](https://docs.warp.dev/agent-platform/cloud-agents/managing-cloud-agents) | list | row limit, entry button |
| [k9s README](https://raw.githubusercontent.com/derailed/k9s/master/README.md) | read, dropped | nothing on narrow width |
| [VS Code agents overview](https://code.visualstudio.com/docs/copilot/agents/overview) | read, dropped | the sessions list itself |
| [zellij plugin config](https://zellij.dev/documentation/plugin-api-configuration.html) | read, dropped | nothing on the status bar |

- [DOC] No site refused. No screen was seen: everything comes from text, docs or code.
- [DOC] Built on `docs/rules/ux-references.md`: segmented bar with failed first (Buildkite), a queued run says why it waits (GitHub Actions). `docs/references/` held no page of this kind.

## What it does
### Claude Code agent view (terminal)
- [DOC] A count line on top (waiting, working, completed), rows grouped by state, a dispatch input at the bottom, a key-hint row under it.
- [DOC] Order: pinned, ready for review, needs input, working, completed (failed and stopped sit here too).
- [DOC] Row: state icon, name, current activity or question, PR label, age. Age freezes when finished.
- [DOC] Only completed rows fold, into `… N more`; they take the height the live groups leave. A short terminal compacts the header to one line.
- [DOC] State is colour and animation; the glyph shape says whether the process is alive. Without colour, the group heading carries the state.
- [DOC] Press: arrows, Enter attaches, Space peeks (full question, reply box), `?` lists keys; a row can be clicked in directory grouping (version table, 2.1.225).
- [DOC] In a normal session the footer is just a count: `← 2 agents` waiting on you, else `← 2 done`.

### lazygit (terminal)
- [DOC] Actions live in one bottom line of `description: key` hints joined by ` | `.
- [DOC] Out of width: it stops at the last hint that fits and writes `…`; the first is always written. Hints for the current mode go first, in their own colour.
- [DOC] The bottom line can be turned off; a running action's loader still shows.
- [DOC] Narrow and tall (auto: width to 84, height from 46) stacks the panels.

### tmux status line (terminal)
- [DOC] One line: session name left, numbered window list in the middle, title and time right.
- [DOC] State is a letter after the name: `*` current, `-` last, `Z` zoomed, `M` marked.
- [DOC] A list too long for the line gets `<` and/or `>` where windows are hidden. No fixed item count: width decides.
- [DOC] With the mouse option, left click on a name selects it, right click opens its menu.

### VS Code status bar (desktop app)
- [DOC] Whole-workspace items left, contextual items right.
- [DOC] Ask: as few items and icons as possible, no custom colours; warning or error background is a last resort.
- [DOC] Background progress is one item with a loading icon; what needs attention moves to a notification.
- Unknown: what folds first when narrow.

### Warp agent list (terminal app)
- [DOC] Row: source, status, duration (cloud runs only). Local child agents get no row of their own.
- [DOC] States by shape and colour: Blocked yellow square, Failed red triangle, Success green check, Canceled white square; Working has no icon listed.
- [DOC] Filters by source, day, creator, status; Personal and All tabs. A click opens the run.
- Unknown: rows before folding.

## How it is built
| Mechanism | Source |
| --- | --- |
| [DOC] lazygit builds hints from the current context plus global keys, keeps only those marked for display, adds them until the width is used | options_map.go |
| [DOC] agent view row summaries come from a small model, refreshed at most every 15 s and at turn end | agent view |
| [DOC] tmux colours and styles are set per part, can be conditional | Getting Started |

- Unknown: whether a plugin section inside Claude Code's terminal can receive key presses or clicks. None of these sources says; check before the spec.

## Worth taking
| Pattern · where we would use it | Fit here |
| --- | --- |
| [DOC] Agent view, waiting above working above finished · row order | fits; put failed with waiting, not folded with done |
| [DOC] Agent view, only finished rows fold to `… N more` · overflow | fits both; live agents never hide |
| [DOC] Agent view, count of those waiting on you · smallest collapsed form | fits narrow widths; a bare count hides the story number |
| [DOC] lazygit, `name: key` hints cut with `…`, urgent first · terminal action row | fits 80 columns; the app uses chips, and a cut action needs another way in |
| [DOC] lazygit, hints change with the mode · Night on/off | fits: "Night until 12:00" shows in place of the start button |
| [DOC] tmux, a mark after the name · state without colour | fits terminal; pair with the state word where width allows, letters need learning |
| [DOC] tmux, `<` `>` for hidden items · one-line agent strip | saves height; bad if failed agents can be the hidden ones |
| [DOC] VS Code, two sides by kind · actions one side, live state the other | fits the app; at 520 px two sides may not fit one line |
| [DOC] VS Code, one quiet progress item, escalate only attention · working vs waiting/failed | fits; its one-item limit is for extensions, too strict for our own section |
| [DOC] Warp, different shape per state · state glyphs | fits both; needs a working glyph too; emoji width varies in terminals [MEM] |
| [DOC] Warp, no rows for child agents · overflow | partly: cuts rows, but our roles are what the user wants to see |

## Three directions
| Direction | Shape (app and terminal) |
| --- | --- |
| A. Grouped list (agent view) | one action row; under it rows `glyph word · role · #story · time`, waiting and failed first, done folded to `… N more`; a row opens Details (click, or Enter/command) |
| B. One strip (tmux) | a single line: actions at one end, agents as chips or `builder #12 !` in the middle, `<` `>` with attention ones pinned; Details opens the full list |
| C. Summary plus hints (lazygit, agent view footer) | one action line (chips, or `name: key` cut with `…`) and one count line `1 waiting · 2 working · 1 done`; names in Details, a waiting or failed agent gets its own line |

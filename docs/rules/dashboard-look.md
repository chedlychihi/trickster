# Dashboard look (story #404)

This file adds to rule `web-design` for the dashboard; it never replaces it. It describes the dashboard as built and the
look new work follows. Colours, type, spacing, radius and motion come by name from `scripts/dashboard/tokens.js`, the
one source; no value here repeats a token. Dark only, desktop 1440 px only. The mock of 01-12
(`docs/specs/pictures/dashboard-plan-mock.html`) is history: where it differs from this file, this file holds.

## Pages

- Scrollbars: one slim drawn bar (6px, no arrows) for every page and window, in `shared/base.css` only.
- Frame: menu (Board, Checks) beside a header and one rounded panel (`shared/Frame.jsx`).
- Board: Needs rows (hidden while the Plan is open: its Needs you tile stands for them), then three strips (Plan, Checks,
  Agents) that open in place (the open Plan: Now, goal and steps beside tracks, the tiles, All reports), then one column per stage; an empty
  stage is a slim rail. A card holds the story number, short title, first sentence, labels, a small step bar with
  "n of m" where a story has steps, and its age; it keeps a coloured left edge. The To do column has small heads (Next
  in the plan, a track, Other), then "New ideas": cards marked "idea", with no edge colour and their own "Show more" after 3.
- Checks: `dashboard-src/checks/` (redo: #1018).
- Story: a window over the page (redo: #1020).

## States

- Loading: grey blocks of the page's layout, without motion (`shared/Skeleton.jsx`).
- Connection lost: a red line in the header with "Retry in n s" and Try now; the data stays, writes are off
  (`shared/Lost.jsx`).
- A browser that can only look says why in one line, once per page.

## Panel style (owner 19-12)

Every new or redrawn page and window uses the Plan panel draft, `docs/specs/pictures/dash-35.png` and `dash-35.html`: section headers with icon, title, count chip and an action at the right; bordered cards, with a tinted icon tile and a big count where something waits; dense rows with status circles and chips; a story's progress is the Now row's segmented bar and "who has it" chip. A chip or badge shows only data that exists. What a screen shows today stays unless the owner says to drop it.

## Components and patterns (owner 19-12)

Every drawing and build uses these first. A new element is added here in the same PR. Paths are under `dashboard-src/`.
Colours, sizes and radii are token names from `scripts/dashboard/tokens.js`; kinds and tones are `scripts/dashboard/ui/kinds.json`.
Where a new file goes: the folder of the page or Board section that uses it (`board/<section>/`, `checks/`, `story/`, `inbox/`), its rules in that folder's sheet; what two or more use goes in `shared/`; only the Board page's own stays in `board/`. A new sheet adds one line to `main.jsx`, the only file that imports sheets.

| Element | Looks like | Use for | Code |
| --- | --- | --- | --- |
| Frame | head (title, count, search, `+ Idea`) over the page's rounded panel | every page | `shared/Frame.jsx` |
| Window | panel over a scrim, focus held, Esc closes | a story, a log, a document | `shared/Window.jsx` |
| Button | plain or `primary`; `red` tone for stop; off without the key | every control; a write has a row in `controls.json` | `shared/Button.jsx` |
| Label (chip) | small box, 4 px corners, one tone | kind, stage, tag, who, age; only real data | `shared/Label.jsx` |
| Dot | status dot | a run or connection state | `shared/Dot.jsx` |
| Bar | row of segments, one per part | progress of a plan, check or story | `shared/Bar.jsx` |
| Tabs | row of buttons, arrow keys move | views of one thing | `shared/Tabs.jsx` |
| Fold | `<details>` that stays open across reloads | detail that is closed by default | `shared/Fold.jsx` |
| Strip | one line: chevron, name, Bar, sentence, time; opens in place | a board summary | `shared/Strip.jsx` |
| Toast | what was done, with Undo | after a write | `shared/Toast.jsx` |
| Lost, Skeleton | red line; grey layout blocks | lost connection; loading | `shared/Lost.jsx`, `shared/Skeleton.jsx` |
| Icon, Glyph | sprite icon; stage circle that fills | kinds and actions; a stage | `shared/Icon.jsx` |
| Story number | `#id` link with a copy button | every story mention in a panel | `board/plan/PlanSteps.jsx` |
| Story row | two lines: the title (one line, ellipsis), then muted `#id` and facts parted by " · "; a glyph before, a button or state chip after; 44px in Steps, 48px in tiles | steps and lists of stories | `board/plan/StoryRow.jsx` |
| Needs row | question with its answer in place | something waits on the owner | `board/needs/NeedRow.jsx` |
| Section header | icon, title, count chip; one action at the right | the top of every section or card | `shared/Head.jsx` |
| Tile | bordered card, tinted icon box, title, big count (coloured only for what waits or drifted); one list of 240px, five whole rows | a group that waits or changed (Needs you amber, Drift red, Detours violet, Done green) | `board/plan/PlanTiles.jsx` |
| Track row | 36px: chevron, name, segments (their label says "n of m done"), "n open"; the open line stays at the top; opens to one column: stage dot, title, stage word, number | progress of a group | `board/plan/PlanTracks.jsx` |
| Command box | the whole command wraps in a box of whole 48px rows, copy icon in place; never scrolls sideways | a command in a narrow card | `shared/Copy.jsx` (`line`) |
| Homeless row | "n stories without a home" with Triage, which copies `/triage` | stories in no track | `shared/Triage.jsx` |
| Now card | stage names over segmented bars, "who has it" chip, time | where a story is | `story/Now.jsx`, bars `shared/Pipeline.jsx`, rules in `shared/pipeline.js` |
| Now table | one row a story: number, title, segmented bars, "who has it" chip, time; 5 rows, then scroll | every story in flight | `board/plan/PlanNow.jsx` |

Patterns: a page is bordered panels, each with a section header; long bodies scroll inside their panel; rows are one
line with a hairline between them; green done, blue in work, amber waits on the owner, red failed or drift.
## This dashboard: how a screen is drawn (owner 19-12)

A dashboard draft never starts from a blank page. In order:

1. Read `docs/rules/dashboard-look.md` (pages, panel style, components and patterns) and `docs/rules/taste.md`.
2. Look at today's screen (before pictures). What it shows stays unless the spec or the owner drops it.
3. Copy the `.html` of the nearest confirmed drawing in `docs/specs/pictures/` (`dash-35.html` for panels, or a later
   confirmed one for the same page) and change it. Build only from the listed components and patterns.
4. A chip, badge or bar shows only data that exists today, or the spec says which new data it needs.
5. A new element is added to the component list in the same PR.
6. Compare the drawing side by side with `dash-35.png` and today's screen before showing it to the owner.


# Dashboard look (story #404)

The project's file of rule `screen-look`. This file adds to rule `web-design` for the dashboard; it never replaces it. It describes the dashboard as built and the
look new work follows. Colours, type, spacing, radius and motion come by name from `scripts/dashboard/tokens.js`, the
one source; no value here repeats a token. Dark only, desktop 1440 px only. The mock of 01-12 (`docs/specs/pictures/dashboard-plan-mock.html@f583417`) is history: where it differs from this file, this file holds.

## Pages

- Scrollbar: one, slim, no arrows, in `shared/base.css`.
- Frame: menu (Board, Checks) beside a header and one rounded panel (`shared/Frame.jsx`).
- Board: six sections that open in place (Needs you, Checks, Agents, Plan, Done, Reports) at a set, draggable height, then a
  stage line over the columns (To do and ideas in one, its sections cut at 5 cards, then one a stage; 20, then 20 more). A card's edge is its stage, or the plan in To do; a fill means work or wrong. A card leads
  with what moves; waiting for the owner is a small "!". Space opens Quick look. A story stands in one list of the Plan.
  Card, Plan, stage line and Quick look read one record a story and leave out what it does not hold.
- Checks: `dashboard-src/checks/` (redo: #1018).
- Story: a window over the page (redo: #1020).

## States

- Loading: grey blocks of the page's layout, without motion (`shared/Skeleton.jsx`).
- Read on request (Done, the search): grey blocks where rows will stand; a failed read says so there with "Try again" (`.doc-failed`). What is shown stays.
- Connection lost: a red line in the header with "Retry in n s" and Try now; the data stays, writes are off
  (`shared/Lost.jsx`).
- A browser that can only look says why in one line, once per page.

## Panel style (owner 19-12)

Every new or redrawn page and window uses the Plan panel draft, `docs/specs/pictures/dash-35.png@d8058d7` and `dash-35.html@852e0c3` (`trickster story drawings get <file@sha7>`, full path): section headers with icon, title, count chip and an action at the right; bordered cards, with a tinted icon tile and a big count where something waits; dense rows with status circles and chips; a story's progress is the Now row's segmented bar and "who has it" chip. A chip or badge shows only data that exists. What a screen shows today stays unless the owner says to drop it.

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
| Bar | row of segments, one per part | progress of a plan, check or story | `shared/Bar.jsx` |
| Failed read | alert icon, one line, "Try again" | a part that could not load | `.doc-failed` in `shared/parts.css` |
| Dot, Tabs, Fold, Toast | status dot; row of views; `<details>` kept over reloads; what was done, with Undo | as named | `shared/` |
| Lost, Skeleton | red line; grey layout blocks | lost connection; loading | `shared/Lost.jsx`, `shared/Skeleton.jsx` |
| Icon, Glyph | sprite icon; stage circle that fills | kinds and actions; a stage | `shared/Icon.jsx` |
| Story line | title over `#id · facts`; the title's link covers the line (`own`, a row that opens in place: only title and number link); no icon tile or count chip in a section header | lists of stories | `shared/StoryLine.jsx` |
| Needs row | question with its answer in place | something waits on the owner | `board/needs/NeedRow.jsx` |
| Section header | icon, title, count chip; one action at the right | the top of every section or card | `shared/Head.jsx` |
| Short list | 5 rows, "n more" grows it to 12, then "Show less"; a list with a height handle keeps "Back to top" | a list without a handle | `board/ListFoot.jsx` (`grow`) |
| Track row | chevron, name, segments, "n open"; the open line stays on top; stories in one column; cut between two tracks, order held under pointer or focus | progress of a group | `board/plan/PlanTracks.jsx` |
| Command box | the command wraps in whole 48px rows, copy icon | a narrow card | `shared/Copy.jsx` (`line`) |
| Done rows | result, how it went, day | Done | `board/done/` |
| Stage line | eight stages with counts; the part in view can be dragged | over the columns | `board/columns/StageLine.jsx` |
| Card, column head, slim stage, idea line | 3 px left edge in the tone, 8 px corners; steps at most 10 pieces; an idea is a line, no card | the columns | `board/columns/` |
| Quick look | dialog beside the card, not modal | a look at a card | `board/look/QuickLook.jsx` |
| Now card | stage names over segmented bars, "who has it" chip, time | where a story is | `story/Now.jsx`, bars `shared/Pipeline.jsx`, rules in `shared/pipeline.js` |
| Now table | one row a story: number, title, segmented bars, "who has it" chip, time; 5 rows, then scroll | every story in flight | `board/plan/PlanNow.jsx` |

Patterns: a page is bordered panels, each with a section header; long bodies scroll inside their panel; rows are two
lines with a hairline between them; green done, blue at work, orange waits for the owner, amber quiet, red failed.
## This dashboard: how a screen is drawn (owner 19-12)

A dashboard draft never starts from a blank page: research and looks, then sections from the list (`ux-draw.md`). In order:

1. Read `docs/rules/dashboard-look.md` (pages, panel style, components and patterns) and `docs/rules/taste.md`.
2. Look at today's screen (before pictures). What it shows stays unless the spec or the owner drops it.
3. Make the looks, then each section from the listed components and patterns, with the Panel style above.
4. A chip, badge or bar shows only data that exists today, or the spec says which new data it needs.
5. A new element is added to the component list in the same PR.
6. Compare the sections side by side with today's screen before showing them to the owner.


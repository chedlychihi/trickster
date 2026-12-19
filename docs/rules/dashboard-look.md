# Dashboard look: the mock's deltas (story #404)

This file adds to rule `web-design` for the dashboard; it never replaces it.

Deltas only for this repo's dashboard, drawn in `docs/specs/pictures/dashboard-plan-1.png` and the shots numbered up to 16 and the mock
`dashboard-plan-mock.html` (owner confirmed 01-12). Colours, type, spacing, radius and motion come by name from
`scripts/dashboard/tokens.js`, the one source; no value here repeats a token. Dark only, desktop 1440 px only.

## Frame

- Sidebar 212 px; header 56 px: title and counts, "needs you" pill, search 300 px, `+ Idea`, connection dot.
- The whole board scrolls as one page; the columns share the width equally (min 200 px). An empty stage is a slim
  78 px box (glyph, name, 0), never a full column.

## Card

- Top line: id pill with the stage glyph, and the main story's short name when there is one.
- Title at most 2 lines, then a 2-line description, a sub-story bar when it has sub-stories, and at the bottom the
  status chips and the time. The status line is coloured chips, not words.

## In flight

- Two panels stacked under a goal row: Agents, then Running checks; each has its own design for what it shows.
- Agents: rows of 50 px, 2 lines (icon, id chip and title; role, tool and step), "Working" and the elapsed time at the
  right. Step text is the registry's, as it is.
- Running checks: folded to its header line by default (chevron, status chip, story id, title, "n of m lanes
  passed", total time, Stop). Open: lane rail 230 px (rows 26 px) and the log beside it. A failed check opens by
  default with the red lane selected.
- Stop is alone and swaps in place to "Stop it / Keep running"; nothing else moves.
- Recent runs: a folded row with its count and a pass/fail summary; open, one line of 32 px per run (status icon,
  branch, story, lanes passed or the failed lane, duration, when).
- Idle: one calm line per panel ("No agent is running."); no per-job pipelines here (the peek keeps its stepper).

## Peek

- A 540 px panel that slides over the board, with a 55% scrim; the board stays where it was.
- Order: id and Edit / Copy link / close, kind and risk, title, the 9-step stepper (leading Inbox; the time under each
  reached step), the since line, what waits for you, details, done when, steps, move to stage, sub-stories and
  pictures, hand-off card, history.
- Triage (an Inbox story) puts the Accept / Duplicate / Decline / Snooze bar right under the stepper.

## Edit

- A centred 676 px modal. A hint stands beside each label; details 82 px, done when 64 px, inputs 30 px; the
  fields in rows of three; Cancel (Esc) on the left, `Ctrl Enter` and Save at the right.

## States

- Loading: the title shows at once, then skeleton lines, and a "Loading the rest of ..." line.
- Error: a red box naming the story, saying nothing was changed, with Retry and Copy link.
- Connection lost: a red pill in the header and a red dot; the data stays.
- Empty board: the In flight panels with zero lines, then one centred card with the stage glyphs and `+ Idea`.
- Image modal: a title ("#id picture n of m"), Previous / Next / close, Esc closes.
- Needs you: a popover under the header pill with the question, an answer box, Open and Answer; the same box sits
  in the peek. (Mock states: the board has no story that needs an answer today.)

## New Board (`/new`, #939)

Needs rows, then three strips (Plan, Checks, Agents) that open in place, then one column per stage; empty stages are one 46 px rail. A card holds the pill, the short title, the first sentence, labels, a small step bar with "n of m" where a story has steps, and its age. The To do column has small heads (Next in the plan, a track, Other). Loading is the three strips and grey cards, no Done strip.

## New frame (`/new`, #405)

Sidebar 212 px, header 56 px, the page in a 12 px rounded panel; loading is grey blocks of the page's layout without motion; a lost connection is a red line in the header, never a shift. Values come from `docs/specs/pictures/new-dashboard.html`, by name from `tokens.js`.

## Panel style (owner 19-12)

Every new or redrawn page and window uses the Plan panel draft, `docs/specs/pictures/dash-35.png` and `dash-35.html`: section headers with icon, title, count chip and an action at the right; bordered cards, with a tinted icon tile and a big count where something waits; dense rows with status circles and chips; a story's progress is the Now row's segmented bar and "who has it" chip. A chip or badge shows only data that exists. What a screen shows today stays unless the owner says to drop it.

## Components and patterns (owner 19-12)

Every drawing and build uses these first. A new element is added here in the same PR. Paths are under `dashboard-src/`.
Colours, sizes and radii are token names from `scripts/dashboard/tokens.js`; kinds and tones are `scripts/dashboard/ui/kinds.json`.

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
| Story number | `#id` link with a copy button | every story mention in a panel | `board/PlanSteps.jsx` |
| Step row | stage glyph, title, number, PR, state chip at the right | steps and lists of stories | `board/PlanSteps.jsx` |
| Needs row | question with its answer in place | something waits on the owner | `board/NeedRow.jsx` |

Drawn in `dash-35.html`, no shared component yet (the first story that builds one puts it in `shared/`):

| Element | Looks like | Use for |
| --- | --- | --- |
| Section header | icon, title, count chip; one action at the right | the top of every section |
| Now row | stage names over segmented bars, "who has it" chip, time | where a story is |
| Tile | bordered card, tinted icon box, title, big count at the right | a group that waits or changed (Needs you amber, Drift red, Done green) |
| Track row | chevron, name, segments, "n of m done"; opens to two columns | progress of a group |

Patterns: a page is bordered panels, each with a section header; long bodies scroll inside their panel; rows are one
line with a hairline between them; green done, blue in work, amber waits on the owner, red failed or drift.

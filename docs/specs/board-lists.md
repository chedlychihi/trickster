<!-- template: spec -->
# Board: lists, story lines, reports, detours, resizing (#965)

Part of `board-sections.md` (values 1, 2, 3, 6 and 11), which holds the agreement, the parts and the files. Agreed on 22-12, cut out of it on 23-12. Look and order: `board-look.md`.

## Spec values

Every section below, up to the Test plan.

## What the owner said (22-12)

| Question | Answer |
|---|---|
| Plan and Tracks (after the first drawing) | a set height, scroll inside, not everything shown |
| The four boxes under the plan | 5 lines, scroll beyond, lazy loading |
| Agents | story, role, time, stuck; 22-12, after the drawing: keep the rich confirmed look, no plain list |
| Checks | running and red only, GitHub included; keep the rich confirmed look |

## What is wrong today

| Today | Effect |
|---|---|
| Plan and Tracks share 312px: four steps beside seven tracks | looks unfinished, too little to read at once |
| A story is drawn by about nine components; in some only the number links | the owner clicks a title and nothing happens |
| "All reports" lists every spec | hand-offs and night reports drown |
| An agent stays up to 12 h with no sign that it is stuck | an ended agent looks at work |
| Checks knows only this PC's checks | "No check is running" while GitHub runs |
| Every story added to an open batch counts as a detour | 49 detours, few real |

## Lists

- Inside the Plan: Needs you beside Drift, Now, Done beside Detours, Next beside Tracks. A story stands in one of Now, Next, Done and Detours, never in two: one function sorts them on the server, first match wins:

| A story that | Stands in |
|---|---|
| an agent or a Codex job works on, or whose stage is past To do and that is not on hold | Now (nobody on it: "Nobody on it") |
| is finished and joined unplanned | Detours |
| is finished otherwise; a done step without a story is a row without a link, undated last | Done |
| is merged, but not done | Drift only; counts as a done step |
| is on hold | its column only |
| has a place (`board-cards.md`, "Place") | Next, in To do's order |
- The Plan's head and bar count the plan's stories, a part never apart from its story. Tracks and Needs you may name a story again. A done step is in Done, so no "Show done" under Next.
- A list is as high as its content up to its rows, whole rows only, then it scrolls inside. A live update never moves what is read: scrolled or a row open, only counts change.
- One footer for every cut list: "n more", a click scrolls on by one view, at the end "Back to top". Never hides one single row.
- An empty group is one line with its sentence. No batch: Done and Detours are left out.
- Lazy loading: the plan's rows are read when the Plan opens; a list draws 20 rows, the next 20 near its end. `/api/plan` sends every row of Detours and Done (`TILE_LIMIT` goes).
- The one slim scroll bar of `shared/base.css`, with room beside it; at a list's end the page scrolls on.
- Replaces values 2 and 4 of `plan-panel.md`.

## Story line

One component, `shared/StoryLine.jsx`, has the title's link, the click area, the shade and the focus ring.

| Part | Rule |
|---|---|
| Lead | optional: a stage sign, a dot, a tick |
| Title | short title, one line, an ellipsis, full in `title`; the only link: `/story/<id>` |
| Click area | the title's link covers the whole line; buttons and the PR link lie above it and keep their own action |
| Facts | muted: `#id`, then the section's own facts, parted by " · " |
| End | optional: state, time or one button |
| Hover, focus | the line is shaded; a focus ring around the line |

- Two lines (title over facts) everywhere; a story in an open track has one.
- Own layout kept, only the link and the click area taken: Now (its pipeline bars), a track's stories (one line), the closed Plan's next story, a report's story.
- Needs you, block and box: the line opens the story. Its button (Answer, Look, Choose) unfolds the answers under the row in the block, and opens the story window in the box. Answered: "Answered: …" with Undo in the button's place; a refusal opens it again with the reason.
- The search and Done below the columns already link whole and stay. Cards: `board-cards.md`.
- "Open story" buttons go. The copy button of a number stays.
- `#id`: under the title in a line of two rows. Now's "Story" heading goes.
- A row about Codex or a check without a story opens what it opens today.
- A line without a story (a typed step, a red check on a branch) looks the same and is no link.

## Reports

- Specs and pictures are left out of the answer without `track` (`/api/reports`): a spec is read in its story's window. A track's "Notes and specs" goes for the same reason.
- Name: "Reports" (today "All reports"). Newest first, five rows, then the footer. The header opens the section, no button. No filters, no list window, no "Latest".
- "3 new", "New": `trickster-read:<project>` in local storage keeps the opened `dir/name@at`, the newest 200. First visit: all read. Unreadable: none new.
- The header needs the counts while the section is closed: `counts` by kind and the newest document in `/api/reports`, read with the page.
- A subject has no commit number, no file path and no leading `#id` (the story stands in its own column).

## Detours

`trickster story batch add <id> "<why>" --planned` marks the join as planned (`planned: true` in `batch.changes`): a step, no detour.

- On a story already in the batch it marks its last join, so an open batch can be put right.
- A sub-story whose main story is planned (from the start or by `--planned`) is planned too (`recordJoins`).
- Without the flag: a detour, as today. `orchestrate/plan.md` says to use it when the next plan is added to an open batch.

## Resizing

- An open section's lower edge sets its height in whole rows; the line between the halves of a pair sets their width. Double-click or Enter resets.
- By keyboard: `role="separator"` with its values, arrows, Home, End.
- Kept per browser (local storage), read safely: a broken or foreign value counts as none. A closed section ignores it; fewer rows than the size: the list closes up. A live update never writes it.
- Every part follows its own panel's width, never the window's. Limits and widths: `board-look.md`, "Resizing" and "Narrower".

## Contract

| New or changed | Shape |
|---|---|
| `detours`, `done` in `/api/plan` | every row, no longer 12, each with `short`, `title` and `pr`: finished stories are no rows of `/api/state` |
| `needsList[].since` | waiting since, for the order and the words |
| `plan.shares` | `{ done, waiting, working, toStart }` of the plan's stories |
| `doneTotal`, `detoursTotal`; `tracks[].waiting`, `.working` | counts |
| `counts`, `newest` in `/api/reports` | documents by kind; the newest one |
| `batch.changes[].planned` | true for `batch add --planned` |

## Other places

| Part | Outside the board |
|---|---|
| Section header, group, rows | new board parts; `shared/Head.jsx` stays for story windows and leaves the Plan |
| `shared/Strip.jsx` | loses its three users; remove it if nothing else imports it |
| Lines view | also on the Checks page (Detail, Log) |
| Font and support grey | in `scripts/dashboard/tokens.js`, so every page gets them; look at story window, Checks and Inbox once at 1440 |

`docs/rules/dashboard-look.md`, same PR: Board = five sections that open in place, then the stage line and the columns; Plan lists and their order as above; no icon tile or count chip in headers; rows are two lines. The entries "Strip", "Story row", "rows are one line with a hairline", the "New ideas" and card sentences go. New entries: stage line, column head, card, idea line, slim stage, Quick look, step bar, one record a story. Colours: blue works, amber quiet, orange waits for the owner.

One line each to this spec, same PR:

| File | What it replaces |
|---|---|
| `docs/specs/tracks-tidy.md` | R6, To do's headings a track, and its board picture |
| `docs/specs/board-scroll-plan.md` | "Show more", pictures 1 and 2 |
| `docs/specs/plan-panel.md` | values 2 and 4 |
| `docs/specs/new-dashboard.md` | values 5, 8, 10 |
| `docs/specs/dashboard-complete.md` | values 5 and 6 |

Proposed for `docs/rules/taste.md`:

- `22-12 · Dashboard Board · running work above finished work · instead of finished first`
- `22-12 · Dashboard Board · a story stands in one list of the Plan · instead of again in Steps`
- `22-12 · Dashboard Board · a section header has its own form · instead of the tile of the rows under it`
- `22-12 · Dashboard Board · an open row and its panel are one piece · instead of an indented box`
- `22-12 · Dashboard · read text is large and bright enough · instead of small grey second lines`
- `23-12 · Dashboard Board · the kanban is the main view of the work: what moves leads on a card, needs-you is a small sign · over an orange edge first`
- `23-12 · Dashboard Board · on hold stays in its stage with its reason · instead of a list below the columns`
- `23-12 · Dashboard Board · ideas in a column before To do, no column Agreed · instead of ideas under To do`
- `23-12 · Dashboard Board · the Plan and the kanban show the same facts in the same words · instead of each its own`

The line of 08-12 about kind and risk icons is replaced already (22-12); its coloured left edge stays.

## Test plan

| Journey | Cases |
|---|---|
| board-sections | each row of the sorting table; "All started" only with an empty To do, never without a plan while a story waits there; Done and Detours show title and PR of a story the page has no row of; rows a list and the footer's count, never for one row; 80 rows: 20 drawn, 20 more, no request; an empty group; the plan's failure line; the font is served with its type |
| board-resize | kept and read back; a broken value counts as none; limits; keys; reset; a live update writes nothing |
| board-story-line | one link a line to `/story/<id>` in every section; buttons keep their own action; no link without a story |

## Status

- 23-12: written from the accepted target; agreement and state: `board-sections.md`.

<!-- template: spec -->
# Board: lists, story lines, reports, detours, resizing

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
| Done lists the detours a second time; both lists stop at 12 | two answers, and the rest cannot be reached |

## Lists

- Inside the Plan: Needs you beside Drift, Now, Done beside Detours, Next beside Tracks. A story stands in one of Now, Next, Done and Detours, never in two: one function sorts them on the server, first match wins:

| A story that | Stands in |
|---|---|
| an agent or a Codex job works on, or whose stage is past To do and that is not on hold | Now (nobody on it: "Nobody on it") |
| is finished and is a detour ("Detours") | Detours |
| is done since the line was set | Done |
| is merged, but not done | Drift only |
| is on hold | its column only |
| has a place (`board-record.md`, "Place") | Next, in To do's order |
| is below the line and not started | its column only, group "Later" |

- The Plan's head and bar count the plan's stories. Tracks and Needs you may name a story again. A done story is in Done, so no "Show done" under Next.
- A list is as high as its content up to its rows, whole rows only, then it scrolls inside. A live update never moves what is read: scrolled or a row open, only counts change.
- One footer for every cut list: "n more", a click scrolls on by one view, at the end "Back to top". Never hides one single row.
- An empty group is one line with its sentence. No line: Done and Detours are left out.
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
- "Open story" buttons go. The copy button of a number stays: on the Plan's story lines, shown on pointing or focus.
- `#id`: under the title in a line of two rows. Now's "Story" heading goes.
- A row about Codex or a check without a story opens what it opens today.
- A line without a story (a red check on a branch) looks the same and is no link.

## Reports

- Specs and pictures are left out of the answer without `track` (`/api/reports`): a spec is read in its story's window. A track's "Notes and specs" goes for the same reason.
- Name: "Reports" (today "All reports"). Newest first, five rows, then the footer. The header opens the section, no button. No filters, no list window, no "Latest".
- "3 new", "New": `trickster-read:<project>` in local storage keeps the opened `dir/name@at`, the newest 200. First visit: all read. Unreadable: none new.
- The header needs the counts while the section is closed: `counts` by kind and the newest document in `/api/reports`, read with the page.
- A subject has no commit number, no file path and no leading `#id` (the story stands in its own column).

## Detours

A detour is a story that came above the line on its own, after the line was set (`item.joined`, set by `story move <id> above --why` or an add above the line). Finished ones stand in Detours with their reason, open ones in Now or Next.

- Planned work is told apart without a flag: `story line after <id>` takes the stories above it as planned.
- One change: Done leaves the detours out. `detoursTotal` counts the finished ones.

## What opens it, what closes it, who notices

| Thing on the board | Opens | Closes | Not closed: who notices |
|---|---|---|---|
| Story in a column | `story accept`, `story add` | its work is merged, or `story end` | "Nobody on it, for 15 min" in Now; Drift when merged but not done |
| Detour | `story move … above` | it is finished; a new line empties the list | nobody has to: a record |
| The plan | `story line after <id>` | all of it done; the next line | the header "43 of 43 stories done"; the session's question for the next stretch |
| On hold | `story hold` | by itself: the story it waits for is done, or its day came; else `story resume` or a merge | the card's "ask again" day; the question round lists it that day |
| Step or part | the agreed spec, `story step add`, `story put` | `story tick`, `step move`, `step drop` | the merge refuses; card and Now say how many are open |
| Needs you row | a question, look, merge, Codex change, proposal | the answer, or the work itself | "waits 1 day", the longest first |
| Red check | a run fails | a newer run of the branch starts or passes; the story is done | the red section, first on the page |
| Unread GitHub | a read fails | the next good read | "GitHub not read since 14:05" |
| Agent | its start | its stop | no sign for `quietMinutes`: amber. Dead without a stop: gone after 12 h today, sooner with #1199 |
| Codex job | it ends | `trickster codex collect <id>` | "1 to collect" in Agents, a Needs you row |
| Queued merge | a file in the merge queue | the running merge takes it | the merge died: the file no longer counts and the card says "waits for your merge" again |
| New report | the file is written | opened in this browser | "3 new" stays |
| Idea | `story idea` | `story accept`, `put` or `end` | "26 over a week old" in the column's head |
| Snoozed idea, not in the column | it is snoozed until a day or on a story | by itself: its day comes, or its story moves | nobody has to: it stands in the column again |
| Low of a review | the reviewer's verdict | `story low <id>.<n>` | the merge refuses; card and Now say how many are unanswered |

## Resizing

- An open section's lower edge sets its height in whole rows; the line between the halves of a pair sets their width. Double-click or Enter resets.
- By keyboard: `role="separator"` with its values, arrows, Home, End.
- Kept per browser (local storage), read safely: a broken or foreign value counts as none. A closed section ignores it; fewer rows than the size: the list closes up. A live update never writes it.
- Every part follows its own panel's width, never the window's. Limits and widths: `board-look.md`, "Resizing" and "Narrower".

## Contract

| New or changed | Shape |
|---|---|
| `detours`, `done` in `/api/plan` | every row, no longer 12, no story in both, each with `short`, `title` and `pr`: finished stories are no rows of `/api/state` |
| `needsList[].since` | waiting since: a question's or proposal's `at`, the newest `look-asked` or `approved` fact, the job's end, the run's time. Not known: left out, no words, last in the order |
| `plan.shares`, `plan.below` | `{ done, waiting, working, toStart }` of the plan's stories; how many open ones stand below the line |
| `doneTotal`, `detoursTotal`; `tracks[].waiting`, `.working` | counts |
| `counts`, `newest`, `recent` in `/api/reports` | documents by kind; the newest one; `["<dir>/<name>@<time>", kind]` of the newest ones, for the "new" mark |
| `owner` in `/api/state` | the config's `project.owner`: its first letter on "Waits for you" |

## Other places

| Part | Outside the board |
|---|---|
| Section header, group, rows | new board parts; `shared/Head.jsx` stays for story windows and leaves the Plan |
| `shared/Strip.jsx` | loses its three users; remove it if nothing else imports it |
| Lines view | the board only; the Checks page takes it with #1186 |
| Font and support grey | in `scripts/dashboard/tokens.js`, so every page gets them; look at story window, Checks and Inbox once at 1440 |

`docs/rules/dashboard-look.md`, same PR: Board = five sections that open in place, then the stage line and the columns; Plan lists and their order as above; no icon tile or count chip in headers; rows are two lines. The entries "Strip", "Story row", "rows are one line with a hairline", the "New ideas" and card sentences go. The entries "Homeless row" and "Group by" go. New entries: stage line, column head, card, idea line, slim stage, Quick look, step bar, one record a story. Colours: blue works, amber quiet, orange waits for the owner.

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

A "never" case (nothing shown, no row, no word) stands in the same test as its positive twin, so an empty page cannot pass it.

| Journey | Cases |
|---|---|
| board-sections | each row of the sorting table; no line: Next is all of To do; a line with nothing left above it: "All started" and how many stand below; a detour is not in Done; a story above because the line moved is no detour; no line: no Done, no Detours; Done and Detours show title and PR of a story the page has no row of; rows a list and the footer's count, never for one row; 80 rows: 20 drawn, 20 more, no request; an empty group; the plan's failure line; the font is served with its type |
| board-resize | kept and read back; a broken value counts as none; limits; keys; reset; a live update writes nothing |
| board-story-line | one link a line to `/story/<id>` in every section; buttons keep their own action; no link without a story |

## Status

- 23-12, last: the critic's findings 6, 7 and 8 (`board-sections.md`, "Critique").
- 23-12, later: on the list with a line (#1191); `--planned`, typed steps and the batch are gone; the table of what opens and closes is new.
- 23-12: written from the accepted target; agreement and state: `board-sections.md`.

<!-- template: spec -->
# Board look: the accepted drawing in words (#965)

Part of `board-sections.md`; the owner accepted the drawing on 22-12. Pictures and pages: `docs/specs/pictures/board-sections-1` to `-3` (.png, .html), `-narrow.png`, the parts `-part-header`, `-part-check`, `-part-agent`, `-part-plan`, `-part-resize`.
Every size and colour stands in `docs/specs/pictures/board-sections.css`, as variables at the top: take values from there, never by eye.

## Order

Page: Needs you (hidden while the Plan is open), Checks, Agents, Plan, Reports, then the stage columns as today.

Inside the Plan (owner, 22-12: running work first, Steps only what comes next):

| Place | Left | Right |
|---|---|---|
| 1 | Needs you | Drift |
| 2 | Now, full width | |
| 3 | Done this batch | Detours |
| 4 | Steps | Tracks |

## What each list holds

**A story stands in one of Now, Steps, Done and Detours, never in two.** Needs you, Drift and Tracks look at the same stories from another side and may name them again.

| List | Holds | Order | Beside its name | Rows |
|---|---|---|---|---|
| Needs you | what waits for the owner, one button each | longest wait first | number | up to 5 |
| Drift | merged, but the story is not done | as today | "14 merged, not done", and the button with the command | one less than Needs you, at least 2 |
| Now | every story at work or waiting for the owner, in the plan or not | waiting, quiet, at work | number | all, up to 8 |
| Done this batch | finished stories without the detours; the plan's done steps are here too | newest first | "76 stories" | one less than Detours shows, at least 3 |
| Detours | finished stories that joined the plan on the way | newest first | number | up to 4 |
| Steps | plan steps not started, never one at work or waiting | the plan's order | "4 to start" | up to 8 |
| Tracks | all tracks | one that waits for the owner, then at work, then the plan's order | number | as many as Steps, 4 to 8 |

| Question | Answer |
|---|---|
| A detour not finished | at work or waiting: in Now. Not started: in Steps, in its place in the plan |
| "Show 32 done" under Steps | gone: done steps are finished stories, and Done opens to all of them |
| Two done counts | each says what it counts: "32 of 40 steps done" (header), "76 stories" (Done) |
| 40 steps | 32 done + 4 in Now + 4 to start. The Plan's bar shows the same four shares: green, orange, blue, grey |
| Closed Plan, lead story | the first row of Steps, "next to start" |
| A pair ends on one line | the footer takes the height of the last row beside it (36 to 51 px). Where Tracks has as many rows as Steps, only its footer hangs below |
| Few steps | Tracks keeps at least 4 rows; the left half ends earlier |
| No step left | "Steps  All started" on one line, Tracks takes the full width in two columns |
| Open track | opens by a click only, the state is kept. The list grows by its stories, no track leaves the view; at 408 px it scrolls. board-3 and sheet-6 show one |

## A group in the Plan

| Part | Rule |
|---|---|
| Line | 48 px: 24 air, 24 text. Name, count, rule, at most one small button |
| Nothing in it | one sentence on the line, no count, no row: "Nothing waits", "None", "Nothing is running", "All started" |
| Drift's button | copy icon and "Copy command" at every width; the whole command in `title`. It copies, it never runs |
| Place | the name stands over the icons, in both halves |

## Lines and sizes

| Line | From the card's outer edge |
|---|---|
| row line, hover, open row | 17 px on both sides, straight ends |
| icon column (16 px), group names, footer chevron | 41 px: 24 px inside the row line |
| titles, section name, footer words | 71 px |
| right half | the same 24 and 30 px inside its own row line |
| header, last third | mark 739, title 769 at 1440 (976 and 1006 on the page): lead story or goal |

| Part | Size |
|---|---|
| Section header | 56 px, open and closed; 8 px between sections |
| Row | 51 px with its line, everywhere |
| Wide row | story, then 380, 170 and 14 px, 40 px apart |
| Halves | equal, 32 px apart |
| Open track | head 52, stories 28 each, 8 under the last; three stories, then "n more in <track>" with a chevron down: loads the next 12 in place (`/api/plan?track=`) |
| Agent cards | two columns, 12 px apart, 68 px or 148 px high |

## Type

Inter, shipped with the dashboard (`inter-latin-wght-normal.woff2`, with its OFL licence text in the package); fallback `"Segoe UI", system-ui`.

| Text | Size / weight | Colour |
|---|---|---|
| Section name | 15 / 600 | text |
| Title: waiting, at work, red, quiet, tracks, reports | 13 / 600 | text |
| Title: Done, Detours, Drift | 13 / 500 | 92 % text |
| Title: Steps | 13 / 450 | 76 % text |
| Goal | 13 / 500 | text |
| Second line | 12.5 / 450 | `#a9aeb8` |
| Coloured words | 12.5 / 550 | state colour |
| Group name | 12.5 / 700, caps, .09em | text |
| Commands, log lines, PR numbers | 12.5, mono | |

`#5c616b` never carries text that is read.

## Colour

| Colour | Only for |
|---|---|
| Red card | a closed section with something red: border and 11 % fill, no ring round the mark. Hover: 17 %, never grey |
| Orange words and tiles | Needs you, and the count in the page head. Elsewhere waiting is an orange mark or bar piece and calm words |
| Amber | quiet: mark, words, agent card |
| Tile (28 px, filled) | what you act on right there (Needs you, a red check) and who holds it (holder, source, agent). Everything else: plain icon in the same column |
| Marks | differ by shape: tick, cross, "!", clock, half, ring |

## Section header

| Part | Rule |
|---|---|
| Name over answer | worst first: "1 red, 4 running" |
| Middle | one segment per item up to 20, above that one bar by state (smallest share 4 px); caption under it. A caption alone stands in the middle |
| Last third | closed: the story behind the first count. Open: empty, on the Plan the goal (target icon, goal, "Goal"), cut with "…", whole in the title |
| Reports | middle: "4 hand-offs, 3 reviews, 1 night report" over "newest Sunday 20-12". Closed: "Show all n" at the right with its own tab stop; it opens the section |
| Agents | "the longest has run n min": the longest time of the cards shown |
| Nothing to open | no chevron, its place stays |
| Not read | "1 red, GitHub not read since 14:05"; segments only for what is known |

## Lists

| Rule | Text |
|---|---|
| Footer | "n more" when rows are cut (n = rows not in view below); a click scrolls on by one view, focus to the first new row; at the end "Back to top". All in view: none. Never hides one single row: that row is shown |
| Height | as high as its content up to its rows, then the list scrolls inside; whole rows only |
| Rows | Checks, Reports 5; Agents 600 px |
| Scrolled | 10 px shade under the header |
| Live update | scrolled or a row open: order stays, only counts change |
| One open row | per section; open sections and the open row survive a reload |
| Titles | whole in the HTML, CSS cuts them; whole on hover and focus |
| Loading | grey blocks of the part, no motion. Not read: one line with "Try again", what was shown stays |
| Focus | 2 px accent outline |

## Open check and lines view

| Part | Rule |
|---|---|
| Frame | row and panel are one surface with one outline, 8 px air above and below |
| Parts | at the left, marks under the state icon; over 5: red, then running, the rest in one line that opens. First red part chosen, else the running one; arrow keys move |
| Lines | start under the row's progress bar |
| Head, 28 px | Copy, then Open on GitHub (GitHub) or Full log and Stop (this PC; Stop asks first). The part's name only when the parts stand above |
| View | page background, 8 px corners, mono 12.5 on 20; failed test first on a red band edge to edge, its detail indented, passed lines grey, long lines wrap |
| Height | up to 8 lines, then it scrolls inside with a fade in the padding |
| Running | newest line followed; after scrolling up it stays and "Newest lines" goes back |
| No lines, passed, not read | one sentence, no dark box |

## Resizing

| Item | Rule |
|---|---|
| What moves | an open section's lower edge (the Plan's sets the rows of Steps and Tracks only; Agents moves by 80 px; an open check adds its panel to the rows); the line between the halves of a pair |
| Largest | all rows, at most 20 |
| By pointer | pointer capture, `touch-action:none` on the grip, Escape cancels; an update during a drag waits for the release |
| Grab | edge: 12 px along it and 80 x 24 px in its middle, never over a button. Divider: 24 px in the gap |
| Shown | at rest nothing; near: accent line and grip; dragging: size beside it ("2 of 8 rows"); focus: ring |
| Keys | `role="separator"`: arrows one row or 16 px, Home smallest, End largest, Enter resets; double-click resets |
| Saved | per browser; height as a number of rows, width as the left share, clamped when drawn, never rewritten |
| Smallest | 2 rows (Agents one row of cards); each half 360 px |

## Narrower (the part's own width, not the window's)

| Part | Under | Change |
|---|---|---|
| Section | 1000 | header's middle leaves; wide rows 190, 164, gap 20; agent cards as high as their content |
| Reports | 1000 | title and story share the width, day 116 |
| Reports, checks | 720 | story, or progress, leaves; the check's parts stand over its lines |
| Half | 520 | track bar 120; a track's story shows its number without the state |
| Half | 480 | Needs you button 24 px, centred on the row |
| Agent card | 460 | role over story |
| Section | 786 | halves go under each other in the order of the table above, left before right, no divider (not drawn) |

## Data the board does not have yet

| What | For |
|---|---|
| Failed lines of a GitHub part | open check |
| Time per check part, usual time of a run | parts, "3 of ~18 min" |
| Waiting since, per item | "1 day" |
| Quiet since, model, last commits, usual time per role | Agents, Now |
| Codex job files | Codex card |
| Stories ready, checks passed today | quiet headers |
| Which documents are new to the reader | "3 new": the opened ones are kept in the browser |
| Finished detours apart from Done | the two lists and their counts |

Sample values in the pictures: log lines, commit subjects, usual and quiet times, Codex files, "14:05", which stories have a check running.

## Other places

| Part | Outside the board |
|---|---|
| Section header, group, rows | new board parts; `shared/Head.jsx` stays for story windows and leaves the Plan |
| `shared/Strip.jsx` | loses its three users; remove it if nothing else imports it |
| Lines view | also on the Checks page (Detail, Log) |
| Font and support grey | in `scripts/dashboard/tokens.js`, so every page gets them; look at story window, Checks and Inbox once at 1440 |

`docs/rules/dashboard-look.md`, same PR: Board = five sections that open in place, then the stage columns; Plan lists and their order as above; no icon tile or count chip in headers; rows are two lines; the entries "Strip" and "rows are one line with a hairline" go.

Proposed for `docs/rules/taste.md`:

- `22-12 · Dashboard Board · running work above finished work · instead of finished first`
- `22-12 · Dashboard Board · a story stands in one list of the Plan · instead of again in Steps`
- `22-12 · Dashboard Board · a section header has its own form · instead of the tile of the rows under it`
- `22-12 · Dashboard Board · an open row and its panel are one piece · instead of an indented box`
- `22-12 · Dashboard · read text is large and bright enough · instead of small grey second lines`

## Checks by the critic
| Check | Holds when |
|---|---|
| At 25 percent | seen first: the red section, then Needs you, then Now |
| First 900 px | all six Now rows show |
| One edge | group names over their marks, in both halves and in Now; goal and lead titles on one line |
| One story, one list | no story twice among Now, Steps, Done, Detours |

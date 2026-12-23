<!-- template: spec -->
# Board look: the sections and the Plan in words

Part of `board-sections.md`; the owner accepted the drawing on 22-12, its last round with the columns on 23-12.

| Take | From |
|---|---|
| Sizes and colours | `docs/specs/pictures/board-cards.css`, "Board sections" and "Plan section": variables at the top, never by eye. `board-sections.css` only draws the older pages |
| The page, the Plan open | `docs/specs/pictures/board-cards-1` to `-5` (.png, .html) |
| Sections open, narrow, resizing, one part each | `board-sections-1` to `-3`, `-narrow`, `-part-header`, `-part-check`, `-part-agent`, `-part-plan`, `-part-resize` |
| Newer than those older pictures | "Next" for "Steps", stage names and signs, step bars, the Reports header, the head line of the lines view |

How lists, lines, reports and resizing behave: `board-lists.md`. The columns, cards and Quick look: `board-stages-rest.md`, `board-cards.md`.

## Spec values

Every section below, up to the Test plan.

## Order

Page: Needs you, Checks, Agents, Plan, Reports, then the stage line and the columns. Needs you stays while the Plan is open (owner, 23-12); nothing waits: no section.

**The plan** is the list down to its line (`trickster story line`): the stories below the line are not started. No line: the whole list is the plan.

Inside the Plan (owner, 22-12: running work first, then what comes next):

| Place | Left | Right |
|---|---|---|
| 1 | Needs you | Drift |
| 2 | Now, full width | |
| 3 | Done in this plan | Detours |
| 4 | Next | Tracks |

## What each list holds

**A story stands in one of Now, Next, Done and Detours, never in two.** Needs you, Drift and Tracks look at the same stories from another side and may name them again.
**The Plan and the columns are two views of the same information**: stage, track, place, steps and parts come from the one record a story (`board-cards.md`), so both say the same words.

| List | Holds | Order | Beside its name | Rows |
|---|---|---|---|---|
| Needs you | what waits for the owner, one button each | longest wait first | number | up to 5 |
| Drift | what the list gets wrong (`scripts/story/drift.js`): merged but not done; worked on below the line; no description | in that order | the kinds with their number: "2 merged, not done, 3 below the line" | one less than Needs you, at least 2 |
| Now | every story somebody works on or whose stage is past To do, in the plan or not; not on hold unless an agent is on it | waiting for the owner, quiet, at work, nobody on it | number | all, up to 8 |
| Done in this plan | stories done since the line was set, without the detours | newest first | "76 stories" | one less than Detours shows, at least 3 |
| Detours | finished stories that came above the line one by one after it was set | newest first | number | up to 4 |
| Next | every story with a place (`board-cards.md`, "Place"): the plan's in To do; without a line all of To do | places in the plan, as To do's first group | "6 stories" | up to 8 |
| Tracks | the active tracks | one that waits for the owner, then at work, then the plan's order | number | as many as Next, 4 to 8 |

| Question | Answer |
|---|---|
| A detour not finished | at work or past To do: in Now. Else in Next, at its place in the plan |
| A story in To do that waits for the owner | in Needs you and in Next: nobody works on it, so it is not in Now |
| A plan story on hold | in its column with its reason; the Plan's bar counts it as not started |
| "Show 32 done" under the next stories | gone: Done opens to all of them |
| Two done counts | each says what it counts: "34 of 43 stories done" is the plan (header, `countOf`, as `trickster story line` says), "76 stories" is everything done since the line was set, planned or not (Done) |
| No line set | header "35 stories to do, no line set", no bar, no Done and Detours |
| The Plan's bar | four shares of the plan's stories: done green, waits for you orange, at work blue, not started grey |
| Closed Plan, lead story | the first row of Next, "next in the plan" |
| A pair ends on one line | the footer takes the height of the last row beside it (36 to 51 px). Where Tracks has as many rows as Next, only its footer hangs below |
| Few stories left | Tracks keeps at least 4 rows; the left half ends earlier |
| Nothing left to start: no story with a place | "Next  All started" on one line, with a line and stories under it "All started, 2 below the line"; Tracks takes the full width in two columns |
| Open track | opens by a click only, the state is kept. The list grows by its stories, no track leaves the view; at 408 px it scrolls. board-3 and sheet-6 show one |

## Rows of the Plan

| Row | Left | Right |
|---|---|---|
| Now | the column's stage sign (waits for you: still the stage sign, the holder says it); title; `#id`, list sign, step bar, "2 of 2 steps". Waits for your merge: no steps | the stages Spec to Merge as bar pieces, "Checks, stage 4 of 6"; who: "Ux-reviewer, 1 min", "Waits for you, to merge", "Merge is queued", "Nobody on it, for 15 min" |
| Next | the To do sign; title; `#id`, step bar, "3 of 12 steps · 2 of 8 parts", only parts: "2 of 8 parts"; "after #n" only while #n is open | the Next chip on the first |
| Needs you | "!" tile, title, what is asked | one button. Longest wait first, also in the closed section |
| Drift | the PR number, else a plain sign; title; `#id` and what is wrong | the row's own copy button, where the head has none |
| Track, open | the column's stage sign, title | `#965 · Checks` |

- Stage names are the columns' own; a project's own stages count in "stage n of m". Idea and To do are no stages of the bar.
- The step bar has at most 10 pieces; no steps: only the number line.

## A group in the Plan

| Part | Rule |
|---|---|
| Line | 48 px: 24 air, 24 text. Name, count, rule, at most one small button |
| Nothing in it | one sentence on the line, no count, no row: "Nothing waits", "None", "Nothing is running", "All started" |
| Drift's button | copy icon and "Copy fix command" at every width, only when one command fixes every row (all are "merged, not done"); else each row copies its own. The whole command in `title`. It copies, it never runs |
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
| Stage sign in Now and Next | 18 px in the icon column |
| Halves | equal, 32 px apart |
| Open track | head 52, stories 28 each, 8 under the last; three stories, then "n more in <track>" with a chevron down: loads the next 12 in place (`/api/plan?track=`) |
| Agent cards | two columns, 12 px apart, 68 px or 148 px high; the last commits' marks centred under the tile, times at the right edge |

## Type

Inter, shipped with the dashboard (`inter-latin-wght-normal.woff2`, with its OFL licence text in the package); fallback `"Segoe UI", system-ui`.

| Text | Size / weight | Colour |
|---|---|---|
| Section name | 15 / 600 | text |
| Title: waiting, at work, red, quiet, tracks, reports | 13 / 600 | text |
| Title: Done, Detours, Drift | 13 / 500 | 92 % text |
| Title: Next | 13 / 450 | 76 % text |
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
| Middle | one segment per item up to 20, above that one bar by state (smallest share 4 px); caption under it. Nothing to measure: no bar, a caption alone stands in the middle |
| Last third | closed: the story behind the first count. Open: empty, on the Plan the goal (target icon, goal, "Goal"), cut with "…", whole in the title |
| Reports | "3 new, 5 read", new in the accent; none new: "All read, 8 documents"; none at all: "No documents yet", does not open |
| Reports, middle | one piece a document while something is new: new ones first in the accent, read ones grey, over 20 two shares; caption "to read: 2 hand-offs, 1 review". Nothing new: empty |
| Reports, last third | closed: the newest document. No button: the header opens the section |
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
| Head line, 36 px | inside the dark surface, a hairline under it. Left what the lines say, with the unit: "1 test failed, 212 passed", running "14 tests passed so far". Right, 24 px buttons: Copy, then Open on GitHub (GitHub) or Full log and Stop (this PC; Stop asks first) |
| View | page background, 8 px corners, mono 12.5 on 20; failed test first on a red band edge to edge, its detail indented, passed lines grey, long lines wrap |
| Height | up to 8 lines, then it scrolls inside with a fade in the padding |
| Running | newest line followed; after scrolling up it stays and "Newest lines" goes back |
| No lines, passed, not read | the head line alone: the sentence, at the right Try again where it helps, then Open on GitHub |

## Resizing

| Item | Rule |
|---|---|
| What moves | an open section's lower edge (the Plan's sets the rows of Next and Tracks only; Agents moves by 80 px; an open check adds its panel to the rows); the line between the halves of a pair |
| Largest | all rows, at most 20 |
| By pointer | pointer capture, `touch-action:none` on the grip, Escape cancels; an update during a drag waits for the release |
| Grab | edge: 12 px along it and 80 x 24 px in its middle, never over a button. Divider: 24 px in the gap |
| Shown | at rest nothing; near: accent line and grip; dragging: size beside it ("2 of 8 rows"); focus: ring |
| Keys | `role="separator"`: arrows one row or 16 px, Home smallest, End largest, Enter resets; double-click resets |
| Saved | per browser; height as a number of rows, width as the left share, clamped when drawn, never rewritten |
| Smallest | 2 rows (Agents one row of cards); each half 360 px |

## Where picture and text differ, this counts

| Spot | Counts |
|---|---|
| Checks with nothing running | the text: "All green", "3 passed today", the last passed story, no chevron |
| Open Plan in `board-cards-3` | Done and Detours stand there too; the picture leaves them out to stay short |
| Focus on a card | "Space" takes the place chip's spot; never both |
| Agent card | commits only, times at the right edge; no running step |
| "n more in <track>" | chevron down |
| Agents with nobody at work | "next in the plan", as in the Plan |
| "Done this batch" | "Done in this plan": there is no batch any more (#1191) |
| Drift only "merged, not done" | the three kinds of today |
| **Left out, no such data (#1192)** | |
| Parts that are stories: cards hanging under a story, "3 below", "part of #64", "Part of <story>", "31 of 33 parts" | gone. A part is a line of the story's checklist ("Part 2: …"); the Parts row counts and opens those lines |
| Stage signs on the Parts row; stage, place and agent of an opened part | gone: a line is open or ticked, no more |
| "7 stories without a track", Triage | gone: no track is no gap |
| The group "Punch lists" | gone: no new ones are made, an old one is a story like any other |
| Merge with open steps: "both close with the merge", no steps row | the merge waits for them: "0 of 2 steps" stays and the check line says so |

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
| Waiting since, per item | "1 day"; where it comes from: `board-lists.md`, "Contract" |
| Quiet since, model, last commits, usual time per role | Agents, Now |
| Codex job files | Codex card |
| Stories ready, checks passed today | quiet headers |
| Steps without questions, parts, one stage, a check a story | `board-cards.md`, "Data" |
| Which documents are new to the reader | "3 new": the opened ones are kept in the browser |
| Finished detours apart from Done | the two lists and their counts |

Sample values in the pictures: log lines, commit subjects, usual and quiet times, Codex files, "14:05", which stories have a check running.

## Checks by the critic
| Check | Holds when |
|---|---|
| At 25 percent | seen first: the red section, then Needs you, then Now |
| First 900 px | all six Now rows show |
| One edge | group names over their marks, in both halves and in Now; goal and lead titles on one line |
| One story, one list | no story twice among Now, Next, Done, Detours |
| One story, two views | stage, steps, parts, place and track read the same in the Plan and on the card |

## Test plan

Sizes, colours and places are not tested by code: pictures of the built board beside the targets show them. What the lists and lines do: `board-lists.md`.

## Status

- 23-12, later: lists and words on today's story model; what the pictures show and today's data cannot fill is listed.
- 23-12: written from the accepted target; agreement and state: `board-sections.md`.

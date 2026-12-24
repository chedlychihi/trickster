<!-- template: spec v4 -->
# Board follow-ups after the first real use (#1271)

Targets: `docs/specs/pictures/board-follow-ups.png@b8ae2b2`, `docs/specs/pictures/board-follow-ups-2.png@7c5bbc6` (owner confirmed)
States: full docs/specs/pictures/board-follow-ups.png; empty none: an empty section has no line (value 3); narrow none: no new layout, read at 440 px
Way: short
Components: variant list footer, check row, card column, card, quick look, report row and track; new picture strip, picture window
Shared look: the accepted `board-cards-*` and `board-sections-*`; what is not named here stays.
Goal: each click on the board does what the user expects of that place.
Reuse: `CutList`, `Foot`, `Window`, `picturesOf`, the quick look, `ideaItems`, `cardItems`. New: one picture window and one picture strip; the story window (#1186) takes them over.
Not included: the story window, documents, History, the description, grey boxes around numbers (all #1186).

## Use cases
- Wants to see what the plan finished → Spec value 1
- Sees a red check and wants its lines → Spec value 2
- Looks for what could start next → Spec value 3
- Reads titles of stories nobody works on → Spec value 4
- Wants a short look without leaving the board → Spec value 5
- Wants to see a story's pictures from its card → Spec value 6
- Wants to know which report is good news → Spec value 7
- Opens a track to see its stories → Spec value 8

## User journeys
First and daily:
- 1. Opens Checks 2. the red check stands open with its lines 3. a click on its bars closes it. → test: board-checks-line
- 1. Right click on a story in the Plan 2. the quick look opens beside it 3. Esc closes it. → test: board-quick-look
- 1. Moves through a card's pictures 2. clicks one 3. it stands large over the board, the story stays closed. → test: board-cards
Failure and recovery:
- 1. One picture of a card cannot be read 2. its place says so 3. the others can still be reached. → test: board-cards
Another person or machine:
- 1. A user without a mouse 2. focuses a card, presses the menu key or Shift+F10 3. the quick look opens. → test: board-quick-look
Leaving and off: none: the board has no switch for this

## Spec values
1. **The Plan's short lists** (Needs you, Drift, Now, Done in this plan, Detours) show 5 rows.
   - "n more" makes the list longer, up to 12 rows; from there it scrolls inside. At the end the footer says "Show less", back to 5. A list never hides one single row: 6 or 13 rows show all.
   - Done and Detours stand side by side with 5 each and open apart. Nothing is kept over a reload.
   - An option of `CutList`; lists with a height handle (Next, Tracks, Checks, Reports) keep "n more" and "Back to top".
2. **Checks and Needs you**: a row that opens in place opens by a click anywhere on it.
   - Only the title's words and the number are links to the story. Rows that open a page keep their link over the whole line.
   - An opened row lists all its checks, the passed ones too, red first.
   - An open pull request whose checks all passed has a row too, below red and running, until it is merged or closed. It opens like the others, never by itself. A passed check says "Passed in 14 s" and "Open on GitHub"; it has no lines. More: "Checks rows" in `board-follow-ups-cards.md`.
   - Opening Checks (or a reload) opens its first row, red first, unless another one stands open. A row the user closed stays closed; nothing opens when a check leaves the list.
3. **To do stands on top of the Idea column.**
   - One column, first in the row, in the width of a card column. Its name: "To do and ideas"; the count is both together; second line: "n next, n on hold, n new today", only what there is; each part jumps to its section.
   - Sections in this order: Next in the plan (always at the top; a planned story on hold, of the first 6, stands here), Not in a track, Later, On hold, New today, This week, Older. An empty section has no line. To do's stories stay cards, 5 a section, then "n more"; ideas stay lines.
   - Every To do section has its line, also when it is the only one. More: "The joined column" in `board-follow-ups-cards.md`.
   - The stage line shows one stage for the column.
4. **Titles are bright**, everywhere on the board: ideas of any age, stories on hold, in columns, Plan and quick look, in the text colour. A story on hold is known by its pause sign, "Waits for …" and its thinner title. Cards nobody works on have colour again: `board-follow-ups-cards.md`.
5. **Quick look by right click** on a card, an idea's line, a line of the Plan (Now, Next, Tracks, Done, Detours, Needs you, Drift) and a row of the Done section.
   - On hover the small sign says "Right click" with the eye. Space neither opens nor closes it any more; the footer names Esc. The Done section's "n pictures" keeps its click.
   - It stands beside the clicked line, under it at the right when the line is full width; the line stays lit, the columns do not move. Up and down go through the list of that line.
   - A finished story has no row in the page's state: its line hands its own over, as the Done section does.
   - A mouse right click with Shift, or one on a picture, a field, a pull request link or inside the open quick look, keeps the browser's menu. The menu key and Shift+F10 always open the quick look of the focused line.
   - A right click on another story moves it there. A long press does the same where the browser sends the same event.
6. **Pictures on a card**.
   - The strip holds all pictures of the story, one in view, "2 of 13" and the name below. It moves by swipe, by the wheel sideways, by two small arrows on hover and by the arrow keys; it stops at both ends. Up and down on the wheel move the column, never the strip.
   - Only the picture in view and its neighbours are loaded. At its end the strip does not move the columns.
   - A click opens the picture window: over the board, at most 90 % of the width and height, one size for all pictures of a story (`min(90%, 1298px)` wide, 90 % high); the picture whole, never larger than it is, a tall one scrolling down; name, "2 of 13", arrows, swipe and arrow keys. Esc, Close and a click beside it close only this window; the focus goes back to what opened it, and an open quick look stays. `Board.jsx` draws it, never the card.
   - The same window opens from the big picture in the quick look, in place of its own "Full size" view.
   - A picture that cannot be read: "Could not read the picture" in its place.
7. **Reports have a sign and a name that say what they are.**

   | Report | Name | Second line | Sign |
   |---|---|---|---|
   | a reviewer's | "Code review", "Security review", "Screen review" | "Approved", "Points to fix", else "Review" | green, amber, grey |
   | the critic's | "Spec review" | "8 points", "No points" | amber, green |
   | another agent's | "Tests written", "Built", "Shipped", "Check fixed" | "Hand-off", with its part | blue |
   | an unknown role's | the file's words without the number | "Hand-off" | blue |
   | a night's | "Night report" | its heading without these words | violet |
   | a user's own | its heading | "Report" | grey |
   - Name and part come from the file's role and story, never from a heading with paths. The result is the newest `verdict` or `critiqued` fact of that story and role; none: grey. Amber turns grey once the story is merged or has a newer `built` fact; a "Spec review" also with a newer `spec-agreed` or `tests-written`. Another role's verdict changes nothing; the result's words have the sign's colour. More: "Report names" in `board-follow-ups-cards.md`.
8. **Tracks move as one piece.**
   - Opening and closing glide (value 9) and the rows below move along.
   - The list grows by the open track's stories up to 12 rows' height, cut between two tracks; below that edge the footer says "n more".
   - Until the stories are here: grey lines in their final height.
   - The order stays while the pointer or the focus is in the list; then a track glides to its new place.
   - Two columns are two stacks: an open track leaves no hole beside it.
9. **One light set of movements** for the whole dashboard: `board-follow-ups-motion.md` (rules, files, tests).

## Touches
**Files and callers**:

| Part | Files |
|---|---|
| A | `dashboard-src/board/ListFoot.jsx`, `dashboard-src/board/plan/PlanTiles.jsx`, `dashboard-src/board/plan/PlanNow.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`, `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/plan.css`; `dashboard-src/board/checks/ChecksStrip.jsx`, `dashboard-src/board/checks/checks-strip.css`; `dashboard-src/board/needs/NeedRow.jsx`, `dashboard-src/board/needs/needs.css`; `dashboard-src/shared/StoryLine.jsx`, `dashboard-src/shared/parts.css`; `scripts/dashboard/prs.js`, `scripts/dashboard/board-checks.js` |
| B | `scripts/dashboard/story-view.js`, `dashboard-src/board/columns/Card.jsx`, `dashboard-src/board/card-model.js`, `dashboard-src/board/data.js`, `dashboard-src/board/columns/Columns.jsx`, `dashboard-src/board/columns/Ideas.jsx`, `dashboard-src/board/columns/StageLine.jsx`, `dashboard-src/board/columns/card.css`, `dashboard-src/board/columns/columns.css`; `scripts/dashboard/documents.js`, `scripts/dashboard/reports.js`, `dashboard-src/board/plan/Docs.jsx`, `dashboard-src/board/reports.css` |
| C | `dashboard-src/board/look/QuickLook.jsx`, `dashboard-src/board/look/look.css`, `dashboard-src/board/Board.jsx`, `dashboard-src/board/columns/Card.jsx`, `dashboard-src/board/plan/PlanNext.jsx`, `dashboard-src/board/done/Rows.jsx`, `dashboard-src/board/card-model.js`, `dashboard-src/board/plan/PlanTiles.jsx`, `dashboard-src/board/plan/PlanNow.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`; new `dashboard-src/shared/PictureStrip.jsx`, `dashboard-src/shared/PictureWindow.jsx`, `dashboard-src/shared/pictures.css` |
| D | `board-follow-ups-motion.md`, Build |
| all | built `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |

**Texts**: `docs/rules/dashboard-look.md`, new `docs/changes/1271-board-follow-ups.md`.
**Gone or changed**: gone `<kbd>Space</kbd>` (C)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/plan-panel-tiles.test.js` | update | 5 rows, "n more" grows, "Show less"; Tracks | A |
| `test/dashboard/board-sections.test.js` | update | counts in the footers; Reports' names | A, B |
| `test/dashboard/new-board-answers.test.js` | update | a click in the middle opens the answer | A |
| `test/dashboard/board-checks-line.test.js` | update | first row open, row and bars toggle, title and number link | A |
| `test/dashboard/board-columns.test.js` | update | the joined column, its head, sections and stage line | B |
| `test/dashboard/board-one-record.test.js` | update | a held story's group | B |
| `test/dashboard/board-todo-orderof.test.js` | update | the order inside the joined column | B |
| `test/dashboard/new-board-view.test.js` | update | the list of columns and "To do" count | B |
| `test/dashboard/no-inbox-page.test.js` | update | where an idea stands | B |
| `test/dashboard/new-finish.test.js` | update | where an idea stands | B |
| `test/dashboard/board-scroll-plan.test.js` | keep | its To do column is the joined one | B |
| `test/dashboard/new-plan-docs.test.js` | update | name, second line and sign of a report | B |
| `test/dashboard/board-quick-look.test.js` | update | right click in place of Space, Plan lines, menu key | C |
| `test/dashboard/board-fixes.test.js` | update | right click on an idea | C |
| `test/dashboard/done-section-list.test.js` | update | right click on a finished row | C |
| `test/dashboard/board-cards.test.js` | update | bright titles, the strip, the picture window | B, C |

**Lanes**: dashboard. **Build items**: 12. **Route**: normal.
**In flight**: "Done section" (#1194) changes the Plan's lists, `ListFoot.jsx` and the quick look; it merges first. "Story window" (#1186) comes after this story and takes the picture parts.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Lists, rows and tracks open as expected (values 1, 2, 8) | 4 |
| B | One column for what waits for a start; titles and reports (values 3, 4, 7) | 3 |
| C | Right click and pictures (values 5, 6) | 3 |
| D | Motion, built first (value 9) | 2 |

Order: D; then A and B at the same time; then C. `app.js` and `app.css` are built again at each merge, never merged by hand.

## Alternatives and non-goals

| Point | Way | Verdict |
|---|---|---|
| To do | joined where it is drawn | **taken**: no command or data changes |
| | one stage in the data | no: "start this" and "an idea" stay two things |

## Design probe
Relies on it: yes, everyone who opens the board.
Uncovered: a touch screen without a menu event: the link still opens the story.
General form: a place opens what it shows: a row its content, a picture itself, a title its story.
Wins: one click less per red check.
Loop: none: a click opens and closes what it shows
Cost: The right click's own menu needs Shift on these lines.
Changeability: 5 and 12 stand at the top of `PlanTiles.jsx`; the report names are one table.

## Rollout
- No migration.

## Contract
`/api/reports` rows gain `result` (`approved`, `changes`, a number of points, or none), `settled` and `kind` `own`; the state's `prChecks` rows gain the state `green`. `story-view.js` reads `prChecks` too; a card says the same as before. No command, setting or address changes.

## Test plan
Journey plan-panel-tiles (`test/dashboard/plan-panel-tiles.test.js`, updated):
1. 8 done, 7 detours → 5 and 5; "3 more" → all 8, "Show less" → 5; 20 → 12 and it scrolls; 6 → 6 and no footer
1b. a track opened before the plan is read → grey lines, then its stories; more than fits → "n more"; a live change while the focus is in the list → same order
Journey board-checks-line (`test/dashboard/board-checks-line.test.js`, updated):
2. the section opens → the red row is open; a click on the bars closes it; the title and the number are the only links; the same click on a Needs you row opens its answer; an all-green pull request has a row, below the others, that opens to its checks
Journey board-columns (`test/dashboard/board-columns.test.js`, updated):
3. to do and ideas in one column, sections in order, count and stage line together; the story's own stage word is still "To do"
Journey board-quick-look (`test/dashboard/board-quick-look.test.js`, updated):
4. right click on a card, an idea and a Plan line opens it, the browser's menu stays shut; with Shift it does not open; the menu key does; Space does not; a finished story's line shows that story and down goes to the next
Journey new-plan-docs (`test/dashboard/new-plan-docs.test.js`, updated):
4b. an approved review, one with changes, a critic's with 8 points, a hand-off, an unknown role, a night report, a settled review → name, second line, sign
Journey board-cards (`test/dashboard/board-cards.test.js`, updated):
5. three pictures: the arrows move and stop at the ends, a click opens the picture window and not the story, Esc gives the focus back; an unreadable one says so
6. a held story and an old idea have the title colour of the others
Screens: against the sheet, at 440, 720, 1000, 1440 and 1920 px.

## Critique
Critic: spec-reviewer 24-12 at 1d5378b6, 8 findings, all taken
- 1: names from role and story, results from facts, points only for the critic (value 7, Contract, Touches)
- 2: Needs you rows too (value 2)
- 3: the Done section's rows, Space gone everywhere (value 5)
- 4: a finished story's line hands its row over; the look stands beside the clicked line (value 5)
- 5: the missing old tests (Touches)
- 6: "n more" grows in all short Plan lists (value 1)
- 7: the board draws the picture window, it closes alone (value 6)
- Design reader 24-12, 6 findings, all taken: a Motion switch, Work dropped, amber ends, the night's name, the limit's words, the page to try
- Draft read: ux-reviewer 24-12 at 978c25cf, 3 findings, all taken: which green checks have a row (value 2), when a review counts as settled (value 7), the size of the picture window (value 6)
Builder's read: spec-reviewer 24-12 at edadee80d, 5 findings, all taken
- 1: a held story in Next, sections' "n more" → "The joined column"
- 2: a passed row is no running one → "Checks rows"
- 3: what settles a review → value 7; names → "Report names"
- 4: what leaves is played on a copy, nothing measured without a change → motion rules 11, 12
- 5: which part builds which movement and test → Parts, Touches, motion "Build"

- 8: reload, a check that leaves, the column's id and short name, Shift+F10 (values 2, 3, 5)
Owner: agreed 24-12, values e97fc7a4, main e52dbb994

## Status
- 24-12: written from the user's notes and answers of the same night (To do keeps its groups; all titles bright; before the release). Then: "Yes, build them", with three changes: opened green rows list their checks, Next in the plan stands on top, cards get their colour back.
- The user's words, 24-12: "why are these not showing 5 and then expand on show more and still scrollable", "users click in middle and the story open, he expects the checks expanded", "merge todo on top of idea", "stories not worked on look all text grey", "instead of space use right click on hover, and in the plan panel over stories", "we should scroll the thumbnail, clicking on the image opens it in a modal, not the story", "reports look all with plain colors too", "the tracks section should move dynamically better, rn it's a bit sloppy".
- 24-12: tests first: 05d7b20b

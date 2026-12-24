<!-- template: spec v4 -->
# Board follow-ups after the first real use (#1271)

Feature: the board opens what you point at, shows five rows where you expect five, and keeps what waits for a start in one column.
Targets: being drawn, one sheet of sections (no full page)
Way: short (a change inside existing parts)
Shared look: the accepted `board-cards-1` to `-5` and `board-sections-*`. What this spec does not name stays as it is.
Goal: each click on the board does what the user expects of that place.
Who: the user, many times a day. Notifications, settings: none.
Reuse: `CutList` and `Foot` (`dashboard-src/board/ListFoot.jsx`), `Window` (`dashboard-src/shared/Window.jsx`), `picturesOf` (`dashboard-src/board/card-model.js`), the quick look, `ideaItems` and `cardItems`. New: one picture window and one picture strip, both shared; the story window (#1186) takes them over.
Not included: the story window, documents, History, the description, grey boxes around numbers (all #1186).

The user's words, 24-12: "why are these not showing 5 and then expand on show more and still scrollable", "users click in middle and the story open, he expects the checks expanded", "merge todo on top of idea", "stories not worked on look all text grey", "instead of space use right click on hover, and in the plan panel over stories", "we should scroll the thumbnail, clicking on the image opens it in a modal, not the story".

## Use cases
- Wants to see what the plan finished → Spec value 1
- Sees a red check and wants its lines → Spec value 2
- Looks for what could start next → Spec value 3
- Reads titles of stories nobody works on → Spec value 4
- Wants a short look without leaving the board → Spec value 5
- Wants to see a story's pictures from its card → Spec value 6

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
1. **Done in this plan and Detours** show 5 rows each, side by side with the same height.
   - "n more" makes the list longer, up to 12 rows; from there it scrolls inside. At the end the footer says "Show less", which goes back to 5.
   - 6 rows or fewer: all are shown, no footer. The two lists open apart. Nothing is kept over a reload.
   - Today: Detours shows 4 and Done one less, and "n more" only scrolls.
2. **Checks**.
   - Opening the section opens its first row (red first), unless the user left another one open that is still there. The user closed the open row: it stays closed until the section is opened again.
   - The whole row, bars and empty space included, opens and closes the row. Only the title's words and the number open the story. The same goes for the closed section's head: only the words of its story line are a link.
   - The number is a link of its own; keyboard: Tab reaches title, number and row; Enter or Space on the row opens it.
3. **To do stands on top of the Idea column.**
   - One column, first in the row, in the width of a card column. Its name: "To do and ideas"; the count is both together; second line: "n next in the plan, n on hold, n new today", only what there is.
   - Sections in this order: Next in the plan, Not in a track, Later, On hold, New today, This week, Older. A section without a story has no line. To do's stories stay cards, ideas stay lines.
   - Every To do section has its line, also when it is the only one.
   - The stage line shows one stage for the column. A project's limit for To do stands in the To do part's first section line ("2 of 5"), not in the head.
   - The stages themselves do not change: `todo` and `inbox` stay two stages in the data, in the story window and in every command. The column is joined only where it is drawn (`dashboard-src/board/data.js`).
   - The quick look's up and down keys go through cards and ideas of the column.
4. **Titles are bright**, everywhere on the board: ideas of any age, stories on hold, in columns, Plan and quick look, in the text colour. A story on hold is known by its pause sign, "Waits for …" and its thinner title. Numbers, times, tracks and steps stay in the support colour.
5. **Quick look by right click** on a card, an idea's line, and each story line of the Plan (Now, Next, Tracks, Done in this plan, Detours, Needs you, Drift).
   - On hover the small sign says "Right click" with the eye. Space no longer opens it; Space in an open quick look still closes nothing: its footer names Esc.
   - Shift and right click, or a right click on a picture, a field or an outside link (pull request), keeps the browser's own menu. So does a right click inside the open quick look.
   - The menu key and Shift+F10 open it for the focused line. A right click on another story moves it there.
   - From a Plan line it stands beside that line; up and down go through that list.
   - Touch: a long press does the same where the browser sends the same event.
6. **Pictures on a card**.
   - The strip holds all pictures of the story, one in view, "2 of 13" and the name below. It moves by swipe, by the wheel sideways, by two small arrows on hover and by the arrow keys; it stops at both ends. Up and down on the wheel move the column, never the strip.
   - Only the picture in view and its neighbours are loaded.
   - A click opens the picture window: over the board, at most 90 % of the width and height, the picture fitted whole and never larger than it is; name, "2 of 13", arrows, swipe and arrow keys. Esc, Close and a click beside it close it, and the focus goes back to the card. The story does not open.
   - The same window opens from the big picture in the quick look, in place of its own "Full size" view.
   - A picture that cannot be read: "Could not read the picture" in its place.

## Touches
**Files and callers**: `dashboard-src/board/plan/PlanTiles.jsx`, `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/plan.css`, `dashboard-src/board/ListFoot.jsx`; `dashboard-src/board/checks/ChecksStrip.jsx`, `dashboard-src/board/checks/checks-strip.css`, `dashboard-src/shared/StoryLine.jsx`; `dashboard-src/board/data.js`, `dashboard-src/board/columns/Columns.jsx`, `dashboard-src/board/columns/Ideas.jsx`, `dashboard-src/board/columns/StageLine.jsx`, `dashboard-src/board/columns/Card.jsx`, `dashboard-src/board/columns/card.css`, `dashboard-src/board/columns/columns.css`; `dashboard-src/board/look/QuickLook.jsx`, `dashboard-src/board/look/look.css`; new `dashboard-src/shared/PictureStrip.jsx`, `dashboard-src/shared/PictureWindow.jsx`, `dashboard-src/shared/pictures.css`; built `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css`.
**Texts**: `docs/rules/dashboard-look.md`, new `docs/changes/1271-board-follow-ups.md`.
**Gone or changed**: none (no command, setting or address changes)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/plan-panel-tiles.test.js` | update | rows of Done and Detours, "n more" grows, "Show less" | A |
| `test/dashboard/board-checks-line.test.js` | update | first row open, row and bars toggle, title and number link | A |
| `test/dashboard/board-columns.test.js` | update | the joined column, its head, sections and stage line | B |
| `test/dashboard/board-todo-orderof.test.js` | update | the order inside the joined column | B |
| `test/dashboard/board-quick-look.test.js` | update | right click in place of Space, Plan lines, menu key | C |
| `test/dashboard/board-cards.test.js` | update | bright titles, the strip, the picture window | B, C |

**Lanes**: dashboard. **Build items**: 6. **Route**: normal.
**In flight**: "Done section" (#1194) changes the Plan's lists, `ListFoot.jsx` and the quick look; it merges first. "Story window" (#1186) comes after this story and takes the picture parts.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Lists and checks open as expected (values 1, 2) | 2 |
| B | One column for what waits for a start, bright titles (values 3, 4) | 2 |
| C | Right click and pictures (values 5, 6) | 2 |

## Alternatives and non-goals

| Point | Way | Verdict |
|---|---|---|
| "n more" | the list grows to 12 rows, then scrolls | **taken**: both of the user's wishes |
| | the list grows without an end | no: 40 rows push the board away |
| Checks | the first row opens with the section | **taken** |
| | all rows open | no: five open logs hide which check is red |
| To do | joined where it is drawn | **taken**: no command or data changes |
| | one stage in the data | no: "start this" and "an idea" stay two things |
| Quick look | right click, Shift keeps the browser's menu | **taken** |
| | Space and right click | no: the user wants one way |

## Design probe
Relies on it: Yes: everyone who opens the board.
Uncovered: a browser or touch screen that sends no menu event: the card's link still opens the story.
General form: a place opens what it shows: a row its content, a picture itself, a title its story.
Wins: One click less for each red check; no wrong page after a click on bars or a picture.
Loop: none: a click opens and closes what it shows
Cost: The right click's own menu needs Shift on these lines.
Changeability: The numbers 5 and 12 stand at the top of `PlanTiles.jsx`; the joined column is one line in `data.js`.

## Rollout
- No migration. A kept open row or size of this browser is read as before.

## Contract
None: no command, setting, address or file shape changes.

## Test plan
Journey plan-panel-tiles (`test/dashboard/plan-panel-tiles.test.js`, updated):
1. 8 done, 7 detours → 5 and 5; "3 more" → all 8, "Show less" → 5; 20 → 12 and it scrolls; 6 → 6 and no footer
Journey board-checks-line (`test/dashboard/board-checks-line.test.js`, updated):
2. the section opens → the red row is open; a click on the bars closes it; the title and the number are the only links
Journey board-columns (`test/dashboard/board-columns.test.js`, updated):
3. to do and ideas in one column, sections in order, count and stage line together; the story's own stage word is still "To do"
Journey board-quick-look (`test/dashboard/board-quick-look.test.js`, updated):
4. right click on a card, an idea and a Plan line opens it, the browser's menu stays shut; with Shift it does not open; the menu key does; Space does not
Journey board-cards (`test/dashboard/board-cards.test.js`, updated):
5. three pictures: the arrows move and stop at the ends, a click opens the picture window and not the story, Esc gives the focus back; an unreadable one says so
6. a held story and an old idea have the title colour of the others
Screens: against the sheet, at 440, 720, 1000, 1440 and 1920 px.

## Critique

## Status
- 24-12: written from the user's notes and answers of the same night (To do keeps its groups; all titles bright; before the release). Next: the sheet, the critic, then their yes to the drawing.

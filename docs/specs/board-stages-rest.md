<!-- template: spec -->
# Board: the stage columns

Part of `board-sections.md`, which holds the agreement, the parts and the files. The cards in the columns: `board-cards.md`.
Pictures and pages: `docs/specs/pictures/board-cards-1` to `-5`, `board-cards-parts` (.png, .html). Sizes and colours: `board-cards-values.md`, "The row and its columns".

The pictures are the target; this file only says in words what they show and what a still picture cannot.

## Spec values

Every section below, up to the Test plan.

## Order on the page

Sections, stage line with View at its right, columns, Done as today.

| Column | Holds |
|---|---|
| Idea | every idea that is not snoozed; it comes back on its day or when its story moves |
| To do | accepted, no spec yet |
| Spec | being specced, or agreed |
| Tests, Building, Checks, Look, Merge | by the record's stage |
| A project's own stages | at their place, with their limit |

A story on hold stands in its stage. No Agreed column, no list "On hold". Which story stands where: `board-record.md`, "Stage"; the page never decides it.

## Stage line (overview and detail)

One line with all stages in equal widths; it stays under the page's head while the columns scroll.

| Part | Rule |
|---|---|
| A stage | sign, name, count; fainter with nothing in it |
| Moves there | one piece a moving card (red, amber, blue) and at the right how many: red first, else quiet, else at work |
| Part in view | a frame over the whole stages that are in view; dragging it moves the row |
| Click, Enter on a stage | the row moves until that column stands whole |
| Opens on | the last stage that moves stands whole at the right edge; a story that waits for its merge, queued or not, counts as moving. Nothing moves: at the left. Once, when the page opens; after that only the owner moves it |
| Names | `nav` "Stages"; each stage is a button named "Checks, 3 stories, 1 red" |

## A column

| Item | Rule |
|---|---|
| Width | fixed (`--k-col`, Idea `--k-col-idea`); the row scrolls sideways, the page does not; a fade at a cut edge |
| Height | as high as its cards, at most the window under head and stage line; then its cards scroll inside. At a list's end the page scrolls on |
| Head | sign, name, count ("3 of 5" with a limit), second line; stays while the cards scroll; no control |
| Line under the head | one piece a moving card, over ten cards shares; a hairline while nothing moves |
| Empty | a slim column with sign and name at its place, each for itself. While an answer of the owner is on its way a column stays, with "Nothing here now" (as today) |
| Order | To do: the groups below. Others: red, quiet, at work, still, on hold; within each the plan's order |

Second line of the head:

| Column | Text |
|---|---|
| Idea | "4 new, 26 over a week old" |
| To do | "6 next in the plan, 6 on hold" |
| Spec | "4 agreed, all on hold"; with work: as below |
| Others | "1 red, 1 quiet, 1 at work"; "Waits for you" (in Merge only without open steps or lows), all with a queued merge: "Merge is queued"; "Nobody on it"; "All on hold" |

## Groups in To do

One line with name and count; the group's name stays under the head while its cards pass. A group with nothing is left out; one group alone has no line.

| Group | `group` | Holds |
|---|---|---|
| Next in the plan; without a line "Next" | `next` | places 1 to 6 |
| Not in a track | `loose` | in no active track, without a place |
| Later | `later` | everything else in the list's order: places from 7, then what stands below the line |
| On hold | `hold` | on hold, whatever else is true |

First match in the order `hold`, `next`, `loose`, `later`; within a group the list's order. This replaces the track headings of `tracks-tidy.md`: the track stands on every card.

## Idea column

| Group | Added | Form |
|---|---|---|
| New today | today | two lines, bold; number and age under it |
| This week | in the last 7 days | two short lines, days at the right |
| Older | before | one line, days at the right |

Newest first (`addedAt`). A "[Word] " at the front is not shown. Click opens the idea, Space Quick look with its whole text. No colours, no track.

## 20 at a time

| Rule | Text |
|---|---|
| First draw | 20 cards; group lines do not count; ideas 20 lines |
| More | near the list's end the next 20, from data the page has: no request, no loading line |
| Footer | the board's one footer (`ListFoot`): "29 more" is what lies below the view; a click scrolls on by one view and draws; at the end "Back to top" |
| Kept over a live update | the scroll place of row and column, how many are drawn, opened parts. A shorter list draws what is left |
| Starts again at 20 | when the filter changes |

## View menu

"Show only" works as today; the chip of an active filter stands left of View. "Group by: Bigger story" goes: there are none (#1192). The legend of edge colours goes: a card says its state in words. With a filter the counts and the stage line follow the filter; the empty answer stays ("No story matches …", "Show every story").

## Old controls

Lines #1192 left for this board (`story-three-things-data.md`, "The page"), all in `dashboard-src/story/Actions.jsx`:

| Control | Now |
|---|---|
| Edit form, "Bigger story" | goes: what is typed there is not saved |
| "Not doing" with open steps | the button stays off, as today; the red line names today's command with Copy: `trickster story end <id> dropped --why "<text>"` (it ends the open steps too) instead of the gone `story resolve` |

## Limits

| Not drawn | Rule here |
|---|---|
| A window under 1440 | same columns, more sideways scroll |
| Extension columns, limits, chips beside View | the rules above, in the look of the others |
| Counts in the pictures | samples of 22-12: a story on hold with a spec draft stood in To do there; by the rule it stands in Spec |

## Test plan

A "never" case (nothing shown, no row, no word) stands in the same test as its positive twin, so an empty page cannot pass it.

| Journey | Cases |
|---|---|
| board-columns | 45 cards: 20, 40, 45 on scroll, no request; a shrink and a filter; the opening place with and without movement; the groups of To do, below the line: Later; no line: places over all of To do; idea groups by day; a snoozed idea is out, and back on its day or when its story moves; a project's own stage with a limit; no order change under the pointer |

## Status

- 23-12, last: the critic's findings 6, 7 and 8 (`board-sections.md`, "Critique").
- 23-12, later: checked against `board-cards-1` to `-5`; the text of 21-12, hanging parts, punch lists and grouping by bigger story are out.
- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
